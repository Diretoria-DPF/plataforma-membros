/**
 * arvore-nervos-entry.js — ponto de entrada da árvore dos nervos.
 * ---------------------------------------------------------------------------
 * No boot entra só o botão da barra de ferramentas, visível enquanto o sistema nervoso está em uso
 * (camada Nervos ligada ou estrutura nervosa selecionada). O painel (arvore-nervos.js), o CSS e os
 * dados chegam na primeira abertura.
 */
import { usaSistemaNervoso, indexarModelos } from './arvore-nervos-regras.js';

const CSS_HREF = new URL('../../css/arvore-nervos.css', import.meta.url).href;

function carregarCss() {
  if (document.querySelector('link[data-atlas-arvore]')) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = window.LaiftDom.h('link', { rel: 'stylesheet', href: CSS_HREF, 'data-atlas-arvore': '' });
    link.addEventListener('load', () => resolve());
    link.addEventListener('error', () => { link.remove(); reject(new Error(`falha em ${CSS_HREF}`)); });
    document.head.appendChild(link);
  });
}

/**
 * @param {Object} deps
 * @param {{ get: Function, subscribe: Function }} deps.store
 * @param {{ getIndex: Function, getEntry: Function }} deps.contentStore
 * @param {() => Promise<object>} deps.loadData
 * @param {(sid: string) => void} deps.selecionar
 * @param {(name: string, el: Element) => void} deps.registerPanel
 * @param {(message: string) => void} deps.avisar
 */
export function mountArvoreNervos({ store, contentStore, loadData, selecionar, registerPanel, avisar }) {
  const camadas = document.getElementById('atlas-toolbar-layers');
  if (!camadas) return;
  const { h } = window.LaiftDom;
  let carregando = null;
  let painel = null;

  const botao = h('button', {
    type: 'button', id: 'atlas-toolbar-nervos', title: 'Árvore dos nervos',
    'aria-pressed': 'false', style: { order: camadas.style.order },
  }, [
    h('span', { className: 'atlas-tool-glyph', 'aria-hidden': 'true', text: '├' }),
    h('span', { className: 'atlas-tool-label', text: 'Árvore dos nervos' }),
  ]);
  camadas.after(botao);

  const aberto = () => !!painel && !painel.elemento.hidden;
  const sincronizar = () => {
    botao.hidden = !aberto() && !usaSistemaNervoso(store.get(), (sid) => contentStore.getEntry(sid));
    botao.setAttribute('aria-pressed', String(aberto()));
  };

  function fechar() {
    painel.elemento.hidden = true;
    sincronizar();
    if (!botao.hidden) botao.focus();
  }

  async function carregar() {
    const [ui, dados] = await Promise.all([import('./arvore-nervos.js'), loadData(), carregarCss()]);
    painel = ui.criarArvoreNervos({
      dados,
      modelos: indexarModelos(contentStore.getIndex()),
      onClose: fechar,
      onModelo: (sid) => {
        // No celular o painel sai da frente para o 3D e a ficha aparecerem.
        if (!window.matchMedia('(min-width: 600px) and (min-height: 600px)').matches) fechar();
        selecionar(sid);
      },
    });
    registerPanel('nervos', painel.elemento);
  }

  botao.addEventListener('click', async () => {
    if (aberto()) { fechar(); return; }
    try {
      if (!painel) await (carregando || (carregando = carregar()));
    } catch (err) {
      carregando = null; // permite tentar de novo (ex.: sem rede)
      console.warn('[atlas] árvore dos nervos não carregou:', err);
      avisar('Não foi possível abrir a árvore dos nervos. Tente de novo.');
      return;
    }
    painel.elemento.hidden = false;
    sincronizar();
    painel.focarAtual();
  });

  store.subscribe((s) => s.layers, sincronizar);
  store.subscribe((s) => s.selectedSid, sincronizar);
  sincronizar();
}
