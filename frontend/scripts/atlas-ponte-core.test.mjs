/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Lógica pura do modo Substâncias (modulos/anatomia-3d/js/core/ponte-core.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarCaso, coresDoCaso, chavesComAlvo, buscar, ikDoHash, tom } from '../modulos/anatomia-3d/js/core/ponte-core.js';

const IK = 'BSYNRYMUTXBXSQ-UHFFFAOYSA-N';
const ponte = {
  celulas: [{ en: 'Platelets', pt: 'plaquetas' }, { en: 'Tuft cells', pt: 'células em tufo' }],
  tecidos: [{ en: 'urinary bladder', pt: 'bexiga urinária', sids: ['za:urinary-bladder'] }, { en: 'skin 1', pt: 'pele', sids: ['za:vh-f-skin'] }],
  alvos: [{ u: 'P23219', g: 'PTGS1', ce: [[0, 100], [1, 30]], te: [[0, 227.5], [1, 144]] }, { u: 'P35354', g: 'PTGS2', te: [[0, 151.3]] }],
  pdb: {}
};
const chembl = { acoes: { INHIBITOR: 'inibidor' }, mec: { [IK]: [[0, 'INHIBITOR', 'X'], [1, 'INHIBITOR', 'Y']] } };

test('caso agrega alvos, células e órgãos com o maior nível', () => {
  const c = montarCaso(IK, ponte, chembl);
  assert.deepEqual(c.alvos.map((a) => a.g), ['PTGS1', 'PTGS2']);
  assert.equal(c.alvos[0].acoes[0].pt, 'inibidor');
  assert.equal(c.orgaos[0].pt, 'bexiga urinária');
  assert.equal(c.orgaos[0].valor, 227.5);
  assert.deepEqual(c.orgaos[0].alvos, ['PTGS1', 'PTGS2']);
  assert.equal(c.orgaos[0].nivel, 1);
  assert.equal(c.celulas[0].pt, 'plaquetas');
});

test('cores do 3D por nível e chaves com alvo', () => {
  const cores = coresDoCaso(montarCaso(IK, ponte, chembl));
  assert.equal(cores.get('za:urinary-bladder'), 2);
  assert.equal(cores.get('za:vh-f-skin'), tom(144 / 227.5));
  assert.ok(chavesComAlvo(ponte, chembl).has(IK));
});

test('hash e busca', () => {
  assert.equal(ikDoHash(`#ponte=${IK}`), IK);
  assert.equal(ikDoHash('#ponte=abc'), null);
  assert.equal(ikDoHash('#sid=za:liver'), null);
  const itens = [{ nome: 'ácido acetilsalicílico', en: 'aspirin' }, { nome: 'cafeína', en: 'caffeine' }];
  assert.deepEqual(buscar('acido', itens).map((i) => i.en), ['aspirin']);
  assert.deepEqual(buscar('caffe', itens).map((i) => i.en), ['caffeine']);
  assert.deepEqual(buscar('a', itens), []);
});
