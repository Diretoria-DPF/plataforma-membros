/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * rede.mjs — busca HTTP do pipeline do catálogo: limite de vazão por host, novas tentativas com espera
 * e cache em disco retomável (.cache/catalogo/, guardado pela Action com actions/cache).
 *
 * PubChem pede no máximo 5 req/s e 400 req/min; o limitador usa ~3 req/s. No 503 "ServerBusy" (limite dinâmico
 * do PubChem, cabeçalho X-Throttling-Control) espera de 30 s a 5 min e tenta de novo, até 8 vezes.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const AGENTE = 'LAIFT-catalogo-laboratorio/1.0 (+https://laift.com.br)';
// www.wikidata.org: um QID por requisição, 1 s entre elas (Special:EntityData; ver entidadeWikidata).
const INTERVALO_MS = { 'pubchem.ncbi.nlm.nih.gov': 340, 'www.wikidata.org': 1000, 'www.ebi.ac.uk': 200 };
const ultimo = new Map();
/** Intervalo extra por host, ajustado pelo cabeçalho X-Throttling-Control do PubChem. */
const extra = new Map();

/**
 * Lê "Request Count status: Yellow (62%), Request Time status: Green (10%), Service status: Green (5%)" e devolve
 * o pior estado: 'green' | 'yellow' | 'red' | 'black' (null sem cabeçalho). Doc: PubChem "Dynamic Request Throttling".
 */
export function estadoThrottling(cab) {
  if (!cab) return null;
  const ordem = ['green', 'yellow', 'red', 'black'];
  let pior = 0;
  for (const m of String(cab).matchAll(/status:\s*(Green|Yellow|Red|Black)/gi)) pior = Math.max(pior, ordem.indexOf(m[1].toLowerCase()));
  return ordem[pior];
}

/** Ajusta o ritmo do host pelo estado do PubChem: verde volta ao normal; amarelo dobra o intervalo; vermelho e preto pausam. */
export function ajustarRitmo(host, estado) {
  const base = INTERVALO_MS[host] ?? 100;
  if (estado === 'green') extra.set(host, Math.max(0, (extra.get(host) || 0) - base));
  else if (estado === 'yellow') extra.set(host, Math.min(4000, (extra.get(host) || 0) + base));
  else if (estado === 'red') { extra.set(host, 4000); ultimo.set(host, Date.now() + 30000); }
  else if (estado === 'black') { extra.set(host, 8000); ultimo.set(host, Date.now() + 120000); }
  return extra.get(host) || 0;
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function vez(host) {
  const intervalo = (INTERVALO_MS[host] ?? 100) + (extra.get(host) || 0);
  const agora = Date.now();
  const prox = Math.max(agora, (ultimo.get(host) || 0) + intervalo);
  ultimo.set(host, prox);
  if (prox > agora) await esperar(prox - agora);
}

export function dirCache(raiz) {
  const d = process.env.CATALOGO_CACHE || path.join(raiz, '.cache', 'catalogo');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/** Grava num temporário e renomeia: uma coleta interrompida nunca deixa arquivo pela metade no cache. */
function gravarAtomico(arq, dado) {
  const tmp = `${arq}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, dado);
  fs.renameSync(tmp, arq);
}

function chaveCache(url, corpo) {
  return crypto.createHash('sha256').update(url + '\n' + (corpo || '')).digest('hex').slice(0, 32);
}

/**
 * Busca com cache. `transformar(v)` reduz a resposta antes de ir para o cache. `tipo`: 'json' | 'texto' | 'buffer'. Respostas 404 também vão para o cache (como null),
 * para a retomada não repetir nome que o PubChem não conhece.
 */
export async function buscar(url, { tipo = 'json', cache, metodo = 'GET', corpo, cabecalhos = {}, tentativas = 8, transformar, chaveExtra = '' } = {}) {
  const arq = cache ? path.join(cache, chaveCache(url, (corpo || '') + chaveExtra) + (tipo === 'buffer' ? '.bin' : '.json')) : null;
  if (arq && fs.existsSync(arq)) {
    if (tipo === 'buffer') return fs.readFileSync(arq);
    try {
      return JSON.parse(fs.readFileSync(arq, 'utf8')).v;
    } catch {
      fs.rmSync(arq, { force: true }); // gravação interrompida: busca de novo
    }
  }
  const host = new URL(url).host;
  let erro;
  for (let t = 0; t < tentativas; t++) {
    await vez(host);
    try {
      const r = await fetch(url, {
        method: metodo,
        body: corpo,
        headers: { 'user-agent': AGENTE, ...cabecalhos },
        signal: AbortSignal.timeout(120000),
      });
      const estado = estadoThrottling(r.headers.get('x-throttling-control'));
      if (estado) ajustarRitmo(host, estado);
      if (r.status === 404 || (r.status === 400 && host === 'pubchem.ncbi.nlm.nih.gov')) {
        if (arq && tipo !== 'buffer') gravarAtomico(arq, JSON.stringify({ url, v: null }));
        return null;
      }
      if (r.status === 429 || r.status === 503 || r.status >= 500) {
        erro = new Error(`HTTP ${r.status} em ${url}`);
        const ocupado = r.status === 503 || r.status === 429;
        const ms = ocupado ? Math.min(300000, 30000 * 2 ** t) : 2000 * 2 ** t;
        if (ocupado) console.log(`  ${host} ocupado (${r.headers.get('x-throttling-control') || r.status}); esperando ${ms / 1000} s`);
        // Atrasa todo o host, não só esta chamada: as outras em paralelo também param.
        ultimo.set(host, Date.now() + ms);
        await esperar(ms);
        continue;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`);
      let v;
      if (tipo === 'buffer') v = Buffer.from(await r.arrayBuffer());
      else if (tipo === 'texto') v = await r.text();
      else v = await r.json();
      // `transformar`: o cache guarda só o que foi extraído (o JSON bruto do PUG View passa de 300 KB).
      if (transformar) v = transformar(v);
      if (arq) gravarAtomico(arq, tipo === 'buffer' ? v : JSON.stringify({ url, v }));
      return v;
    } catch (e) {
      erro = e;
      if (/HTTP 4\d\d/.test(e.message)) throw e;
      await esperar(1500 * 2 ** t);
    }
  }
  throw erro;
}

/*
 * Wikidata (CC0). O robots.txt de query.wikidata.org proíbe /sparql e /bigdata; o de www.wikidata.org proíbe
 * /wiki/Special:EntityData/ mas permite /wiki/Special:EntityData/*. (com extensão). Por isso só lemos
 * Special:EntityData/<QID>.json, um QID por requisição — não há descoberta por propriedade nem varredura: os QIDs
 * vêm das sementes que o projeto já tem (wikidata-atc.csv, consolidado.csv).
 */
export const WIKIDATA_ENTIDADE = 'https://www.wikidata.org/wiki/Special:EntityData/';
const AGENTE_WIKIDATA = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const RE_QID = /^Q[1-9]\d*$/;

/** Valores "truthy" (como wdt: no SPARQL): rank preferido se houver, senão normal; nunca depreciado. */
function valores(e, p) {
  const cs = (e?.claims?.[p] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');
  const pref = cs.filter((c) => c.rank === 'preferred');
  return (pref.length ? pref : cs).map((c) => c.mainsnak.datavalue.value).map((v) => (v && typeof v === 'object' ? v.id : v)).filter(Boolean);
}

/**
 * Resume o JSON do Special:EntityData no que o catálogo usa (o JSON de um fármaco passa de 200 KB; o cache guarda
 * só isto). Item redirecionado vem com a chave do destino: usa a única entidade presente.
 */
export function resumirEntidade(j, qid) {
  const ents = j?.entities || {};
  const e = ents[qid] || (Object.keys(ents).length === 1 ? Object.values(ents)[0] : null);
  if (!e || !RE_QID.test(e.id || '')) return null;
  return {
    qid: e.id, pt: e.labels?.pt?.value || '', en: e.labels?.en?.value || '',
    sitelinks: Object.keys(e.sitelinks || {}).length,
    atc: valores(e, 'P267'), cas: valores(e, 'P231'), cid: valores(e, 'P662'), inchikey: valores(e, 'P235'), usos: valores(e, 'P366'),
  };
}

/** Uma entidade do Wikidata, resumida (null se o QID for inválido ou o item não existir). */
export async function entidadeWikidata(qid, cache) {
  if (!RE_QID.test(qid || '')) return null;
  return buscar(`${WIKIDATA_ENTIDADE}${qid}.json`, {
    cache, cabecalhos: { 'user-agent': AGENTE_WIKIDATA, accept: 'application/json' }, transformar: (j) => resumirEntidade(j, qid),
  });
}

/** Roda `fn` sobre a lista com no máximo `n` chamadas ao mesmo tempo (o limitador por host continua valendo). */
export async function emParalelo(lista, n, fn) {
  let i = 0;
  const trabalhador = async () => {
    while (i < lista.length) {
      const k = i++;
      await fn(lista[k], k);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, trabalhador));
}
