/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Emblema animado da LAIFT para as telas de carregamento (abertura, módulo abrindo, Guia respondendo).
// O desenho e o visual são os das telas de erro (gerados por scripts/gerar-emblema.mjs), no modo "carregamento":
// já formado, só com os ciclos sutis; parado e completo com prefers-reduced-motion.
// Carrega sob demanda: o CSS entra por <link> e o SVG por fetch + DOMParser + importNode na primeira vez
// (nada de innerHTML; CSP sem inline). Depois, cada emblema novo é um clone. Decorativo (aria-hidden).
// Expõe window.LaiftEmblema (ou module.exports, no Node).
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var scriptSrc = (root.document && root.document.currentScript && root.document.currentScript.src) || '';
  var cache = { svg: null, pedido: null, css: false };

  /** Pasta do componente (a do próprio script); serve de base para o SVG, o CSS e o selo. */
  function base(src) {
    try { return new URL('./', src || scriptSrc || root.location.href).href; } catch (e) { return 'modulos/shared/emblema/'; }
  }

  function garantirCss(doc, b) {
    if (cache.css || !doc.head) return;
    cache.css = true;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = b + 'emblema.css';
    link.setAttribute('data-laift-emblema', '');
    doc.head.appendChild(link);
  }

  /** Lê o SVG uma vez; promessa com o elemento <svg> já validado (ou null se não deu). */
  function carregarSvg(doc, b) {
    if (cache.svg) return Promise.resolve(cache.svg);
    if (cache.pedido) return cache.pedido;
    if (typeof root.fetch !== 'function' || typeof root.DOMParser !== 'function') return Promise.resolve(null);
    cache.pedido = root.fetch(b + 'emblema.svg', { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('emblema ' + r.status);
      return r.text();
    }).then(function (texto) {
      var parsed = new root.DOMParser().parseFromString(texto, 'image/svg+xml');
      var svg = parsed.documentElement;
      if (!svg || svg.namespaceURI !== SVG_NS || svg.nodeName.toLowerCase() !== 'svg') return null;
      if (svg.querySelector('script, foreignObject')) return null; // só desenho
      cache.svg = svg;
      return svg;
    }).catch(function () { cache.pedido = null; return null; });
    return cache.pedido;
  }

  /**
   * Cria o emblema já no lugar (a caixa reserva o espaço); o desenho entra quando o SVG chegar.
   * opts.classe: classe extra (o tamanho vem do CSS de quem usa; padrão 160 px). opts.selo: false tira o selo da base.
   * Devolve o elemento <span class="laift-emblema">.
   */
  function criar(doc, opts) {
    opts = opts || {};
    var b = base(opts.base);
    garantirCss(doc, b);
    var caixa = doc.createElement('span');
    caixa.className = 'laift-emblema' + (opts.classe ? ' ' + opts.classe : '');
    caixa.setAttribute('aria-hidden', 'true');
    carregarSvg(doc, b).then(function (svg) {
      if (!svg) { caixa.classList.add('laift-emblema-vazio'); return; }
      caixa.insertBefore(doc.importNode(svg, true), caixa.firstChild);
      caixa.classList.add('laift-emblema-pronto');
    });
    if (opts.selo !== false) {
      var marca = doc.createElement('img');
      marca.className = 'laift-emblema-marca';
      marca.setAttribute('src', b + '../../cracha/laift-marca-200.webp');
      marca.setAttribute('alt', '');
      marca.setAttribute('width', '68');
      marca.setAttribute('height', '68');
      marca.setAttribute('decoding', 'async');
      caixa.appendChild(marca);
    }
    return caixa;
  }

  /** Busca o SVG e o CSS antes de precisar (ex.: ao tocar num módulo), sem criar nada na tela. */
  function preparar(doc) {
    var b = base();
    garantirCss(doc || root.document, b);
    return carregarSvg(doc || root.document, b);
  }

  var api = { criar: criar, preparar: preparar, _base: base };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftEmblema = api;
})(typeof window !== 'undefined' ? window : globalThis);
