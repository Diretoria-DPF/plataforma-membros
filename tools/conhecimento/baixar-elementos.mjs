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
 * Consultas: elementos-propriedades.rq (nomes, massa, eletronegatividade, energia de ionização, configuração,
 * descoberta) e elementos-unidades.rq (pontos de fusão e ebulição e densidade em qualquer unidade, convertidos no
 * gerador). O PubChem seria a 1ª opção, mas recusa este ambiente (503 ServerBusy).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..');
const SAIDA = path.join(RAIZ, 'conhecimento', 'brutos', 'wikidata-elementos.json.gz');

async function sparql(arquivo) {
  const q = fs.readFileSync(path.join(AQUI, arquivo), 'utf8');
  const url = 'https://query.wikidata.org/sparql?query=' + encodeURIComponent(q);
  const r = await fetch(url, { headers: { Accept: 'application/sparql-results+json', 'User-Agent': 'laift-kb/1.0' } });
  if (!r.ok) throw new Error(`${arquivo}: HTTP ${r.status}`);
  return (await r.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
}

const bruto = {
  fonte: 'Wikidata (query.wikidata.org), CC0 1.0',
  baixadoEm: new Date().toISOString().slice(0, 10),
  propriedades: await sparql('elementos-propriedades.rq'),
  unidades: await sparql('elementos-unidades.rq'),
};
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, zlib.gzipSync(JSON.stringify(bruto), { level: 9 }));
console.log(`${bruto.propriedades.length} linhas de propriedades, ${bruto.unidades.length} de unidades -> ${path.relative(RAIZ, SAIDA)}`);
