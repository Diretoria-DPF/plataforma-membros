/**
 * gestos.js — roda, pinça, arraste e toque sobre o palco das escalas.
 */
import { deltaDaRoda, deltaDaPinca } from './regras.js';

const TOQUE_PX = 8;

/**
 * @param {HTMLElement} el área do palco (com `touch-action: none`)
 * @param {{ zoom: (delta: number) => void, girar: (dx: number, dy: number) => void, toque: (x: number, y: number) => void }} p
 */
export function ligarGestos(el, { zoom, girar, toque }) {
  const dedos = new Map();
  let andou = 0;
  const distancia = () => {
    const [a, b] = [...dedos.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  el.addEventListener('wheel', (evt) => {
    evt.preventDefault();
    zoom(deltaDaRoda(evt.deltaY, evt.deltaMode));
  }, { passive: false });

  el.addEventListener('pointerdown', (evt) => {
    if (evt.pointerType === 'mouse' && evt.button !== 0) return;
    if (dedos.size === 0) andou = 0;
    dedos.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
    try { el.setPointerCapture(evt.pointerId); } catch (e) { /* ponteiro já solto */ }
  });

  el.addEventListener('pointermove', (evt) => {
    const anterior = dedos.get(evt.pointerId);
    if (!anterior) return;
    const antes = dedos.size === 2 ? distancia() : 0;
    dedos.set(evt.pointerId, { x: evt.clientX, y: evt.clientY });
    andou += Math.hypot(evt.clientX - anterior.x, evt.clientY - anterior.y);
    if (dedos.size === 2) { andou = TOQUE_PX + 1; zoom(deltaDaPinca(antes, distancia())); } else girar(evt.clientX - anterior.x, evt.clientY - anterior.y);
  });

  const soltar = (evt) => {
    if (!dedos.delete(evt.pointerId)) return;
    if (evt.type === 'pointerup' && dedos.size === 0 && andou <= TOQUE_PX) toque(evt.clientX, evt.clientY);
  };
  el.addEventListener('pointerup', soltar);
  el.addEventListener('pointercancel', soltar);
}
