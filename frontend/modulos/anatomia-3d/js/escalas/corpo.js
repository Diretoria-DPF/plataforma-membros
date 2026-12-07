/**
 * corpo.js — nível 1 das escalas: o nervo mediano no próprio Atlas.
 * ---------------------------------------------------------------------------
 * Deixa na cena só o nervo mediano (do mesmo lado da estrutura de origem) e o
 * esqueleto de referência, enquadra na área livre do palco e devolve tudo como
 * estava ao fechar. Não desenha nada: usa o motor que já está na tela.
 */
import { enquadramentoNoPalco } from './regras.js';

const CAMADAS_NIVEL = Object.freeze({ pele: false, fascias: false, musculos: false, visceras: false, vasos: false, linfatico: false, nervos: true, esqueleto: true });

export function criarCorpo({ store, contentStore, sidOrigem, bus, events, registry, engine, requestRender, reaplicarDeslocamento }) {
  const origem = sidOrigem ? contentStore.getEntry(sidOrigem) : null;
  const sid = `za:median-nerve-${origem && origem.side === 'l' ? 'l' : 'r'}`;
  const antes = { layers: store.get().layers, sid: store.get().selectedSid };

  function camada(id, visible) {
    const layers = store.get().layers;
    const atual = layers[id];
    if (!atual || atual.visible === visible) return;
    store.set({ layers: { ...layers, [id]: { ...atual, visible } } });
    bus.emit(events.LAYER_SET, { layer: id, visible, opacity: atual.opacity });
  }

  const selecionar = (alvo) => bus.emit(events.STRUCTURE_SELECT, { sid: alvo, source: 'escalas' });

  // O mediano some entre os outros nervos (mesma cor): escondemos os demais.
  const escondidos = new Map(); // sid -> como estava
  let medianoVisivel = true;
  function filtrar() {
    for (const rec of registry.iterate()) {
      if (rec.layer !== 'nervos' || rec.sid === sid) continue;
      if (!escondidos.has(rec.sid)) escondidos.set(rec.sid, rec.visible !== false);
      registry.setVisible(rec.sid, false);
    }
    if (registry.getBySid(sid)) registry.setVisible(sid, medianoVisivel);
    requestRender();
  }
  // O motor de visibilidade recalcula tudo nesses eventos; refiltramos depois.
  let parar = [];

  return {
    sid,
    entrar() {
      parar = [events.LAYER_SET, events.SYSTEM_LOAD_DONE].map((evento) => bus.on(evento, filtrar));
      for (const [id, visivel] of Object.entries(CAMADAS_NIVEL)) camada(id, visivel);
      selecionar(sid);
    },
    /** O sistema nervoso já chegou e o nervo está na cena? */
    pronto: () => !!registry.getBySid(sid),
    /** @param {Element} palco área livre da tela das escalas */
    enquadrar(palco) {
      if (!registry.getBySid(sid)) return;
      const canvas = engine.renderer.domElement.getBoundingClientRect();
      const quadro = palco && enquadramentoNoPalco(canvas, palco.getBoundingClientRect());
      if (quadro) engine.setViewOffset(quadro.offset);
      engine.focusSid(sid, { animate: true, direction: [0, 0, 1], folga: quadro ? quadro.folga : undefined });
    },
    zoom: (fator) => bus.emit('view:zoom', { factor: fator }),
    /** @param {{mediano: boolean, ossos: boolean}} visiveis chaves da árvore */
    aplicar(visiveis) {
      medianoVisivel = visiveis.mediano;
      camada('esqueleto', visiveis.ossos);
      filtrar();
    },
    restaurar() {
      for (const off of parar) off();
      for (const [outro, visivel] of escondidos) registry.setVisible(outro, visivel);
      if (registry.getBySid(sid)) registry.setVisible(sid, true);
      reaplicarDeslocamento();
      for (const [id, estado] of Object.entries(antes.layers)) camada(id, estado.visible);
      selecionar(antes.sid);
      requestRender();
    },
  };
}
