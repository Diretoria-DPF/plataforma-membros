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
 *  - polimeros-misturas.csv  polímeros e misturas (regra de nome em lib/identidade.mjs): uma linha por ingrediente da
 *                      FDA IID (UNII), item do Wikidata ou nome; sem CID, porque não têm estrutura única;
 *  - nao-resolvidos.csv  sementes sem CID no PubChem ou com identidade não confirmada, com o motivo;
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
import { buscar, sparql, dirCache, emParalelo } from './lib/rede.mjs';
import { normalizar, casValido, RE_UNII } from './sementes.mjs';
import { tipoMacro, identidadeConfirmada, idMacro } from './lib/identidade.mjs';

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

/** QID, rótulo PT e nº de artigos (sitelinks) no Wikidata por InChIKey, em lotes de 200. */
export async function wikidataPorInchikey(iks, cache) {
  const out = new Map();
  for (let i = 0; i < iks.length; i += 200) {
    const vals = iks.slice(i, i + 200).map((k) => `"${k}"`).join(' ');
    const rows = await sparql(`SELECT ?ik ?i ?pt ?sl ?cas WHERE { VALUES ?ik { ${vals} } ?i wdt:P235 ?ik .
      OPTIONAL { ?i wikibase:sitelinks ?sl } OPTIONAL { ?i rdfs:label ?pt FILTER(LANG(?pt)="pt") } OPTIONAL { ?i wdt:P231 ?cas } }`, cache);
    for (const r of rows) {
      const atual = out.get(r.ik);
      const sl = Number(r.sl || 0);
      const qid = r.i.split('/').pop();
      if (!atual || sl > atual.sitelinks) out.set(r.ik, { qid, nome_pt: r.pt || '', sitelinks: sl, cas: [] });
      const e = out.get(r.ik);
      if (e.qid === qid && casValido(r.cas) && !e.cas.includes(r.cas)) e.cas.push(r.cas);
    }
  }
  return out;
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
      origem: 'atc', nome: r.nome_en, nome_en: r.nome_en, nome_pt_wd: r.nome_pt, cas: r.cas, atc: r.atc, qid: r.qid,
      cid: r.cid ? Number(r.cid) : null, inchikey: r.inchikey, consulta: r.cas || r.nome_en,
    });
  }
  for (const r of s.iid.filter((x) => RE_UNII.test(x.unii))) p.push({ origem: 'excipiente', nome: r.nome_en.toLowerCase(), nome_en: r.nome_en.toLowerCase(), cas: r.cas, unii: r.unii, consulta: r.cas || r.nome_en });
  for (const r of s.dcb.filter((d) => d.classe === 'EXA')) p.push({ origem: 'excipiente', nome: r.nome, nome_pt: r.nome, dcb: r.dcb, cas: r.cas, consulta: r.cas });
  for (const r of s.chebi) {
    const nome = semMarcacao(r.nome_en);
    p.push({ origem: r.familia, nome, nome_en: nome, chebi: r.chebi, papeis: r.papeis, inchikey: r.inchikey });
  }
  for (const r of s.hsdb) p.push({ origem: 'toxicologia', nome: semMarcacao(r.nome_en), nome_en: semMarcacao(r.nome_en), cid: Number(r.cid), hsdb: r.hsdb });
  return p;
}

/**
 * Resolve o CID de uma semente e grava em `p.via` como ele foi achado (ver VIAS em lib/identidade.mjs).
 * `busca` = { porNome(texto), porInchikey(ik) } (o PubChem no pipeline; dublês nos testes).
 */
export async function resolverPedido(p, busca) {
  if (p.cid) { p.via = 'fonte'; return p; }
  if (p.inchikey && RE_INCHIKEY.test(p.inchikey)) {
    p.cid = await busca.porInchikey(p.inchikey);
    if (p.cid) { p.via = 'inchikey'; return p; }
  }
  if (p.consulta) {
    p.cid = await busca.porNome(p.consulta);
    if (p.cid) { p.via = p.cas && p.consulta === p.cas ? 'cas' : 'nome'; return p; }
  }
  if (p.cas && p.consulta === p.cas && p.nome) {
    p.cid = await busca.porNome(p.nome_en || p.nome);
    if (p.cid) { p.via = 'nome_apos_cas'; return p; }
  }
  if (p.unii) {
    p.cid = await busca.porNome(p.unii);
    if (p.cid) { p.via = 'unii'; return p; }
  }
  return p;
}

/**
 * Agrupa as sementes de polímero e mistura numa ficha por ingrediente: mesmo UNII (FDA IID), mesmo item do Wikidata ou
 * mesmo nome em inglês. O CAS não agrupa: as fontes usam o mesmo CAS para materiais diferentes (povidona e crospovidona
 * na FDA IID, 9003-39-8).
 * Nome PT: nº DCB da própria semente; senão a DCB pelo CAS, só quando o CAS tem um único nome na DCB; senão o rótulo PT
 * do Wikidata (para a revisão).
 */
export function agruparMacros(pedidos, { dcb = [] } = {}) {
  const porCas = new Map();
  for (const d of dcb) if (d.cas) porCas.set(d.cas, porCas.has(d.cas) ? null : d);
  const grupos = [];
  const chaveGrupo = new Map();
  const soDcb = (p) => p.origem === 'excipiente' && !p.unii;
  for (const p of pedidos) {
    if (soDcb(p)) continue;
    const nome = p.nome_en || p.nome;
    const chaves = [p.unii && `u:${p.unii}`, p.qid && `q:${p.qid}`, nome && `n:${normalizar(nome)}`].filter(Boolean);
    let g = chaves.map((k) => chaveGrupo.get(k)).find(Boolean);
    if (!g) { g = { pedidos: [] }; grupos.push(g); }
    g.pedidos.push(p);
    for (const k of chaves) if (!chaveGrupo.has(k)) chaveGrupo.set(k, g);
  }
  // Semente só da DCB (classe EXA: nome PT e CAS): entra no único grupo com o mesmo CAS (e dá a ele o nome PT); sem grupo
  // com esse CAS, vira ficha própria; com mais de um (povidona e crospovidona), fica de fora para não escolher ao acaso.
  for (const p of pedidos.filter(soDcb)) {
    const gs = grupos.filter((g) => p.cas && g.pedidos.some((x) => x.cas === p.cas && !soDcb(x)));
    if (gs.length === 1) gs[0].pedidos.push(p);
    else if (!gs.length && !grupos.some((g) => g.pedidos.some((x) => x.dcb && x.dcb === p.dcb))) grupos.push({ pedidos: [p] });
  }
  return grupos.map(({ pedidos: ps }) => {
    ps.sort((a, b) => PRIORIDADE[a.origem] - PRIORIDADE[b.origem]);
    const primeiro = (k) => ps.find((p) => p[k])?.[k] || '';
    const e = {
      tipo: ps.some((p) => p.tipo === 'polimero') ? 'polimero' : 'mistura',
      prioridade: PRIORIDADE[ps[0].origem],
      origens: [...new Set(ps.map((p) => p.origem))].join(';'),
      nome_en: primeiro('nome_en') || primeiro('titulo_pubchem'), cas: primeiro('cas'), unii: primeiro('unii'), qid: primeiro('qid'),
      atc: [...new Set(ps.flatMap((p) => (p.atc ? p.atc.split(';') : [])))].join(';'),
    };
    e.id = idMacro({ unii: e.unii, qid: e.qid, nome: primeiro('nome_en') || primeiro('nome') });
    const comDcb = ps.find((p) => p.dcb);
    const d = comDcb ? { dcb: comDcb.dcb, nome: comDcb.nome_pt } : e.cas && porCas.get(e.cas);
    if (d) Object.assign(e, { dcb: d.dcb, nome_pt: d.nome, nome_pt_fonte: 'DCB' });
    else if (primeiro('nome_pt_wd')) Object.assign(e, { nome_pt: primeiro('nome_pt_wd'), nome_pt_fonte: 'wikidata' });
    const fam = Object.entries(PRIORIDADE).find(([, v]) => v === e.prioridade)[0];
    e.familia = FAMILIA_DA_ORIGEM[fam];
    e.familias = [...new Set(ps.map((p) => FAMILIA_DA_ORIGEM[p.origem]))].join(';');
    return e;
  }).sort((a, b) => a.prioridade - b.prioridade || a.nome_en.localeCompare(b.nome_en));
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

  const todos = montarPedidos(s);
  console.log(`pedidos: ${todos.length}`);
  // Polímeros e misturas (pelo nome da própria fonte) não passam pelo PubChem: não têm estrutura única.
  for (const p of todos) p.tipo = tipoMacro([p.nome, p.nome_en, p.nome_pt, p.nome_pt_wd]);
  const bloqueados = [];
  const macrosPedidos = todos.filter((p) => p.tipo).filter((p) => {
    if (!bloqueado({ nomes: [p.nome, p.nome_en] })) return true;
    bloqueados.push({ origem: p.origem, nome: p.nome, cid: '', inchikey: '' });
    return false;
  });
  const pedidos = todos.filter((p) => !p.tipo);
  const naoResolvidos = [];
  const busca = { porNome: (t) => cidPorNome(t, cache), porInchikey: (ik) => cidPorInchikey(ik, cache) };
  let n = 0;
  await emParalelo(pedidos, 4, async (p) => {
    if (++n % 500 === 0) console.log(`  ${n}/${pedidos.length}`);
    await resolverPedido(p, busca);
    if (!p.cid) naoResolvidos.push({ origem: p.origem, nome: p.nome, cas: p.cas || '', motivo: 'sem CID no PubChem' });
    else if (!identidadeConfirmada(p)) {
      naoResolvidos.push({
        origem: p.origem, nome: p.nome, cas: p.cas,
        motivo: `identidade não confirmada: o CAS não identifica composto no PubChem e o CID ${p.cid} veio por ${p.via === 'unii' ? 'UNII' : 'nome'}`,
      });
      p.cid = null;
    }
  });
  naoResolvidos.sort((a, b) => a.origem.localeCompare(b.origem) || a.nome.localeCompare(b.nome) || a.motivo.localeCompare(b.motivo));

  const props = await propriedades([...new Set(pedidos.map((p) => p.cid).filter(Boolean))].sort((a, b) => a - b), cache);
  const porIk = new Map();
  for (const p of pedidos) {
    if (!p.cid) continue;
    const pr = props.get(p.cid);
    if (!pr?.InChIKey) { naoResolvidos.push({ origem: p.origem, nome: p.nome, cas: p.cas || '', motivo: 'CID sem InChIKey' }); continue; }
    const ik = pr.InChIKey;
    // Semente só com nome PT (DCB, RENAME) cujo composto no PubChem tem título de polímero ou mistura ("Starch, ...").
    const tTitulo = !p.nome_en && tipoMacro([pr.Title]);
    if (tTitulo) { Object.assign(p, { tipo: tTitulo, titulo_pubchem: pr.Title }); macrosPedidos.push(p); continue; }
    if (bloqueado({ nomes: [p.nome, p.nome_en, pr.Title], cid: p.cid, inchikey: ik })) {
      bloqueados.push({ origem: p.origem, nome: p.nome, cid: p.cid, inchikey: ik });
      continue;
    }
    if (!porIk.has(ik)) porIk.set(ik, novaEntrada(ik, p.cid, pr));
    juntarNaEntrada(porIk.get(ik), p);
  }

  const entradas = [...porIk.values()];
  completarEntradas(entradas, await wikidataPorInchikey(entradas.map((e) => e.inchikey), cache), { dcbPorCas, dcbPorNome });
  const { finais, cortados } = aplicarTetos(entradas);

  gravarCsv(path.join(SEM, 'consolidado.csv'), COLS, finais);
  const macros = agruparMacros(macrosPedidos, { dcb: s.dcb });
  gravarCsv(path.join(SEM, 'polimeros-misturas.csv'), COLS_MACRO, macros);
  gravarCsv(path.join(SEM, 'nao-resolvidos.csv'), ['origem', 'nome', 'cas', 'motivo'], naoResolvidos);
  gravarCsv(path.join(SEM, 'bloqueados.csv'), ['origem', 'nome', 'cid', 'inchikey'], bloqueados);
  fs.writeFileSync(path.join(AQUI, 'RELATORIO_E1.md'), relatorio({ pedidos: todos, finais, naoResolvidos, bloqueados, cortados, s, macros }));
  console.log(`consolidado: ${finais.length}; polímeros e misturas: ${macros.length}; não resolvidos: ${naoResolvidos.length}; bloqueados: ${bloqueados.length}; cortados: ${cortados.length}`);
}


export const COLS = ['inchikey', 'cid', 'familia', 'familias', 'prioridade', 'origens', 'nome_pt', 'nome_pt_fonte', 'dcb', 'nome_en',
  'titulo', 'formula', 'cas', 'atc', 'unii', 'chebi', 'qid', 'hsdb', 'papeis', 'sitelinks'];

export function novaEntrada(inchikey, cid, pr = {}) {
  return { inchikey, cid, titulo: pr.Title || '', formula: pr.MolecularFormula || '', origens: '', prioridade: 99 };
}

/** Junta uma semente resolvida na entrada do seu InChIKey: a primeira semente com cada campo vence; ATC e papéis somam. */
export function juntarNaEntrada(e, p) {
  e.origens = juntar(e.origens, p.origem);
  e.prioridade = Math.min(e.prioridade, PRIORIDADE[p.origem]);
  for (const k of ['nome_en', 'cas', 'unii', 'chebi', 'qid', 'hsdb']) if (!e[k] && p[k]) e[k] = p[k];
  if (p.dcb && !e.dcb) { e.dcb = p.dcb; e.nome_pt = p.nome_pt; e.nome_pt_fonte = 'DCB'; }
  e.atc = juntar(e.atc, p.atc);
  e.papeis = juntar(e.papeis, p.papeis);
  return e;
}

/**
 * Nome PT (DCB pelo CAS ou pelo rótulo; depois o rótulo PT do Wikidata, CC0, que vai para a revisão), CAS que faltar,
 * QID, sitelinks e família. `wd`: InChIKey → { qid, nome_pt, sitelinks, cas[] } (wikidataPorInchikey).
 */
export function completarEntradas(entradas, wd, { dcbPorCas, dcbPorNome }) {
  for (const e of entradas) {
    const w = wd.get(e.inchikey);
    if (w) { e.qid = e.qid || w.qid; e.sitelinks = w.sitelinks; }
    e.sitelinks = e.sitelinks || 0;
    if (!e.dcb) {
      // Nome de polímero ou mistura não vai para molécula (a DCB dá "estearato de macrogol 100" ao CAS do monoestearato de glicol).
      const d = [e.cas && dcbPorCas.get(e.cas), w?.nome_pt && dcbPorNome.get(normalizar(w.nome_pt))].find((x) => x && !tipoMacro(x.nome));
      if (d) { e.dcb = d.dcb; e.nome_pt = d.nome; e.nome_pt_fonte = 'DCB'; if (!e.cas && d.cas) e.cas = d.cas; }
      else if (w?.nome_pt && !tipoMacro(w.nome_pt)) { e.nome_pt = w.nome_pt; e.nome_pt_fonte = 'wikidata'; }
    }
    // CAS: o da fonte da semente; senão o da DCB (acima); senão o do Wikidata, só quando o item tem um único CAS.
    if (!e.cas && w?.cas?.length === 1) e.cas = w.cas[0];
    e.nome_en = e.nome_en || e.titulo;
    const fam = Object.entries(PRIORIDADE).find(([, v]) => v === e.prioridade)[0];
    e.familia = FAMILIA_DA_ORIGEM[fam];
    e.familias = [...new Set(e.origens.split(';').map((o) => FAMILIA_DA_ORIGEM[o]))].join(';');
  }
}


/** Tetos das famílias de cauda longa: ficam as mais citadas (sitelinks); o resto vai para o relatório. */
export function aplicarTetos(entradas) {
  const cortados = [];
  for (const [fam, teto] of Object.entries(TETO)) {
    const daFam = entradas.filter((e) => e.familia === fam).sort((a, b) => b.sitelinks - a.sitelinks || a.cid - b.cid);
    for (const e of daFam.slice(teto)) { e.cortado = true; cortados.push(e); }
  }
  const finais = entradas
    .filter((e) => !e.cortado)
    .sort((a, b) => a.prioridade - b.prioridade || b.sitelinks - a.sitelinks || a.cid - b.cid);
  return { finais, cortados };
}

export const COLS_MACRO = ['id', 'tipo', 'familia', 'familias', 'prioridade', 'origens', 'nome_pt', 'nome_pt_fonte', 'dcb', 'nome_en',
  'cas', 'unii', 'atc', 'qid'];

export function relatorio({ pedidos, finais, naoResolvidos, bloqueados, cortados, s, macros = [], nota = '' }) {
  const conta = (f) => finais.filter(f).length;
  const fams = ['farmaco', 'excipiente', 'reagente', 'toxicologia'];
  const porOrigem = {};
  for (const p of pedidos) porOrigem[p.origem] = (porOrigem[p.origem] || 0) + 1;
  const nr = {};
  for (const r of naoResolvidos) nr[r.origem] = (nr[r.origem] || 0) + 1;
  const linhas = [
    '# Catálogo do Laboratório: relatório da etapa E1 (sementes)', '',
    'Gerado por `tools/lab/catalogo/resolver.mjs`. Não edite à mão: rode `sementes.mjs` e depois `resolver.mjs`.', '',
    ...(nota ? [`> ${nota}`, ''] : []),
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
    `- Polímeros e misturas: ${macros.length} fichas sem estrutura (${macros.filter((m) => m.tipo === 'polimero').length} polímeros, ${macros.filter((m) => m.tipo === 'mistura').length} misturas; \`polimeros-misturas.csv\`, regra de nome em \`lib/identidade.mjs\`). Não recebem 3D de monômero nem propriedades de molécula pequena.`,
    `- Não resolvidos: ${naoResolvidos.length} (\`nao-resolvidos.csv\`). A maioria é biológico, mistura ou forma farmacêutica sem estrutura única no PubChem${nota ? '' : `; ${naoResolvidos.filter((r) => r.motivo.startsWith('identidade')).length} têm CAS que o PubChem não liga a composto nenhum e só achariam CID por nome ou UNII (identidade não confirmada)`}.`,
    '', '## Licenças', '',
    '- PubChem, HSDB e FDA IID: domínio público. Wikidata: CC0. ChEBI: CC BY 4.0 (atribuição na página de créditos).',
    '- DCB e RENAME: atos e documentos públicos; guardamos só o nome, o nº DCB e o código ATC.',
    '- EML da OMS (CC BY-NC-SA): **só os nomes**, como semente; nenhum texto da OMS é copiado.', '',
  ];
  return linhas.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
