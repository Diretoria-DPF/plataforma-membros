/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Conjuntos externos abertos (tools/lab/catalogo/externas.mjs): entram depois do PubChem, com fonte e referência,
// sem repetir, sem valor fora da faixa, e a junção pode rodar de novo sem duplicar nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const X = await import(pathToFileURL(path.join(RAIZ, 'tools/lab/catalogo/externas.mjs')).href);
const F = await import(pathToFileURL(path.join(RAIZ, 'tools/lab/catalogo/fisicoquimica.mjs')).href);

const ID = 'LFQSCWFLJHTTHZ-UHFFFAOYSA-N';
const conjunto = (licenca = 'CC BY 4.0', registros) => ({
  fonte: { chave: 'zenodo-1', nome: 'Conjunto de teste', url: 'https://doi.org/10.5281/zenodo.1', licenca, citacao: 'Autor, 2024' },
  registros: registros || [
    { inchikey: ID, propriedade: 'logp', valor: -0.31, texto: '-0.31', referencia: 'Hansch 1995' },
    { inchikey: ID, propriedade: 'logp', valor: -0.31, texto: '-0.31', referencia: 'repetido' },
    { inchikey: ID, propriedade: 'ponto_fusao', valor: -114.14, texto: '159.01 K' },
    { inchikey: ID, propriedade: 'logp', valor: 99, texto: '99' }, // fora da faixa
    { inchikey: ID, propriedade: 'cor', valor: 1, texto: 'x' }, // propriedade desconhecida
  ],
});

test('licença NC ou ND é recusada; conjunto sem licença também', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ext-'));
  fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify(conjunto('CC BY-NC 4.0')));
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ fonte: { chave: 'b', nome: 'B', url: 'https://b' }, registros: [] }));
  fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify(conjunto()));
  const { conjuntos, erros } = X.lerConjuntos(dir);
  assert.equal(conjuntos.length, 1);
  assert.equal(erros.length, 2);
});

test('junta depois do PubChem, com referência, sem repetir e sem valor absurdo', () => {
  const ficha = { id: ID, fontes: ['hsdb'], experimentais: { logp: [{ texto: 'log Kow = -0.31', fonte: 'hsdb' }] } };
  const mapa = X.indexar([conjunto()]);
  const n = X.juntar(ficha, mapa.get(ID), new Set(['zenodo-1']));
  assert.equal(n, 2);
  assert.deepEqual(ficha.experimentais.logp.map((e) => e.fonte), ['hsdb', 'zenodo-1']);
  assert.equal(ficha.experimentais.logp[1].ref, 'Hansch 1995');
  assert.equal(ficha.experimentais.ponto_fusao[0].c, -114.1);
  assert.deepEqual(ficha.fontes, ['hsdb', 'zenodo-1']);
});

test('rodar de novo não duplica; o banco numérico usa o valor normalizado', () => {
  const ficha = { id: ID, fontes: [], experimentais: {} };
  const mapa = X.indexar([conjunto()]);
  X.juntar(ficha, mapa.get(ID), new Set(['zenodo-1']));
  X.juntar(ficha, mapa.get(ID), new Set(['zenodo-1']));
  assert.equal(ficha.experimentais.logp.length, 1);
  assert.equal(ficha.fontes.filter((k) => k === 'zenodo-1').length, 1);
  assert.deepEqual(F.valorDe(ficha, 'logp'), { v: -0.31, fonte: 'zenodo-1' });
  assert.deepEqual(F.valorDe(ficha, 'ponto_fusao'), { v: -114.1, fonte: 'zenodo-1' });
  // sem o conjunto, a junção tira o que ele tinha posto
  X.juntar(ficha, [], new Set(['zenodo-1']));
  assert.equal(ficha.experimentais.logp, undefined);
  assert.deepEqual(ficha.fontes, []);
});
