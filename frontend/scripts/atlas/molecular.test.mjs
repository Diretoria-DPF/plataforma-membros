/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { temAbaMolecular, itensValidos, filtrarItens, agruparPorCategoria, textoDoItem, localizacaoUnica, nomeDaFonte } from '../../modulos/anatomia-3d/js/core/molecular.js';

const REAL = JSON.parse(fs.readFileSync(new URL('../../modulos/anatomia-3d/data/atlas/molecular/nervoso.json', import.meta.url), 'utf8'));
const AMOSTRA = [
  { id: 'a', categoria: 'enzima', nome_en: 'Zeta', gene: 'ZZ' },
  { id: 'b', categoria: 'receptor', nome_en: 'Alfa', gene: 'AA' },
  { id: 'c', categoria: 'enzima', nome_en: 'Beta', gene: 'BB' },
  { id: 'd', categoria: 'outra', nome_en: 'Ação' },
];

test('aba só para o sistema nervoso', () => {
  assert.equal(temAbaMolecular('nervoso'), true);
  assert.equal(temAbaMolecular('esqueletico'), false);
  assert.equal(temAbaMolecular('toString'), false);
});

test('agrupa na ordem das categorias e ordena A a Z sem mutar a entrada', () => {
  const copia = JSON.stringify(AMOSTRA);
  const g = agruparPorCategoria(AMOSTRA);
  assert.deepEqual(g.map((x) => x.id), ['receptor', 'enzima', 'outra']);
  assert.deepEqual(g[1].itens.map((i) => i.id), ['c', 'a']);
  assert.equal(JSON.stringify(AMOSTRA), copia);
});

test('filtra por nome, gene e categoria, sem acento e sem caixa', () => {
  assert.deepEqual(filtrarItens(AMOSTRA, 'acao').map((i) => i.id), ['d']);
  assert.deepEqual(filtrarItens(AMOSTRA, 'bb').map((i) => i.id), ['c']);
  assert.deepEqual(filtrarItens(AMOSTRA, 'ENZIMA').map((i) => i.id), ['a', 'c']);
  assert.equal(filtrarItens(AMOSTRA, '  ').length, 4);
  assert.equal(filtrarItens(AMOSTRA, 'xyz').length, 0);
});

test('itensValidos ignora lixo sem lançar', () => {
  assert.deepEqual(itensValidos(null), []);
  assert.deepEqual(itensValidos({ itens: [null, { id: 'x' }, AMOSTRA[0]] }).map((i) => i.id), ['a']);
});

test('texto e localização', () => {
  assert.equal(textoDoItem({ definicao_en: 'd' }), 'd');
  assert.equal(textoDoItem({ funcao_en: 'f', definicao_en: 'd' }), 'f');
  assert.deepEqual(localizacaoUnica({ localizacao_subcelular: ['A', 'B', 'A'] }), ['A', 'B']);
  assert.deepEqual(localizacaoUnica({}), []);
});

test('catálogo publicado: 38 itens, todos com fonte https e licença, nenhum perdido no agrupamento', () => {
  const itens = itensValidos(REAL);
  assert.equal(itens.length, 38);
  for (const i of itens) {
    assert.match(i.fonte.url, /^https:\/\//);
    assert.ok(i.fonte.licenca && i.fonte.nome);
    assert.ok(textoDoItem(i) || i.nome_en, `sem texto: ${i.id}`);
  }
  const total = agruparPorCategoria(itens).reduce((n, g) => n + g.itens.length, 0);
  assert.equal(total, 38);
});

test('cópia publicada é igual à fonte em docs/', () => {
  const doc = JSON.parse(fs.readFileSync(new URL('../../../docs/atlas-conteudo/molecular/nervoso.json', import.meta.url), 'utf8'));
  assert.deepEqual(REAL, doc);
});

test('nome da fonte na tela não traz o parêntese de curadoria nem palavras proibidas', () => {
  assert.equal(nomeDaFonte({ nome: 'UniProtKB (revisado, Swiss-Prot)' }), 'UniProtKB');
  assert.equal(nomeDaFonte(null), '');
  for (const i of REAL.itens) assert.ok(!/revisad|em revis|planejad|pendente/i.test(nomeDaFonte(i.fonte)), i.id);
});
