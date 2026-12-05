/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Enriquece as estruturas anatômicas com dados do Wikidata (CC0).
 *
 * Uso: node wikidata.mjs --in structures.json --out wikidata.json
 *        [--content-dir dir] [--qids arquivo.json] [--offline-fixture arquivo.json]
 *
 * Respeita o robots.txt: o de query.wikidata.org proíbe /sparql e /bigdata, e o de www.wikidata.org proíbe
 * /wiki/Special:EntityData/ mas permite /wiki/Special:EntityData/*. (com extensão). Por isso a coleta lê só
 * https://www.wikidata.org/wiki/Special:EntityData/<QID>.json, um QID por requisição, com intervalo entre elas.
 *
 * Sem SPARQL não há como descobrir o QID por propriedade (FMA/UBERON -> QID) nem por rótulo. Os QIDs vêm do que
 * o projeto já tem:
 *   1. ids.wikidata das fichas em --content-dir (padrão: frontend/modulos/anatomia-3d/data/atlas/content),
 *      pelo próprio sid, pelo sid-aliases.json (sid legado -> sid real) e pelo par de lado (…-l / …-r);
 *   2. referência cruzada FMA: ficha com ids.fma + ids.wikidata dá o QID ao sid fma:<n>;
 *   3. --qids: JSON { "<sid>": "Q…" } curado à mão ou derivado das xrefs de UBERON/CL (tem prioridade).
 * Estrutura sem QID conhecido fica fora do wikidata.json.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { normUberon } from './uberon.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configurações
export const ENTITY_DATA = 'https://www.wikidata.org/wiki/Special:EntityData/';
const USER_AGENT = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const INTERVALO_MS = 1000;
const MAX_RETRIES = 4;
const CONTENT_DIR_PADRAO = path.resolve(__dirname, '..', '..', 'frontend', 'modulos', 'anatomia-3d', 'data', 'atlas', 'content');

// ============================================================================
// Normalização de nomes (usada também por asctb.mjs)
// ============================================================================

/**
 * Normaliza um nome de estrutura para comparação: remove prefixos técnicos
 * ("VH_M_"/"VH_F_", usados por alguns datasets de anatomia 3D), sufixos de
 * lado ("left"/"right" como palavra, ou ".l"/".r"/"-l"/"-r" como sufixo),
 * troca underscores por espaço e converte para minúsculas sem acentos.
 * @param {string} name
 * @returns {string}
 */
export function normalizeName(name) {
  if (!name) return '';
  let s = String(name).trim();
  s = s.replace(/^VH_[MF]_/i, '');
  s = s.replace(/_/g, ' ');
  s = s.replace(/\b(left|right)\b/gi, ' ');
  s = s.replace(/[.\-_]\s*(l|r)$/i, '');
  s = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

// ============================================================================
// Descoberta de QIDs (sem rede)
// ============================================================================

const QID_RE = /^Q[1-9][0-9]*$/;

/** Sid sem o sufixo de lado ("za:rim-l" -> "za:rim"; "fma:7205-l" -> "fma:7205"). */
export function sidBase(sid) {
  return String(sid || '').replace(/-[lr]$/i, '');
}

/** URL permitida pelo robots.txt para um QID (com extensão .json). */
export function entityUrl(qid) {
  if (!QID_RE.test(qid)) throw new Error(`QID inválido: ${qid}`);
  return `${ENTITY_DATA}${qid}.json`;
}

/**
 * Lê as fichas (*.json de contentDir, cada uma { sid: { ids: { wikidata, fma } } }) e o sid-aliases.json
 * irmão de contentDir, se existir.
 * @returns {{ records: Object, aliases: Object }}
 */
export function loadKnownIds(contentDir) {
  const records = {};
  if (contentDir && fs.existsSync(contentDir)) {
    for (const f of fs.readdirSync(contentDir).filter(n => n.endsWith('.json')).sort()) {
      Object.assign(records, JSON.parse(fs.readFileSync(path.join(contentDir, f), 'utf-8')));
    }
  }
  const aliasFile = contentDir ? path.join(contentDir, '..', 'sid-aliases.json') : null;
  const aliases = aliasFile && fs.existsSync(aliasFile) ? JSON.parse(fs.readFileSync(aliasFile, 'utf-8')) : {};
  return { records, aliases };
}

/**
 * Monta o mapa sid -> QID para as estruturas, sem rede.
 * Ordem de prioridade: --qids > ficha do próprio sid > ficha via sid-aliases > par de lado > xref FMA.
 * @param {Array} structures - [{ sid }]
 * @param {{ records?: Object, aliases?: Object, extra?: Object }} known
 * @returns {Map<string,string>}
 */
export function resolveQids(structures, { records = {}, aliases = {}, extra = {} } = {}) {
  const porSid = new Map();
  const porBase = new Map();
  const porFma = new Map();

  const registrar = (sid, qid) => {
    if (!QID_RE.test(qid || '')) return;
    if (!porSid.has(sid)) porSid.set(sid, qid);
    const b = sidBase(sid);
    if (!porBase.has(b)) porBase.set(b, qid);
  };

  for (const [sid, rec] of Object.entries(records)) {
    const qid = rec?.ids?.wikidata;
    if (!QID_RE.test(qid || '')) continue;
    registrar(sid, qid);
    if (typeof aliases[sid] === 'string') registrar(aliases[sid], qid);
    const fma = rec?.ids?.fma ? String(rec.ids.fma).replace(/^fma:/i, '') : '';
    if (fma && !porFma.has(fma)) porFma.set(fma, qid);
  }

  const out = new Map();
  for (const s of structures) {
    const sid = s.sid;
    if (!sid) continue;
    const fma = sid.startsWith('fma:') ? sidBase(sid).slice(4) : '';
    const qid = [extra[sid], porSid.get(sid), porBase.get(sidBase(sid)), fma && porFma.get(fma)]
      .find(q => QID_RE.test(q || ''));
    if (qid) out.set(sid, qid);
  }
  return out;
}

// ============================================================================
// Leitura do JSON do Special:EntityData
// ============================================================================

/** Valores (string) de uma propriedade: rank "preferred" se houver, senão "normal"; nunca "deprecated". */
function claimValues(entity, prop) {
  const claims = (entity?.claims?.[prop] || []).filter(c => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');
  const preferidas = claims.filter(c => c.rank === 'preferred');
  return (preferidas.length ? preferidas : claims)
    .map(c => c.mainsnak.datavalue?.value)
    .filter(v => typeof v === 'string' && v);
}

/**
 * Converte uma entidade do Special:EntityData na entrada de wikidata.json (mesmo formato que wikipedia-pt.mjs,
 * asctb.mjs e build-content.mjs já leem).
 * @param {Object} entity - entities[QID] do JSON
 * @param {string} retrieved - data AAAA-MM-DD
 */
export function entityToEntry(entity, retrieved = new Date().toISOString().split('T')[0]) {
  if (!entity || !QID_RE.test(entity.id || '')) return null;
  const label = entity.labels?.['pt-br']?.value || entity.labels?.pt?.value;
  const aliases = [...new Set([...(entity.aliases?.pt || []), ...(entity.aliases?.['pt-br'] || [])].map(a => a.value).filter(Boolean))];
  return {
    qid: entity.id,
    fma: claimValues(entity, 'P1402')[0],
    // P1554 vem como o número puro ("0000948"); normUberon devolve o canônico "UBERON:0000948".
    uberon: normUberon(claimValues(entity, 'P1554')[0]) || undefined,
    ta2: claimValues(entity, 'P1323')[0],
    mesh: claimValues(entity, 'P486')[0],
    icd10: claimValues(entity, 'P494'),
    label_pt: label,
    aliases_pt: aliases.filter(a => a !== label),
    ptwiki: entity.sitelinks?.ptwiki?.title,
    retrieved
  };
}

/**
 * Acha a entidade de um QID no JSON do EntityData. Item redirecionado vem com outra chave (o QID de destino):
 * nesse caso usa a única entidade presente.
 */
export function pickEntity(json, qid) {
  const ents = json?.entities || {};
  if (ents[qid]) return ents[qid];
  const vals = Object.values(ents);
  return vals.length === 1 ? vals[0] : null;
}

// ============================================================================
// Rede
// ============================================================================

const esperar = ms => new Promise(r => setTimeout(r, ms));

/** GET com nova tentativa (backoff exponencial) em 429/5xx/erro de rede. 404 (item apagado) devolve null. */
async function fetchEntity(qid, attempt = 0) {
  try {
    const response = await fetch(entityUrl(qid), { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
    if (response.status === 404) return null;
    if (response.status === 429 || response.status >= 500) throw Object.assign(new Error(`HTTP ${response.status}`), { retry: true });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (err) {
    if (attempt < MAX_RETRIES - 1 && (err.retry || err.name === 'TypeError')) {
      const delay = Math.pow(2, attempt + 1) * 1000;
      console.error(`${qid}: ${err.message}, nova tentativa em ${delay}ms...`);
      await esperar(delay);
      return fetchEntity(qid, attempt + 1);
    }
    throw err;
  }
}

/**
 * Carrega e processa arquivo de estruturas
 */
function loadStructures(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const structures = JSON.parse(content);
  // O structures.json real (gerado pelo WP10) usa englishName/latinName, não
  // english/latin (que é o que os testes/fixtures deste script usam) —
  // normaliza aqui para que o resto do script funcione com os dois formatos.
  return structures.map(s => ({
    ...s,
    english: s.english ?? s.englishName,
    latin: s.latin ?? s.latinName ?? undefined
  }));
}

/**
 * Salva resultado em arquivo
 */
function saveOutput(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  console.log(`Resultado salvo em ${filePath}`);
}

/**
 * Função principal
 */
async function main() {
  const args = process.argv.slice(2);
  const opt = { contentDir: CONTENT_DIR_PADRAO };
  for (let i = 0; i < args.length; i++) {
    const v = args[i + 1];
    if (args[i] === '--in' && v) { opt.in = v; i++; }
    else if (args[i] === '--out' && v) { opt.out = v; i++; }
    else if (args[i] === '--content-dir' && v) { opt.contentDir = v; i++; }
    else if (args[i] === '--qids' && v) { opt.qids = v; i++; }
    else if (args[i] === '--offline-fixture' && v) { opt.fixture = v; i++; }
  }

  if (!opt.in || !opt.out) {
    console.error('Uso: node wikidata.mjs --in structures.json --out wikidata.json [--content-dir dir] [--qids arquivo.json] [--offline-fixture arquivo.json]');
    process.exit(1);
  }

  console.log(`Carregando estruturas de ${opt.in}...`);
  const structures = loadStructures(opt.in);
  console.log(`Carregadas ${structures.length} estruturas`);

  const known = loadKnownIds(opt.contentDir);
  known.extra = opt.qids ? JSON.parse(fs.readFileSync(opt.qids, 'utf-8')) : {};
  const sidToQid = resolveQids(structures, known);
  const qids = [...new Set(sidToQid.values())].sort();
  console.log(`QIDs conhecidos: ${sidToQid.size} sids, ${qids.length} QIDs distintos (fichas em ${opt.contentDir}${opt.qids ? ` + ${opt.qids}` : ''})`);

  const fixture = opt.fixture ? JSON.parse(fs.readFileSync(opt.fixture, 'utf-8')) : null;
  if (fixture) console.log('Usando fixture offline');

  const porQid = new Map();
  for (let i = 0; i < qids.length; i++) {
    const qid = qids[i];
    let json;
    if (fixture) {
      const ent = pickEntity(fixture, qid);
      json = ent ? { entities: { [qid]: ent } } : null;
    } else {
      if (i > 0) await esperar(INTERVALO_MS);
      json = await fetchEntity(qid);
    }
    const entry = entityToEntry(pickEntity(json, qid));
    if (entry) porQid.set(qid, entry);
    else console.error(`${qid}: sem entidade (apagado ou ausente)`);
  }

  const result = {};
  for (const [sid, qid] of sidToQid) {
    const entry = porQid.get(qid);
    if (entry) result[sid] = { ...entry, icd10: [...entry.icd10], aliases_pt: [...entry.aliases_pt] };
  }

  saveOutput(opt.out, result);
  console.log(`Sids com qid: ${Object.keys(result).length} de ${structures.length}`);
}

// Executa se chamado como script
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(err => {
    console.error('Erro:', err.message);
    process.exit(1);
  });
}
