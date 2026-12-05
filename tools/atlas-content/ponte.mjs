#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * ponte.mjs — linha L6 (docs/PLANO_EXTRACAO_LAB_ATLAS.md): substância do Laboratório → alvo → célula → tecido → 3D do Atlas.
 *
 * A chave da substância é o InChIKey (a mesma do catálogo). Duas evidências de "esta substância age neste alvo":
 *  - PDB (CC0): a substância aparece ligada ao receptor numa estrutura experimental (receptoma.json, campo lg);
 *  - ChEMBL (CC BY-SA 3.0): mecanismo de ação curado (catalogo/chembl/NN.json); o alvo ChEMBL vira UniProt pela API do
 *    ChEMBL (EBI; Crawl-Delay 10 respeitado, consulta em lote). Por causa do share-alike, essas arestas ficam num arquivo
 *    próprio (ponte-chembl.json), como no catálogo.
 * Onde o alvo está: expressão específica por tipo celular e por tecido do Human Protein Atlas (CC BY 4.0, proteinatlas.tsv);
 * tecido → sistema e estruturas do 3D por tecido-sid.json.
 * Saídas: data/atlas/ponte.json e data/atlas/ponte-chembl.json.
 * Uso: NODE_USE_ENV_PROXY=1 node tools/atlas-content/ponte.mjs --hpa proteinatlas.tsv.zip [--cache dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SAIDA as RECEPTOMA, pares } from './receptoma.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR_ATLAS = path.dirname(RECEPTOMA);
const DIR_CAT = path.resolve(AQUI, '..', '..', 'frontend', 'modulos', 'laboratorio', 'catalogo');
export const SAIDA = path.join(DIR_ATLAS, 'ponte.json');
export const SAIDA_CHEMBL = path.join(DIR_ATLAS, 'ponte-chembl.json');
const UA = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const INTERVALO_MS = 10_000;
const LOTE = 50;
/** Tipo de ação do ChEMBL → rótulo em PT (vocabulário fechado do ChEMBL). */
export const ACAO = {
  INHIBITOR: 'inibidor', AGONIST: 'agonista', ANTAGONIST: 'antagonista', 'PARTIAL AGONIST': 'agonista parcial',
  'INVERSE AGONIST': 'agonista inverso', 'POSITIVE ALLOSTERIC MODULATOR': 'modulador alostérico positivo',
  'NEGATIVE ALLOSTERIC MODULATOR': 'modulador alostérico negativo', 'POSITIVE MODULATOR': 'modulador positivo', 'NEGATIVE MODULATOR': 'modulador negativo', 'ALLOSTERIC ANTAGONIST': 'antagonista alostérico',
  BLOCKER: 'bloqueador', OPENER: 'abridor de canal', ACTIVATOR: 'ativador', MODULATOR: 'modulador', SUBSTRATE: 'substrato',
  'RELEASING AGENT': 'liberador', 'CROSS-LINKING AGENT': 'agente de ligação cruzada', 'BINDING AGENT': 'ligante',
  'DISRUPTING AGENT': 'desestruturador', 'CHELATING AGENT': 'quelante', 'HYDROLYTIC ENZYME': 'enzima hidrolítica',
  'PROTEOLYTIC ENZYME': 'enzima proteolítica', 'SEQUESTERING AGENT': 'sequestrador', STABILISER: 'estabilizador',
  'GENE THERAPY': 'terapia gênica', VACCINE: 'vacina', 'ANTISENSE INHIBITOR': 'inibidor antissenso', 'RNAI INHIBITOR': 'inibidor por RNAi',
  'EXOGENOUS PROTEIN': 'proteína exógena', 'EXOGENOUS GENE': 'gene exógeno', OTHER: 'outro', 'REDUCING AGENT': 'agente redutor',
  'OXIDATIVE ENZYME': 'enzima oxidativa', 'DEGRADER': 'degradador', 'METABOLIC': 'metabólico'
};

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ultimo = 0;
async function pedir(url) {
  const falta = ultimo + INTERVALO_MS - Date.now();
  if (falta > 0) await espera(falta);
  ultimo = Date.now();
  for (let t = 0; t < 3; t++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (r.ok) return r.json();
    await espera(30_000);
  }
  throw new Error(`${url}: falhou 3 vezes`);
}

/** Alvos ChEMBL → componentes UniProt (só humanos), em lote, com cache. */
async function componentes(ids, arq) {
  const cache = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : {};
  const faltam = ids.filter((id) => !(id in cache));
  for (let i = 0; i < faltam.length; i += LOTE) {
    const g = faltam.slice(i, i + LOTE);
    const j = await pedir(`https://www.ebi.ac.uk/chembl/api/data/target.json?target_chembl_id__in=${g.join(',')}&limit=${LOTE}`);
    for (const id of g) cache[id] = null;
    for (const t of j.targets || []) {
      cache[t.target_chembl_id] = { tipo: t.target_type, org: t.organism, nome: t.pref_name,
        u: (t.target_components || []).map((c) => c.accession).filter(Boolean) };
    }
    fs.writeFileSync(arq, JSON.stringify(cache));
    process.stdout.write(`alvos ChEMBL: ${Math.min(i + LOTE, faltam.length)}/${faltam.length}\r`);
  }
  return cache;
}

function tsv(texto) {
  const linhas = texto.split('\n').filter(Boolean);
  const cab = linhas.shift().split('\t').map((c) => c.replace(/^"|"$/g, ''));
  return linhas.map((l) => { const c = l.split('\t'); return Object.fromEntries(cab.map((h, i) => [h, (c[i] || '').replace(/^"|"$/g, '')])); });
}

export async function gerar({ hpaZip, cache }) {
  fs.mkdirSync(cache, { recursive: true });
  const rec = JSON.parse(fs.readFileSync(RECEPTOMA, 'utf8'));
  const tecSid = JSON.parse(fs.readFileSync(path.join(AQUI, 'tecido-sid.json'), 'utf8')).mapa;
  const indice = JSON.parse(fs.readFileSync(path.join(DIR_CAT, 'indice.json'), 'utf8'));
  const noCatalogo = new Set(indice.itens.map((l) => l[0]));

  // Mecanismos do ChEMBL por InChIKey do catálogo.
  const mec = {};
  for (const a of fs.readdirSync(path.join(DIR_CAT, 'chembl')).filter((x) => /^\d+\.json$/.test(x))) {
    const p = JSON.parse(fs.readFileSync(path.join(DIR_CAT, 'chembl', a), 'utf8'));
    for (const [ik, v] of Object.entries(p.itens)) if (v.mecanismos?.length) mec[ik] = v.mecanismos;
  }
  const idsAlvo = [...new Set(Object.values(mec).flat().map((m) => m.alvo).filter(Boolean))];
  const comp = await componentes(idsAlvo, path.join(cache, 'chembl-alvos.json'));

  // Expressão do HPA para qualquer proteína (não só receptores).
  const hpa = new Map();
  const texto = execFileSync('unzip', ['-p', hpaZip], { maxBuffer: 512 * 1024 * 1024 }).toString('utf8');
  for (const r of tsv(texto)) for (const u of String(r.Uniprot || '').split(',').map((s) => s.trim()).filter(Boolean)) hpa.set(u, r);

  const nomesPt = JSON.parse(fs.readFileSync(path.join(AQUI, 'receptoma-nomes-pt.json'), 'utf8'));
  const arqProt = path.join(AQUI, 'proteinas-pt.json');
  const nomesProteinas = fs.existsSync(arqProt) ? JSON.parse(fs.readFileSync(arqProt, 'utf8')).nomes : {};
  const celulas = rec.celulas.map((c) => ({ en: c.en, pt: c.pt, cl: c.cl }));
  const tecidos = rec.tecidos.map((t) => ({ en: t.en, pt: t.pt, uberon: t.uberon, sistema: tecSid[t.en]?.sistema || null, sids: tecSid[t.en]?.sids || [] }));
  const idx = (lista, en, novo) => { let i = lista.findIndex((x) => x.en === en); if (i < 0) { lista.push(novo(en)); i = lista.length - 1; } return i; };

  const alvos = [];
  const idxAlvo = new Map();
  const alvo = (u) => {
    if (idxAlvo.has(u)) return idxAlvo.get(u);
    const r = rec.itens.find((x) => x.u === u);
    const h = hpa.get(u);
    const a = { u, g: r?.g || h?.Gene || '', n: r?.n || h?.['Gene description'] || '' };
    if (nomesProteinas[a.n]) a.p = nomesProteinas[a.n]; // nome em PT (proteinas-pt.json, gerado automaticamente)
    if (r) a.r = 1; // é receptor do receptoma
    const ce = h ? pares(h['RNA single cell type specific nCPM']).map(([n, v]) => [idx(celulas, n, (en) => ({ en, pt: nomesPt.celulas[en] || null, cl: null })), Math.round(v * 10) / 10]) : [];
    const te = h ? pares(h['RNA tissue specific nTPM']).map(([n, v]) => [idx(tecidos, n, (en) => ({ en, pt: nomesPt.tecidos[en] || null, uberon: null, sistema: tecSid[en]?.sistema || null, sids: tecSid[en]?.sids || [] })), Math.round(v * 10) / 10]) : [];
    if (ce.length) a.ce = ce.sort((x, y) => y[1] - x[1]);
    if (te.length) a.te = te.sort((x, y) => y[1] - x[1]);
    if (h?.['RNA tissue specificity']) a.et = h['RNA tissue specificity'];
    alvos.push(a);
    idxAlvo.set(u, alvos.length - 1);
    return alvos.length - 1;
  };

  // Arestas do PDB: ligante com InChIKey do catálogo → receptor.
  const pdb = {};
  for (const it of rec.itens) for (const k of it.lg || []) {
    const ik = rec.ligantes[k]?.ik;
    if (!ik || !noCatalogo.has(ik)) continue;
    (pdb[ik] = pdb[ik] || []).includes(alvo(it.u)) || pdb[ik].push(alvo(it.u));
  }
  // Arestas do ChEMBL: mecanismo → componentes humanos do alvo.
  const chembl = {};
  let semHumano = 0;
  for (const [ik, ms] of Object.entries(mec)) {
    if (!noCatalogo.has(ik)) continue;
    for (const m of ms) {
      const c = comp[m.alvo];
      if (!c || c.org !== 'Homo sapiens' || !c.u.length) { semHumano++; continue; }
      for (const u of c.u) {
        const a = alvo(u);
        const lista = (chembl[ik] = chembl[ik] || []);
        if (!lista.some((e) => e[0] === a && e[1] === m.tipo)) lista.push([a, m.tipo || 'OTHER', m.alvo]);
      }
    }
  }
  const base = {
    v: 1,
    gerado: new Date().toISOString().slice(0, 10),
    fontes: {
      pdb: { nome: 'Protein Data Bank via PDBe (ligante observado na estrutura)', licenca: 'CC0 1.0' },
      uniprot: rec.fontes.uniprot,
      hpa: rec.fontes.hpa,
      atlas3d: 'tecido → estruturas do 3D por tools/atlas-content/tecido-sid.json'
    },
    legenda: { alvos: '{u UniProt, g gene, n nome (inglês, UniProt), p nome em PT, r receptor, ce [célula, nCPM], te [tecido, nTPM], et especificidade por tecido}', pdb: 'InChIKey → índices de alvos com co-cristal no PDB' },
    celulas, tecidos, alvos, pdb
  };
  const separado = {
    v: 1,
    licenca: 'CC BY-SA 3.0',
    atribuicao: 'ChEMBL (EMBL-EBI), Zdrazil B et al. Nucleic Acids Res 2024;52:D1180; mecanismos de ação curados',
    acoes: ACAO,
    legenda: { mec: 'InChIKey → [índice do alvo em ponte.json, tipo de ação ChEMBL, alvo ChEMBL]' },
    mec: chembl
  };
  return { base, separado, semHumano };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
  const r = await gerar({ hpaZip: arg('--hpa'), cache: arg('--cache', path.join(AQUI, '.cache', 'ponte')) });
  fs.writeFileSync(SAIDA, JSON.stringify(r.base));
  fs.writeFileSync(SAIDA_CHEMBL, JSON.stringify(r.separado));
  const subs = new Set([...Object.keys(r.base.pdb), ...Object.keys(r.separado.mec)]);
  console.log(`\nsubstâncias do catálogo com alvo: ${subs.size} (PDB ${Object.keys(r.base.pdb).length}, ChEMBL ${Object.keys(r.separado.mec).length}); alvos: ${r.base.alvos.length} (com célula ${r.base.alvos.filter((a) => a.ce).length}, com tecido ${r.base.alvos.filter((a) => a.te).length}); mecanismos sem alvo humano: ${r.semHumano}`);
}
