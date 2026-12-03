/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Catálogo do Laboratório, E0: funções puras do teste de IA (tools/lab/catalogo/ia-teste.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const m = await import(pathToFileURL(path.join(raiz, 'tools/lab/catalogo/ia-teste.mjs')).href);

test('separarChaves aceita vírgula, espaço, ; e aspas, sem repetir', () => {
  assert.deepEqual(m.separarChaves(' "a1", b2;a1\nc3 '), ['a1', 'b2', 'c3']);
  assert.deepEqual(m.separarChaves(''), []);
  assert.deepEqual(m.separarChaves(undefined), []);
});

test('mascarar mostra só os 4 últimos caracteres, e nada se a chave for curta', () => {
  assert.equal(m.mascarar('gsk_' + 'x'.repeat(30) + 'ABCD'), '…ABCD');
  assert.equal(m.mascarar('curta'), '…');
});

test('validarResposta exige JSON com ok:true e frase sem números', () => {
  assert.equal(m.validarResposta('{"ok":true,"frase":"Funcionou."}').ok, true);
  assert.equal(m.validarResposta('{"ok":true,"frase":"Teste 1 ok"}').ok, false);
  assert.equal(m.validarResposta('não é json').ok, false);
  assert.equal(m.validarResposta('{"ok":false,"frase":"x"}').ok, false);
});

test('lerLimites copia só os cabeçalhos x-ratelimit-*', () => {
  const h = new Headers({ 'x-ratelimit-limit-requests': '1000', 'x-ratelimit-remaining-tokens': '7900', authorization: 'segredo' });
  assert.deepEqual(m.lerLimites(h), { 'limit-requests': '1000', 'remaining-tokens': '7900' });
});

test('workflow do teste de IA não imprime segredos e só roda em PR do próprio repositório', () => {
  const wf = fs.readFileSync(path.join(raiz, '.github/workflows/catalogo-lab-ia-teste.yml'), 'utf8');
  assert.match(wf, /secrets\.GROQ_API_KEYS/);
  assert.match(wf, /head\.repo\.full_name == github\.repository/);
  assert.doesNotMatch(wf, /echo[^\n]*secrets\./);
});
