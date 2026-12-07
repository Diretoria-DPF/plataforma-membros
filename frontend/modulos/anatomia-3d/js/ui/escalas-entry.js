/**
 * escalas-entry.js — ponto de entrada do "Atlas em escalas".
 * ---------------------------------------------------------------------------
 * No boot entra só o botão "Ver em escalas" da barra, visível enquanto uma
 * estrutura do sistema nervoso está selecionada (a ficha tem o mesmo botão).
 * Visor, cenas, CSS e textos chegam por import dinâmico na primeira abertura.
 */

const CSS_HREF = new URL('../../css/escalas.css', import.meta.url).href;

/** "Ver em escalas" existe para estruturas do sistema nervoso. */
export const temEscalas = (entry) => !!entry && entry.system === 'nervoso';

function carregarCss() {
  if (document.querySelector('link[data-atlas-escalas]')) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = window.LaiftDom.h('link', { rel: 'stylesheet', href: CSS_HREF, 'data-atlas-escalas': '' });
    link.addEventListener('load', () => resolve());
    link.addEventListener('error', () => { link.remove(); reject(new Error(`falha em ${CSS_HREF}`)); });
    document.head.appendChild(link);
  });
}

/**
 * @param {Object} deps
 * @param {{ get: Function, set: Function, subscribe: Function }} deps.store
 * @param {Object} deps.contentStore
 * @param {() => Promise<object>} deps.loadData textos e fontes (data/atlas/escalas/sinapse.json)
 * @param {() => Promise<object>} deps.loadMolecular data/atlas/molecular/nervoso.json
 * @param {Object} deps.atlas o que o nível 1 usa do Atlas (ver js/escalas/corpo.js)
 * @param {(message: string) => void} deps.avisar
 * @param {() => boolean} deps.reducedMotion
 * @returns {{ abrir: (sid: string) => Promise<void> }}
 */
export function mountEscalas({ store, contentStore, loadData, loadMolecular, atlas, avisar, reducedMotion }) {
  const { h } = window.LaiftDom;
  let carregando = null;
  let aberto = null;

  async function carregar() {
    const [visor, corpo, dados, molecular] = await Promise.all([
      import('../escalas/visor.js'),
      import('../escalas/corpo.js'),
      loadData(),
      loadMolecular().catch(() => ({ itens: [] })), // sem o catálogo, só faltam os links extras
      carregarCss(),
    ]);
    return { visor, corpo, dados, molecular };
  }

  async function abrir(sid) {
    if (aberto) return;
    let pacote;
    try {
      pacote = await (carregando || (carregando = carregar()));
    } catch (err) {
      carregando = null; // permite tentar de novo (ex.: sem rede)
      console.warn('[atlas] escalas não carregou:', err);
      avisar('Não foi possível abrir a vista em escalas. Tente de novo.');
      return;
    }
    if (aberto) return;
    const voltarPara = document.activeElement;
    aberto = pacote.visor.criarVisor({
      dados: pacote.dados,
      molecular: pacote.molecular,
      corpo: pacote.corpo.criarCorpo({ store, contentStore, sidOrigem: sid, ...atlas }),
      reducedMotion,
      onFechar: () => {
        aberto = null;
        const alvo = voltarPara && voltarPara.isConnected ? voltarPara : botao;
        if (alvo && alvo.focus) alvo.focus({ preventScroll: true });
      },
    });
  }

  const botao = h('button', { type: 'button', id: 'atlas-toolbar-escalas', title: 'Ver em escalas' }, [
    h('span', { className: 'atlas-tool-glyph', 'aria-hidden': 'true', text: '⊕' }),
    h('span', { className: 'atlas-tool-label', text: 'Ver em escalas' }),
  ]);
  const camadas = document.getElementById('atlas-toolbar-layers');
  if (camadas) {
    botao.style.order = camadas.style.order;
    camadas.after(botao);
  }
  botao.addEventListener('click', () => abrir(store.get().selectedSid));
  const sincronizar = () => {
    const sid = store.get().selectedSid;
    botao.hidden = !temEscalas(sid ? contentStore.getEntry(sid) : null);
  };
  store.subscribe((s) => s.selectedSid, sincronizar);
  sincronizar();

  return { abrir };
}
