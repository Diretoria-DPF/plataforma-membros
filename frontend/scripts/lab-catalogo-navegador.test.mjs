/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Catálogo do Laboratório, E6: camada do navegador (modulos/laboratorio/js/lab-catalogo.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const C = require(path.join(raiz, 'frontend', 'modulos', 'laboratorio', 'substancias', 'lab-catalogo.js'));
const cp = await import(pathToFileURL(path.join(raiz, 'tools', 'lab', 'catalogo', 'compactar.mjs')).href);
const pc = await import(pathToFileURL(path.join(raiz, 'tools', 'lab', 'catalogo', 'lib', 'pubchem.mjs')).href);

const itens = [
  ['AAAAAAAAAAAAAA-BBBBBBBBBB-N', 'paracetamol', 'acetaminophen', 'Tylenol|APAP', 'f', 'C8H9NO2', 0, 'r3'],
  ['CCCCCCCCCCCCCC-DDDDDDDDDD-N', 'ácido acetilsalicílico', 'aspirin', '', 'f', 'C9H8O4', 0, '3'],
  ['EEEEEEEEEEEEEE-FFFFFFFFFF-N', 'lactose', 'lactose', '', 'e', 'C12H22O11', 1, ''],
  ['GGGGGGGGGGGGGG-HHHHHHHHHH-N', '', 'paracetamol impurity K', '', 't', 'C6H7NO', 1, ''],
];

test('busca sem acento, prefixo antes de trecho, RENAME desempata, filtro por família', () => {
  assert.equal(C.buscar(itens, 'acido acetil')[0].nomePt, 'ácido acetilsalicílico');
  const r = C.buscar(itens, 'paracetamol');
  assert.equal(r[0].nomePt, 'paracetamol');
  assert.equal(r.length, 2);
  assert.equal(C.buscar(itens, 'tylenol')[0].nomePt, 'paracetamol');
  assert.equal(C.buscar(itens, 'C12H22O11')[0].nomePt, 'lactose');
  assert.deepEqual(C.buscar(itens, 'paracetamol', { familia: 'toxicologia' }).map((x) => x.nomeEn), ['paracetamol impurity K']);
  assert.equal(C.buscar(itens, '').length, 4);
  assert.equal(C.nomeExibido(C.item(itens[3])), 'paracetamol impurity K');
  assert.equal(C.item(itens[0]).rename, true);
  assert.equal(C.item(itens[2]).tem3d, false);
});

test('3D: o compacto do pipeline vira SDF V2000 que o leitor de SDF relê igual', () => {
  const mol = { e: ['C', 'Cl', 'O'], x: [0, 0, 0, 1.76, 0.01, -0.02, -1.33, 0.5, 0.25], b: [0, 1, 1, 0, 2, 2] };
  const sdf = C.paraSdf(C.expandir3d(cp.compactar3d(mol)), 'teste');
  assert.match(sdf, /V2000/);
  const lido = pc.lerSdf(sdf.replace(/^teste/, '1'));
  assert.deepEqual(lido.get(1), mol);
});

test('texto da IA só aparece aprovado; formulação só com papel e faixa', () => {
  assert.equal(C.textoVisivel({ texto: { status: 'em_revisao', ia: true, resumo: 'x' } }), null);
  assert.equal(C.textoVisivel({ texto: { status: 'aprovado', ia: true, resumo: 'x' } }).resumo, 'x');
  const faixa = { v: [{ via: 'ORAL', forma: 'TABLET', max: 40, unidade: 'mg', tipo: 'potencia' }], fonte: 'fda-iid' };
  assert.equal(C.ingredienteFormulacao({ formulacao: { papel: 'excipiente', faixa } }), true);
  assert.equal(C.ingredienteFormulacao({ formulacao: { papel: 'ativo', faixa: null } }), false);
  assert.equal(C.ingredienteFormulacao({ formulacao: null }), false);
  assert.deepEqual(C.faixasPorVia({ formulacao: { papel: 'excipiente', faixa } }).map((g) => g.via), ['ORAL']);
});

test('filtro por tipo de dado (flags), ordem A a Z e total além do limite', () => {
  assert.deepEqual(C.buscar(itens, '', { exigir: '3' }).map((x) => x.nomePt), ['paracetamol', 'ácido acetilsalicílico']);
  assert.deepEqual(C.buscar(itens, '', { exigir: 'r3' }).map((x) => x.nomePt), ['paracetamol']);
  assert.equal(C.buscar(itens, '', { exigir: 'x' }).length, 0);
  assert.equal(C.buscar(itens, '', { ordem: 'nome' })[0].nomePt, 'ácido acetilsalicílico');
  const r = C.buscar(itens, '', { limite: 2 });
  assert.equal(r.length, 2);
  assert.equal(r.total, 4);
});
