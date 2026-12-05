#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * sementes.mjs — etapa E1 do catálogo do Laboratório (docs/PLANO_CATALOGO_LAB.md): baixa as listas-semente
 * de fontes abertas e grava um CSV por fonte em tools/lab/catalogo/sementes/.
 *
 * | Arquivo              | Fonte                                              | Licença / uso                           |
 * |----------------------|----------------------------------------------------|-----------------------------------------|
 * | dcb.csv              | Lista consolidada DCB (Anvisa), classes IFA/INF/EXA | ato público; nº DCB guardado            |
 * | rename.csv           | RENAME 2024 (Ministério da Saúde), Apêndice A (ATC) | documento público; só nome DCB e ATC    |
 * | eml-oms.csv          | eEML da OMS                                         | CC BY-NC-SA: **só os nomes**, como semente |
 * | fda-iid.csv          | FDA Inactive Ingredient Database (por UNII)         | domínio público (EUA)                   |
 * | fda-iid-faixas.csv   | FDA IID, faixa por via e forma                       | domínio público (EUA)                   |
 * | chebi-papeis.csv     | ChEBI, entidades 3 estrelas por papel (has role)     | CC BY 4.0 (atribuição nos créditos)     |
 * | hsdb-antidoto.csv    | PubChem/HSDB, seção "Antidote and Emergency Treatment" | domínio público (NLM)                 |
 * | wikidata-atc.csv     | Wikidata, itens com código ATC (atualizado por QID)  | CC0                                     |
 *
 * Uso: node tools/lab/catalogo/sementes.mjs [--so=dcb,rename,...]   (precisa de `pdftotext` para a RENAME)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lerXlsx, lerZip, desescapar } from './lib/zip.mjs';
import { gravarCsv, lerCsv } from './lib/csv.mjs';
import { buscar, entidadeWikidata, dirCache, emParalelo } from './lib/rede.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');
export const DIR_SEMENTES = path.join(AQUI, 'sementes');

export const FONTES = {
  dcb: 'https://www.gov.br/anvisa/pt-br/assuntos/farmacopeia/dcb/3-2024-lista-consolidada-dcb-ago.xlsx/@@download/file',
  rename: 'https://www.gov.br/conitec/pt-br/midias/pdf/2026-2/relacao_nacional_medicamentos_2024.pdf/@@display-file/file',
  eml: 'https://list.essentialmeds.org/',
  fdaIidPagina: 'https://www.fda.gov/drugs/drug-approvals-and-databases/inactive-ingredients-database-download',
  chebi: 'https://www.ebi.ac.uk/chebi/backend/api/public/ontology/all_children_in_path/',
  hsdb: 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/annotations/heading/JSON',
};

/** Papéis do ChEBI por família (ids conferidos na API do ChEBI em 03/12/2026). */
export const PAPEIS_CHEBI = {
  reagente: {
    46787: 'solvente', 33893: 'reagente', 47867: 'indicador', 35225: 'tampão', 63248: 'oxidante', 63247: 'redutor',
    35223: 'catalisador', 38161: 'quelante', 37958: 'corante', 51217: 'fluorocromo',
  },
  toxicologia: {
    27026: 'toxina', 64909: 'veneno', 50910: 'neurotoxina', 25442: 'micotoxina', 25944: 'pesticida',
    24852: 'inseticida', 24527: 'herbicida', 24127: 'fungicida', 50903: 'carcinógeno',
  },
};

const RE_ATC = /\b([A-V]\d\d[A-Z]{0,2}\d{0,2})\s*$/;

export function normalizar(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** CAS sem hífen (como vem na FDA IID) → "50-78-2"; confere o dígito verificador. */
export function formatarCas(bruto) {
  const s = String(bruto || '').replace(/\D/g, '');
  if (s.length < 5) return '';
  const cas = `${s.slice(0, -3)}-${s.slice(-3, -1)}-${s.slice(-1)}`;
  return casValido(cas) ? cas : '';
}

export function casValido(cas) {
  const m = String(cas || '').trim().match(/^(\d{2,7})-(\d\d)-(\d)$/);
  if (!m) return false;
  const dig = (m[1] + m[2]).split('').reverse();
  const soma = dig.reduce((a, d, i) => a + Number(d) * (i + 1), 0);
  return soma % 10 === Number(m[3]);
}

// ---------- DCB ----------
export function extrairDcb(linhas) {
  const out = [];
  for (const r of linhas) {
    const [num, nome, cas, classe] = r;
    if (!/^\d+$/.test(num || '') || !nome || !['IFA', 'INF', 'EXA'].includes(classe)) continue;
    const c = String(cas || '').trim();
    out.push({ dcb: num, nome: nome.replace(/\s+/g, ' ').trim(), cas: casValido(c) ? c : '', classe });
  }
  return out;
}

// ---------- RENAME ----------
/**
 * Lê o Apêndice A (RENAME por ATC) do texto do PDF (pdftotext -layout): junta a 1ª coluna de todas as linhas
 * num fluxo de palavras e casa, da esquerda para a direita, o nome DCB mais longo que começa em cada posição
 * ("cloridrato de metformina" vence "metformina"). Devolve nome DCB, nº DCB e os códigos ATC da página.
 */
export function extrairRename(texto, dcb) {
  // O Apêndice A começa no grupo ATC "A" (o sumário e a apresentação também citam "APÊNDICE A").
  const ini = texto.search(/\nA: Aparelho digestivo e metabolismo *\n/);
  if (ini < 0) throw new Error('RENAME: Apêndice A (grupo ATC A) não encontrado');
  const fim = texto.indexOf('\nAPÊNDICE B', ini);
  const trecho = texto.slice(ini, fim < 0 ? undefined : fim);
  const palavras = [];
  const atcs = new Set();
  for (const linha of trecho.split('\n')) {
    const a = linha.match(RE_ATC);
    if (a && a[1].length === 7) atcs.add(a[1]);
    const m = linha.match(/^ {0,3}(\S.*?)(?= {2,}|$)/);
    if (!m) continue;
    for (const w of normalizar(m[1]).split(' ')) if (w) palavras.push(w);
  }
  const porPrimeira = new Map();
  for (const d of dcb) {
    const toks = normalizar(d.nome).split(' ');
    if (!toks[0] || normalizar(d.nome).length < 4) continue;
    if (!porPrimeira.has(toks[0])) porPrimeira.set(toks[0], []);
    porPrimeira.get(toks[0]).push({ toks, d });
  }
  for (const l of porPrimeira.values()) l.sort((a, b) => b.toks.length - a.toks.length);
  const achados = new Map();
  for (let i = 0; i < palavras.length; ) {
    const cands = porPrimeira.get(palavras[i]) || [];
    const hit = cands.find(({ toks }) => toks.every((t, k) => palavras[i + k] === t));
    if (hit) {
      achados.set(hit.d.dcb, { dcb: hit.d.dcb, nome: hit.d.nome, cas: hit.d.cas });
      i += hit.toks.length;
    } else i++;
  }
  return { itens: [...achados.values()], atcs: [...atcs].sort() };
}

// ---------- EML (só nomes) ----------
export function extrairEml(html) {
  const out = new Map();
  for (const m of html.matchAll(/<h5 class="medicine-name" title="([^"]+)"/g)) {
    const nome = desescapar(m[1]).trim();
    if (nome) out.set(nome.toLowerCase(), { nome_en: nome });
  }
  return [...out.values()].sort((a, b) => a.nome_en.localeCompare(b.nome_en));
}

// ---------- FDA IID ----------
export function extrairIid(linhas) {
  const [cab, ...dados] = linhas;
  const ix = Object.fromEntries(cab.map((c, i) => [c, i]));
  const porUnii = new Map();
  const faixas = [];
  for (const r of dados) {
    const nome = r[ix.INGREDIENT_NAME];
    const unii = r[ix.UNII];
    if (!nome || !unii) continue;
    const cas = formatarCas(r[ix.CAS_NUMBER]);
    const via = r[ix.ROUTE] || '';
    if (!porUnii.has(unii)) porUnii.set(unii, { unii, nome_en: nome, cas, vias: new Set(), registros: 0 });
    const u = porUnii.get(unii);
    u.registros++;
    if (via) u.vias.add(via);
    if (!u.cas && cas) u.cas = cas;
    faixas.push({
      unii, via, forma: r[ix.DOSAGE_FORM] || '', potencia: r[ix.POTENCY_AMOUNT] || '', unidade: r[ix.POTENCY_UNIT] || '',
      max_diaria: r[ix.MAXIMUM_DAILY_EXPOSURE] || '', unidade_max_diaria: r[ix.MAXIMUM_DAILY_EXPOSURE_UNIT] || '',
    });
  }
  const iid = [...porUnii.values()]
    .map((u) => ({ ...u, vias: [...u.vias].sort().join(';') }))
    .sort((a, b) => a.nome_en.localeCompare(b.nome_en));
  return { iid, faixas };
}

async function baixarIid(cache) {
  const pag = await buscar(FONTES.fdaIidPagina, { tipo: 'texto', cache });
  const ids = [...pag.matchAll(/href="\/media\/(\d+)\/download/g)].map((m) => Number(m[1]));
  if (!ids.length) throw new Error('FDA IID: nenhum link de download na página');
  const url = `https://www.fda.gov/media/${Math.max(...ids)}/download?attachment`;
  const zip = lerZip(await buscar(url, { tipo: 'buffer', cache }));
  const nome = [...zip.keys()].find((k) => /^IIR_.*\.xlsx$/i.test(k));
  if (!nome) throw new Error('FDA IID: pacote sem IIR_*.xlsx');
  return { url, linhas: lerXlsx(zip.get(nome)) };
}

// ---------- ChEBI ----------
async function baixarChebi(cache) {
  const out = new Map();
  for (const [familia, papeis] of Object.entries(PAPEIS_CHEBI)) {
    for (const [id, papel] of Object.entries(papeis)) {
      for (let pagina = 1; pagina < 100; pagina++) {
        const url = `${FONTES.chebi}?relation=has_role&entity=CHEBI:${id}&three_star_only=true&page_size=500&page=${pagina}`;
        const j = await buscar(url, { cache });
        const res = j?.results || [];
        for (const { _source: s } of res) {
          if (!s?.inchikey) continue;
          const k = `${s.chebi_accession}|${familia}`;
          const atual = out.get(k);
          if (atual) { if (!atual.papeis.includes(papel)) atual.papeis.push(papel); continue; }
          out.set(k, { chebi: s.chebi_accession, nome_en: s.name, inchikey: s.inchikey, familia, papeis: [papel] });
        }
        if (!res.length || pagina >= (j.number_pages || 1)) break;
      }
    }
  }
  return [...out.values()]
    .map((r) => ({ ...r, papeis: r.papeis.join(';') }))
    .sort((a, b) => a.familia.localeCompare(b.familia) || a.nome_en.localeCompare(b.nome_en));
}

// ---------- HSDB (antídoto) ----------
async function baixarHsdb(cache) {
  const out = new Map();
  for (let pagina = 1; pagina < 50; pagina++) {
    const url = `${FONTES.hsdb}?heading=${encodeURIComponent('Antidote and Emergency Treatment')}&heading_type=Compound&page=${pagina}`;
    const j = await buscar(url, { cache });
    const a = j?.Annotations;
    for (const r of a?.Annotation || []) {
      if (!/HSDB/.test(r.SourceName || '')) continue;
      const cids = r.LinkedRecords?.CID || [];
      if (cids.length !== 1) continue;
      out.set(cids[0], { cid: cids[0], nome_en: String(r.Name || '').toLowerCase(), hsdb: r.SourceID });
    }
    if (!a || pagina >= a.TotalPages) break;
  }
  return [...out.values()].sort((a, b) => a.cid - b.cid);
}

// ---------- Wikidata (ATC) ----------
/**
 * Atualiza wikidata-atc.csv item a item, por Special:EntityData/<QID>.json (o robots.txt de query.wikidata.org
 * proíbe o SPARQL). Sem SPARQL não há como listar "todos os itens com P267": a lista de QIDs é a do próprio CSV
 * (`atuais`); item que perdeu o ATC (P267) ou ficou sem CAS/CID/InChIKey sai. QID novo entra à mão no CSV.
 */
async function baixarWikidataAtc(atuais, cache) {
  const qids = [...new Set(atuais.map((r) => r.qid).filter(Boolean))];
  console.log(`Wikidata (ATC): ${qids.length} QIDs do CSV atual (1 req/s)`);
  const porQ = new Map();
  await emParalelo(qids, 2, async (q) => {
    const e = await entidadeWikidata(q, cache);
    if (!e || !e.atc.length || porQ.has(e.qid)) return;
    const cas = e.cas.find(casValido) || '';
    porQ.set(e.qid, {
      qid: e.qid, nome_en: e.en, nome_pt: e.pt, atc: [...new Set(e.atc)].sort().join(';'), cas,
      cid: e.cid[0] || '', inchikey: e.inchikey[0] || '', sitelinks: String(e.sitelinks),
    });
  });
  return [...porQ.values()].filter((r) => r.cas || r.cid || r.inchikey).sort((a, b) => a.qid.localeCompare(b.qid, 'en', { numeric: true }));
}

function pdfParaTexto(buf) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rename-'));
  const pdf = path.join(tmp, 'rename.pdf');
  fs.writeFileSync(pdf, buf);
  execFileSync('pdftotext', ['-layout', pdf, path.join(tmp, 'rename.txt')]);
  const t = fs.readFileSync(path.join(tmp, 'rename.txt'), 'utf8');
  fs.rmSync(tmp, { recursive: true, force: true });
  return t;
}

async function main() {
  const so = (process.argv.find((a) => a.startsWith('--so=')) || '').slice(5).split(',').filter(Boolean);
  const quer = (k) => !so.length || so.includes(k);
  const cache = dirCache(RAIZ);
  fs.mkdirSync(DIR_SEMENTES, { recursive: true });
  const g = (arq, cols, linhas) => {
    gravarCsv(path.join(DIR_SEMENTES, arq), cols, linhas);
    console.log(`${arq}: ${linhas.length} linhas`);
  };

  const dcb = extrairDcb(lerXlsx(await buscar(FONTES.dcb, { tipo: 'buffer', cache })));
  if (quer('dcb')) g('dcb.csv', ['dcb', 'nome', 'cas', 'classe'], dcb);
  if (quer('rename')) {
    const { itens, atcs } = extrairRename(pdfParaTexto(await buscar(FONTES.rename, { tipo: 'buffer', cache })), dcb);
    g('rename.csv', ['dcb', 'nome', 'cas'], itens.sort((a, b) => a.nome.localeCompare(b.nome)));
    g('rename-atc.csv', ['atc'], atcs.map((atc) => ({ atc })));
  }
  if (quer('eml')) g('eml-oms.csv', ['nome_en'], extrairEml(await buscar(FONTES.eml, { tipo: 'texto', cache })));
  if (quer('iid')) {
    const { url, linhas } = await baixarIid(cache);
    const { iid, faixas } = extrairIid(linhas);
    console.log(`FDA IID: ${url}`);
    g('fda-iid.csv', ['unii', 'nome_en', 'cas', 'vias', 'registros'], iid);
    g('fda-iid-faixas.csv', ['unii', 'via', 'forma', 'potencia', 'unidade', 'max_diaria', 'unidade_max_diaria'], faixas);
  }
  if (quer('chebi')) g('chebi-papeis.csv', ['chebi', 'nome_en', 'inchikey', 'familia', 'papeis'], await baixarChebi(cache));
  if (quer('hsdb')) g('hsdb-antidoto.csv', ['cid', 'nome_en', 'hsdb'], await baixarHsdb(cache));
  if (quer('wikidata')) {
    const atuais = lerCsv(path.join(DIR_SEMENTES, 'wikidata-atc.csv'));
    g('wikidata-atc.csv', ['qid', 'nome_en', 'nome_pt', 'atc', 'cas', 'cid', 'inchikey', 'sitelinks'], await baixarWikidataAtc(atuais, cache));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
