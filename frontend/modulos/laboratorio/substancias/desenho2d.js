/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * desenho2d.js — desenha a estrutura 2D do catálogo num canvas, sem biblioteca (cabe na CSP estrita da página).
 * Entrada: { e: "CCNO", c: [dx, dy, ...] (décimos do comprimento de ligação, acumulados), b: [i, j, ordem], h?, q? },
 * calculada no pipeline (tools/lab/catalogo/estruturas.mjs, OpenChemLib). Carbono sem rótulo (como nos livros),
 * heteroátomos com os H implícitos e a carga; ligações duplas e triplas com traços paralelos.
 * API: LabDesenho2d.desenhar(canvas, mol, { grande }) → true/false.
 */
(function (root) {
  'use strict';
  var COR = { N: '#2f5fd0', O: '#d4302a', S: '#b38f00', P: '#d97706', F: '#2f9e44', Cl: '#2f9e44', Br: '#9a3412', I: '#7e22ce', B: '#c2410c' };
  var COR_ESCURO = { N: '#7aa2ff', O: '#ff7b72', S: '#f2cc60', P: '#ffa657', F: '#7ee787', Cl: '#7ee787', Br: '#ffa198', I: '#d2a8ff', B: '#ffa657' };

  function expandir(m) {
    var el = String(m.e).match(/[A-Z][a-z]?/g) || [];
    var x = [], y = [];
    var ax = 0, ay = 0;
    for (var i = 0; i < el.length; i++) { ax += m.c[2 * i]; ay += m.c[2 * i + 1]; x.push(ax / 10); y.push(ay / 10); }
    var grau = el.map(function () { return 0; });
    for (var j = 0; j < m.b.length; j += 3) { grau[m.b[j]]++; grau[m.b[j + 1]]++; }
    return { el: el, x: x, y: y, grau: grau };
  }

  function rotulo(m, a, i) {
    var el = a.el[i];
    var h = m.h ? m.h[i] : 0;
    var q = m.q ? m.q[i] : 0;
    if (el === 'C' && a.grau[i] > 0 && !q) return null;
    var t = el + (h ? 'H' + (h > 1 ? h : '') : '');
    if (q) t += (Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '−');
    return t;
  }

  function desenhar(canvas, m, op) {
    op = op || {};
    if (!m || !m.e) return false;
    var a = expandir(m);
    var n = a.el.length;
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth || (op.grande ? 320 : 84);
    var hh = canvas.clientHeight || w;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hh * dpr);
    var ctx = canvas.getContext('2d');
    var estilo = root.getComputedStyle ? root.getComputedStyle(canvas) : null;
    var corLinha = (estilo && estilo.color) || '#334155';
    var escuro = (function () {
      var c = String(corLinha).match(/\d+/g) || [0, 0, 0];
      return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) > 128; // traço claro = tema escuro
    })();
    var cores = escuro ? COR_ESCURO : COR;

    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < n; i++) {
      minX = Math.min(minX, a.x[i]); maxX = Math.max(maxX, a.x[i]);
      minY = Math.min(minY, a.y[i]); maxY = Math.max(maxY, a.y[i]);
    }
    var margem = (op.grande ? 22 : 8) * dpr;
    var maxLig = (op.grande ? 34 : 16) * dpr; // comprimento máximo de uma ligação na tela
    var escala = Math.min(maxLig, (canvas.width - 2 * margem) / Math.max(maxX - minX, 0.5), (canvas.height - 2 * margem) / Math.max(maxY - minY, 0.5));
    var ox = canvas.width / 2 - escala * (minX + maxX) / 2;
    var oy = canvas.height / 2 - escala * (minY + maxY) / 2;
    var px = function (k) { return ox + escala * a.x[k]; };
    var py = function (k) { return oy + escala * a.y[k]; };

    var fonte = Math.max(8 * dpr, Math.min(escala * 0.42, (op.grande ? 15 : 10) * dpr));
    var rotulos = [];
    for (var r = 0; r < n; r++) rotulos.push(rotulo(m, a, r));
    var folga = function (k) { return rotulos[k] ? fonte * 0.62 : 0; };

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.strokeStyle = corLinha;
    ctx.lineWidth = Math.max(1, escala * 0.055);
    for (var j = 0; j < m.b.length; j += 3) {
      var p = m.b[j], q = m.b[j + 1], ordem = Math.min(m.b[j + 2] || 1, 3);
      var x1 = px(p), y1 = py(p), x2 = px(q), y2 = py(q);
      var dx = x2 - x1, dy = y2 - y1;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / len, uy = dy / len;
      var s1 = folga(p), s2 = folga(q);
      x1 += ux * s1; y1 += uy * s1; x2 -= ux * s2; y2 -= uy * s2;
      var nx = -uy, ny = ux;
      var sep = escala * 0.16;
      for (var o = 0; o < ordem; o++) {
        var d = (o - (ordem - 1) / 2) * sep;
        ctx.beginPath();
        ctx.moveTo(x1 + nx * d, y1 + ny * d);
        ctx.lineTo(x2 + nx * d, y2 + ny * d);
        ctx.stroke();
      }
    }
    ctx.font = '600 ' + Math.round(fonte) + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < n; k++) {
      if (!rotulos[k]) continue;
      ctx.fillStyle = cores[a.el[k]] || corLinha;
      ctx.fillText(rotulos[k], px(k), py(k));
    }
    return true;
  }

  root.LabDesenho2d = { desenhar: desenhar };
})(typeof window !== 'undefined' ? window : this);
