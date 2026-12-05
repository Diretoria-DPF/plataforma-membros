#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * estruturas-receptores.mjs — linha L4 do Atlas (escala nano): estrutura atômica dos receptores do receptoma.
 *
 * Fonte: arquivo do PDB pelo PDBe (EMBL-EBI). Licença lida na fonte em 05/12/2026 (www.rcsb.org/pages/usage-policy):
 * "data files contained in the PDB archive are available under the CC0 1.0 Universal (CC0 1.0) Public Domain Dedication".
 * O robots.txt da EBI pede Crawl-Delay: 10 → uma requisição a cada 10 s, consultas em lote (POST) sempre que a API aceita.
 *
 * Etapas (cache em disco; rodar de novo continua de onde parou):
 *  1. mappings/best_structures (lote): ranking do PDBe por cobertura e resolução; fica a melhor estrutura humana;
 *  2. pdb/entry/ligand_monomers (lote) nas até 10 melhores estruturas: ligantes observados, sem aditivos de cristalização;
 *  3. pdb/compound/summary (lote): nome, fórmula e InChIKey de cada ligante (a chave do catálogo do Laboratório);
 *  4. mmCIF da melhor estrutura: carbono alfa da cadeia do receptor (traço do esqueleto) e átomos dos ligantes dessa cadeia.
 * Saída: receptoma.json ganha `s` (melhor estrutura) e `lg` (ligantes) por item e a tabela `ligantes`;
 *        data/atlas/estruturas/NN.json guarda as coordenadas (Å × 10, deltas inteiros), 50 receptores por pacote.
 * Uso: NODE_USE_ENV_PROXY=1 node tools/atlas-content/estruturas-receptores.mjs [--cache dir] [--sem-coordenadas]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAIDA as RECEPTOMA } from './receptoma.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR_EST = path.join(path.dirname(RECEPTOMA), 'estruturas');
const API = 'https://www.ebi.ac.uk/pdbe/api';
const UA = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const INTERVALO_MS = 10_000;
const LOTE = 100;
const TOP = 10;
const POR_PACOTE = 50;

/** Aditivos, tampões, detergentes, lipídios de membrana, açúcares de glicosilação e íons: não são ligantes farmacológicos. */
export const ADITIVOS = new Set(('HOH DOD SO4 PO4 GOL EDO PEG PGE PG4 1PE P6G 2PE 12P 15P PE4 PE5 PE8 MPD ACT ACY CIT FMT TRS EPE MES BME DTT DMS IMD '
  + 'OLA OLB OLC OLE CLR Y01 CHS 2CV LDA BOG BNG LMT LMN DDM UND D10 D12 HEX OCT DD9 TWT PLM MYR STE PAM PCW POV PEE PGW PSF CDL LPP 3PE 8PE PC1 '
  + 'NAG NDG MAN BMA FUC GAL GLC BGC SIA FUL A2G NGA XYS UNL UNX UNK '
  + 'CAC FLC CPS R16 TLA PTY BTB B3P BCN TAM MLI SOG PX4 DAO LEA SIN CYS SUC TAR MLA ACE IPA EOH MOH BU3 PGO '
  + 'NA K CL MG CA ZN MN FE FE2 CU CU1 CO NI CD HG BR IOD SR BA CS RB LI F NH4 AZI SCN NO3 CO3 BCT').split(/\s+/));

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let ultimo = 0;
async function pedir(url, corpo) {
  const falta = ultimo + INTERVALO_MS - Date.now();
  if (falta > 0) await espera(falta);
  ultimo = Date.now();
  for (let t = 0; t < 5; t++) {
    let r;
    try { r = await fetch(url, { method: corpo ? 'POST' : 'GET', body: corpo, headers: { 'User-Agent': UA } }); } catch { await espera(30_000); continue; } // queda de rede: tenta de novo
    if (r.status === 404) return null;
    if (r.ok) return r;
    await espera(30_000);
  }
  throw new Error(`${url}: falhou 3 vezes`);
}

function lerCache(arq, padrao) { return fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : padrao; }

async function emLote(endpoint, ids, cache, arq) {
  const faltam = ids.filter((id) => !(id in cache));
  for (let i = 0; i < faltam.length; i += LOTE) {
    const grupo = faltam.slice(i, i + LOTE);
    const r = await pedir(`${API}/${endpoint}`, grupo.join(','));
    const j = r ? await r.json() : {};
    for (const id of grupo) cache[id] = j[id] ?? j[id.toLowerCase()] ?? null;
    fs.writeFileSync(arq, JSON.stringify(cache));
    process.stdout.write(`${endpoint}: ${Math.min(i + LOTE, faltam.length)}/${faltam.length}\r`);
  }
  return cache;
}

/** Divide uma linha de mmCIF respeitando aspas simples e duplas. */
export function tokens(linha) {
  const out = [];
  const re = /'([^']*)'(?=\s|$)|"([^"]*)"(?=\s|$)|(\S+)/g;
  let m;
  while ((m = re.exec(linha))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

/** Átomos do loop _atom_site de um mmCIF: { grupo, el, atomo, comp, cadeia, x, y, z, modelo }. */
export function atomos(cif) {
  const linhas = cif.split('\n');
  const out = [];
  for (let i = 0; i < linhas.length; i++) {
    if (linhas[i].trim() !== 'loop_' || !linhas[i + 1]?.startsWith('_atom_site.')) continue;
    const cols = [];
    let j = i + 1;
    while (linhas[j]?.startsWith('_atom_site.')) cols.push(linhas[j++].trim().slice(11));
    const c = (n) => cols.indexOf(n);
    const k = { g: c('group_PDB'), el: c('type_symbol'), a: c('label_atom_id'), comp: c('label_comp_id'), ch: c('auth_asym_id'),
      x: c('Cartn_x'), y: c('Cartn_y'), z: c('Cartn_z'), m: c('pdbx_PDB_model_num'), alt: c('label_alt_id') };
    for (; j < linhas.length; j++) {
      const l = linhas[j];
      if (!l || l.startsWith('#') || l.startsWith('_') || l.startsWith('loop_')) break;
      const t = tokens(l);
      if (k.alt >= 0 && !['.', '?', 'A'].includes(t[k.alt])) continue;
      out.push({ grupo: t[k.g], el: t[k.el], atomo: t[k.a], comp: t[k.comp], cadeia: t[k.ch], x: +t[k.x], y: +t[k.y], z: +t[k.z], modelo: k.m >= 0 ? t[k.m] : '1' });
    }
    break;
  }
  return out;
}

/** Ligações do ligante por distância (sem dicionário de componentes): até 1,9 Å, ou 2,2 Å com S, P ou halogênio pesado. */
export function ligacoes(at) {
  const b = [];
  const grande = new Set(['S', 'P', 'Cl', 'CL', 'Br', 'BR', 'I', 'Se', 'SE']);
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    const d = Math.hypot(at[i].x - at[j].x, at[i].y - at[j].y, at[i].z - at[j].z);
    const max = grande.has(at[i].el) || grande.has(at[j].el) ? 2.2 : 1.9;
    if (d > 0.4 && d <= max) b.push(i, j, 1);
  }
  return b;
}

const deltas = (pts) => { const out = []; let p = [0, 0, 0]; for (const a of pts) { const q = [Math.round(a.x * 10), Math.round(a.y * 10), Math.round(a.z * 10)]; out.push(q[0] - p[0], q[1] - p[1], q[2] - p[2]); p = q; } return out; };
const el = (s) => (s.length > 1 ? s[0] + s.slice(1).toLowerCase() : s);

export async function gerar({ cache: dir, coordenadas = true }) {
  fs.mkdirSync(dir, { recursive: true });
  const rec = JSON.parse(fs.readFileSync(RECEPTOMA, 'utf8'));
  // Alvos da ponte que não são receptores (enzimas, transportadores: ex. COX-1 do AAS) também ganham estrutura.
  const arqPonte = path.join(path.dirname(RECEPTOMA), 'ponte.json');
  const noRec = new Set(rec.itens.map((i) => i.u));
  const extras = fs.existsSync(arqPonte) ? JSON.parse(fs.readFileSync(arqPonte, 'utf8')).alvos.filter((a) => !noRec.has(a.u)).map((a) => ({ u: a.u, g: a.g })) : [];
  const todos = [...rec.itens, ...extras];
  const alvos = [...rec.itens.filter((i) => i.p), ...extras];
  const cBest = await emLote('mappings/best_structures', alvos.map((i) => i.u), lerCache(path.join(dir, 'best.json'), {}), path.join(dir, 'best.json'));

  const topo = new Map();
  for (const i of alvos) {
    const lista = (cBest[i.u] || []).filter((s) => s.tax_id === 9606);
    const vistos = new Set();
    const top = [];
    for (const s of lista) if (!vistos.has(s.pdb_id)) { vistos.add(s.pdb_id); top.push(s); if (top.length >= TOP) break; }
    if (top.length) topo.set(i.u, top);
  }
  const entradas = [...new Set([...topo.values()].flat().map((s) => s.pdb_id))];
  const cLig = await emLote('pdb/entry/ligand_monomers', entradas, lerCache(path.join(dir, 'ligantes.json'), {}), path.join(dir, 'ligantes.json'));

  const ligDe = (pdb, cadeia) => (cLig[pdb] || []).filter((l) => !ADITIVOS.has(l.chem_comp_id) && l.weight >= 100 && !l.carbohydrate_polymer && (!cadeia || l.chain_id === cadeia));
  const comps = [...new Set(entradas.flatMap((e) => ligDe(e).map((l) => l.chem_comp_id)))];
  const cComp = await emLote('pdb/compound/summary', comps, lerCache(path.join(dir, 'compostos.json'), {}), path.join(dir, 'compostos.json'));

  const ligantes = [];
  const idxLig = new Map();
  const ligIdx = (id) => {
    if (idxLig.has(id)) return idxLig.get(id);
    const c = (cComp[id] || [])[0] || {};
    ligantes.push({ id, nome: c.name || '', ik: c.inchi_key || null, f: (c.formula || '').replace(/\s+/g, '') });
    idxLig.set(id, ligantes.length - 1);
    return ligantes.length - 1;
  };

  const pacotes = [];
  let n = 0;
  for (const i of todos) {
    delete i.s; delete i.lg; delete i.k;
    const top = topo.get(i.u);
    if (!top) continue;
    const b = top[0];
    i.s = { pdb: b.pdb_id, ch: b.chain_id, m: b.experimental_method, r: b.resolution ?? null, cob: Math.round(b.coverage * 100) / 100 };
    const lg = new Set();
    for (const s of top) for (const l of ligDe(s.pdb_id, s.chain_id)) lg.add(ligIdx(l.chem_comp_id));
    if (lg.size) i.lg = [...lg];
    i.k = Math.floor(n++ / POR_PACOTE);
    pacotes[i.k] = pacotes[i.k] || {};
  }
  rec.ligantes = ligantes;
  rec.fontes.pdb = { nome: 'Protein Data Bank (wwPDB), via PDBe/EMBL-EBI', licenca: 'CC0 1.0', url: 'https://www.ebi.ac.uk/pdbe/', evidencia: 'https://www.rcsb.org/pages/usage-policy', pedido: 'atribuir os autores de cada estrutura e o PDB' };
  Object.assign(rec.legenda, { s: 'melhor estrutura humana (PDBe: cobertura e resolução)', lg: 'ligantes observados nas até 10 melhores estruturas (índices em ligantes)', k: 'pacote de coordenadas em estruturas/NN.json' });
  fs.writeFileSync(RECEPTOMA, JSON.stringify(rec));
  // Índice de todas as estruturas (receptores e demais alvos): UniProt → melhor estrutura, ligantes e pacote.
  fs.mkdirSync(DIR_EST, { recursive: true });
  const indice = { v: 1, fonte: rec.fontes.pdb, ligantes, itens: Object.fromEntries(todos.filter((i) => i.s).map((i) => [i.u, { g: i.g, s: i.s, k: i.k, lg: i.lg }])) };
  fs.writeFileSync(path.join(DIR_EST, 'indice.json'), JSON.stringify(indice));

  if (!coordenadas) return { rec, comCoord: 0 };
  const dirCif = path.join(dir, 'cif');
  fs.mkdirSync(dirCif, { recursive: true });
  fs.mkdirSync(DIR_EST, { recursive: true });
  let comCoord = 0;
  for (const i of todos) {
    if (!i.s) continue;
    const arq = path.join(dirCif, `${i.s.pdb}.cif`);
    if (!fs.existsSync(arq)) {
      const r = await pedir(`https://www.ebi.ac.uk/pdbe/entry-files/download/${i.s.pdb}.cif`);
      fs.writeFileSync(arq, r ? await r.text() : '');
    }
    const at = atomos(fs.readFileSync(arq, 'utf8')).filter((a) => a.modelo === '1' && a.cadeia === i.s.ch);
    const ca = at.filter((a) => a.grupo === 'ATOM' && a.atomo === 'CA');
    if (ca.length < 10) continue;
    const mol = { ca: deltas(ca) };
    const ligs = ligDe(i.s.pdb, i.s.ch).map((l) => l.chem_comp_id);
    const het = at.filter((a) => a.grupo === 'HETATM' && ligs.includes(a.comp) && a.el !== 'H');
    if (het.length) { mol.e = het.map((a) => el(a.el)); mol.x = deltas(het); mol.b = ligacoes(het); mol.lc = [...new Set(het.map((a) => a.comp))]; }
    pacotes[i.k][i.u] = mol;
    comCoord++;
    process.stdout.write(`coordenadas: ${comCoord}\r`);
  }
  for (const a of fs.readdirSync(DIR_EST)) if (/^\d+\.json$/.test(a)) fs.rmSync(path.join(DIR_EST, a));
  pacotes.forEach((m, k) => fs.writeFileSync(path.join(DIR_EST, `${String(k).padStart(2, '0')}.json`), JSON.stringify({ v: 1, pacote: k, fonte: 'pdb', escala: 10, mol: m || {} })));
  // Sem coordenadas (cadeia curta ou arquivo indisponível): o índice fica sem pacote e a tela não oferece o visor.
  for (const [u, it] of Object.entries(indice.itens)) if (!pacotes[it.k]?.[u]) delete it.k;
  fs.writeFileSync(path.join(DIR_EST, 'indice.json'), JSON.stringify(indice));
  return { rec, comCoord };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--cache');
  const cache = i > 0 ? process.argv[i + 1] : path.join(AQUI, '.cache', 'estruturas');
  const r = await gerar({ cache, coordenadas: !process.argv.includes('--sem-coordenadas') });
  const comS = r.rec.itens.filter((x) => x.s).length;
  const comLg = r.rec.itens.filter((x) => x.lg).length;
  console.log(`\nreceptores com estrutura: ${comS}; com ligante: ${comLg}; ligantes distintos: ${r.rec.ligantes.length} (com InChIKey: ${r.rec.ligantes.filter((l) => l.ik).length}); com coordenadas: ${r.comCoord}`);
}
