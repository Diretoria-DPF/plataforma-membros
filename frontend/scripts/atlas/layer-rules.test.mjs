#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/** layer-rules.test.mjs — regras puras do painel de camadas e limite de rótulos. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const r = await import(pathToFileURL(path.resolve(here, '../../modulos/anatomia-3d/js/engine/layer-rules.js')).href);
let failures = 0;
function test(name, fn) {
  try { fn(); console.log(`  ok — ${name}`); } catch (e) { failures += 1; console.error(`  FALHOU — ${name}\n    ${e.message}`); }
}
const L = () => ({ a: { visible: true, opacity: 0.5 }, b: { visible: false, opacity: 1 }, c: { visible: true, opacity: 0.2 } });
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

test('soloLayer deixa só uma camada e preserva opacidade', () => {
  const o = r.soloLayer(L(), 'b');
  assert.deepEqual(Object.values(o).map((x) => x.visible), [false, true, false]);
  assert.equal(o.a.opacity, 0.5);
});
test('soloLayer não altera a entrada', () => {
  const l = L(); r.soloLayer(l, 'b'); assert.equal(l.a.visible, true);
});
test('showAllLayers liga tudo, menos indisponíveis', () => {
  const o = r.showAllLayers(L(), ['b']);
  assert.deepEqual(Object.values(o).map((x) => x.visible), [true, false, true]);
});
test('prefs: ida e volta', () => {
  const s = mem(); r.writeOpacityPrefs(s, L());
  assert.deepEqual(r.readOpacityPrefs(s, ['a', 'b', 'c']), { a: 0.5, b: 1, c: 0.2 });
});
test('prefs: ignora lixo, ids desconhecidos e fora de 0–1', () => {
  const s = mem(); s.setItem(r.OPACITY_PREFS_KEY, JSON.stringify({ a: 2, b: 'x', z: 0.3, c: 0 }));
  assert.deepEqual(r.readOpacityPrefs(s, ['a', 'b', 'c']), { c: 0 });
  s.setItem(r.OPACITY_PREFS_KEY, '{quebrado');
  assert.deepEqual(r.readOpacityPrefs(s, ['a']), {});
  assert.deepEqual(r.readOpacityPrefs(null, ['a']), {});
});
test('prefs: armazenamento que falha não lança', () => {
  r.writeOpacityPrefs({ setItem() { throw new Error('cota'); } }, L());
});
test('applyOpacityPrefs mantém visibilidade', () => {
  const o = r.applyOpacityPrefs(L(), { a: 0.9 });
  assert.equal(o.a.opacity, 0.9); assert.equal(o.a.visible, true); assert.equal(o.b.opacity, 1);
});
test('labelLimit: largura, teto e aparelho lento', () => {
  assert.equal(r.labelLimit(390), 3);
  assert.equal(r.labelLimit(1280), 6);
  assert.equal(r.labelLimit(1280, 6, true), 3);
  assert.equal(r.labelLimit(390, 6, true), 3);
  assert.equal(r.labelLimit(50), 1);
  assert.equal(r.labelLimit(0), 6);
});
if (failures) { console.error(`${failures} falha(s)`); process.exit(1); }
console.log('layer-rules: tudo certo');
