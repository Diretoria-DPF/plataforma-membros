/**
 * corpo.js — nível 1 das escalas: o nervo mediano no próprio Atlas.
 * ---------------------------------------------------------------------------
 * Prepara a cena (nervos e esqueleto, sem o que cobre o braço), seleciona o
 * nervo mediano do mesmo lado da estrutura de origem e devolve tudo como estava
 * ao fechar. Não desenha nada: usa o motor que já está na tela.
 */

const CAMADAS_NIVEL = Object.freeze({ pele: false, fascias: false, musculos: false, visceras: false, vasos: false, linfatico: false, nervos: true, esqueleto: true });

export function criarCorpo({ store, contentStore, sidOrigem, bus, events, registry, engine, requestRender }) {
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

  return {
    sid,
    entrar() {
      for (const [id, visivel] of Object.entries(CAMADAS_NIVEL)) camada(id, visivel);
      selecionar(sid);
    },
    /** O sistema nervoso já chegou e o nervo está na cena? */
    pronto: () => !!registry.getBySid(sid),
    enquadrar() {
      if (registry.getBySid(sid)) engine.focusSid(sid, { animate: true });
    },
    zoom: (fator) => bus.emit('view:zoom', { factor: fator }),
    /** @param {{mediano: boolean, ossos: boolean}} visiveis chaves da árvore */
    aplicar(visiveis) {
      camada('esqueleto', visiveis.ossos);
      if (registry.getBySid(sid)) registry.setVisible(sid, visiveis.mediano);
      requestRender();
    },
    restaurar() {
      if (registry.getBySid(sid)) registry.setVisible(sid, true);
      for (const [id, estado] of Object.entries(antes.layers)) camada(id, estado.visible);
      selecionar(antes.sid);
      requestRender();
    },
  };
}
