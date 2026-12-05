/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Base de conhecimento de química (conhecimento/quimica.kb.json.gz): atualizada, completa e com fonte em cada item.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const kb = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(RAIZ, 'conhecimento', 'quimica.kb.json.gz'))).toString('utf8'));

test('a base está atualizada com os bancos do Laboratório e a curadoria', async () => {
  const { gerar } = await import(path.join(RAIZ, 'tools', 'conhecimento', 'gerar-kb-quimica.mjs'));
  const novo = zlib.gunzipSync(gerar()).toString('utf8');
  assert.equal(novo, JSON.stringify(kb), 'rode: node tools/conhecimento/gerar-kb-quimica.mjs');
});

test('118 elementos, em ordem, com símbolo, nome em português, período e bloco', () => {
  assert.equal(kb.elementos.length, 118);
  kb.elementos.forEach((e, i) => {
    assert.equal(e.z, i + 1);
    assert.ok(e.s && e.pt && e.p && e.b, `elemento ${e.z}`);
  });
  const g = Object.fromEntries(kb.elementos.map((e) => [e.s, e.g]));
  assert.deepEqual([g.H, g.C, g.O, g.Na, g.Fe, g.Au, g.Cl, g.Ne, g.Ce], [1, 14, 16, 1, 8, 11, 17, 18, null]);
  assert.ok(Math.abs(kb.elementos[7].ie - 13.618) < 0.01, '1ª energia de ionização do oxigênio');
});

test('todo grupo funcional do motor tem propriedades e fonte', () => {
  const G = require(path.join(RAIZ, 'frontend/modulos/laboratorio/reacoes/grupos-funcionais.js'));
  assert.deepEqual(kb.grupos.map((g) => g.id), G.GRUPOS.map((g) => g.id));
  for (const g of kb.grupos) {
    assert.ok(g.papel && g.reatividade && g.fontes.length, g.id);
    if (g.pKa) assert.ok(g.pKa[0] <= g.pKa[1] && g.pKaSobre, `${g.id}: faixa de pKa`);
  }
});

test('eventos de mistura citam fonte e apontam reações que existem no banco', () => {
  const ids = new Set(kb.reacoes.lista.map((r) => r.id));
  for (const e of kb.eventos) {
    assert.ok(e.fontes.length && e.oQueAcontece, e.id);
    e.reacoesDoBanco.forEach((r) => assert.ok(ids.has(r), `${e.id} -> ${r}`));
  }
});

test('o índice acha elemento, grupo e reação sem acento', () => {
  assert.deepEqual(kb.indice.ferro, [['elemento', 26]]);
  assert.ok(kb.indice.fenol.some(([t]) => t === 'grupo'));
  assert.ok(Object.values(kb.indice).flat().some(([t]) => t === 'processo'));
});
