/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Microscópio, etapas M2 a M4: desenho científico em SVG de cada estrutura (jogo-dados-areas.js), em escala (o campo
// visível em µm ou nm vira a largura do desenho) e com a barra de escala, no fundo de cada técnica (lugol, Giemsa,
// sedimento a fresco, Gram, Ziehl-Neelsen, tinta da China, cultura em contraste de fase, microscopia eletrônica).
// A forma segue as pistas e as obras citadas. Sem imagens de terceiros. Expõe window.MicroscopioDesenhoAreas.
(function (raiz) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var doc = raiz.document;
  var J = raiz.MicroscopioMotor;
  var A = raiz.MicroscopioAreas;

  function s(tag, attrs) {
    var n = doc.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function f(v) { return Math.round(v * 100) / 100; }
  function add(g, tag, attrs) { var n = s(tag, attrs); g.appendChild(n); return n; }
  function estrutura(id) { return A.ESTRUTURAS.filter(function (e) { return e.id === id; })[0]; }

  // Fundo de cada técnica: [cor do centro, cor da borda].
  var FUNDOS = {
    fezes: ['#efe2b4', '#d9bf7a'], sangue: ['#fbf4f2', '#efe2df'], urina: ['#f1f5f7', '#dfe7ec'], gram: ['#fbf1f3', '#efdde2'],
    zn: ['#d7e6f3', '#a9c4de'], tinta: ['#2b282c', '#141215'], cultura: ['#e4e6df', '#c9cdc2'], me: ['#5a5a5a', '#3a3a3a'], koh: ['#f1f3ee', '#dde2d6'],
  };
  var FUNDO_DE = {
    ascaris: 'fezes', ancilostomideo: 'fezes', trichuris: 'fezes', enterobius: 'urina', schistosoma: 'fezes', taenia: 'fezes',
    'giardia-cisto': 'fezes', 'giardia-trofozoito': 'urina', 'entamoeba-cisto': 'fezes', strongyloides: 'fezes',
    plasmodium: 'sangue', trypanosoma: 'sangue',
    'cocos-cachos': 'gram', 'cocos-cadeias': 'gram', 'diplococos-neg': 'gram', 'bacilos-neg': 'gram', 'bacilos-pos': 'gram',
    baar: 'zn', candida: 'gram', hifas: 'koh', cryptococcus: 'tinta', sincicio: 'cultura', arredondamento: 'cultura', coronavirus: 'me',
  };

  var contador = 0;
  function fundo(svg, id, px, rnd) {
    var tipo = FUNDO_DE[id] || 'urina';
    var cores = FUNDOS[tipo];
    var d = add(svg, 'defs', {});
    var gid = 'mca-fundo-' + (++contador); // um id por desenho: dois SVGs na mesma página não trocam de fundo
    var gr = add(d, 'radialGradient', { id: gid });
    add(gr, 'stop', { offset: '0', 'stop-color': cores[0] });
    add(gr, 'stop', { offset: '1', 'stop-color': cores[1] });
    add(svg, 'rect', { width: px, height: px, fill: 'url(#' + gid + ')' });
    // Detritos discretos (fezes e sedimento) ou grão da tinta: o campo nunca é liso.
    var nDet = tipo === 'fezes' ? 26 : tipo === 'tinta' ? 60 : tipo === 'urina' || tipo === 'koh' ? 10 : 0;
    for (var i = 0; i < nDet; i++) {
      var cor = tipo === 'tinta' ? '#3c383d' : tipo === 'fezes' ? '#b99a55' : '#c9d2d8';
      add(svg, 'circle', { cx: f(rnd() * px), cy: f(rnd() * px), r: f(0.6 + rnd() * (tipo === 'fezes' ? 3 : 1.6)), fill: cor, opacity: f(0.35 + rnd() * 0.4) });
    }
    return tipo;
  }

  function hemacias(g, k, px, rnd, n, evitar) {
    var lista = [];
    for (var t = 0; lista.length < n && t < 400; t++) {
      var r = (3.6 + rnd() * 0.3) * k;
      var x = r + rnd() * (px - 2 * r);
      var y = r + rnd() * (px - 2 * r);
      var ok = lista.every(function (h) { return Math.hypot(h.x - x, h.y - y) > (h.r + r) * 0.98; });
      if (evitar) ok = ok && Math.hypot(x - px / 2, y - px / 2) > evitar + r;
      if (!ok) continue;
      lista.push({ x: x, y: y, r: r });
      add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: '#efb3bd', stroke: '#d98d9a', 'stroke-width': f(Math.max(0.6, r * 0.08)) });
      add(g, 'circle', { cx: f(x), cy: f(y), r: f(r * 0.4), fill: '#f8d6dc', opacity: '0.8' });
    }
    return lista;
  }

  function regua(svg, px, campo, unidade, escuro) {
    var opcoes = unidade === 'nm' ? [50, 100, 200] : [1, 2, 5, 10, 20, 50, 100];
    var alvo = campo / 4;
    var valor = opcoes.reduce(function (a, b) { return Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a; });
    var w = valor / campo * px;
    var x = px - w - 12;
    var y = px - 14;
    var cor = escuro ? '#ffffff' : '#1f2328';
    var g = add(svg, 'g', { 'aria-hidden': 'true' });
    add(g, 'rect', { x: f(x - 4), y: f(y - 16), width: f(w + 8), height: 24, rx: 4, fill: escuro ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.75)' });
    add(g, 'line', { x1: f(x), y1: y, x2: f(x + w), y2: y, stroke: cor, 'stroke-width': 3 });
    var t = add(g, 'text', { x: f(x + w / 2), y: y - 5, 'text-anchor': 'middle', 'font-size': 11, 'font-family': 'system-ui, sans-serif', fill: cor, 'font-weight': 700 });
    t.textContent = valor + ' ' + unidade;
  }

  // ------------------------------------------------------------------ parasitologia
  var P = {
    ascaris: function (g, c, L, k, rnd) {
      var rx = L / 2, ry = L * 0.38;
      for (var i = 0; i < 44; i++) {
        var a = i / 44 * Math.PI * 2;
        add(g, 'circle', { cx: f(c + Math.cos(a) * rx), cy: f(c + Math.sin(a) * ry), r: f(L * 0.05 + rnd() * L * 0.015), fill: '#9c6522' });
      }
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx), ry: f(ry), fill: '#b27a30' });
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx * 0.8), ry: f(ry * 0.76), fill: '#d6ad62' });
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx * 0.68), ry: f(ry * 0.62), fill: '#a87f45' });
      for (var j = 0; j < 30; j++) add(g, 'circle', { cx: f(c + (rnd() - 0.5) * rx * 1.1), cy: f(c + (rnd() - 0.5) * ry * 1), r: f(L * 0.02), fill: '#8a6230', opacity: '0.6' });
    },
    ancilostomideo: function (g, c, L, k, rnd) {
      var rx = L / 2, ry = L * 0.29;
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx), ry: f(ry), fill: '#f4f0dc', stroke: '#7c7a62', 'stroke-width': f(Math.max(1, L * 0.012)) });
      var n = 4 + Math.floor(rnd() * 5);
      for (var i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2 + rnd();
        var d = L * 0.1;
        add(g, 'circle', { cx: f(c + Math.cos(a) * d), cy: f(c + Math.sin(a) * d * 0.75), r: f(L * 0.11), fill: '#a99f86', stroke: '#857a62', 'stroke-width': 1 });
      }
    },
    trichuris: function (g, c, L) {
      var rx = L / 2 * 0.86, ry = L * 0.22;
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx), ry: f(ry), fill: '#94571f' });
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx * 0.86), ry: f(ry * 0.72), fill: '#c88a43' });
      [-1, 1].forEach(function (lado) {
        add(g, 'ellipse', { cx: f(c + lado * rx * 1.02), cy: c, rx: f(L * 0.07), ry: f(ry * 0.5), fill: '#f3e7c1', stroke: '#b59456', 'stroke-width': 1.2 });
      });
    },
    enterobius: function (g, c, L) {
      var w = L, h = L * 0.45, x0 = c - w / 2, y0 = c - h / 2;
      var d = 'M' + f(x0) + ',' + f(y0 + h) + ' L' + f(x0 + w) + ',' + f(y0 + h) + ' Q' + f(x0 + w * 1.05) + ',' + f(y0 - h * 0.15) + ' ' + f(x0 + w / 2) + ',' + f(y0) + ' Q' + f(x0 - w * 0.05) + ',' + f(y0 - h * 0.15) + ' ' + f(x0) + ',' + f(y0 + h) + 'Z';
      add(g, 'path', { d: d, fill: '#f5f2e2', stroke: '#6e6b55', 'stroke-width': f(Math.max(1.2, L * 0.02)) });
      add(g, 'path', { d: d, fill: 'none', stroke: '#9f9b80', 'stroke-width': 1, transform: 'translate(' + f(c) + ' ' + f(c) + ') scale(0.9) translate(' + f(-c) + ' ' + f(-c) + ')' });
      add(g, 'path', { d: 'M' + f(c - w * 0.3) + ',' + f(c + h * 0.25) + ' q' + f(w * 0.2) + ',' + f(-h * 0.6) + ' ' + f(w * 0.45) + ',' + f(-h * 0.1) + ' q' + f(w * 0.1) + ',' + f(h * 0.3) + ' ' + f(-w * 0.15) + ',' + f(h * 0.35), fill: 'none', stroke: '#8d8770', 'stroke-width': f(L * 0.08), 'stroke-linecap': 'round', opacity: '0.75' });
    },
    schistosoma: function (g, c, L, k, rnd) {
      var rx = L / 2, ry = L * 0.29;
      add(g, 'path', { d: 'M' + f(c + rx * 0.45) + ',' + f(c - ry * 0.92) + ' l' + f(L * 0.08) + ',' + f(-L * 0.14) + ' l' + f(L * 0.02) + ',' + f(L * 0.16) + 'Z', fill: '#c9a96a', stroke: '#8a6f3c', 'stroke-width': 1 });
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx), ry: f(ry), fill: '#e9d49a', stroke: '#9b7f45', 'stroke-width': f(Math.max(1, L * 0.008)) });
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx * 0.78), ry: f(ry * 0.7), fill: '#d9bd7b', opacity: '0.85' });
      for (var j = 0; j < 26; j++) add(g, 'circle', { cx: f(c + (rnd() - 0.5) * rx * 1.3), cy: f(c + (rnd() - 0.5) * ry * 1.1), r: f(L * 0.012), fill: '#9d8350' });
    },
    taenia: function (g, c, L) {
      var r = L / 2;
      add(g, 'circle', { cx: c, cy: c, r: f(r), fill: '#6c4521' });
      for (var i = 0; i < 48; i++) {
        var a = i / 48 * Math.PI * 2;
        add(g, 'line', { x1: f(c + Math.cos(a) * r * 0.72), y1: f(c + Math.sin(a) * r * 0.72), x2: f(c + Math.cos(a) * r * 0.97), y2: f(c + Math.sin(a) * r * 0.97), stroke: '#a3743f', 'stroke-width': 1 });
      }
      add(g, 'circle', { cx: c, cy: c, r: f(r * 0.68), fill: '#c99b5c' });
      for (var h = 0; h < 6; h++) {
        var b = -Math.PI / 2 + (h - 2.5) * 0.28;
        add(g, 'line', { x1: f(c + Math.cos(b) * r * 0.15), y1: f(c + Math.sin(b) * r * 0.15 + r * 0.1), x2: f(c + Math.cos(b) * r * 0.45), y2: f(c + Math.sin(b) * r * 0.45 + r * 0.1), stroke: '#5a3c1c', 'stroke-width': 1.4, 'stroke-linecap': 'round' });
      }
    },
    'giardia-cisto': function (g, c, L) {
      var rx = L / 2, ry = L * 0.34;
      add(g, 'ellipse', { cx: c, cy: c, rx: f(rx), ry: f(ry), fill: '#f2e6b6', stroke: '#9a8a4f', 'stroke-width': f(Math.max(1, L * 0.02)) });
      [[-0.32, -0.32], [-0.32, 0.32], [-0.05, -0.32], [-0.05, 0.32]].forEach(function (p) {
        add(g, 'ellipse', { cx: f(c + p[0] * rx), cy: f(c + p[1] * ry), rx: f(L * 0.06), ry: f(L * 0.05), fill: '#8b6f2e' });
      });
      add(g, 'line', { x1: f(c - rx * 0.5), y1: c, x2: f(c + rx * 0.7), y2: c, stroke: '#a08549', 'stroke-width': 1.2 });
      add(g, 'line', { x1: f(c - rx * 0.4), y1: f(c + ry * 0.1), x2: f(c + rx * 0.6), y2: f(c + ry * 0.12), stroke: '#a08549', 'stroke-width': 1 });
    },
    'giardia-trofozoito': function (g, c, L) {
      var h = L, w = L * 0.6;
      var d = 'M' + f(c) + ',' + f(c - h / 2) + ' C' + f(c + w * 0.75) + ',' + f(c - h / 2) + ' ' + f(c + w * 0.45) + ',' + f(c + h * 0.25) + ' ' + f(c) + ',' + f(c + h / 2) + ' C' + f(c - w * 0.45) + ',' + f(c + h * 0.25) + ' ' + f(c - w * 0.75) + ',' + f(c - h / 2) + ' ' + f(c) + ',' + f(c - h / 2) + 'Z';
      add(g, 'path', { d: d, fill: '#e5e9ef', stroke: '#7c8796', 'stroke-width': f(Math.max(1, L * 0.02)) });
      [-1, 1].forEach(function (l) { add(g, 'ellipse', { cx: f(c + l * w * 0.18), cy: f(c - h * 0.2), rx: f(L * 0.07), ry: f(L * 0.09), fill: '#5e6b7e' }); });
      add(g, 'ellipse', { cx: c, cy: f(c - h * 0.12), rx: f(w * 0.38), ry: f(h * 0.28), fill: 'none', stroke: '#9aa3b0', 'stroke-width': 1 });
      [-1, 1].forEach(function (l) { add(g, 'path', { d: 'M' + f(c + l * w * 0.05) + ',' + f(c + h * 0.45) + ' q' + f(l * w * 0.2) + ',' + f(h * 0.15) + ' ' + f(l * w * 0.1) + ',' + f(h * 0.3), fill: 'none', stroke: '#7c8796', 'stroke-width': 1 }); });
    },
    'entamoeba-cisto': function (g, c, L) {
      var r = L / 2;
      add(g, 'circle', { cx: c, cy: c, r: f(r), fill: '#f0e3ad', stroke: '#9a8a4f', 'stroke-width': f(Math.max(1, L * 0.02)) });
      [[-0.35, -0.3], [0.32, -0.28], [-0.3, 0.33], [0.3, 0.32]].forEach(function (p) {
        add(g, 'circle', { cx: f(c + p[0] * r), cy: f(c + p[1] * r), r: f(r * 0.2), fill: 'none', stroke: '#7d6630', 'stroke-width': 1.4 });
        add(g, 'circle', { cx: f(c + p[0] * r), cy: f(c + p[1] * r), r: f(r * 0.04), fill: '#5c4a1f' });
      });
      add(g, 'rect', { x: f(c - r * 0.35), y: f(c - r * 0.06), width: f(r * 0.7), height: f(r * 0.13), rx: f(r * 0.06), fill: '#7d6630', opacity: '0.7' });
    },
    strongyloides: function (g, c, L, k) {
      var w = Math.max(3, L * 0.05);
      var d = 'M' + f(c - L * 0.48) + ',' + f(c + L * 0.08) + ' C' + f(c - L * 0.25) + ',' + f(c - L * 0.25) + ' ' + f(c) + ',' + f(c + L * 0.25) + ' ' + f(c + L * 0.2) + ',' + f(c - L * 0.02) + ' S' + f(c + L * 0.42) + ',' + f(c - L * 0.12) + ' ' + f(c + L * 0.48) + ',' + f(c - L * 0.05);
      add(g, 'path', { d: d, fill: 'none', stroke: '#8f7a46', 'stroke-width': f(w + 2), 'stroke-linecap': 'round' });
      add(g, 'path', { d: d, fill: 'none', stroke: '#e0cf98', 'stroke-width': f(w), 'stroke-linecap': 'round' });
      add(g, 'ellipse', { cx: f(c + L * 0.03), cy: f(c + L * 0.06), rx: f(w * 0.9), ry: f(w * 0.45), fill: '#7a6436' });
    },
    plasmodium: function (g, c, L, k, rnd, px) {
      var hs = hemacias(g, k, px, rnd, 14, 0);
      hs.slice(0, 4).forEach(function (h, i) {
        var n = i === 0 ? 2 : 1;
        for (var j = 0; j < n; j++) {
          var ox = (j ? 0.35 : -0.15) * h.r, oy = (j ? 0.25 : -0.1) * h.r;
          add(g, 'circle', { cx: f(h.x + ox), cy: f(h.y + oy), r: f(h.r * 0.28), fill: 'none', stroke: '#5f3d9c', 'stroke-width': f(Math.max(1, h.r * 0.07)) });
          add(g, 'circle', { cx: f(h.x + ox + h.r * 0.24), cy: f(h.y + oy - h.r * 0.12), r: f(h.r * 0.09), fill: '#a3214f' });
          if (i === 1) add(g, 'circle', { cx: f(h.x + ox - h.r * 0.24), cy: f(h.y + oy - h.r * 0.12), r: f(h.r * 0.09), fill: '#a3214f' });
        }
      });
    },
    trypanosoma: function (g, c, L, k, rnd, px) {
      hemacias(g, k, px, rnd, 10, L * 0.55);
      var r = L * 0.36;
      var d = 'M' + f(c + r * 0.9) + ',' + f(c - r * 0.6) + ' A' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(c + r * 0.9) + ',' + f(c + r * 0.6);
      add(g, 'path', { d: d, fill: 'none', stroke: '#7d55b0', 'stroke-width': f(Math.max(2, L * 0.07)), 'stroke-linecap': 'round' });
      add(g, 'path', { d: d, fill: 'none', stroke: '#b9a2d8', 'stroke-width': f(Math.max(1, L * 0.02)), 'stroke-dasharray': '3 3', transform: 'translate(-2 0)' });
      add(g, 'ellipse', { cx: f(c - r), cy: c, rx: f(L * 0.045), ry: f(L * 0.08), fill: '#4e2c7d' });
      add(g, 'circle', { cx: f(c + r * 0.9), cy: f(c + r * 0.6), r: f(L * 0.05), fill: '#3b1f63' });
      add(g, 'path', { d: 'M' + f(c + r * 0.9) + ',' + f(c - r * 0.6) + ' q' + f(r * 0.3) + ',' + f(-r * 0.2) + ' ' + f(r * 0.45) + ',' + f(-r * 0.55), fill: 'none', stroke: '#7d55b0', 'stroke-width': 1.3 });
    },
  };

  // ------------------------------------------------------------------ urinálise
  function cilindro(g, c, L, preencher) {
    var w = L * 0.17;
    add(g, 'rect', { x: f(c - L / 2), y: f(c - w / 2), width: f(L), height: f(w), rx: f(w / 2), fill: preencher ? '#f3eee6' : 'rgba(235,242,246,0.6)', stroke: '#9aa8b2', 'stroke-width': preencher ? 1.2 : 0.8, opacity: preencher ? 1 : 0.9 });
    return { x0: c - L / 2, w: w };
  }
  var U = {
    'hemacia-urina': function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 9; i++) {
        var x = i === 0 ? c : rnd() * px, y = i === 0 ? c : rnd() * px, r = 3.7 * k;
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: '#f4d9b8', stroke: '#c39a6a', 'stroke-width': 1.2 });
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r * 0.5), fill: '#f9ead6' });
      }
    },
    'leucocito-urina': function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 6; i++) {
        var x = i === 0 ? c : rnd() * px, y = i === 0 ? c : rnd() * px, r = 5.5 * k;
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: '#e6e8ea', stroke: '#9aa1a8', 'stroke-width': 1 });
        for (var j = 0; j < 22; j++) add(g, 'circle', { cx: f(x + (rnd() - 0.5) * r * 1.4), cy: f(y + (rnd() - 0.5) * r * 1.4), r: f(r * 0.05), fill: '#a6adb4' });
        [[-0.3, -0.1], [0.05, 0.2], [0.3, -0.15]].forEach(function (p) { add(g, 'ellipse', { cx: f(x + p[0] * r), cy: f(y + p[1] * r), rx: f(r * 0.2), ry: f(r * 0.15), fill: '#8f98a3', opacity: '0.7' }); });
      }
    },
    'epitelial-escamosa': function (g, c, L, k, rnd) {
      var pts = [];
      for (var i = 0; i < 7; i++) { var a = i / 7 * Math.PI * 2 + rnd() * 0.3; var r = L / 2 * (0.8 + rnd() * 0.25); pts.push(f(c + Math.cos(a) * r) + ',' + f(c + Math.sin(a) * r * 0.85)); }
      add(g, 'polygon', { points: pts.join(' '), fill: '#eef0e8', stroke: '#9aa38f', 'stroke-width': 1.2 });
      add(g, 'circle', { cx: c, cy: c, r: f(L * 0.06), fill: '#8a9280' });
    },
    'cilindro-hialino': function (g, c, L) { cilindro(g, c, L, false); },
    'cilindro-hematico': function (g, c, L, k, rnd) {
      var cl = cilindro(g, c, L, true);
      for (var i = 0; i < 14; i++) add(g, 'circle', { cx: f(cl.x0 + cl.w * 0.6 + rnd() * (L - cl.w * 1.2)), cy: f(c + (rnd() - 0.5) * cl.w * 0.55), r: f(3.5 * k), fill: '#e2a066', stroke: '#b97636', 'stroke-width': 0.8 });
    },
    'cilindro-granuloso': function (g, c, L, k, rnd) {
      var cl = cilindro(g, c, L, true);
      for (var i = 0; i < 90; i++) add(g, 'circle', { cx: f(cl.x0 + cl.w * 0.4 + rnd() * (L - cl.w * 0.8)), cy: f(c + (rnd() - 0.5) * cl.w * 0.7), r: f(0.4 + rnd() * 1.6), fill: '#8b8f86' });
    },
    oxalato: function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 6; i++) {
        var x = i === 0 ? c : rnd() * px, y = i === 0 ? c : rnd() * px, a = (i === 0 ? L : L * (0.4 + rnd() * 0.5)) / 2;
        add(g, 'rect', { x: f(x - a), y: f(y - a), width: f(2 * a), height: f(2 * a), fill: 'rgba(250,252,253,0.9)', stroke: '#7d8a93', 'stroke-width': 1.4, transform: 'rotate(' + Math.round(rnd() * 30) + ' ' + f(x) + ' ' + f(y) + ')' });
        add(g, 'path', { d: 'M' + f(x - a) + ',' + f(y - a) + 'L' + f(x + a) + ',' + f(y + a) + 'M' + f(x + a) + ',' + f(y - a) + 'L' + f(x - a) + ',' + f(y + a), stroke: '#7d8a93', 'stroke-width': 1.1, transform: 'rotate(' + Math.round(rnd() * 30) + ' ' + f(x) + ' ' + f(y) + ')' });
      }
    },
    'acido-urico': function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 6; i++) {
        var x = i === 0 ? c : rnd() * px, y = i === 0 ? c : rnd() * px, a = (i === 0 ? L : L * (0.5 + rnd() * 0.4)) / 2;
        add(g, 'polygon', { points: [f(x - a) + ',' + f(y), f(x) + ',' + f(y - a * 0.45), f(x + a) + ',' + f(y), f(x) + ',' + f(y + a * 0.45)].join(' '), fill: '#e3b04b', stroke: '#a36b1c', 'stroke-width': 1.2, transform: 'rotate(' + Math.round(rnd() * 180) + ' ' + f(x) + ' ' + f(y) + ')' });
      }
    },
    'fosfato-triplo': function (g, c, L) {
      var w = L, h = L * 0.42;
      add(g, 'polygon', { points: [f(c - w / 2) + ',' + f(c), f(c - w * 0.32) + ',' + f(c - h / 2), f(c + w * 0.32) + ',' + f(c - h / 2), f(c + w / 2) + ',' + f(c), f(c + w * 0.32) + ',' + f(c + h / 2), f(c - w * 0.32) + ',' + f(c + h / 2)].join(' '), fill: 'rgba(250,252,253,0.95)', stroke: '#6f7d86', 'stroke-width': 1.5 });
      add(g, 'line', { x1: f(c - w / 2), y1: c, x2: f(c + w / 2), y2: c, stroke: '#6f7d86', 'stroke-width': 1.1 });
      add(g, 'path', { d: 'M' + f(c - w * 0.32) + ',' + f(c - h / 2) + 'L' + f(c - w * 0.2) + ',' + f(c) + 'L' + f(c - w * 0.32) + ',' + f(c + h / 2) + 'M' + f(c + w * 0.32) + ',' + f(c - h / 2) + 'L' + f(c + w * 0.2) + ',' + f(c) + 'L' + f(c + w * 0.32) + ',' + f(c + h / 2), fill: 'none', stroke: '#6f7d86', 'stroke-width': 1 });
    },
    cistina: function (g, c, L) {
      [1, 0.72].forEach(function (esc, i) {
        var r = L / 2 * esc;
        var pts = [];
        for (var j = 0; j < 6; j++) { var a = j / 6 * Math.PI * 2 + i * 0.2; pts.push(f(c + Math.cos(a) * r + i * 6) + ',' + f(c + Math.sin(a) * r - i * 4)); }
        add(g, 'polygon', { points: pts.join(' '), fill: 'rgba(250,252,253,0.85)', stroke: '#6f7d86', 'stroke-width': 1.4 });
      });
    },
    'levedura-urina': function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 10; i++) {
        var x = i === 0 ? c : rnd() * px, y = i === 0 ? c : rnd() * px, r = 2.5 * k, a = rnd() * Math.PI * 2;
        add(g, 'ellipse', { cx: f(x), cy: f(y), rx: f(r), ry: f(r * 0.78), fill: '#f6f7f2', stroke: '#8f978a', 'stroke-width': 1.1, transform: 'rotate(' + Math.round(a * 57) + ' ' + f(x) + ' ' + f(y) + ')' });
        if (i % 2 === 0) add(g, 'circle', { cx: f(x + Math.cos(a) * r * 1.3), cy: f(y + Math.sin(a) * r * 1.3), r: f(r * 0.45), fill: '#f6f7f2', stroke: '#8f978a', 'stroke-width': 1 });
      }
    },
    trichomonas: function (g, c, L) {
      var h = L, w = L * 0.62;
      add(g, 'ellipse', { cx: c, cy: c, rx: f(w / 2), ry: f(h / 2), fill: '#e8ecef', stroke: '#7e8a94', 'stroke-width': 1.3 });
      add(g, 'ellipse', { cx: c, cy: f(c - h * 0.2), rx: f(w * 0.15), ry: f(h * 0.12), fill: '#7e8a94' });
      for (var i = 0; i < 4; i++) add(g, 'path', { d: 'M' + f(c) + ',' + f(c - h / 2) + ' q' + f((i - 1.5) * w * 0.15) + ',' + f(-h * 0.3) + ' ' + f((i - 1.5) * w * 0.3) + ',' + f(-h * 0.45), fill: 'none', stroke: '#7e8a94', 'stroke-width': 1.1 });
      add(g, 'path', { d: 'M' + f(c + w / 2) + ',' + f(c - h * 0.35) + ' q' + f(w * 0.12) + ',' + f(h * 0.1) + ' 0,' + f(h * 0.2) + ' t0,' + f(h * 0.2) + ' t0,' + f(h * 0.2), fill: 'none', stroke: '#5f6b74', 'stroke-width': 1.3 });
      add(g, 'line', { x1: c, y1: f(c), x2: c, y2: f(c + h * 0.7), stroke: '#7e8a94', 'stroke-width': 1.2 });
    },
  };

  // ------------------------------------------------------------------ microbiologia e virologia
  function cocos(g, x, y, r, cor) { add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: cor }); }
  function bastao(g, x, y, comp, larg, ang, cor) {
    add(g, 'rect', { x: f(x - comp / 2), y: f(y - larg / 2), width: f(comp), height: f(larg), rx: f(larg / 2), fill: cor, transform: 'rotate(' + Math.round(ang) + ' ' + f(x) + ' ' + f(y) + ')' });
  }
  function neutrofilo(g, x, y, r) {
    add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: '#f1cfdc', stroke: '#d9a8bd', 'stroke-width': 1 });
    [[-0.35, -0.2], [0.05, -0.38], [0.35, -0.05], [0.05, 0.3]].forEach(function (p) { add(g, 'ellipse', { cx: f(x + p[0] * r), cy: f(y + p[1] * r), rx: f(r * 0.22), ry: f(r * 0.17), fill: '#b9729a' }); });
  }
  var MB = {
    'cocos-cachos': function (g, c, L, k, rnd, px) {
      for (var cl = 0; cl < 6; cl++) {
        var cx = cl === 0 ? c : px * (0.15 + rnd() * 0.7), cy = cl === 0 ? c : px * (0.15 + rnd() * 0.7);
        var n = 8 + Math.floor(rnd() * 8);
        for (var i = 0; i < n; i++) cocos(g, cx + (rnd() - 0.5) * k * 3, cy + (rnd() - 0.5) * k * 3, k * 0.5, '#4f2d8a');
      }
    },
    'cocos-cadeias': function (g, c, L, k, rnd, px) {
      for (var ch = 0; ch < 5; ch++) {
        var x = ch === 0 ? c - k * 4 : px * (0.1 + rnd() * 0.6), y = ch === 0 ? c : px * (0.1 + rnd() * 0.8), a = rnd() * 0.8 - 0.4;
        var n = 6 + Math.floor(rnd() * 6);
        for (var i = 0; i < n; i++) { cocos(g, x, y, k * 0.45, '#4f2d8a'); x += Math.cos(a) * k * 0.95; y += Math.sin(a) * k * 0.95; a += (rnd() - 0.5) * 0.5; }
      }
    },
    'diplococos-neg': function (g, c, L, k, rnd, px) {
      [[c, c], [px * 0.12, px * 0.1]].forEach(function (p) {
        var r = k * 5;
        neutrofilo(g, p[0], p[1], r);
        for (var i = 0; i < 5; i++) {
          var x = p[0] + (rnd() - 0.5) * r * 1.1, y = p[1] + (rnd() - 0.5) * r * 1.1, a = rnd() * 180;
          [-1, 1].forEach(function (l) { add(g, 'ellipse', { cx: f(x + l * k * 0.32), cy: f(y), rx: f(k * 0.3), ry: f(k * 0.38), fill: '#c4325d', transform: 'rotate(' + Math.round(a) + ' ' + f(x) + ' ' + f(y) + ')' }); });
        }
      });
    },
    'bacilos-neg': function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 40; i++) bastao(g, i === 0 ? c : rnd() * px, i === 0 ? c : rnd() * px, k * (1.6 + rnd() * 0.8), k * 0.6, rnd() * 180, '#d24a70');
    },
    'bacilos-pos': function (g, c, L, k, rnd, px) {
      for (var ch = 0; ch < 8; ch++) {
        var x = ch === 0 ? c : rnd() * px, y = ch === 0 ? c : rnd() * px, a = rnd() * 180, n = 1 + Math.floor(rnd() * 3);
        for (var i = 0; i < n; i++) {
          var xi = x + Math.cos(a / 57.3) * i * k * 4.4, yi = y + Math.sin(a / 57.3) * i * k * 4.4;
          bastao(g, xi, yi, k * 4, k * 1, a, '#4f2d8a');
          if (rnd() < 0.45) add(g, 'ellipse', { cx: f(xi), cy: f(yi), rx: f(k * 0.55), ry: f(k * 0.32), fill: '#f2e6f0', transform: 'rotate(' + Math.round(a) + ' ' + f(xi) + ' ' + f(yi) + ')' });
        }
      }
    },
    baar: function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 14; i++) {
        var x = i === 0 ? c : rnd() * px, y = i === 0 ? c : rnd() * px, a = rnd() * 3, comp = k * (2.4 + rnd());
        add(g, 'path', { d: 'M' + f(x) + ',' + f(y) + ' q' + f(Math.cos(a) * comp / 2 + k * 0.3) + ',' + f(Math.sin(a) * comp / 2) + ' ' + f(Math.cos(a) * comp) + ',' + f(Math.sin(a) * comp), fill: 'none', stroke: '#c0204d', 'stroke-width': f(k * 0.38), 'stroke-linecap': 'round' });
      }
    },
    candida: function (g, c, L, k, rnd, px) {
      var x = c - k * 9, y = c + k * 2, a = -0.3;
      for (var i = 0; i < 6; i++) { bastao(g, x, y, k * 4.5, k * 2, a * 57, '#5b3794'); x += Math.cos(a) * k * 4.6; y += Math.sin(a) * k * 4.6; a += (rnd() - 0.5) * 0.4; }
      for (var j = 0; j < 9; j++) {
        var xx = rnd() * px, yy = rnd() * px;
        add(g, 'ellipse', { cx: f(xx), cy: f(yy), rx: f(k * 2.2), ry: f(k * 1.7), fill: '#5b3794' });
        if (j % 2 === 0) add(g, 'circle', { cx: f(xx + k * 2.4), cy: f(yy - k * 0.8), r: f(k * 0.9), fill: '#5b3794' });
      }
    },
    hifas: function (g, c, L, k, rnd, px) {
      function hifa(x, y, a, comp, nivel) {
        var x2 = x + Math.cos(a) * comp, y2 = y + Math.sin(a) * comp;
        add(g, 'line', { x1: f(x), y1: f(y), x2: f(x2), y2: f(y2), stroke: '#a7b39a', 'stroke-width': f(k * 4.5), 'stroke-linecap': 'round' });
        add(g, 'line', { x1: f(x), y1: f(y), x2: f(x2), y2: f(y2), stroke: '#f4f6ef', 'stroke-width': f(k * 3.3), 'stroke-linecap': 'round' });
        for (var t = 0.2; t < 1; t += 0.22) {
          var sx = x + (x2 - x) * t, sy = y + (y2 - y) * t, pa = a + Math.PI / 2;
          add(g, 'line', { x1: f(sx + Math.cos(pa) * k * 1.7), y1: f(sy + Math.sin(pa) * k * 1.7), x2: f(sx - Math.cos(pa) * k * 1.7), y2: f(sy - Math.sin(pa) * k * 1.7), stroke: '#8c9880', 'stroke-width': 1 });
        }
        if (nivel < 2) { hifa(x + (x2 - x) * 0.55, y + (y2 - y) * 0.55, a - 0.75, comp * 0.6, nivel + 1); hifa(x2, y2, a + 0.7, comp * 0.55, nivel + 1); }
      }
      hifa(px * 0.08, px * 0.75, -0.55, px * 0.55, 0);
    },
    cryptococcus: function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 7; i++) {
        var x = i === 0 ? c : px * (0.1 + rnd() * 0.8), y = i === 0 ? c : px * (0.1 + rnd() * 0.8), r = k * (2.5 + rnd() * 1.5);
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r * 2.1), fill: '#f2f0ee', opacity: '0.95' });
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: '#c9c3bb', stroke: '#8e877e', 'stroke-width': 1.2 });
        if (i % 3 === 0) add(g, 'circle', { cx: f(x + r * 0.9), cy: f(y - r * 0.6), r: f(r * 0.45), fill: '#c9c3bb', stroke: '#8e877e', 'stroke-width': 1 });
      }
    },
    sincicio: function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 24; i++) {
        var x = rnd() * px, y = rnd() * px;
        if (Math.hypot(x - c, y - c) < L * 0.6) continue;
        add(g, 'ellipse', { cx: f(x), cy: f(y), rx: f(k * 10), ry: f(k * 3.5), fill: '#d3d7cc', stroke: '#9fa596', 'stroke-width': 1, transform: 'rotate(' + Math.round(rnd() * 180) + ' ' + f(x) + ' ' + f(y) + ')' });
        add(g, 'ellipse', { cx: f(x), cy: f(y), rx: f(k * 2.2), ry: f(k * 1.8), fill: '#8f9787' });
      }
      add(g, 'ellipse', { cx: c, cy: c, rx: f(L * 0.55), ry: f(L * 0.42), fill: '#cfd4c6', stroke: '#8b927f', 'stroke-width': 1.4 });
      for (var n = 0; n < 14; n++) { var a = n / 14 * Math.PI * 2; add(g, 'ellipse', { cx: f(c + Math.cos(a) * L * 0.18 * (0.6 + rnd() * 0.5)), cy: f(c + Math.sin(a) * L * 0.14 * (0.6 + rnd() * 0.5)), rx: f(k * 2.4), ry: f(k * 2), fill: '#7d8673' }); }
    },
    arredondamento: function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 26; i++) {
        var x = rnd() * px, y = rnd() * px;
        if (rnd() < 0.55) {
          add(g, 'circle', { cx: f(x), cy: f(y), r: f(k * 6), fill: '#f4f6ef', stroke: '#6f7865', 'stroke-width': 1.6 });
          add(g, 'circle', { cx: f(x - k * 1.5), cy: f(y - k * 1.5), r: f(k * 2), fill: '#ffffff', opacity: '0.8' });
        } else {
          add(g, 'ellipse', { cx: f(x), cy: f(y), rx: f(k * 10), ry: f(k * 3.5), fill: '#d3d7cc', stroke: '#9fa596', 'stroke-width': 1, transform: 'rotate(' + Math.round(rnd() * 180) + ' ' + f(x) + ' ' + f(y) + ')' });
        }
      }
      add(g, 'circle', { cx: c, cy: c, r: f(k * 6.5), fill: '#f4f6ef', stroke: '#6f7865', 'stroke-width': 1.8 });
    },
    coronavirus: function (g, c, L, k, rnd, px) {
      for (var i = 0; i < 4; i++) {
        var x = i === 0 ? c : px * (0.15 + rnd() * 0.7), y = i === 0 ? c : px * (0.15 + rnd() * 0.7), r = k * (45 + rnd() * 10);
        for (var j = 0; j < 22; j++) {
          var a = j / 22 * Math.PI * 2;
          add(g, 'line', { x1: f(x + Math.cos(a) * r), y1: f(y + Math.sin(a) * r), x2: f(x + Math.cos(a) * r * 1.22), y2: f(y + Math.sin(a) * r * 1.22), stroke: '#d8d8d8', 'stroke-width': 1.4 });
          add(g, 'circle', { cx: f(x + Math.cos(a) * r * 1.26), cy: f(y + Math.sin(a) * r * 1.26), r: f(r * 0.08), fill: '#e6e6e6' });
        }
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r), fill: '#bdbdbd', stroke: '#e3e3e3', 'stroke-width': 1.5 });
        add(g, 'circle', { cx: f(x), cy: f(y), r: f(r * 0.7), fill: '#a6a6a6', opacity: '0.7' });
      }
    },
  };

  var DESENHOS = Object.assign({}, P, U, MB);

  /**
   * Retrato da estrutura `id` num quadro de `px` × `px`: fundo da técnica, a estrutura no centro em escala e a barra
   * de escala. A semente varia detalhes (posição dos vizinhos, ângulos), como no microscópio.
   */
  function retrato(id, semente, px) {
    var e = estrutura(id);
    var rnd = J.sorteador(semente >>> 0);
    var svg = s('svg', { viewBox: '0 0 ' + px + ' ' + px, width: px, height: px, class: 'mc-retrato', role: 'img' });
    var tipo = fundo(svg, id, px, rnd);
    var k = px / e.campo;
    var L = (e.tamanho[0] + rnd() * (e.tamanho[1] - e.tamanho[0])) * k;
    var g = add(svg, 'g', {});
    if (DESENHOS[id]) DESENHOS[id](g, px / 2, L, k, rnd, px);
    regua(svg, px, e.campo, e.unidade, tipo === 'tinta' || tipo === 'me');
    return svg;
  }

  raiz.MicroscopioDesenhoAreas = { retrato: retrato, temDesenho: function (id) { return !!DESENHOS[id]; } };
})(typeof window !== 'undefined' ? window : globalThis);
