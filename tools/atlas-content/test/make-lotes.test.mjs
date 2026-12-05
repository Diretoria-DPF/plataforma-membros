/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * make-lotes.test.mjs — 20 lotes cobrem todos os nomes únicos, sem repetição
 * (PR 3.1.1, Onda 3).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { displayName, uniqueNames, splitLotes } from '../make-lotes.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../..');

assert.equal(displayName('VH_F_kidney_capsule'), 'Kidney capsule');
assert.equal(displayName('VH_M_kidney_capsule'), 'Kidney capsule');
assert.equal(displayName('Orbital part of  inferior frontal gyrus'), 'Orbital part of inferior frontal gyrus');

const names = uniqueNames([
  { englishName: 'Femur', system: 'esqueletico' },
  { englishName: 'Femur', system: 'esqueletico' },
  { englishName: 'VH_F_heart', system: 'cardiovascular' },
  { englishName: 'VH_M_heart', system: 'cardiovascular' },
]);
assert.deepEqual(names.map((n) => n.name), ['Femur', 'Heart']);

const parts = splitLotes(Array.from({ length: 41 }, (_, i) => i), 4);
assert.deepEqual(parts.map((p) => p.length), [11, 10, 10, 10]);
assert.deepEqual(parts.flat(), Array.from({ length: 41 }, (_, i) => i));

// Lotes gravados em docs/atlas-traducao: os 20 da divisão original e os complementares (21 em diante, um por
// exportação que trouxe nomes novos). Juntos cobrem todos os nomes únicos de structures.json, cada nome uma vez
// só; nomes de peças retiradas do 3D (licença, 05/12/2026) podem continuar nos lotes antigos.
const structures = JSON.parse(fs.readFileSync(path.join(ROOT, 'frontend/modulos/anatomia-3d/data/atlas/generated/structures.json'), 'utf8'));
const expected = new Set(uniqueNames(structures).map((n) => n.name));
const dir = path.join(ROOT, 'docs/atlas-traducao');
const files = fs.readdirSync(dir).filter((f) => /^lote-\d+\.txt$/.test(f)).sort();
assert.ok(files.length >= 20, `esperava ao menos 20 lotes, achou ${files.length}`);
for (const f of files) assert.ok(fs.existsSync(path.join(dir, f.replace('.txt', '.pt.tsv'))) || Number(f.slice(5, 7)) <= 20, `${f} sem tradução`);
const all = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean));
assert.equal(new Set(all).size, all.length, 'nome repetido entre lotes');
const cobertos = new Set(all);
const faltam = [...expected].filter((n) => !cobertos.has(n));
assert.equal(faltam.length, 0, `nomes de structures.json fora dos lotes: ${faltam.slice(0, 5).join(', ')}`);

console.log('make-lotes: ok');
