/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Grupos funcionais (plano Q1): resultados conferidos molécula a molécula contra a química de referência.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const G = require('../modulos/laboratorio/reacoes/grupos-funcionais.js');
let R;
before(async () => { R = await require('@rdkit/rdkit')(); });

const nomes = (smiles) => {
  const r = G.detectar(R, smiles);
  assert.ok(r.ok, `${smiles}: ${r.motivo}`);
  return r.grupos.map((g) => g.id).sort();
};

const CASOS = [
  ['ácido acetilsalicílico', 'CC(=O)Oc1ccccc1C(=O)O', ['acido_carboxilico', 'anel_aromatico', 'ester']],
  ['paracetamol', 'CC(=O)Nc1ccc(O)cc1', ['amida', 'anel_aromatico', 'fenol']],
  ['etanol', 'CCO', ['alcool']],
  ['propanona', 'CC(=O)C', ['cetona']],
  ['etanal', 'CC=O', ['aldeido']],
  ['acetato de etila', 'CCOC(=O)C', ['ester']],
  ['etoxietano', 'CCOCC', ['eter']],
  ['metformina', 'CN(C)C(=N)N=C(N)N', ['guanidina']],
  ['glicose', 'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O', ['alcool', 'hemiacetal']],
  ['cisteína', 'N[C@@H](CS)C(=O)O', ['acido_carboxilico', 'amina_primaria', 'tiol']],
  ['acetato de sódio', 'CC(=O)[O-].[Na+]', ['carboxilato']],
  ['anidrido acético', 'CC(=O)OC(C)=O', ['anidrido']],
  ['nitrobenzeno', 'O=[N+]([O-])c1ccccc1', ['anel_aromatico', 'nitro']],
  ['ureia', 'NC(N)=O', ['ureia']],
  ['trimetilamina', 'CN(C)C', ['amina_terciaria']],
  ['eteno', 'C=C', ['alqueno']],
  ['clorometano', 'CCl', ['haleto_alquila']],
  ['cafeína', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C', ['anel_aromatico', 'heteroaromatico5', 'lactama_aromatica']],
];

for (const [nome, smiles, esperado] of CASOS) {
  test(`grupos de ${nome}`, () => assert.deepEqual(nomes(smiles), esperado.slice().sort()));
}

test('a glicose tem 4 hidroxilas de álcool (a 5ª é do hemiacetal)', () => {
  const r = G.detectar(R, 'OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O');
  assert.equal(r.grupos.find((g) => g.id === 'alcool').ocorrencias.length, 4);
});

test('SMILES inválido ou ausente não lança', () => {
  assert.equal(G.detectar(R, 'C1CC').ok, false);
  assert.equal(G.detectar(R, '').ok, false);
  assert.equal(G.detectar(null, 'CCO').ok, false);
});

test('todos os SMARTS são válidos, ids únicos, nome e texto em português', () => {
  const ids = new Set();
  for (const g of G.GRUPOS) {
    const q = R.get_qmol(g.smarts);
    assert.ok(q && q.is_valid(), g.id);
    q.delete();
    assert.ok(!ids.has(g.id), g.id);
    ids.add(g.id);
    assert.match(g.cor, /^#[0-9a-f]{6}$/);
    assert.ok(g.nome && g.texto);
  }
  assert.ok(G.GRUPOS.length >= 40, 'pelo menos 40 grupos');
});

test('destaques: uma cor por átomo, no formato do RDKit; comparar mostra o que some e aparece', () => {
  const d = G.destaques(G.detectar(R, 'CC(=O)Oc1ccccc1C(=O)O'));
  assert.ok(d.atoms.length > 0 && d.atoms.every((i) => Array.isArray(d.highlightAtomColors[i]) && d.highlightAtomColors[i].length === 3));
  assert.deepEqual(G.comparar(['fenol', 'acido_carboxilico'], ['ester', 'acido_carboxilico']), { somem: ['fenol'], aparecem: ['ester'], ficam: ['acido_carboxilico'] });
  const svg = (() => { const m = R.get_mol('CCO'); const s = m.get_svg_with_highlights(JSON.stringify(G.destaques(G.detectar(R, 'CCO')))); m.delete(); return s; })();
  assert.match(svg, /<svg/);
});
