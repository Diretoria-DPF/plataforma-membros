/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// O esqueleto do Atlas fecha os 206 ossos do adulto (axial 80, apendicular 126): falha se uma nova exportação do 3D
// perder ou duplicar um osso (tools/atlas-content/auditoria-ossos.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditar, ESTRUTURAS } from '../../tools/atlas-content/auditoria-ossos.mjs';

test('206 ossos no esqueleto do Atlas', () => {
  const s = JSON.parse(fs.readFileSync(ESTRUTURAS, 'utf8'));
  const r = auditar(Array.isArray(s) ? s : s.structures || Object.values(s));
  assert.deepEqual(r.problemas, []);
  assert.equal(r.total, 206);
  assert.equal(r.axial, 80);
  assert.equal(r.apendicular, 126);
});

test('textos de contagem das fichas batem com a anatomia', () => {
  const c = fs.readFileSync(new URL('../modulos/anatomia-3d/data/atlas/content/esqueletico.json', import.meta.url), 'utf8');
  assert.match(c, /80 ossos formando o eixo central/);
  assert.match(c, /126 ossos dos membros/);
});
