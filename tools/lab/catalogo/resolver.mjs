#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * resolver.mjs — etapa E1/E2 do catálogo do Laboratório: junta as sementes (sementes.mjs), resolve cada uma no
 * PubChem (CAS ou nome → CID; InChIKey → CID) e de-duplica por InChIKey.
 *
 * Saídas em tools/lab/catalogo/sementes/:
 *  - consolidado.csv   uma linha por InChIKey: família principal, prioridade (1 = RENAME), origens, nome PT
 *                      (DCB primeiro, com o nº DCB), nome EN, CAS, ATC, UNII, ChEBI, QID do Wikidata e papéis;
 *  - nao-resolvidos.csv  sementes sem CID no PubChem, com o motivo;
 *  - bloqueados.csv    sementes retiradas pela lista de bloqueio CBRN (worker/src/ai/safetyBlocklist.js).
 *  E o relatório RELATORIO_E1.md ao lado deste arquivo.
 *
 * Retomável: cada consulta fica em .cache/catalogo/. Limite de 4 req/s no PubChem (lib/rede.mjs).
 * Uso: node tools/lab/catalogo/resolver.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lerCsv, gravarCsv } from './lib/csv.mjs';
import { buscar, entidadeWikidata, dirCache, emParalelo } from './lib/rede.mjs';
import { normalizar, casValido } from './sementes.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');
const SEM = path.join(AQUI, 'sementes');
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';

const { AGENT_TERMS, normalizeForSafety, isBlockedIdentifier } = await import(
  pathToFileURL(path.join(RAIZ, 'worker', 'src', 'ai', 'safetyBlocklist.js')).href
);

/** Ordem de importância (menor = primeiro): define a família principal e a ordem da planilha de revisão. */
export const PRIORIDADE = { rename: 1, eml: 2, atc: 3, excipiente: 4, reagente: 5, toxicologia: 6 };
export const FAMILIA_DA_ORIGEM = { rename: 'farmaco', eml: 'farmaco', atc: 'farmaco', excipiente: 'excipiente', reagente: 'reagente', toxicologia: 'toxicologia' };
/** Tetos por família de cauda longa (ordenadas por relevância: nº de artigos na Wikipédia). */
export const TETO = { reagente: 800, toxicologia: 700 };

export const RE_INCHIKEY = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/;

/** Radicais dos agentes de guerra com variantes nomeadas por prefixo (clorossarin, ciclossarin, tiofosgênio...). */
const RADICAL_AGENTE = /^(chloro|cyclo|thio|cloro|ciclo|tio)?(sarin|soman|tabun|phosgene|fosgenio|lewisite|lewisita|novichok)$/;
const SIGLA_AGENTE = /^(vx|vr|bz|a 23\d|a 234)$/;

/**
 * Bloqueio CBRN no pipeline: a mesma lista do servidor (worker/src/ai/safetyBlocklist.js), por identificador e por
 * termo inteiro. A regra anti-burla do servidor (letras juntadas, "s a r i n") é para texto de usuário; em nome de
 * fonte ela derruba falsos positivos ("ricin" dentro de anfotericina, "sarin" dentro de fusarina), por isso aqui o
 * termo precisa casar palavra por palavra. Variantes por prefixo e siglas dos agentes nervosos também bloqueiam.
 */
export function bloqueado({ nomes = [], cid, inchikey }) {
  if (isBlockedIdentifier({ cid, inchiKey: inchikey })) return true;
  return nomes.some((n) => {
    const norm = normalizeForSafety(n);
    if (!norm) return false;
    const padded = ` ${norm} `;
    if (AGENT_TERMS.some((t) => padded.includes(` ${t} `))) return true;
    if (SIGLA_AGENTE.test(norm) || / nerve agent$/.test(` ${norm}`)) return true;
    return norm.split(' ').some((w) => RADICAL_AGENTE.test(w));
  });
}

/** Nome da EML sem forma ou associação: "amoxicillin + clavulanic acid" → ["amoxicillin", "clavulanic acid"]. */
export function partesEml(nome) {
  return String(nome)
    .split(/\s*\+\s*|\s+and\s+/i)
    .map((s) => s.replace(/\(.*?\)/g, '').trim())
    .filter((s) => s && !/vaccine|immunoglobulin|antivenom|antitoxin|serum|insulin|factor|interferon|test|tuberculin|solution/i.test(s));
}

async function cidPorNome(nome, cache) {
  const j = await buscar(`${PUG}/compound/name/${encodeURIComponent(nome)}/cids/JSON`, { cache });
  return j?.IdentifierList?.CID?.[0] || null;
}
async function cidPorInchikey(ik, cache) {
  const j = await buscar(`${PUG}/compound/inchikey/${ik}/cids/JSON`, { cache });
  return j?.IdentifierList?.CID?.[0] || null;
}
async function propriedades(cids, cache) {
  const out = new Map();
  for (let i = 0; i < cids.length; i += 100) {
    const lote = cids.slice(i, i + 100);
    const j = await buscar(`${PUG}/compound/cid/property/InChIKey,Title,MolecularFormula/JSON`, {
      cache, metodo: 'POST', corpo: `cid=${lote.join(',')}`, cabecalhos: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    for (const p of j?.PropertyTable?.Properties || []) out.set(p.CID, p);
  }
  return out;
}

/**
 * QID, rótulo PT e nº de artigos (sitelinks) no Wikidata por InChIKey. Sem SPARQL (o robots.txt o proíbe) não há
 * busca por propriedade: os candidatos vêm dos pares InChIKey/QID que as sementes já têm (`conhecidos`, ver
 * qidsConhecidos) e cada um é lido em Special:EntityData/<QID>.json e só vale se o item tiver essa InChIKey (P235).
 * Havendo mais de um item com a mesma InChIKey, fica o de mais sitelinks.
 */
async function wikidataPorInchikey(iks, conhecidos, cache) {
  const out = new Map();
  const pedidos = [];
  for (const ik of new Set(iks)) for (const qid of conhecidos.get(ik) || []) pedidos.push({ ik, qid });
  console.log(`Wikidata: ${pedidos.length} QIDs conhecidos para ${iks.length} InChIKeys (Special:EntityData, 1 req/s)`);
  let n = 0;
  await emParalelo(pedidos, 2, async ({ ik, qid }) => {
    if (++n % 500 === 0) console.log(`  wikidata ${n}/${pedidos.length}`);
    const e = await entidadeWikidata(qid, cache);
    if (!e || !e.inchikey.includes(ik)) return;
    const atual = out.get(ik);
    if (!atual || e.sitelinks > atual.sitelinks) out.set(ik, { qid: e.qid, nome_pt: e.pt, sitelinks: e.sitelinks });
  });
  return out;
}

/** InChIKey -> QIDs já conhecidos, das linhas (inchikey, qid) de quaisquer tabelas de sementes. */
export function qidsConhecidos(...tabelas) {
  const m = new Map();
  for (const t of tabelas) {
    for (const r of t || []) {
      if (!r.inchikey || !/^Q[1-9]\d*$/.test(r.qid || '')) continue;
      if (!m.has(r.inchikey)) m.set(r.inchikey, new Set());
      m.get(r.inchikey).add(r.qid);
    }
  }
  return m;
}

/** Nome de fonte sem marcação HTML ("<i>N</i>-acetil" → "N-acetil"). */
export const semMarcacao = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();

/** Junta todas as sementes numa lista de pedidos de resolução. */
export function montarPedidos(s) {
  const p = [];
  for (const r of s.rename) p.push({ origem: 'rename', nome: r.nome, cas: r.cas, dcb: r.dcb, nome_pt: r.nome, consulta: r.cas || r.nome });
  for (const r of s.eml) for (const parte of partesEml(r.nome_en)) p.push({ origem: 'eml', nome: parte, nome_en: parte, consulta: parte });
  for (const r of s.atc) {
    p.push({
      origem: 'atc', nome: r.nome_en, nome_en: r.nome_en, cas: r.cas, atc: r.atc, qid: r.qid,
      cid: r.cid ? Number(r.cid) : null, inchikey: r.inchikey, consulta: r.cas || r.nome_en,
    });
  }
  for (const r of s.iid) p.push({ origem: 'excipiente', nome: r.nome_en.toLowerCase(), nome_en: r.nome_en.toLowerCase(), cas: r.cas, unii: r.unii, consulta: r.cas || r.nome_en });
  for (const r of s.dcb.filter((d) => d.classe === 'EXA')) p.push({ origem: 'excipiente', nome: r.nome, nome_pt: r.nome, dcb: r.dcb, cas: r.cas, consulta: r.cas });
  for (const r of s.chebi) {
    const nome = semMarcacao(r.nome_en);
    p.push({ origem: r.familia, nome, nome_en: nome, chebi: r.chebi, papeis: r.papeis, inchikey: r.inchikey });
  }
  for (const r of s.hsdb) p.push({ origem: 'toxicologia', nome: semMarcacao(r.nome_en), nome_en: semMarcacao(r.nome_en), cid: Number(r.cid), hsdb: r.hsdb });
  return p;
}

const juntar = (a, b) => [...new Set([...(a ? a.split(';') : []), ...(b ? String(b).split(';') : [])].filter(Boolean))].join(';');

async function main() {
  const cache = dirCache(RAIZ);
  const ler = (a) => lerCsv(path.join(SEM, a));
  const s = {
    dcb: ler('dcb.csv'), rename: ler('rename.csv'), eml: ler('eml-oms.csv'), atc: ler('wikidata-atc.csv'),
    iid: ler('fda-iid.csv'), chebi: ler('chebi-papeis.csv'), hsdb: ler('hsdb-antidoto.csv'),
  };
  const dcbPorCas = new Map();
  for (const d of s.dcb) if (d.cas && !dcbPorCas.has(d.cas)) dcbPorCas.set(d.cas, d);
  const dcbPorNome = new Map(s.dcb.map((d) => [normalizar(d.nome), d]));

  const pedidos = montarPedidos(s);
  console.log(`pedidos: ${pedidos.length}`);
  const naoResolvidos = [];
  let n = 0;
  await emParalelo(pedidos, 4, async (p) => {
    if (++n % 500 === 0) console.log(`  ${n}/${pedidos.length}`);
    if (p.cid) return;
    if (p.inchikey && RE_INCHIKEY.test(p.inchikey)) p.cid = await cidPorInchikey(p.inchikey, cache);
    if (!p.cid && p.consulta) p.cid = await cidPorNome(p.consulta, cache);
    if (!p.cid && p.cas && p.consulta === p.cas && p.nome) p.cid = await cidPorNome(p.nome_en || p.nome, cache);
    if (!p.cid && p.unii) p.cid = await cidPorNome(p.unii, cache);
    if (!p.cid) naoResolvidos.push({ origem: p.origem, nome: p.nome, cas: p.cas || '', motivo: 'sem CID no PubChem' });
  });
  naoResolvidos.sort((a, b) => a.origem.localeCompare(b.origem) || a.nome.localeCompare(b.nome));

  const props = await propriedades([...new Set(pedidos.map((p) => p.cid).filter(Boolean))].sort((a, b) => a - b), cache);
  const porIk = new Map();
  const bloqueados = [];
  for (const p of pedidos) {
    if (!p.cid) continue;
    const pr = props.get(p.cid);
    if (!pr?.InChIKey) { naoResolvidos.push({ origem: p.origem, nome: p.nome, cas: p.cas || '', motivo: 'CID sem InChIKey' }); continue; }
    const ik = pr.InChIKey;
    if (bloqueado({ nomes: [p.nome, p.nome_en, pr.Title], cid: p.cid, inchikey: ik })) {
      bloqueados.push({ origem: p.origem, nome: p.nome, cid: p.cid, inchikey: ik });
      continue;
    }
    let e = porIk.get(ik);
    if (!e) {
      e = { inchikey: ik, cid: p.cid, titulo: pr.Title || '', formula: pr.MolecularFormula || '', origens: '', prioridade: 99 };
      porIk.set(ik, e);
    }
    e.origens = juntar(e.origens, p.origem);
    e.prioridade = Math.min(e.prioridade, PRIORIDADE[p.origem]);
    for (const k of ['nome_en', 'cas', 'unii', 'chebi', 'qid', 'hsdb']) if (!e[k] && p[k]) e[k] = p[k];
    if (p.dcb && !e.dcb) { e.dcb = p.dcb; e.nome_pt = p.nome_pt; e.nome_pt_fonte = 'DCB'; }
    e.atc = juntar(e.atc, p.atc);
    e.papeis = juntar(e.papeis, p.papeis);
  }

  // Nome PT: DCB pelo CAS ou pelo rótulo; depois o rótulo PT do Wikidata (CC0), que vai para a revisão.
  const entradas = [...porIk.values()];
  // QIDs conhecidos: sementes do ATC e a última consolidação (consolidado.csv, se existir) — ver wikidataPorInchikey.
  const anterior = fs.existsSync(path.join(SEM, 'consolidado.csv')) ? ler('consolidado.csv') : [];
  const wd = await wikidataPorInchikey(entradas.map((e) => e.inchikey), qidsConhecidos(s.atc, anterior), cache);
  for (const e of entradas) {
    const w = wd.get(e.inchikey);
    if (w) { e.qid = e.qid || w.qid; e.sitelinks = w.sitelinks; }
    e.sitelinks = e.sitelinks || 0;
    if (!e.dcb) {
      const d = (e.cas && dcbPorCas.get(e.cas)) || (w?.nome_pt && dcbPorNome.get(normalizar(w.nome_pt)));
      if (d) { e.dcb = d.dcb; e.nome_pt = d.nome; e.nome_pt_fonte = 'DCB'; }
      else if (w?.nome_pt) { e.nome_pt = w.nome_pt; e.nome_pt_fonte = 'wikidata'; }
    }
    e.nome_en = e.nome_en || e.titulo;
    const fam = Object.entries(PRIORIDADE).find(([, v]) => v === e.prioridade)[0];
    e.familia = FAMILIA_DA_ORIGEM[fam];
    e.familias = [...new Set(e.origens.split(';').map((o) => FAMILIA_DA_ORIGEM[o]))].join(';');
  }

  // Tetos das famílias de cauda longa: ficam as mais citadas (sitelinks); o resto vai para o relatório.
  const cortados = [];
  for (const [fam, teto] of Object.entries(TETO)) {
    const daFam = entradas.filter((e) => e.familia === fam).sort((a, b) => b.sitelinks - a.sitelinks || a.cid - b.cid);
    for (const e of daFam.slice(teto)) { e.cortado = true; cortados.push(e); }
  }
  const finais = entradas
    .filter((e) => !e.cortado)
    .sort((a, b) => a.prioridade - b.prioridade || b.sitelinks - a.sitelinks || a.cid - b.cid);

  const COLS = ['inchikey', 'cid', 'familia', 'familias', 'prioridade', 'origens', 'nome_pt', 'nome_pt_fonte', 'dcb', 'nome_en',
    'titulo', 'formula', 'cas', 'atc', 'unii', 'chebi', 'qid', 'hsdb', 'papeis', 'sitelinks'];
  gravarCsv(path.join(SEM, 'consolidado.csv'), COLS, finais);
  gravarCsv(path.join(SEM, 'nao-resolvidos.csv'), ['origem', 'nome', 'cas', 'motivo'], naoResolvidos);
  gravarCsv(path.join(SEM, 'bloqueados.csv'), ['origem', 'nome', 'cid', 'inchikey'], bloqueados);
  fs.writeFileSync(path.join(AQUI, 'RELATORIO_E1.md'), relatorio({ pedidos, finais, naoResolvidos, bloqueados, cortados, s }));
  console.log(`consolidado: ${finais.length}; não resolvidos: ${naoResolvidos.length}; bloqueados: ${bloqueados.length}; cortados: ${cortados.length}`);
}

export function relatorio({ pedidos, finais, naoResolvidos, bloqueados, cortados, s }) {
  const conta = (f) => finais.filter(f).length;
  const fams = ['farmaco', 'excipiente', 'reagente', 'toxicologia'];
  const porOrigem = {};
  for (const p of pedidos) porOrigem[p.origem] = (porOrigem[p.origem] || 0) + 1;
  const nr = {};
  for (const r of naoResolvidos) nr[r.origem] = (nr[r.origem] || 0) + 1;
  const linhas = [
    '# Catálogo do Laboratório: relatório da etapa E1 (sementes)', '',
    'Gerado por `tools/lab/catalogo/resolver.mjs`. Não edite à mão: rode `sementes.mjs` e depois `resolver.mjs`.', '',
    `**${finais.length} substâncias únicas por InChIKey** (meta da E1: ≥ 5.000).`, '',
    '## Sementes por fonte', '', '| Fonte | Linhas no CSV | Pedidos de resolução | Não resolvidos |', '|---|---|---|---|',
    `| RENAME 2024 (Apêndice A, nomes DCB) | ${s.rename.length} | ${porOrigem.rename || 0} | ${nr.rename || 0} |`,
    `| EML da OMS (só nomes; sem vacinas e biológicos) | ${s.eml.length} | ${porOrigem.eml || 0} | ${nr.eml || 0} |`,
    `| Wikidata, itens com ATC (CC0) | ${s.atc.length} | ${porOrigem.atc || 0} | ${nr.atc || 0} |`,
    `| FDA IID (por UNII) + DCB excipientes (EXA) | ${s.iid.length} + ${s.dcb.filter((d) => d.classe === 'EXA').length} | ${porOrigem.excipiente || 0} | ${nr.excipiente || 0} |`,
    `| ChEBI, papéis de reagente e de toxicologia (CC BY 4.0) | ${s.chebi.length} | ${(porOrigem.reagente || 0) + (porOrigem.toxicologia || 0) - s.hsdb.length} | ${(nr.reagente || 0)} |`,
    `| PubChem/HSDB com antídoto e tratamento | ${s.hsdb.length} | ${s.hsdb.length} | ${nr.toxicologia || 0} |`,
    `| DCB consolidada (Anvisa), dicionário de nomes PT | ${s.dcb.length} | — | — |`,
    '', '## Substâncias por família (principal)', '', '| Família | Total | Com nome DCB | Com nome PT do Wikidata (revisão) | Sem nome PT (IA traduz na E3) |', '|---|---|---|---|---|',
    ...fams.map((f) => `| ${f} | ${conta((e) => e.familia === f)} | ${conta((e) => e.familia === f && e.nome_pt_fonte === 'DCB')} | ${conta((e) => e.familia === f && e.nome_pt_fonte === 'wikidata')} | ${conta((e) => e.familia === f && !e.nome_pt)} |`),
    '', `- Na RENAME: ${conta((e) => e.origens.includes('rename'))}; na EML: ${conta((e) => e.origens.includes('eml'))}; com ATC: ${conta((e) => e.atc)}.`,
    `- Em mais de uma família: ${conta((e) => e.familias.includes(';'))} (a família principal segue a prioridade RENAME → EML → ATC → excipiente → reagente → toxicologia).`,
    `- Retiradas pela lista de bloqueio CBRN: ${bloqueados.length} (\`bloqueados.csv\`).`,
    `- Fora do teto das famílias de cauda longa (reagente ${TETO.reagente}, toxicologia ${TETO.toxicologia}; ficam as mais citadas na Wikipédia): ${cortados.length}.`,
    `- Não resolvidos: ${naoResolvidos.length} (\`nao-resolvidos.csv\`). A maioria é biológico, mistura ou forma farmacêutica sem estrutura única no PubChem.`,
    '', '## Licenças', '',
    '- PubChem, HSDB e FDA IID: domínio público. Wikidata: CC0. ChEBI: CC BY 4.0 (atribuição na página de créditos).',
    '- DCB e RENAME: atos e documentos públicos; guardamos só o nome, o nº DCB e o código ATC.',
    '- EML da OMS (CC BY-NC-SA): **só os nomes**, como semente; nenhum texto da OMS é copiado.', '',
  ];
  return linhas.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
