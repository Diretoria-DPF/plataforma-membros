#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Baixa do Wikidata (CC0) as propriedades dos 118 elementos e grava o retrato bruto, compactado, em
 * conhecimento/brutos/wikidata-elementos.json.gz. Depois rode gerar-kb-quimica.mjs (sem rede).
 *
 *   NODE_USE_ENV_PROXY=1 node tools/conhecimento/baixar-elementos.mjs
 *
 * Respeita o robots.txt: o de query.wikidata.org proíbe /sparql, então a coleta lê só
 * https://www.wikidata.org/wiki/Special:EntityData/<QID>.json (caminho permitido), um elemento por requisição,
 * com 1 s entre elas. Os QIDs vêm de elementos-qids.json (z, símbolo, QID), conferidos a cada coleta contra o
 * número atômico (P1086) e o símbolo (P246) do próprio item.
 *
 * O formato do retrato é o mesmo das antigas consultas SPARQL, que gerar-kb-quimica.mjs já lê:
 *  - propriedades: z, sym, ptbr, pt, en, mass, eneg, ie, conf, disc — valores "truthy" (rank preferido se houver,
 *    senão normal), uma linha por combinação de ie × conf;
 *  - unidades: { z, prop, val, unit } para P2101/P2102/P2054/P2260 em qualquer unidade e qualquer rank.
 * O PubChem seria a 1ª opção, mas recusa este ambiente (503 ServerBusy).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const SAIDA = path.join(RAIZ, 'conhecimento', 'brutos', 'wikidata-elementos.json.gz');
const ENTITY_DATA = 'https://www.wikidata.org/wiki/Special:EntityData/';
const UA = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const INTERVALO_MS = 1000;
const ENTIDADE = 'http://www.wikidata.org/entity/';

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function entidade(qid) {
  for (let t = 0; ; t++) {
    const r = await fetch(`${ENTITY_DATA}${qid}.json`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (r.ok) {
      const ents = (await r.json()).entities || {};
      return ents[qid] || Object.values(ents)[0];
    }
    if (t < 3 && (r.status === 429 || r.status >= 500)) { await esperar(2000 * 2 ** t); continue; }
    throw new Error(`${qid}: HTTP ${r.status}`);
  }
}

/** Declarações com valor (sem "somevalue"/"novalue"). */
const declaracoes = (e, p) => (e.claims?.[p] || []).filter((c) => c.mainsnak?.snaktype === 'value');

/** Valores "truthy", como wdt: no SPARQL: rank preferido se houver, senão normal; nunca depreciado. */
function truthy(e, p) {
  const cs = declaracoes(e, p).filter((c) => c.rank !== 'deprecated');
  const pref = cs.filter((c) => c.rank === 'preferred');
  return (pref.length ? pref : cs).map((c) => c.mainsnak.datavalue.value);
}

/** "+1.0080" -> "1.0080"; Number() lê os dois do mesmo jeito. */
const quantia = (v) => String(v.amount).replace(/^\+/, '');
/** "+1766-00-00T00:00:00Z" -> "1766-00-00T00:00:00Z" (gerar-kb-quimica lê o ano com /^(-?\d+)-/). */
const tempo = (v) => String(v.time).replace(/^\+/, '');

export function linhasDoElemento(e, z) {
  const rotulo = (l) => e.labels?.[l]?.value;
  const um = (p, f) => { const v = truthy(e, p)[0]; return v === undefined ? undefined : f(v); };
  const base = {
    z: String(z), sym: truthy(e, 'P246')[0],
    ptbr: rotulo('pt-br'), pt: rotulo('pt'), en: rotulo('en'),
    mass: um('P2067', quantia), eneg: um('P1108', quantia), disc: um('P575', tempo),
  };
  const ies = truthy(e, 'P2260').map(quantia);
  const confs = truthy(e, 'P8000');
  const propriedades = [];
  for (const ie of ies.length ? ies : [undefined]) {
    for (const conf of confs.length ? confs : [undefined]) {
      propriedades.push(Object.fromEntries(Object.entries({ ...base, ie, conf }).filter(([, v]) => v !== undefined)));
    }
  }
  const unidades = [];
  for (const prop of ['P2101', 'P2102', 'P2054', 'P2260']) {
    for (const c of declaracoes(e, prop)) {
      const v = c.mainsnak.datavalue.value;
      if (!String(v.unit || '').startsWith(ENTIDADE)) continue; // sem unidade ("1") não entra, como no SPARQL
      unidades.push({ z: String(z), val: quantia(v), unit: v.unit, prop });
    }
  }
  return { propriedades, unidades };
}

async function main() {
  const lista = JSON.parse(fs.readFileSync(path.join(AQUI, 'elementos-qids.json'), 'utf8'));
  const bruto = {
    fonte: 'Wikidata (www.wikidata.org, Special:EntityData), CC0 1.0',
    baixadoEm: new Date().toISOString().slice(0, 10),
    propriedades: [],
    unidades: [],
  };
  for (let i = 0; i < lista.length; i++) {
    const { z, sym, qid } = lista[i];
    if (i > 0) await esperar(INTERVALO_MS);
    const e = await entidade(qid);
    const zItem = Number(truthy(e, 'P1086').map(quantia)[0]);
    if (zItem !== z || !truthy(e, 'P246').includes(sym)) {
      throw new Error(`${qid} não é o elemento ${z} (${sym}): P1086=${zItem}, P246=${truthy(e, 'P246')}. Corrija elementos-qids.json.`);
    }
    const { propriedades, unidades } = linhasDoElemento(e, z);
    bruto.propriedades.push(...propriedades);
    bruto.unidades.push(...unidades);
  }
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, zlib.gzipSync(JSON.stringify(bruto), { level: 9 }));
  console.log(`${bruto.propriedades.length} linhas de propriedades, ${bruto.unidades.length} de unidades -> ${path.relative(RAIZ, SAIDA)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
