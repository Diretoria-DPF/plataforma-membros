/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * layer-rules.js — regras puras do painel de camadas (sem DOM nem three.js)
 * ---------------------------------------------------------------------------
 *  - `soloLayer`: deixa visível só uma camada ("só esta camada").
 *  - `showAllLayers`: liga todas as camadas disponíveis ("mostrar tudo").
 *  - `readOpacityPrefs` / `writeOpacityPrefs` / `applyOpacityPrefs`: a
 *    transparência escolhida fica neste aparelho (localStorage), só números
 *    de 0 a 1 por id de camada — nenhum dado pessoal.
 *  - `labelLimit`: quantos rótulos cabem na tela (largura e aparelho lento).
 */

export const OPACITY_PREFS_KEY = 'laift_atlas_layer_opacity_v1';

/** Só `id` visível; as demais desligadas e a opacidade de todas preservada. */
export function soloLayer(layers, id) {
  const next = {};
  for (const key of Object.keys(layers)) {
    next[key] = { visible: key === id, opacity: layers[key].opacity };
  }
  return next;
}

/** Liga todas as camadas, exceto as de `skip` (indisponíveis). */
export function showAllLayers(layers, skip = []) {
  const off = new Set(skip);
  const next = {};
  for (const key of Object.keys(layers)) {
    next[key] = { visible: off.has(key) ? layers[key].visible : true, opacity: layers[key].opacity };
  }
  return next;
}

/** Lê as opacidades salvas; devolve só ids conhecidos com número em [0, 1]. */
export function readOpacityPrefs(storage, ids) {
  const out = {};
  if (!storage) return out;
  let data = null;
  try { data = JSON.parse(storage.getItem(OPACITY_PREFS_KEY)); } catch (e) { return out; }
  if (!data || typeof data !== 'object') return out;
  for (const id of ids) {
    const v = data[id];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1) out[id] = v;
  }
  return out;
}

/** Guarda a opacidade de todas as camadas (ignora falha de armazenamento). */
export function writeOpacityPrefs(storage, layers) {
  if (!storage) return;
  const data = {};
  for (const key of Object.keys(layers)) data[key] = Math.round(layers[key].opacity * 100) / 100;
  try { storage.setItem(OPACITY_PREFS_KEY, JSON.stringify(data)); } catch (e) { /* cota/privado: segue sem salvar */ }
}

/** Aplica as opacidades salvas sobre o estado atual (devolve cópia). */
export function applyOpacityPrefs(layers, prefs) {
  const next = {};
  for (const key of Object.keys(layers)) {
    next[key] = key in prefs ? { visible: layers[key].visible, opacity: prefs[key] } : { ...layers[key] };
  }
  return next;
}

/**
 * Quantos rótulos mostrar: 1 a cada 100 px de largura, no máximo `max`;
 * em aparelho lento (`slow`) metade, para aliviar o desenho.
 */
export function labelLimit(width, max = 6, slow = false) {
  const cap = slow ? Math.max(1, Math.floor(max / 2)) : max;
  return Math.max(1, Math.min(cap, Math.floor((width || 600) / 100)));
}
