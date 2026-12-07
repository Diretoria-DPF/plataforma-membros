/**
 * arvore-nervos.js — painel com a árvore de ramos do sistema nervoso (carregado sob demanda).
 * ---------------------------------------------------------------------------
 * `role="tree"` com um único item no Tab (setas, Home, End, Enter, Espaço, Esc) e busca por nome em
 * português ou inglês. Nó com estrutura 3D correspondente seleciona e enquadra; sem, só mostra o nome.
 * Texto só por LaiftDom.h (textContent).
 */
import { chaveEn, indexarArvore, filtrar, linhasVisiveis, acaoDaTecla } from './arvore-nervos-regras.js';

/**
 * @param {Object} p
 * @param {{raiz: string, nos: Array, fontes?: Array}} p.dados data/atlas/nervos/arvore.json
 * @param {Map<string, string>} p.modelos chave do nome em inglês → sid
 * @param {(sid: string) => void} p.onModelo
 * @param {() => void} p.onClose
 */
export function criarArvoreNervos({ dados, modelos, onModelo, onClose }) {
  const { h } = window.LaiftDom;
  const arv = indexarArvore(dados);
  const itens = new Map(); // id → { li, linha, grupo }
  let abertos = new Set([arv.raiz]);
  let abertosBusca = new Set();
  let busca = null;
  let atual = arv.raiz;

  const expandidos = () => (busca ? abertosBusca : abertos);
  const sidDe = (no) => modelos.get(chaveEn(no.nome_en)) || null;

  function criarItem(id, nivel, posicao, total) {
    const no = arv.porId.get(id);
    const sid = sidDe(no);
    const temFilhos = no.filhos.length > 0;
    const idLinha = `atlas-arvore-no-${id}`;
    const seta = h('span', { className: 'atlas-arvore-seta', 'aria-hidden': 'true' });
    const linha = h('div', { id: idLinha, className: 'atlas-arvore-linha' }, [
      seta,
      h('span', { className: 'atlas-arvore-texto' }, [
        h('span', { className: 'atlas-arvore-nome', text: no.nome_pt }),
        h('span', { className: 'atlas-arvore-meta' }, [
          no.nivel,
          no.nome_en ? ' · ' : null,
          no.nome_en ? h('span', { lang: 'en', text: no.nome_en }) : null,
        ]),
      ]),
      h('span', { className: sid ? 'atlas-arvore-3d' : 'atlas-arvore-sem3d', text: sid ? 'ver no 3D' : 'sem modelo 3D' }),
    ]);
    const grupo = temFilhos
      ? h('ul', { role: 'group' }, no.filhos.map((f, i) => criarItem(f, nivel + 1, i + 1, no.filhos.length)))
      : null;
    const li = h('li', {
      role: 'treeitem', tabindex: '-1', 'aria-labelledby': idLinha,
      'aria-level': String(nivel), 'aria-posinset': String(posicao), 'aria-setsize': String(total),
      dataset: { no: id, sid: sid || '' },
    }, [linha, grupo]);
    linha.addEventListener('click', (evt) => {
      focar(id);
      if (evt.target === seta && temFilhos) alternar(id);
      else ativar(id);
    });
    itens.set(id, { li, linha, grupo });
    return li;
  }

  const arvore = h('ul', { className: 'atlas-arvore-lista', role: 'tree', 'aria-label': 'Ramos do sistema nervoso' },
    [criarItem(arv.raiz, 1, 1, 1)]);
  const campo = h('input', {
    type: 'search', className: 'atlas-arvore-busca', placeholder: 'Buscar nervo ou ramo',
    'aria-label': 'Buscar nervo ou ramo', autocomplete: 'off',
  });
  const status = h('p', { className: 'atlas-arvore-status', role: 'status' });
  const fechar = h('button', {
    type: 'button', className: 'atlas-arvore-fechar', 'aria-label': 'Fechar árvore dos nervos', text: '×',
    onClick: () => onClose(),
  });
  const fontes = h('p', { className: 'atlas-arvore-fontes' }, [
    `Fontes: ${(dados.fontes || []).map((f) => `${f.nome} (${f.licenca})`).join('; ')}`,
  ]);
  const elemento = h('div', { className: 'atlas-arvore', role: 'dialog', 'aria-label': 'Árvore dos nervos' }, [
    h('div', { className: 'atlas-arvore-topo' }, [h('h2', { className: 'atlas-arvore-titulo', text: 'Árvore dos nervos' }), fechar]),
    campo, status, arvore, fontes,
  ]);

  function atualizar() {
    const aberto = expandidos();
    for (const [id, { li, grupo }] of itens) {
      li.hidden = !!busca && !busca.visiveis.has(id);
      if (grupo) {
        grupo.hidden = !aberto.has(id);
        li.setAttribute('aria-expanded', String(aberto.has(id)));
      }
    }
    const linhas = linhasVisiveis(arv, aberto, busca && busca.visiveis);
    if (!linhas.includes(atual)) atual = linhas[0] || arv.raiz;
    for (const [id, { li }] of itens) li.tabIndex = id === atual ? 0 : -1;
  }

  function focar(id) {
    atual = id;
    atualizar();
    const { li, linha } = itens.get(id);
    li.focus({ preventScroll: true });
    linha.scrollIntoView({ block: 'nearest' });
  }

  function definirAberto(id, abrir) {
    const novo = new Set(expandidos());
    if (abrir) novo.add(id); else novo.delete(id);
    if (busca) abertosBusca = novo; else abertos = novo;
    atualizar();
  }
  const alternar = (id) => definirAberto(id, !expandidos().has(id));

  function ativar(id) {
    const no = arv.porId.get(id);
    const sid = sidDe(no);
    if (sid) onModelo(sid);
    else if (no.filhos.length) alternar(id);
  }

  campo.addEventListener('input', () => {
    busca = filtrar(arv, campo.value);
    abertosBusca = busca ? busca.abertos : new Set();
    status.textContent = !busca ? '' : busca.achados === 0 ? 'Nada encontrado.'
      : `${busca.achados} ${busca.achados === 1 ? 'resultado' : 'resultados'}`;
    arvore.hidden = !!busca && busca.achados === 0;
    atualizar();
  });

  arvore.addEventListener('keydown', (evt) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
    if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); ativar(atual); return; }
    const acao = acaoDaTecla(arv, linhasVisiveis(arv, expandidos(), busca && busca.visiveis), expandidos(), atual, evt.key);
    if (!/^(Arrow|Home$|End$)/.test(evt.key)) return;
    evt.preventDefault();
    if (!acao) return;
    if (acao.foco) focar(acao.foco);
    else definirAberto(acao.abrir || acao.fechar, !!acao.abrir);
  });

  elemento.addEventListener('keydown', (evt) => {
    if (evt.key !== 'Escape') return;
    evt.stopPropagation();
    evt.preventDefault();
    // Esc na busca preenchida limpa o campo; de novo, fecha.
    if (evt.target === campo && campo.value) { campo.value = ''; campo.dispatchEvent(new Event('input')); return; }
    onClose();
  });

  atualizar();
  return { elemento, focarAtual: () => focar(atual) };
}
