#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * zenodo.mjs — converte conjuntos abertos do Zenodo (CC BY 4.0) em externas/dados/zenodo-<id>.json,
 * casando com o catálogo por InChIKey completo e, de reserva, por CAS normalizado.
 *
 * Uso:
 *   node zenodo.mjs --catalogo <catalogo.jsonl> [--saida <diretório>] <id>=<arquivo baixado> [...]
 *   ids: 19387552 (Datasets.xlsx), 13208946 (LOGD_DATABASE_AUG24.csv), 14333718 (logP.csv)
 * O índice do catálogo é jsonl, uma substância por linha: { inchikey, cas, smiles, nome }.
 * InChIKey a partir de SMILES: RDKit wasm de frontend/node_modules/@rdkit/rdkit (sem Python).
 * Só entram valores EXPERIMENTAIS numéricos puros; "<", ">", "~", "±", faixas e valores ajustados/estimados são descartados.
 * Os dados baixados são tratados como não confiáveis: só são lidos como texto/XML, nunca executados.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..', '..');
const NUM = /^-?\d+(\.\d+)?$/;

// ---------------------------------------------------------------- CAS
export function normalizarCas(s) {
  const m = /^\s*0*(\d{2,7})-(\d{2})-(\d)\s*$/.exec(String(s ?? ''));
  if (!m) return null;
  const digitos = (m[1] + m[2]).split('').reverse();
  const soma = digitos.reduce((a, d, i) => a + (i + 1) * Number(d), 0);
  if (soma % 10 !== Number(m[3])) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

// ---------------------------------------------------------------- catálogo
function carregarCatalogo(arq) {
  const chaves = new Set();
  const porCas = new Map(); // cas -> Set(inchikey)
  for (const linha of fs.readFileSync(arq, 'utf8').split('\n')) {
    if (!linha.trim()) continue;
    const d = JSON.parse(linha);
    chaves.add(d.inchikey);
    for (const c of String(d.cas ?? '').split(/[,;\s]+/)) {
      const n = normalizarCas(c);
      if (n) (porCas.get(n) ?? porCas.set(n, new Set()).get(n)).add(d.inchikey);
    }
  }
  return { chaves, porCas };
}

/** { inchikey, casamento } ou null. CAS só serve de reserva se apontar para uma única substância do catálogo. */
function casar(cat, inchikey, cas) {
  if (inchikey && cat.chaves.has(inchikey)) return { inchikey, casamento: 'inchikey' };
  const n = normalizarCas(cas);
  const alvo = n && cat.porCas.get(n);
  if (alvo && alvo.size === 1) return { inchikey: [...alvo][0], casamento: 'cas' };
  return null;
}

// ---------------------------------------------------------------- RDKit
let _rdkit;
async function rdkit() {
  if (!_rdkit) {
    const req = createRequire(path.join(RAIZ, 'frontend', 'package.json'));
    const init = req('@rdkit/rdkit');
    _rdkit = await (init.default ?? init)();
  }
  return _rdkit;
}
async function inchikeyDeSmiles(smiles) {
  const R = await rdkit();
  let mol = null;
  try {
    mol = R.get_mol(smiles);
    if (!mol || !mol.is_valid()) return null;
    const inchi = mol.get_inchi();
    return inchi ? R.get_inchikey_for_inchi(inchi) || null : null;
  } catch { return null; } finally { mol?.delete(); }
}

// ---------------------------------------------------------------- leitura de CSV (sem guardar tudo na memória)
function lerCsv(arq, aoLer) {
  let t = fs.readFileSync(arq, 'utf8');
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
  let campo = '', linha = [], aspas = false;
  const fim = () => { linha.push(campo); campo = ''; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ',') fim();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fim();
      if (linha.length > 1 || linha[0] !== '') aoLer(linha);
      linha = [];
    } else campo += c;
  }
  if (campo !== '' || linha.length) { fim(); aoLer(linha); }
}

// ---------------------------------------------------------------- leitura de XLSX (zip + XML, só node:zlib)
function entradasZip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip inválido');
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  const mapa = new Map();
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip inválido');
    const metodo = buf.readUInt16LE(p + 10), tc = buf.readUInt32LE(p + 20);
    const nome = buf.toString('utf8', p + 46, p + 46 + buf.readUInt16LE(p + 28));
    const lh = buf.readUInt32LE(p + 42);
    mapa.set(nome, { metodo, tc, lh });
    p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return (nome) => {
    const x = mapa.get(nome);
    if (!x) throw new Error(`falta ${nome} no xlsx`);
    const ini = x.lh + 30 + buf.readUInt16LE(x.lh + 26) + buf.readUInt16LE(x.lh + 28);
    const cru = buf.subarray(ini, ini + x.tc);
    return (x.metodo === 8 ? zlib.inflateRawSync(cru) : cru).toString('utf8');
  };
}
const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
const desescapar = (s) => s.replace(/&(amp|lt|gt|quot|apos);|&#(\d+);|&#x([0-9a-f]+);/gi,
  (m, n, d, h) => (n ? ENT[m] : String.fromCodePoint(d ? +d : parseInt(h, 16))));
const colunaIdx = (ref) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Primeira planilha do xlsx → linhas (arrays de string|undefined). */
function lerXlsx(arq, aoLer) {
  const ler = entradasZip(fs.readFileSync(arq));
  const compartilhadas = [];
  for (const m of ler('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    compartilhadas.push(desescapar([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
  }
  const wb = ler('xl/workbook.xml');
  const rid = /<sheet\b[^>]*r:id="([^"]+)"/.exec(wb)[1];
  const rels = ler('xl/_rels/workbook.xml.rels');
  const alvo = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((x) => x[0]).find((x) => x.includes(`Id="${rid}"`));
  const sheet = ler('xl/' + /Target="\/?(?:xl\/)?([^"]+)"/.exec(alvo)[1]);
  for (const r of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const linha = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = /\br="([A-Z]+)\d+"/.exec(c[1]); if (!ref || c[2] == null) continue;
      const tipo = /\bt="([^"]+)"/.exec(c[1])?.[1];
      let v;
      if (tipo === 'inlineStr') v = desescapar([...c[2].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join(''));
      else {
        const x = /<v>([\s\S]*?)<\/v>/.exec(c[2]); if (!x) continue;
        v = tipo === 's' ? compartilhadas[+x[1]] : desescapar(x[1]);
      }
      linha[colunaIdx(ref[1])] = v;
    }
    aoLer(linha);
  }
}

// ---------------------------------------------------------------- estatísticas
function novaStat() { return { linhas: 0, experimentais: 0, casadas_inchikey: 0, casadas_cas: 0, descartes: {} }; }
const descartar = (st, motivo) => { st.descartes[motivo] = (st.descartes[motivo] ?? 0) + 1; };

// ---------------------------------------------------------------- conjuntos
const FONTES = {
  '19387552': {
    nome: 'SangsterLogP dataset (logP experimental, OCHEM/Sangster)',
    citacao: 'Cirino T, Sangster J, Charochkina L, Tetko I. SangsterLogP dataset. Zenodo, 2026. doi:10.5281/zenodo.19387552 (descritor: Scientific Data, doi:10.1038/s41597-026-07357-2)',
    versao: 'v1 (2026-04-02)',
  },
  '13208946': {
    nome: 'Experimental n-octanol/water Partition/Distribution Coefficients Database for Small Molecules',
    citacao: 'Bertsch E, Suñer S, Pinheiro S, Zamora WJ. Experimental n-octanol/water Partition/Distribution Coefficients Database for Small Molecules. Zenodo, 2024. doi:10.5281/zenodo.13208946 (ChemPhysChem, doi:10.1002/cphc.202300548)',
    versao: 'LOGD_DATABASE_AUG24 (2024-08-04)',
  },
  '14333718': {
    nome: 'Octanol/water partition coefficient (logP) dataset curated with Enalos tools (EPI Suite)',
    citacao: 'NovaMechanics (Cyprus). Octanol/water partition coefficient (logP) dataset curated and enriched using the Enalos tools and Enalos KNIME nodes for machine learning analysis. Zenodo, 2024. doi:10.5281/zenodo.14333718 (origem: US EPA EPI Suite, filtrado segundo Zang et al. 2017, doi:10.1021/acs.jcim.6b00625; conjunto documentado em doi:10.1007/s11030-025-11196-5)',
    versao: '2024-12-09',
  },
};

async function sangster(arq, cat, st, out) {
  let cab = null;
  const cands = [];
  lerXlsx(arq, (l) => {
    if (!cab) { cab = Object.fromEntries(l.map((n, i) => [n, i])); return; }
    st.linhas++;
    const g = (n) => l[cab[n]];
    const classe = g('Ionisation-based class'), lip = g('Lipophilicity'), lp = g('logP');
    if (g('Adj pH') != null || classe === 'M') return descartar(st, 'logP ajustado (classe M, não é medição direta)');
    if (classe === 'NC (>700Da)') return descartar(st, 'classe NC (>700 Da, ionização não avaliada)');
    if (classe !== 'P' && classe !== 'N') return descartar(st, 'classe de ionização desconhecida');
    if (lp !== lip) return descartar(st, 'logP diferente da Lipophilicity medida');
    if (!NUM.test(String(lp ?? ''))) return descartar(st, 'valor não numérico puro (±, <, >, ~ ou vazio)');
    st.experimentais++;
    cands.push({ l: g('SMILES'), cas: g('CASRN'), texto: lp, ref: g('Source') });
  });
  for (const c of cands) {
    const ik = c.l ? await inchikeyDeSmiles(c.l) : null;
    const m = casar(cat, ik, c.cas);
    if (!m) { descartar(st, 'sem correspondência no catálogo'); continue; }
    out.push({ inchikey: m.inchikey, propriedade: 'logp', valor: Number(c.texto), texto: c.texto,
      referencia: c.ref || undefined, casamento: m.casamento });
  }
}

async function bertsch(arq, cat, st, out) {
  let cab = null;
  const cands = [];
  lerCsv(arq, (l) => {
    if (!cab) { cab = Object.fromEntries(l.map((n, i) => [n.trim(), i])); return; }
    st.linhas++;
    const g = (n) => (l[cab[n]] ?? '').trim();
    for (const [prop, col, refc, metc] of [['logp', 'logPN', 'ref logPN', 'method logPN'], ['pka', 'pKa', 'ref pKa', null]]) {
      const t = g(col);
      if (!t) { descartar(st, `${prop}: vazio`); continue; }
      if (!NUM.test(t)) { descartar(st, `${prop}: valor não numérico puro`); continue; }
      st.experimentais++;
      const refs = g(refc), met = metc ? g(metc) : '';
      cands.push({ smiles: g('SMILES'), prop, texto: t,
        // O CSV traz só o número da referência; a lista está no artigo. "pubChem" no lugar do número = valor tirado do PubChem.
        ref: !refs ? undefined : (/^pubchem$/i.test(refs) ? `${prop === 'pka' ? 'pKa' : 'logP'}: PubChem (segundo o conjunto)`
          : `ref. nº ${refs} da lista de referências do artigo (Bertsch et al., ChemPhysChem, doi:10.1002/cphc.202300548)`) + (met ? `; método: ${met}` : '') });
    }
  });
  const cacheIk = new Map();
  for (const c of cands) {
    if (!cacheIk.has(c.smiles)) cacheIk.set(c.smiles, await inchikeyDeSmiles(c.smiles));
    const m = casar(cat, cacheIk.get(c.smiles), null);
    if (!m) { descartar(st, 'sem correspondência no catálogo'); continue; }
    out.push({ inchikey: m.inchikey, propriedade: c.prop, valor: Number(c.texto), texto: c.texto,
      referencia: c.ref, casamento: m.casamento });
  }
}

async function epi(arq, cat, st, out) {
  let cab = null;
  lerCsv(arq, (l) => {
    if (!cab) { cab = Object.fromEntries(l.map((n, i) => [n.trim(), i])); return; }
    st.linhas++;
    const g = (n) => (l[cab[n]] ?? '').trim();
    const t = g('logP');
    if (!NUM.test(t)) return descartar(st, 'valor não numérico puro');
    const cass = g('CAS RN').split(/\s*[,;]\s*/).filter(Boolean);
    if (cass.length !== 1) return descartar(st, 'várias CAS na linha (mistura/par de isômeros, valor médio)');
    st.experimentais++;
    const m = casar(cat, g('InChIKey'), cass[0]);
    if (!m) return descartar(st, 'sem correspondência no catálogo');
    out.push({ inchikey: m.inchikey, propriedade: 'logp', valor: Number(t), texto: t,
      referencia: 'US EPA EPI Suite (via Zang et al. 2017, doi:10.1021/acs.jcim.6b00625); o conjunto não traz referência primária por linha',
      casamento: m.casamento });
  });
}

const CONJUNTOS = { '19387552': sangster, '13208946': bertsch, '14333718': epi };

async function main() {
  const a = process.argv.slice(2);
  let catalogo, saida = path.join(AQUI, 'dados');
  const pares = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--catalogo') catalogo = a[++i];
    else if (a[i] === '--saida') saida = a[++i];
    else if (/^\d+=/.test(a[i])) pares.push(a[i].split(/=(.*)/s).slice(0, 2));
    else throw new Error(`argumento desconhecido: ${a[i]}`);
  }
  if (!catalogo || !pares.length) throw new Error('uso: zenodo.mjs --catalogo <catalogo.jsonl> [--saida dir] <id>=<arquivo> ...');
  const cat = carregarCatalogo(catalogo);
  fs.mkdirSync(saida, { recursive: true });
  const resumo = {};
  for (const [id, arq] of pares) {
    if (!CONJUNTOS[id]) throw new Error(`conjunto desconhecido: ${id}`);
    const st = novaStat(), registros = [];
    await CONJUNTOS[id](arq, cat, st, registros);
    const vistos = new Set();
    const unicos = registros.filter((r) => { const k = [r.inchikey, r.propriedade, r.valor, r.referencia].join('|'); return !vistos.has(k) && vistos.add(k); });
    st.duplicados_removidos = registros.length - unicos.length;
    st.casadas_inchikey = unicos.filter((r) => r.casamento === 'inchikey').length;
    st.casadas_cas = unicos.filter((r) => r.casamento === 'cas').length;
    st.registros = unicos.length;
    st.substancias = new Set(unicos.map((r) => r.inchikey)).size;
    const f = FONTES[id];
    const doc = { fonte: { chave: `zenodo-${id}`, nome: f.nome, url: `https://doi.org/10.5281/zenodo.${id}`,
      licenca: 'CC BY 4.0', citacao: f.citacao, versao: f.versao }, registros: unicos };
    fs.writeFileSync(path.join(saida, `zenodo-${id}.json`), JSON.stringify(doc, null, 1) + '\n');
    resumo[id] = st;
  }
  console.log(JSON.stringify(resumo, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
