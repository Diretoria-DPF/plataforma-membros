/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// MOB-11: quando o Atlas abre em lista (sem o corpo 3D) e quando tenta o 3D.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motivoListaSem3D, CHAVE_FORCAR_3D, TEXTO_AVISO, SOFTWARE_RENDERERS } from '../../modulos/anatomia-3d/js/ui/lista-sem-3d-regras.js';

import { FLAG_DEFAULTS } from '../../modulos/anatomia-3d/js/core/flags.js';

const mem = (v = {}) => ({ getItem: (k) => (k in v ? v[k] : null), setItem: (k, x) => { v[k] = x; } });
const nunca = () => { throw new Error('não devia consultar o renderizador'); };

test('flag desligada: sempre 3D, sem consultar nada', () => {
  assert.equal(motivoListaSem3D({ flag: false, temWebGL2: false, porSoftware: nunca }), null);
});

test('sem WebGL 2: lista, mesmo com "Tentar o 3D" guardado', () => {
  assert.equal(motivoListaSem3D({ flag: true, temWebGL2: false, porSoftware: nunca, storage: mem({ [CHAVE_FORCAR_3D]: '1' }) }), 'sem-webgl2');
});

test('3D por software: lista; com "Tentar o 3D" na aba, abre o 3D; com GPU, 3D', () => {
  assert.equal(motivoListaSem3D({ flag: true, temWebGL2: true, porSoftware: () => true, storage: mem() }), 'software');
  assert.equal(motivoListaSem3D({ flag: true, temWebGL2: true, porSoftware: nunca, storage: mem({ [CHAVE_FORCAR_3D]: '1' }) }), null);
  assert.equal(motivoListaSem3D({ flag: true, temWebGL2: true, porSoftware: () => false }), null);
});

test('storage que lança não derruba a decisão', () => {
  const quebrado = { getItem: () => { throw new Error('bloqueado'); } };
  assert.equal(motivoListaSem3D({ flag: true, temWebGL2: true, porSoftware: () => true, storage: quebrado }), 'software');
});

test('renderizadores de software conhecidos e GPUs reais', () => {
  for (const n of ['Google SwiftShader', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver']) {
    assert.ok(SOFTWARE_RENDERERS.test(n), n);
  }
  for (const n of ['Adreno (TM) 610', 'Mali-G52 MC2', 'Apple GPU', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)']) {
    assert.ok(!SOFTWARE_RENDERERS.test(n), n);
  }
});

test('flag nasce ligada e os avisos existem para os dois motivos', () => {
  assert.equal(FLAG_DEFAULTS.listaSem3D, true);
  assert.ok(TEXTO_AVISO['sem-webgl2'] && TEXTO_AVISO.software);
});
