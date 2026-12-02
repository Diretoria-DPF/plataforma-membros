/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Microscópio: desenho científico das células do esfregaço corado (Giemsa/Wright) em SVG vetorial, em escala real
// (px por µm da objetiva) e com a morfologia que as obras descrevem (jogo-dados.js). Cada célula varia pela semente
// (ângulo dos lóbulos, grânulos), como no microscópio. Sem imagens de terceiros. Expõe window.MicroscopioDesenho.
(function (raiz) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var doc = raiz.document;
  var M = raiz.MicroscopioMotor;

  function s(tag, attrs) {
    var n = doc.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function f(v) { return Math.round(v * 100) / 100; }

  /** Gradientes compartilhados (uma vez por SVG). */
  function defs(svg) {
    var d = s('defs');
    function radial(id, paradas, extra) {
      var g = s('radialGradient', Object.assign({ id: id }, extra || {}));
      paradas.forEach(function (p) { g.appendChild(s('stop', { offset: p[0], 'stop-color': p[1], 'stop-opacity': p[2] == null ? 1 : p[2] })); });
      d.appendChild(g);
    }
    radial('mc-hem', [['0', '#f6c9cf'], ['0.38', '#f2b8c0'], ['0.72', '#e4919d'], ['1', '#d27886']]);
    radial('mc-cit-neu', [['0', '#f3e4ee'], ['1', '#e6cfe0']]);
    radial('mc-cit-eos', [['0', '#f6dccc'], ['1', '#ecc4b0']]);
    radial('mc-cit-bas', [['0', '#e7d6ec'], ['1', '#d3bde0']]);
    radial('mc-cit-lin', [['0', '#c8ddf2'], ['1', '#9cc0e6']]);
    radial('mc-cit-mon', [['0', '#d9dbe8'], ['1', '#b8bfd6']]);
    radial('mc-nuc', [['0', '#7a47a8'], ['0.7', '#5b2f8a'], ['1', '#46216f']]);
    radial('mc-nuc-claro', [['0', '#9a6cc4'], ['0.75', '#7c4da8'], ['1', '#653a92']]);
    radial('mc-fundo', [['0', '#fbf7f4'], ['1', '#efe6e2']]);
    svg.appendChild(d);
  }

  /** Lóbulo nuclear como elipse irregular. */
  function lobulo(g, cx, cy, rx, ry, rot, fill) {
    g.appendChild(s('ellipse', { cx: f(cx), cy: f(cy), rx: f(rx), ry: f(ry), transform: 'rotate(' + f(rot) + ' ' + f(cx) + ' ' + f(cy) + ')', fill: fill || 'url(#mc-nuc)' }));
  }

  function granulos(g, rnd, r, n, raioG, cor, opacidade) {
    for (var i = 0; i < n; i++) {
      var a = rnd() * Math.PI * 2;
      var dist = Math.sqrt(rnd()) * r;
      g.appendChild(s('circle', { cx: f(Math.cos(a) * dist), cy: f(Math.sin(a) * dist), r: f(raioG * (0.7 + rnd() * 0.6)), fill: cor, 'fill-opacity': opacidade == null ? 1 : opacidade }));
    }
  }

  /**
   * Desenha uma célula centrada em (0,0) com diâmetro `d` px. Devolve um <g>. detalhe=false (aumento baixo) omite
   * grânulos e cromatina, como no microscópio.
   */
  function celula(tipo, d, semente, detalhe) {
    var rnd = M.sorteador(semente || 1);
    var r = d / 2;
    var g = s('g', { class: 'mc-cel mc-' + tipo });
    var rot = rnd() * 360;
    if (tipo === 'hemacia') {
      g.appendChild(s('ellipse', { cx: 0, cy: 0, rx: f(r), ry: f(r * (0.93 + rnd() * 0.07)), fill: 'url(#mc-hem)', transform: 'rotate(' + f(rot) + ')' }));
      return g;
    }
    if (tipo === 'plaqueta') {
      var pts = [];
      for (var k = 0; k < 7; k++) { var ang = (k / 7) * Math.PI * 2; var rr = r * (0.7 + rnd() * 0.45); pts.push(f(Math.cos(ang) * rr) + ',' + f(Math.sin(ang) * rr)); }
      g.appendChild(s('polygon', { points: pts.join(' '), fill: '#b39ad0' }));
      if (detalhe) granulos(g, rnd, r * 0.55, 5, Math.max(0.35, r * 0.18), '#6a3d96');
      return g;
    }
    var citoplasma = { neutrofilo: 'mc-cit-neu', eosinofilo: 'mc-cit-eos', basofilo: 'mc-cit-bas', linfocito: 'mc-cit-lin', monocito: 'mc-cit-mon' }[tipo];
    g.appendChild(s('circle', { cx: 0, cy: 0, r: f(r), fill: 'url(#' + citoplasma + ')' }));
    var n = s('g', { transform: 'rotate(' + f(rot) + ')' });
    if (tipo === 'neutrofilo') {
      if (detalhe) granulos(g, rnd, r * 0.92, 90, Math.max(0.25, r * 0.025), '#c9a3c4', 0.7);
      var nl = 3 + Math.floor(rnd() * 3);
      var pontos = [];
      for (var i = 0; i < nl; i++) {
        var a = (i / nl) * Math.PI * 1.55 - 0.8 + rnd() * 0.3;
        pontos.push([Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38]);
      }
      for (var j = 1; j < pontos.length; j++) n.appendChild(s('line', { x1: f(pontos[j - 1][0]), y1: f(pontos[j - 1][1]), x2: f(pontos[j][0]), y2: f(pontos[j][1]), stroke: '#4d2678', 'stroke-width': f(Math.max(0.5, r * 0.06)), 'stroke-linecap': 'round' }));
      pontos.forEach(function (p) { lobulo(n, p[0], p[1], r * (0.27 + rnd() * 0.05), r * (0.21 + rnd() * 0.04), rnd() * 180); });
    } else if (tipo === 'eosinofilo') {
      granulos(g, rnd, r * 0.93, detalhe ? 110 : 45, Math.max(0.45, r * (detalhe ? 0.075 : 0.1)), '#e0663e', detalhe ? 0.9 : 0.7);
      lobulo(n, -r * 0.33, r * 0.05, r * 0.3, r * 0.25, 20);
      lobulo(n, r * 0.33, r * 0.05, r * 0.3, r * 0.25, -20);
      n.appendChild(s('line', { x1: f(-r * 0.08), y1: f(r * 0.05), x2: f(r * 0.08), y2: f(r * 0.05), stroke: '#4d2678', 'stroke-width': f(Math.max(0.5, r * 0.07)) }));
      g.appendChild(n);
      return g;
    } else if (tipo === 'basofilo') {
      lobulo(n, -r * 0.12, 0, r * 0.42, r * 0.34, 10, 'url(#mc-nuc-claro)');
      g.appendChild(n);
      granulos(g, rnd, r * 0.85, detalhe ? 60 : 26, Math.max(0.6, r * (detalhe ? 0.085 : 0.12)), '#2e1550', 0.9);
      return g;
    } else if (tipo === 'linfocito') {
      lobulo(n, r * 0.06, 0, r * 0.83, r * 0.8, 0);
      if (detalhe) granulos(n, rnd, r * 0.65, 40, Math.max(0.3, r * 0.06), '#3a1a5e', 0.55);
    } else if (tipo === 'monocito') {
      if (detalhe) granulos(g, rnd, r * 0.9, 4, Math.max(0.6, r * 0.07), '#eef0f6', 0.9); // vacúolos
      var p = s('path', {
        d: 'M ' + f(-r * 0.62) + ' ' + f(-r * 0.05) +
          ' C ' + f(-r * 0.66) + ' ' + f(-r * 0.62) + ', ' + f(r * 0.5) + ' ' + f(-r * 0.7) + ', ' + f(r * 0.62) + ' ' + f(-r * 0.12) +
          ' C ' + f(r * 0.72) + ' ' + f(r * 0.4) + ', ' + f(r * 0.3) + ' ' + f(r * 0.62) + ', ' + f(r * 0.12) + ' ' + f(r * 0.48) +
          ' C ' + f(r * 0.02) + ' ' + f(r * 0.22) + ', ' + f(-r * 0.12) + ' ' + f(r * 0.2) + ', ' + f(-r * 0.24) + ' ' + f(r * 0.46) +
          ' C ' + f(-r * 0.5) + ' ' + f(r * 0.58) + ', ' + f(-r * 0.6) + ' ' + f(r * 0.28) + ', ' + f(-r * 0.62) + ' ' + f(-r * 0.05) + ' Z',
        fill: 'url(#mc-nuc-claro)',
      });
      n.appendChild(p);
      if (detalhe) granulos(n, rnd, r * 0.45, 25, Math.max(0.3, r * 0.05), '#4a2577', 0.4);
    }
    g.appendChild(n);
    return g;
  }

  /** SVG de uma célula sozinha (rodada de uma célula por vez), em tamanho de 100x. */
  function retrato(tipo, semente, px) {
    var e = M.entidade(tipo);
    var dUm = (e.diametro[0] + e.diametro[1]) / 2;
    var escala = (px * 0.62) / 20; // 20 µm ocupam 62% do quadro: as células mantêm o tamanho relativo entre si
    var svg = s('svg', { viewBox: f(-px / 2) + ' ' + f(-px / 2) + ' ' + px + ' ' + px, class: 'mc-retrato', role: 'img', focusable: 'false' });
    defs(svg);
    svg.appendChild(s('rect', { x: f(-px / 2), y: f(-px / 2), width: px, height: px, fill: 'url(#mc-fundo)' }));
    var rnd = M.sorteador((semente || 1) + 7);
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2 + rnd();
      var dist = (dUm * escala) / 2 + 8 * escala + rnd() * 6 * escala;
      var gh = celula('hemacia', 7.5 * escala, Math.floor(rnd() * 1e9), true);
      gh.setAttribute('transform', 'translate(' + f(Math.cos(a) * dist) + ' ' + f(Math.sin(a) * dist) + ')');
      svg.appendChild(gh);
    }
    svg.appendChild(celula(tipo, dUm * escala, semente, true));
    return svg;
  }

  raiz.MicroscopioDesenho = { s: s, defs: defs, celula: celula, retrato: retrato };
})(typeof window !== 'undefined' ? window : globalThis);
