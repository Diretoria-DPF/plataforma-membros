/**
 * lista-sem-3d.js — o Atlas sem o corpo 3D (MOB-11, flag `listaSem3D`).
 *
 * Quando o aparelho não tem WebGL 2, ou desenha o 3D por software (sem GPU, lento a ponto de travar), o Atlas abre
 * só a busca, o navegador e a ficha de cada estrutura, com o mesmo conteúdo do modo 3D. Um aviso curto explica o
 * motivo; no caso "por software" ele oferece "Tentar o 3D", que guarda a escolha na aba e recarrega.
 *
 * Quem chama (main.js) já leu o conteúdo (contentStore) e montou o shell. Aqui não há renderer, registry nem
 * carregamento de modelos: nada de WebGL é tocado. Texto só por textContent (LaiftDom.h).
 */
import { createSearchBox } from './search-box.js';
import { createNavigator } from './navigator.js';
import { createInfoCard } from './infocard.js';
import { setContent as setSheetContent, snapTo as snapSheetTo } from './sheet.js';
import { TEXTO_AVISO, CHAVE_FORCAR_3D } from './lista-sem-3d-regras.js';

export { motivoListaSem3D } from './lista-sem-3d-regras.js';

const SIDE_PT = { left: 'esquerdo', right: 'direito' };

/**
 * Monta o Atlas em lista.
 * @param {{motivo: string, contentStore: object, bus: object, store: {get: Function, set: Function},
 *          tts?: boolean, storage?: Storage|null, recarregar?: () => void}} deps
 */
export function startListaSem3D({ motivo, contentStore, bus, store, tts = false, storage = null, recarregar = () => window.location.reload() }) {
  const { h } = window.LaiftDom;
  document.body.dataset.sem3d = motivo;

  const labelFor = (sid) => {
    const e = contentStore.getEntry(sid);
    if (!e) return sid;
    const base = e.names.pt || e.names.en || e.names.la || sid;
    const side = SIDE_PT[e.side];
    return side && !/(esquerd|direit)/i.test(base) ? `${base} (${side})` : base;
  };

  // ---- Aviso fixo no topo do conteúdo ----
  const aviso = h('div', { id: 'atlas-sem3d-aviso', className: 'atlas-sem3d-aviso', role: 'status' }, [
    h('p', { className: 'atlas-sem3d-texto', text: TEXTO_AVISO[motivo] || TEXTO_AVISO.software }),
  ]);
  const shell = () => (window.AtlasShell && typeof window.AtlasShell.toggleNavigator === 'function' ? window.AtlasShell : null);
  const verLista = h('button', { type: 'button', className: 'atlas-sem3d-btn atlas-sem3d-ver', text: 'Ver as estruturas' });
  verLista.addEventListener('click', () => { if (shell()) shell().toggleNavigator(); });
  aviso.appendChild(verLista);
  if (motivo === 'software') {
    const tentar = h('button', { type: 'button', className: 'atlas-sem3d-btn atlas-sem3d-tentar', text: 'Tentar o 3D' });
    tentar.addEventListener('click', () => {
      try { if (storage) storage.setItem(CHAVE_FORCAR_3D, '1'); } catch (e) { /* sem storage: recarrega e cai na lista de novo */ }
      recarregar();
    });
    aviso.appendChild(tentar);
  }
  // O aviso ocupa a área do corpo: o layout (navegador à esquerda, ficha à direita) não muda.
  const canvas = document.getElementById('atlas-canvas');
  if (canvas) {
    canvas.setAttribute('aria-label', 'Atlas em lista, sem o corpo em 3D');
    canvas.appendChild(aviso);
  }

  // ---- Ficha ----
  const mobile = () => !window.matchMedia('(min-width: 600px) and (min-height: 600px)').matches;
  const infocard = createInfoCard(document.getElementById('atlas-inspector'), {
    sem3d: true,
    tts,
    onAction: ({ action }) => { if (action === 'more') snapSheetTo('half'); },
  });

  async function abrir(sid) {
    store.set({ selectedSid: sid || null });
    if (!sid) { infocard.clear(); return; }
    const raw = contentStore.getEntry(sid);
    if (!raw) { infocard.clear(); return; }
    const entry = {
      sid,
      names: { pt: labelFor(sid), en: raw.names.en || '', la: raw.names.la || '' },
      nameAssisted: raw.nameSource === 'assistida',
      system: raw.system,
      layer: raw.layer,
      side: raw.side,
    };
    infocard.render(entry, undefined);
    const content = await contentStore.getContent(sid);
    if (store.get().selectedSid !== sid) return;
    infocard.render(entry, content);
    const el = infocard.getElement();
    if (mobile() && el) {
      setSheetContent(h('p', { className: 'atlas-sem3d-peek', text: labelFor(sid) }), el, { label: 'Ficha da estrutura' });
      snapSheetTo('half');
    }
    const live = document.getElementById('atlas-live');
    if (live) live.textContent = `Selecionado: ${labelFor(sid)}`;
  }
  bus.on(bus.EVENTS.STRUCTURE_SELECT, ({ sid }) => { abrir(sid); });

  // ---- Busca e navegador (os mesmos do 3D; todo sistema conta como disponível) ----
  const searchBox = createSearchBox(document.getElementById('atlas-search-slot'), {
    bus,
    getIndex: () => contentStore.getIndex(),
    onOpenSystem: () => {},
    getSex: () => store.get().sex,
  });
  const navContainer = document.getElementById('atlas-left-panel');
  const navigatorApi = navContainer ? createNavigator(navContainer, {
    bus,
    getIndex: () => contentStore.getIndex(),
    isSystemAvailable: () => true,
    onSystemOpen: () => {},
    getSex: () => store.get().sex,
  }) : null;
  // Celular: a faixa do painel inferior explica como abrir uma ficha sem o corpo (o padrão fala em tocar no corpo).
  if (mobile()) {
    setSheetContent(h('div', { className: 'atlas-sem3d-peek-vazio' }, [
      h('p', { className: 'atlas-sem3d-peek', text: 'Escolha uma estrutura' }),
      h('p', { className: 'lm-mini', text: 'Busque pelo nome ou toque em "Ver as estruturas" para abrir a ficha.' }),
    ]), document.createElement('div'), { label: 'Painel do Atlas' });
  }
  // Tablet e desktop: o navegador já abre na lateral. No celular ele cobriria o aviso: abre por "Ver as estruturas".
  if (!mobile() && shell()) shell().toggleNavigator();

  return { abrir, searchBox, navigator: navigatorApi, infocard, labelFor };
}
