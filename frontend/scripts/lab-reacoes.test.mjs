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

test('cada reação tem nome, condições, etapas com título e texto, relevância e fonte; e está no controle de revisão', () => {
  const controle = require('node:fs').readFileSync(new URL('../../docs/laboratorio/REVISAO_REACOES.md', import.meta.url), 'utf8');
  for (const r of D.REACOES) {
    assert.ok(r.nome && r.condicoes && r.relevancia, r.id);
    assert.ok(r.etapas.length >= 1 && r.etapas.every((e) => e.titulo && e.texto), r.id);
    assert.ok(r.fontes.length >= 1, r.id);
    assert.ok(controle.includes('`' + r.id + '`'), `${r.id} fora de docs/laboratorio/REVISAO_REACOES.md`);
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

test('desenhos prontos (reacoes/desenhos/*.json) estão atualizados com os dados: rode node tools/lab/gerar-desenhos-reacoes.mjs', async () => {
  const fs = require('node:fs');
  const { gerar } = await import('../../tools/lab/gerar-desenhos-reacoes.mjs');
  const esperado = await gerar();
  const dir = new URL('../modulos/laboratorio/reacoes/desenhos/', import.meta.url);
  for (const [id, conteudo] of Object.entries(esperado)) {
    assert.equal(fs.readFileSync(new URL(`${id}.json`, dir), 'utf8'), conteudo, `${id}.json desatualizado`);
  }
  const extras = fs.readdirSync(dir).filter((f) => !esperado[f.replace(/\.json$/, '')]);
  assert.deepEqual(extras, []);
});

test('3D das espécies: ligações com comprimento real, mesma conectividade e quiralidade preservada', () => {
  const fs = require('node:fs');
  const dir = new URL('../modulos/laboratorio/reacoes/desenhos/', import.meta.url);
  let total = 0;
  for (const f of fs.readdirSync(dir)) {
    const j = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
    for (const [chave, e] of Object.entries(j.especies)) {
      if (!e.m3d) continue;
      total++;
      const smiles = chave.split('|')[0];
      // comprimentos de ligação: 0,9 a 2,4 Å (O–H ~0,97; C–H ~1,09; C–C ~1,5; C–Br ~1,95; Br–Br ~2,28)
      const l = e.m3d.split('\n');
      const [na, nb] = [Number(l[3].slice(0, 3)), Number(l[3].slice(3, 6))];
      const xyz = l.slice(4, 4 + na).map((x) => [x.slice(0, 10), x.slice(10, 20), x.slice(20, 30)].map(Number));
      for (const bl of l.slice(4 + na, 4 + na + nb)) {
        const [a, b] = [Number(bl.slice(0, 3)) - 1, Number(bl.slice(3, 6)) - 1];
        const d = Math.hypot(xyz[a][0] - xyz[b][0], xyz[a][1] - xyz[b][1], xyz[a][2] - xyz[b][2]);
        assert.ok(d > 0.9 && d < 2.4, `${f} ${smiles}: ligação ${a + 1}-${b + 1} com ${d.toFixed(2)} Å`);
      }
      const orig = R.get_mol(smiles);
      const m3 = R.get_mol(e.m3d, JSON.stringify({ removeHs: true }));
      assert.ok(m3, `${f} ${smiles}: molfile ilegível`);
      const chave1 = (m) => R.get_inchikey_for_inchi(m.get_inchi()).split('-')[0];
      assert.equal(chave1(m3), chave1(orig), `${f} ${smiles}: conectividade do 3D difere`);
      // estereoquímica que o SMILES define (@, / ou \) precisa sair igual do 3D (um espelho trocaria o enantiômero).
      // Compara pela InChIKey completa: o InChI padrão não inventa estereocentro no fósforo do fosfato (O e OH equivalentes).
      const inchikey = (m) => R.get_inchikey_for_inchi(m.get_inchi());
      if (/[@/\\]/.test(smiles)) assert.equal(inchikey(m3), inchikey(orig), `${f} ${smiles}: quiralidade do 3D difere`);
      orig.delete();
      m3.delete();
    }
  }
  assert.ok(total >= 140, `só ${total} espécies com 3D`);
});

test('grupos funcionais da bancada (painel/grupos-especies.json) estão em dia: rode node tools/lab/gerar-grupos-bancada.mjs', async () => {
  const fs = require('node:fs');
  const { gerar } = await import('../../tools/lab/gerar-grupos-bancada.mjs');
  const atual = fs.readFileSync(new URL('../modulos/laboratorio/painel/grupos-especies.json', import.meta.url), 'utf8');
  assert.equal(atual, await gerar());
  const j = JSON.parse(atual);
  assert.deepEqual(j.especies['O=C(O)C1=CC=CC=C1O'], ['acido_carboxilico', 'fenol', 'anel_aromatico'], 'ácido salicílico');
  for (const ids of Object.values(j.especies)) ids.forEach((id) => assert.ok(j.grupos[id] && j.grupos[id].nome, id));
});
