/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * lab-areas.js — navegação única entre as áreas do Laboratório (TRA: "módulos escondidos").
 *
 * Antes, Catálogo, Produtos, Reações, Estúdio e Regulação só apareciam como links pequenos dentro da aba Missões da
 * bancada. Agora toda tela do Laboratório mostra a mesma navegação, sempre visível, com a área atual destacada e ida e
 * volta entre elas (a página inicial é areas.html).
 *
 * Como usar: a página inclui <div id="labAreasMount" class="lab-areas--barra|lab-areas--menu"></div> e, com defer,
 * este script e lab-areas.css. Sem configuração por página: a área atual e a profundidade (raiz do Laboratório ou
 * sub-app) saem do próprio endereço. Tudo por createElement/textContent (sem HTML por string), compatível com a CSP 'self'.
 */
(function () {
  'use strict';

  // Ordem fixa das áreas. href relativo à RAIZ do Laboratório; seg = pasta do sub-app (vazio = bancada/raiz).
  var AREAS = [
    { id: 'areas', rotulo: 'Áreas', icone: '🧭', href: 'areas.html', seg: null, arquivo: 'areas.html' },
    { id: 'bancada', rotulo: 'Bancada', icone: '🧪', href: 'index.html', seg: '', arquivo: 'index.html' },
    { id: 'catalogo', rotulo: 'Catálogo', icone: '📚', href: 'substancias/index.html', seg: 'substancias' },
    { id: 'produtos', rotulo: 'Produtos e CQ', icone: '🧴', href: 'produtos/index.html', seg: 'produtos' },
    { id: 'reacoes', rotulo: 'Reações', icone: '⚗️', href: 'reacoes/index.html', seg: 'reacoes' },
    { id: 'studio', rotulo: 'Estúdio 3D', icone: '🧬', href: 'studio/index.html', seg: 'studio' },
    { id: 'regulacao', rotulo: 'Regulação', icone: '📋', href: 'regulacao/index.html', seg: 'regulacao' }
  ];
  var SUBAPPS = ['substancias', 'produtos', 'reacoes', 'studio', 'regulacao'];

  /** Qual segmento de sub-app aparece logo depois de .../laboratorio/ no endereço (ou '' se estiver na raiz). */
  function segmentoAtual(pathname) {
    var m = /\/laboratorio\/([^/]+)\//.exec(pathname || '');
    if (m && SUBAPPS.indexOf(m[1]) !== -1) return m[1];
    return '';
  }

  /** Área atual: areas.html na raiz; senão o sub-app pelo segmento; senão a bancada. */
  function areaAtual(pathname) {
    var seg = segmentoAtual(pathname);
    if (seg) return seg === 'substancias' ? 'catalogo' : seg;
    if (/\/areas\.html$/.test(pathname || '')) return 'areas';
    return 'bancada';
  }

  /** Prefixo para alcançar a raiz do Laboratório a partir da página atual. */
  function prefixoRaiz(pathname) {
    return segmentoAtual(pathname) ? '../' : '';
  }

  function montar(mount, doc, loc) {
    var pathname = (loc && loc.pathname) || '';
    var atual = areaAtual(pathname);
    var prefixo = prefixoRaiz(pathname);
    var menu = mount.classList.contains('lab-areas--menu');

    var nav = doc.createElement('nav');
    nav.className = 'lab-areas' + (menu ? ' lab-areas--menu' : ' lab-areas--barra');
    nav.setAttribute('aria-label', 'Áreas do Laboratório');

    var lista = doc.createElement('ul');
    lista.className = 'lab-areas-lista';
    var listaId = 'labAreasLista';
    lista.id = listaId;

    AREAS.forEach(function (a) {
      var li = doc.createElement('li');
      var link = doc.createElement('a');
      link.className = 'lab-areas-link';
      link.href = prefixo + a.href;
      link.dataset.area = a.id;
      var ic = doc.createElement('span');
      ic.className = 'lab-areas-ico';
      ic.setAttribute('aria-hidden', 'true');
      ic.textContent = a.icone;
      var tx = doc.createElement('span');
      tx.className = 'lab-areas-rot';
      tx.textContent = a.rotulo;
      link.appendChild(ic);
      link.appendChild(tx);
      if (a.id === atual) {
        link.classList.add('lab-areas-atual');
        link.setAttribute('aria-current', 'page');
      }
      li.appendChild(link);
      lista.appendChild(li);
    });

    if (menu) {
      // Forma compacta (bancada/estúdio, layout travado): botão que abre a lista como menu suspenso.
      var botao = doc.createElement('button');
      botao.type = 'button';
      botao.className = 'lab-areas-toggle';
      botao.setAttribute('aria-haspopup', 'true');
      botao.setAttribute('aria-expanded', 'false');
      botao.setAttribute('aria-controls', listaId);
      botao.title = 'Áreas do Laboratório';
      var bico = doc.createElement('span');
      bico.setAttribute('aria-hidden', 'true');
      bico.textContent = '🧭';
      var brot = doc.createElement('span');
      brot.textContent = ' Áreas';
      var bseta = doc.createElement('span');
      bseta.className = 'lab-areas-seta';
      bseta.setAttribute('aria-hidden', 'true');
      bseta.textContent = '▾';
      botao.appendChild(bico);
      botao.appendChild(brot);
      botao.appendChild(bseta);

      // Posiciona a lista logo abaixo do botão, alinhada à direita dele, mas sempre dentro da tela (celular incluso).
      var posicionar = function () {
        var win = (doc.defaultView || window);
        var r = botao.getBoundingClientRect();
        var larg = Math.min(260, win.innerWidth - 16);
        var esq = r.right - larg;
        if (esq + larg > win.innerWidth - 8) esq = win.innerWidth - 8 - larg;
        if (esq < 8) esq = 8;
        lista.style.position = 'fixed';
        lista.style.top = Math.round(r.bottom + 6) + 'px';
        lista.style.left = Math.round(esq) + 'px';
        lista.style.right = 'auto';
        lista.style.width = larg + 'px';
      };
      var fechar = function () { nav.classList.remove('lab-areas-aberto'); botao.setAttribute('aria-expanded', 'false'); };
      var alternar = function () {
        var aberto = nav.classList.toggle('lab-areas-aberto');
        botao.setAttribute('aria-expanded', String(aberto));
        if (aberto && typeof botao.getBoundingClientRect === 'function') posicionar();
      };
      botao.addEventListener('click', function (e) { e.stopPropagation(); alternar(); });
      doc.addEventListener('click', function (e) { if (!nav.contains(e.target)) fechar(); });
      doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') fechar(); });

      nav.appendChild(botao);
      nav.appendChild(lista);
    } else {
      nav.appendChild(lista);
    }

    while (mount.firstChild) mount.removeChild(mount.firstChild);
    mount.appendChild(nav);
  }

  function iniciar() {
    var mount = document.getElementById('labAreasMount');
    if (!mount) return;
    montar(mount, document, window.location);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
  }

  // Export para teste em Node (sem tocar no DOM real).
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AREAS: AREAS, SUBAPPS: SUBAPPS, segmentoAtual: segmentoAtual, areaAtual: areaAtual, prefixoRaiz: prefixoRaiz, montar: montar };
  }
})();
