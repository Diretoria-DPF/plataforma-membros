/**
 * lista-sem-3d-regras.js — regras puras do Atlas em lista (MOB-11), sem DOM nem WebGL, para testar no Node.
 * Usadas por lista-sem-3d.js (decisão e textos) e engine/renderer.js (nomes de renderizador por software).
 */

/** Renderizadores que desenham o 3D sem GPU (máquina virtual, aceleração desligada, driver bloqueado). */
export const SOFTWARE_RENDERERS = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i;

export const CHAVE_FORCAR_3D = 'atlas-forcar-3d';

/**
 * Decide se o Atlas abre em lista. `motivo`: 'sem-webgl2' | 'software' | null (abre o 3D).
 * @param {{flag: boolean, temWebGL2: boolean, porSoftware: () => boolean, storage?: Storage|null}} p
 */
export function motivoListaSem3D({ flag, temWebGL2, porSoftware, storage = null }) {
  if (!flag) return null;
  if (!temWebGL2) return 'sem-webgl2';
  let forcar = false;
  try { forcar = !!storage && storage.getItem(CHAVE_FORCAR_3D) === '1'; } catch (e) { forcar = false; }
  if (forcar) return null;
  return porSoftware() ? 'software' : null;
}

export const TEXTO_AVISO = Object.freeze({
  'sem-webgl2': 'Este navegador não mostra o corpo em 3D. Você pode buscar e ler todas as fichas por aqui.',
  software: 'Este aparelho desenha o 3D sem aceleração e ficaria lento. Abrimos a versão em lista, com as mesmas fichas.',
});
