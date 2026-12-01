#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Gera a base de conhecimento de química (só para consulta da máquina, fora do site publicado):
 * conhecimento/quimica.kb.json.gz — JSON minificado e compactado (gzip nível 9).
 *
 * Junta, sem rede:
 *  - elementos: retrato do Wikidata (conhecimento/brutos/wikidata-elementos.json.gz) + grupo, período, bloco e
 *    categoria calculados pelo número atômico (tabela da IUPAC);
 *  - grupos funcionais: SMARTS do motor (frontend/.../reacoes/grupos-funcionais.js) + propriedades curadas
 *    (conhecimento/curado/grupos-funcionais-propriedades.json);
 *  - eventos de mistura (conhecimento/curado/eventos-mistura.json);
 *  - reações passo a passo (reacoes-dados.js), espécies e rotas da bancada (data/lab-database.js), sínteses
 *    (data/sinteses-database.js), processos de farmacotécnica (data/processos/*.json), ensaios de controle de
 *    qualidade (data/cq/ensaios.json) e a trilha (data/trilha/*.json);
 *  - fontes e critérios de veracidade (conhecimento/curado/fontes.json) e as buscas de patente
 *    (conhecimento/curado/patentes.json, de verificar-patentes.mjs);
 *  - um índice de termos (nome, símbolo, fórmula, sinônimo -> [tipo, id]).
 *
 *   node tools/conhecimento/gerar-kb-quimica.mjs            grava
 *   node tools/conhecimento/gerar-kb-quimica.mjs --check    confere se está atualizada (usado no teste)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const KB = path.join(RAIZ, 'conhecimento');
const LAB = path.join(RAIZ, 'frontend', 'modulos', 'laboratorio');
const SAIDA = path.join(KB, 'quimica.kb.json.gz');

const lerJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const lerGz = (p) => JSON.parse(zlib.gunzipSync(fs.readFileSync(p)).toString('utf8'));

// ---------------------------------------------------------------- elementos
const FIM_PERIODO = [2, 10, 18, 36, 54, 86, 118];
const CATEGORIA = (z) => {
  if ([3, 11, 19, 37, 55, 87].includes(z)) return 'metal alcalino';
  if ([4, 12, 20, 38, 56, 88].includes(z)) return 'metal alcalinoterroso';
  if (z >= 57 && z <= 71) return 'lantanídeo';
  if (z >= 89 && z <= 103) return 'actinídeo';
  if ([9, 17, 35, 53, 85, 117].includes(z)) return 'halogênio';
  if ([2, 10, 18, 36, 54, 86, 118].includes(z)) return 'gás nobre';
  if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'não metal';
  if ([5, 14, 32, 33, 51, 52].includes(z)) return 'semimetal';
  if ([13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116].includes(z)) return 'metal representativo';
  return 'metal de transição';
};
function posicao(z) {
  const p = FIM_PERIODO.findIndex((f) => z <= f) + 1;
  const ini = p === 1 ? 1 : FIM_PERIODO[p - 2] + 1;
  const i = z - ini; // posição dentro do período, a partir de 0
  let g = null;
  let b;
  if (p === 1) { g = z === 1 ? 1 : 18; b = 's'; }
  else if (p <= 3) { g = i < 2 ? i + 1 : i + 11; b = i < 2 ? 's' : 'p'; }
  else if (p <= 5) { g = i + 1; b = i < 2 ? 's' : i < 12 ? 'd' : 'p'; }
  else {
    // períodos 6 e 7: 2 (s), 15 do bloco f contando La/Ac como grupo 3 (sem grupo nos outros 14), 9 (d), 6 (p)
    if (i < 2) { g = i + 1; b = 's'; }
    else if (i === 2) { g = 3; b = 'f'; }
    else if (i < 17) { g = null; b = 'f'; }
    else { g = i - 13; b = i < 26 ? 'd' : 'p'; }
  }
  return { g, p, b };
}
const C_DE = { Q25267: (v) => v, Q11579: (v) => v - 273.15, Q42289: (v) => (v - 32) * 5 / 9 };
const D_DE = { Q13147228: (v) => v, Q844211: (v) => v / 1000 };
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const r = (x, n = 3) => (x == null ? null : Number(x.toFixed(n)));

function elementos() {
  const bruto = lerGz(path.join(KB, 'brutos', 'wikidata-elementos.json.gz'));
  const porZ = new Map();
  const pega = (z) => { if (!porZ.has(z)) porZ.set(z, { ie: new Set(), conf: new Set(), pf: [], pe: [], d: [] }); return porZ.get(z); };
  for (const l of bruto.propriedades) {
    const z = Number(l.z);
    const o = pega(z);
    Object.assign(o, { z, s: l.sym, pt: l.ptbr || l.pt || o.pt, en: l.en || o.en });
    if (l.mass) o.m = Number(l.mass);
    if (l.eneg) o.x = Number(l.eneg);
    if (l.ie) o.ie.add(Number(l.ie));
    if (l.conf) o.conf.add(l.conf);
    const ano = l.disc && String(l.disc).match(/^(-?\d+)-/);
    if (ano && o.ano == null) o.ano = Number(ano[1]);
  }
  for (const l of bruto.unidades) {
    const o = pega(Number(l.z));
    const u = l.unit.split('/').pop();
    const v = Number(l.val);
    if (l.prop === 'P2101' && C_DE[u]) o.pf.push(C_DE[u](v));
    if (l.prop === 'P2102' && C_DE[u]) o.pe.push(C_DE[u](v));
    if (l.prop === 'P2054' && D_DE[u]) o.d.push(D_DE[u](v));
    // energia de ionização em kJ/mol (Q752197) -> eV (1 eV por partícula = 96,485 kJ/mol)
    if (l.prop === 'P2260' && u === 'Q752197') o.ie.add(v / 96.485);
    if (l.prop === 'P2260' && u === 'Q83327') o.ie.add(v);
  }
  const lista = [];
  for (let z = 1; z <= 118; z++) {
    const o = porZ.get(z);
    if (!o || !o.s) throw new Error(`elemento ${z} ausente no retrato do Wikidata`);
    const pos = posicao(z);
    const confs = [...o.conf].sort((a, b) => a.length - b.length);
    const espalha = (xs) => xs.length > 1 && (Math.max(...xs) - Math.min(...xs)) > Math.max(5, Math.abs(mediana(xs)) * 0.03);
    const e = {
      z, s: o.s, pt: o.pt, en: o.en, m: o.m ?? null, x: o.x ?? null,
      ie: o.ie.size ? r(Math.min(...o.ie), 4) : null,
      cfg: confs[0] || null,
      pf: o.pf.length ? r(mediana(o.pf), 2) : null,
      pe: o.pe.length ? r(mediana(o.pe), 2) : null,
      d: [...new Set(o.d.map((v) => Number(v.toPrecision(4))))].sort((a, b) => a - b),
      g: pos.g, p: pos.p, b: pos.b, c: CATEGORIA(z), ano: o.ano ?? null,
    };
    const div = [];
    if (espalha(o.pf)) div.push('pf');
    if (espalha(o.pe)) div.push('pe');
    if (div.length) e.div = div; // valores divergentes entre as declarações do Wikidata: conferir em fonte primária
    lista.push(e);
  }
  return { lista, baixadoEm: bruto.baixadoEm };
}

// ---------------------------------------------------------------- dados do Laboratório
function carregarScripts(arquivos) {
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  for (const f of arquivos) vm.runInContext(fs.readFileSync(path.join(LAB, f), 'utf8'), ctx, { filename: f });
  return ctx.window;
}
const jsonsDaPasta = (pasta) => fs.readdirSync(path.join(LAB, pasta)).filter((f) => f.endsWith('.json')).sort()
  .map((f) => lerJson(path.join(LAB, pasta, f)));

export function gerar() {
  const fontes = lerJson(path.join(KB, 'curado', 'fontes.json'));
  const props = lerJson(path.join(KB, 'curado', 'grupos-funcionais-propriedades.json'));
  const eventos = lerJson(path.join(KB, 'curado', 'eventos-mistura.json'));
  const G = require(path.join(LAB, 'reacoes', 'grupos-funcionais.js'));
  const R = require(path.join(LAB, 'reacoes', 'reacoes-dados.js'));
  const w = carregarScripts(['data/lab-database.js', 'data/sinteses-database.js']);
  const el = elementos();

  const propsPorId = Object.fromEntries(props.grupos.map((g) => [g.id, g]));
  const grupos = G.GRUPOS.map((g) => {
    const p = propsPorId[g.id];
    if (!p) throw new Error(`grupo ${g.id} sem propriedades curadas`);
    return { id: g.id, nome: g.nome, smarts: g.smarts, resumo: g.texto, ...p };
  });

  const kb = {
    v: 1,
    geradoDe: {
      elementos: `Wikidata (CC0), retrato de ${el.baixadoEm}`,
      grupos: 'motor de grupos funcionais do Laboratório + curadoria LAIFT',
      laboratorio: 'bancos do Laboratório LAIFT',
    },
    esquema: {
      elementos: { z: 'número atômico', s: 'símbolo', pt: 'nome (pt-BR)', en: 'nome (inglês)', m: 'massa atômica padrão (u)', x: 'eletronegatividade (Pauling)', ie: '1ª energia de ionização (eV)', cfg: 'configuração eletrônica', pf: 'ponto de fusão (°C)', pe: 'ponto de ebulição (°C)', d: 'densidades (g/cm³; mais de uma = alótropos ou estados)', g: 'grupo (1-18; null no bloco f)', p: 'período', b: 'bloco', c: 'categoria', ano: 'ano da descoberta', div: 'campos com valores divergentes nas fontes (conferir)' },
      grupos: 'id, nome, smarts, resumo, carater, pKa [mín, máx], pKaSobre, ligacaoH, interacoes, metabolismo, reatividade, papel, alerta, exemplos, fontes, conferir',
      eventos: 'id, a, b, oQueAcontece, produtos, sinais, energia, seguranca, exemplo, reacoesDoBanco, fontes, conferir',
      reacoes: 'como em reacoes-dados.js (espécies com SMILES, coeficientes, condições, etapas, fontes)',
    },
    fontes,
    elementos: el.lista,
    grupos,
    eventos: eventos.eventos,
    reacoes: { categorias: R.CATEGORIAS, lista: R.REACOES },
    bancada: { especies: w.LAB_DATABASE.species, rotas: w.LAB_DATABASE.reactions },
    sinteses: w.BANCO_SINTESES_LAIFT,
    processos: jsonsDaPasta('data/processos'),
    ensaios: lerJson(path.join(LAB, 'data', 'cq', 'ensaios.json')),
    trilha: jsonsDaPasta('data/trilha'),
    patentes: fs.existsSync(path.join(KB, 'curado', 'patentes.json')) ? lerJson(path.join(KB, 'curado', 'patentes.json')) : null,
  };

  // índice de termos em minúsculas e sem acento -> [[tipo, id], ...]
  const indice = {};
  const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const add = (t, tipo, id) => { if (!t) return; const k = norm(t); (indice[k] = indice[k] || []).some((x) => x[0] === tipo && x[1] === id) || indice[k].push([tipo, id]); };
  for (const e of kb.elementos) { add(e.s, 'elemento', e.z); add(e.pt, 'elemento', e.z); add(e.en, 'elemento', e.z); }
  for (const g of kb.grupos) { add(g.id, 'grupo', g.id); add(g.nome, 'grupo', g.id); (g.exemplos || []).forEach((x) => add(x, 'grupo', g.id)); }
  for (const ev of kb.eventos) add(ev.id, 'evento', ev.id);
  for (const rx of kb.reacoes.lista) {
    add(rx.id, 'reacao', rx.id); add(rx.nome, 'reacao', rx.id);
    (rx.sinonimos || []).forEach((x) => add(x, 'reacao', rx.id));
    rx.reagentes.concat(rx.produtos).forEach((p) => { add(p.nomePt, 'reacao', rx.id); add(p.nomeEn, 'reacao', rx.id); });
  }
  for (const [id, s] of Object.entries(kb.bancada.especies)) { add(id, 'especie', id); add(s.label, 'especie', id); add(s.formula, 'especie', id); add(s.iupac, 'especie', id); }
  for (const pr of kb.processos) { add(pr.id, 'processo', pr.id); add(pr.titulo, 'processo', pr.id); }
  kb.indice = indice;

  return zlib.gzipSync(Buffer.from(JSON.stringify(kb, (k, v) => (v === undefined ? undefined : v))), { level: 9, mtime: 0 });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const novo = gerar();
  const atual = fs.existsSync(SAIDA) ? fs.readFileSync(SAIDA) : null;
  const igual = atual && zlib.gunzipSync(atual).equals(zlib.gunzipSync(novo));
  if (process.argv.includes('--check')) {
    console.log(igual ? 'base atualizada' : 'base DESATUALIZADA: rode node tools/conhecimento/gerar-kb-quimica.mjs');
    if (!igual) process.exitCode = 1;
  } else {
    if (!igual) fs.writeFileSync(SAIDA, novo);
    const bruto = zlib.gunzipSync(novo).length;
    console.log(`${path.relative(RAIZ, SAIDA)}: ${(novo.length / 1024).toFixed(1)} KB compactada (${(bruto / 1024).toFixed(1)} KB de JSON minificado)${igual ? ', sem mudança' : ''}`);
  }
}
