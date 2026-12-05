#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * receptoma.mjs — linha L3 do Atlas (docs/PLANO_EXTRACAO_LAB_ATLAS.md): mapa receptor → tipo celular → tecido.
 *
 * Fontes (licenças lidas na fonte em 04/12/2026, registro em tools/atlas-content/registro-fontes.json):
 *  - UniProtKB/Swiss-Prot, receptores humanos revisados (palavra-chave KW-0675), CC BY 4.0 (rest.uniprot.org/help/license);
 *  - Human Protein Atlas, tabela proteinatlas.tsv: expressão específica por tipo celular (nCPM) e por tecido (nTPM), CC BY 4.0;
 *  - Cell Ontology e Uberon pelo OLS da EBI: o id só entra quando o rótulo ou um sinônimo bate exatamente com o nome do HPA.
 * Saída: frontend/modulos/anatomia-3d/data/atlas/receptoma.json (compacta; nomes em PT de receptoma-nomes-pt.json).
 * Uso: NODE_USE_ENV_PROXY=1 node tools/atlas-content/receptoma.mjs [--cache dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const SAIDA = path.resolve(AQUI, '..', '..', 'frontend', 'modulos', 'anatomia-3d', 'data', 'atlas', 'receptoma.json');
const UA = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const URL_UNIPROT = 'https://rest.uniprot.org/uniprotkb/stream?query=organism_id:9606+AND+reviewed:true+AND+keyword:KW-0675'
  + '&fields=accession,gene_primary,protein_name,cc_subcellular_location,xref_pdb,xref_guidetopharmacology,keyword&format=tsv';
const URL_HPA = 'https://www.proteinatlas.org/download/proteinatlas.tsv.zip';
const MAX_PDB = 5;

/** Classe farmacológica a partir das palavras-chave do UniProt (vocabulário controlado, sem dedução livre). */
export function classe(kw) {
  const k = new Set(String(kw).split(';').map((s) => s.trim()));
  if (k.has('Olfaction')) return 'olfativo';
  if (k.has('G protein-coupled receptor')) return 'gpcr';
  if (k.has('Ligand-gated ion channel') || k.has('Ion channel')) return 'canal';
  if (k.has('Kinase') || k.has('Tyrosine-protein kinase')) return 'quinase';
  if (k.has('DNA-binding') && k.has('Nucleus')) return 'nuclear';
  if (k.has('T cell receptor') || k.has('Immunity')) return 'imune';
  return 'outro';
}

/** "Brain: 62.0;pituitary gland: 56.6" → [["Brain", 62], ...]. */
export function pares(s) {
  if (!s) return [];
  return s.split(';').map((p) => {
    const i = p.lastIndexOf(':');
    return [p.slice(0, i).trim(), Number(p.slice(i + 1))];
  }).filter(([n, v]) => n && Number.isFinite(v));
}

/** Locais subcelulares do UniProt sem as evidências ({ECO:...}) e sem duplicatas. */
export function locais(s) {
  const t = String(s || '').replace(/^SUBCELLULAR LOCATION:\s*/, '').replace(/\{[^}]*\}/g, '').replace(/Note=.*$/s, '');
  const out = [];
  for (const parte of t.split(/[.;]/)) {
    const x = parte.replace(/\[[^\]]*\]:/g, '').trim();
    if (x && !/^(SUBCELLULAR LOCATION|Isoform)/i.test(x) && !out.includes(x) && x.length < 60) out.push(x);
  }
  return out.slice(0, 4);
}

/** Forma singular minúscula para casar com a Cell Ontology ("B-cells" → "b cell"). */
export function singular(nome) {
  return String(nome).toLowerCase().replace(/-/g, ' ').replace(/\bcells\b/, 'cell').replace(/s$/, '').replace(/\s+/g, ' ').trim();
}

function tsv(texto) {
  const linhas = texto.split('\n').filter(Boolean);
  const cab = linhas.shift().split('\t').map((c) => c.replace(/^"|"$/g, ''));
  return linhas.map((l) => { const c = l.split('\t'); return Object.fromEntries(cab.map((h, i) => [h, (c[i] || '').replace(/^"|"$/g, '')])); });
}

async function baixar(url, arq) {
  if (fs.existsSync(arq)) return fs.readFileSync(arq);
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(arq, b);
  return b;
}

async function ols(ontologia, nome, cache) {
  if (nome in cache) return cache[nome];
  const alvo = ontologia === 'cl' ? singular(nome) : nome.toLowerCase().replace(/\s+\d+$/, '');
  const url = `https://www.ebi.ac.uk/ols4/api/search?q=${encodeURIComponent(alvo)}&ontology=${ontologia}&rows=10&fieldList=obo_id,label,synonym`;
  let id = null;
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    const j = await r.json();
    for (const d of j.response?.docs || []) {
      const nomes = [d.label, ...(d.synonym || [])].map((x) => String(x).toLowerCase());
      if (nomes.includes(alvo) && new RegExp(`^${ontologia.toUpperCase()}:\\d+$`).test(d.obo_id || '')) { id = d.obo_id; break; }
    }
  } catch { return null; }
  cache[nome] = id;
  return id;
}

export async function gerar({ cache: dirCache }) {
  fs.mkdirSync(dirCache, { recursive: true });
  const rUni = await fetch(URL_UNIPROT, { headers: { 'User-Agent': UA } });
  const versaoUni = rUni.headers.get('x-uniprot-release') || '';
  const uni = tsv(await rUni.text());
  const zip = await baixar(URL_HPA, path.join(dirCache, 'proteinatlas.tsv.zip'));
  const hpaTxt = execFileSync('unzip', ['-p', path.join(dirCache, 'proteinatlas.tsv.zip')], { maxBuffer: 512 * 1024 * 1024 }).toString('utf8');
  void zip;
  const hpa = new Map();
  for (const r of tsv(hpaTxt)) for (const a of String(r.Uniprot || '').split(',').map((s) => s.trim()).filter(Boolean)) hpa.set(a, r);

  const nomesPt = JSON.parse(fs.readFileSync(path.join(AQUI, 'receptoma-nomes-pt.json'), 'utf8'));
  const arqOls = path.join(dirCache, 'ols.json');
  const cacheOls = fs.existsSync(arqOls) ? JSON.parse(fs.readFileSync(arqOls, 'utf8')) : { cl: {}, uberon: {} };
  const celulas = [], tecidos = [];
  const idx = (lista, nome) => { let i = lista.indexOf(nome); if (i < 0) { lista.push(nome); i = lista.length - 1; } return i; };

  const itens = [];
  for (const u of uni) {
    const h = hpa.get(u.Entry);
    const cel = h ? pares(h['RNA single cell type specific nCPM']).map(([n, v]) => [idx(celulas, n), Math.round(v * 10) / 10]) : [];
    const tec = h ? pares(h['RNA tissue specific nTPM']).map(([n, v]) => [idx(tecidos, n), Math.round(v * 10) / 10]) : [];
    const item = { u: u.Entry, g: u['Gene Names (primary)'] || '', n: (u['Protein names'] || '').replace(/\s*\(.*$/, ''), c: classe(u.Keywords) };
    const loc = locais(u['Subcellular location [CC]']);
    if (loc.length) item.l = loc;
    const pdb = (u.PDB || '').split(';').filter(Boolean);
    if (pdb.length) { item.p = pdb.slice(0, MAX_PDB); item.np = pdb.length; }
    const gtp = (u.GuidetoPHARMACOLOGY || '').split(';').filter(Boolean)[0];
    if (gtp) item.t = Number(gtp);
    if (cel.length) item.ce = cel.sort((a, b) => b[1] - a[1]);
    if (tec.length) item.te = tec.sort((a, b) => b[1] - a[1]);
    if (h?.['RNA single cell type specificity']) item.es = h['RNA single cell type specificity'];
    itens.push(item);
  }
  const manual = JSON.parse(fs.readFileSync(path.join(AQUI, 'hpa-cl.json'), 'utf8')).mapa;
  const tipos = [];
  for (const n of celulas) tipos.push({ en: n, pt: nomesPt.celulas[n] || null, cl: (await ols('cl', n, cacheOls.cl)) || manual[n] || null });
  const tecs = [];
  for (const n of tecidos) tecs.push({ en: n, pt: nomesPt.tecidos[n] || null, uberon: await ols('uberon', n, cacheOls.uberon) });
  fs.writeFileSync(arqOls, JSON.stringify(cacheOls));

  return {
    v: 1,
    gerado: new Date().toISOString().slice(0, 10),
    fontes: {
      uniprot: { nome: 'UniProtKB/Swiss-Prot', versao: versaoUni, licenca: 'CC BY 4.0', url: 'https://www.uniprot.org/', consulta: 'organism_id:9606 AND reviewed:true AND keyword:KW-0675' },
      hpa: { nome: 'Human Protein Atlas', licenca: 'CC BY 4.0', url: 'https://www.proteinatlas.org/', arquivo: 'proteinatlas.tsv', citacao: 'Uhlén M et al. Science 2015;347:1260419; Karlsson M et al. Sci Adv 2021;7:eabh2169' },
      ontologias: { cl: 'Cell Ontology, CC BY 4.0', uberon: 'Uberon, CC BY 3.0', via: 'OLS (EBI), só correspondência exata de rótulo ou sinônimo' }
    },
    legenda: { u: 'UniProt', g: 'gene', n: 'nome (inglês, UniProt)', c: 'classe', l: 'local subcelular', p: 'até 5 PDB', np: 'total de PDB', t: 'id GtoPdb', ce: '[tipo celular, nCPM] específicos (HPA)', te: '[tecido, nTPM] específicos (HPA)', es: 'especificidade por tipo celular (HPA)' },
    celulas: tipos,
    tecidos: tecs,
    itens
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf('--cache');
  const cache = i > 0 ? process.argv[i + 1] : path.join(AQUI, '.cache', 'receptoma');
  const r = await gerar({ cache });
  fs.writeFileSync(SAIDA, JSON.stringify(r));
  const comCel = r.itens.filter((x) => x.ce).length;
  console.log(`receptores: ${r.itens.length}; com tipo celular: ${comCel}; tipos celulares: ${r.celulas.length} (CL: ${r.celulas.filter((c) => c.cl).length}); tecidos: ${r.tecidos.length} (Uberon: ${r.tecidos.filter((t) => t.uberon).length})`);
}
