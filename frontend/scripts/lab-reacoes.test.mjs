/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Banco de reações (plano Q3): toda estrutura é válida no RDKit e toda equação fecha átomo a átomo e carga a carga.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../modulos/laboratorio/reacoes/reacoes-dados.js');
const G = require('../modulos/laboratorio/reacoes/grupos-funcionais.js');
let R;
before(async () => { R = await require('@rdkit/rdkit')(); });

/** Contagem de elementos (H implícito incluído) e carga total de um SMILES. */
function composicao(smiles) {
  const mol = R.get_mol(smiles);
  assert.ok(mol && mol.is_valid(), `SMILES inválido: ${smiles}`);
  const json = JSON.parse(mol.get_json());
  mol.delete();
  const def = json.defaults.atom;
  const conta = {};
  let carga = 0;
  for (const m of json.molecules) {
    for (const a of m.atoms) {
      const z = a.z === undefined ? def.z : a.z;
      conta[z] = (conta[z] || 0) + 1;
      const h = (a.impHs === undefined ? def.impHs : a.impHs);
      if (h) conta[1] = (conta[1] || 0) + h;
      carga += a.chg === undefined ? def.chg : a.chg;
    }
  }
  return { conta, carga };
}

function lado(participantes) {
  const total = {};
  let carga = 0;
  for (const p of participantes) {
    const c = composicao(p.smiles);
    for (const [z, n] of Object.entries(c.conta)) total[z] = (total[z] || 0) + n * p.coef;
    carga += c.carga * p.coef;
  }
  return { total, carga };
}

test('pelo menos 30 reações, ids únicos e todas as categorias existentes', () => {
  assert.ok(D.REACOES.length >= 30, `${D.REACOES.length} reações`);
  const ids = new Set(D.REACOES.map((r) => r.id));
  assert.equal(ids.size, D.REACOES.length);
  const cats = new Set(D.CATEGORIAS.map((c) => c.id));
  for (const r of D.REACOES) assert.ok(cats.has(r.categoria), `${r.id}: categoria ${r.categoria}`);
  for (const c of D.CATEGORIAS) assert.ok(D.REACOES.some((r) => r.categoria === c.id), `categoria sem reação: ${c.id}`);
});

test('cada reação tem nome, condições, etapas com título e texto, relevância, fonte e revisão em rascunho', () => {
  for (const r of D.REACOES) {
    assert.ok(r.nome && r.condicoes && r.relevancia, r.id);
    assert.ok(r.etapas.length >= 1 && r.etapas.every((e) => e.titulo && e.texto), r.id);
    assert.ok(r.fontes.length >= 1, r.id);
    assert.equal(r.revisao.status, 'rascunho', r.id);
    for (const p of r.reagentes.concat(r.produtos)) assert.ok(p.nomePt && p.nomeEn && p.smiles && Number.isInteger(p.coef) && p.coef > 0, `${r.id}: ${p.nomePt}`);
  }
});

for (const r of D.REACOES) {
  test(`balanço: ${r.nome}`, () => {
    const a = lado(r.reagentes);
    const b = lado(r.produtos);
    assert.deepEqual(a.total, b.total, `${r.id}: átomos não fecham`);
    assert.equal(a.carga, b.carga, `${r.id}: carga não fecha`);
  });
}

test('estruturas das etapas são válidas', () => {
  for (const r of D.REACOES) for (const e of r.etapas) for (const s of e.especies || []) composicao(s);
});

test('grupos funcionais mudam onde a química diz (amostras)', () => {
  const ids = (s) => G.detectar(R, s).grupos.map((g) => g.id);
  const aas = D.REACOES.find((r) => r.id === 'sintese-aas');
  const c = G.comparar(ids(aas.reagentes[0].smiles), ids(aas.produtos[0].smiles));
  assert.ok(c.somem.includes('fenol') && c.aparecem.includes('ester'), JSON.stringify(c));
  const fischer = D.REACOES.find((r) => r.id === 'esterificacao-fischer');
  assert.ok(ids(fischer.produtos[0].smiles).includes('ester'));
  const pep = D.REACOES.find((r) => r.id === 'ligacao-peptidica');
  assert.ok(ids(pep.produtos[0].smiles).includes('amida'));
});
