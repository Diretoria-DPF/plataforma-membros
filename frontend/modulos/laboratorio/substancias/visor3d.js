/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * visor3d.js — visor 3D leve do catálogo (canvas 2D, sem biblioteca nem eval, cabe na CSP estrita da página).
 * Desenha a molécula do pacote local ({e: elementos, x: coordenadas em Å, b: [i, j, ordem]}) em bolas e varetas,
 * com profundidade (o que está atrás fica mais escuro e menor). Gira com arraste (dedo ou mouse) e com as setas do
 * teclado; o giro automático só liga a pedido e nunca com prefers-reduced-motion.
 * API: LabVisor3d.criar(canvas, mol, { aoMudar }) → { girar(dx, dy), alternarGiro(), parar(), desenhar(), destruir() }.
 */
(function (root) {
  'use strict';

  // Cores CPK (Jmol) e raios covalentes aproximados (Å) dos elementos mais comuns; o resto cai no padrão.
  var COR = { H: '#e5e7eb', C: '#6b7280', N: '#3b6fe0', O: '#e0322b', F: '#5fd35f', Cl: '#2fb52f', Br: '#a52a2a', I: '#8b30b5',
    S: '#e6c229', P: '#ff8000', Na: '#ab5cf2', K: '#8f40d4', Ca: '#3dff00', Mg: '#5fbf00', Fe: '#e06633', Zn: '#7d80b0',
    B: '#ffb5b5', Si: '#d9b38c', Li: '#cc80ff', Al: '#bfa6a6', Cu: '#c88033', Hg: '#b8b8d0', Se: '#ffa100', As: '#bd80e3' };
  var RAIO = { H: 0.31, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Cl: 1.02, Br: 1.2, I: 1.39, S: 1.05, P: 1.07 };
  var movimentoReduzido = function () {
    return root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
  };

  function centrar(mol) {
    var n = mol.e.length;
    var c = [0, 0, 0];
    for (var i = 0; i < n; i++) for (var k = 0; k < 3; k++) c[k] += mol.x[3 * i + k] / n;
    var p = [];
    var r = 0;
    for (var j = 0; j < n; j++) {
      var v = [mol.x[3 * j] - c[0], mol.x[3 * j + 1] - c[1], mol.x[3 * j + 2] - c[2]];
      r = Math.max(r, Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) + (RAIO[mol.e[j]] || 0.8));
      p.push(v);
    }
    return { p: p, raio: r || 1 };
  }

  function rotY(v, a) { var c = Math.cos(a), s = Math.sin(a); return [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]; }
  function rotX(v, a) { var c = Math.cos(a), s = Math.sin(a); return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; }

  /** Escurece a cor conforme a profundidade (0 = frente, 1 = fundo). */
  function sombra(hex, f) {
    var n = parseInt(hex.slice(1), 16);
    var k = 1 - 0.45 * f;
    var r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function criar(canvas, mol, op) {
    op = op || {};
    var ctx = canvas.getContext('2d');
    var base = centrar(mol);
    var ang = { x: -0.35, y: 0.6 };
    var giro = null;
    var arraste = null;

    function tamanho() {
      var dpr = Math.min(root.devicePixelRatio || 1, 2);
      var w = canvas.clientWidth || 300;
      var hgt = canvas.clientHeight || w;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(hgt * dpr);
      }
      return { w: canvas.width, h: canvas.height };
    }

    function desenhar() {
      var t = tamanho();
      var escala = 0.46 * Math.min(t.w, t.h) / base.raio;
      var cx = t.w / 2, cy = t.h / 2;
      var corLigacao = (root.getComputedStyle ? root.getComputedStyle(canvas).color : '') || '#94a3b8';
      ctx.clearRect(0, 0, t.w, t.h);
      var pts = base.p.map(function (v) { return rotX(rotY(v, ang.y), ang.x); });
      var zMin = Infinity, zMax = -Infinity;
      pts.forEach(function (v) { zMin = Math.min(zMin, v[2]); zMax = Math.max(zMax, v[2]); });
      var faixa = zMax - zMin || 1;
      var prof = function (z) { return (zMax - z) / faixa; }; // 0 = mais perto de quem olha
      var persp = function (z) { return 1 + 0.12 * (z / base.raio); };
      var tela = pts.map(function (v) { var s = persp(v[2]); return [cx + v[0] * escala * s, cy - v[1] * escala * s, v[2]]; });

      // Itens desenhados de trás para a frente: ligações (pelo ponto médio) e átomos.
      var itens = [];
      for (var j = 0; j < mol.b.length; j += 3) {
        var a = mol.b[j], b = mol.b[j + 1];
        itens.push({ z: (pts[a][2] + pts[b][2]) / 2 - 0.01, lig: [a, b, mol.b[j + 2]] });
      }
      pts.forEach(function (v, i) { itens.push({ z: v[2], at: i }); });
      itens.sort(function (m, n) { return m.z - n.z; });

      ctx.lineCap = 'round';
      itens.forEach(function (it) {
        if (it.lig) {
          var p = tela[it.lig[0]], q = tela[it.lig[1]];
          var f = prof(it.z);
          ctx.strokeStyle = corLigacao;
          ctx.globalAlpha = 1 - 0.4 * f;
          var ordem = Math.min(it.lig[2] || 1, 3);
          var dx = q[0] - p[0], dy = q[1] - p[1];
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var nx = -dy / len, ny = dx / len;
          var esp = Math.max(1.5, escala * 0.07);
          for (var o = 0; o < ordem; o++) {
            var d = (o - (ordem - 1) / 2) * esp * 1.8;
            ctx.lineWidth = esp;
            ctx.beginPath();
            ctx.moveTo(p[0] + nx * d, p[1] + ny * d);
            ctx.lineTo(q[0] + nx * d, q[1] + ny * d);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        } else {
          var el = mol.e[it.at];
          var pt = tela[it.at];
          var fa = prof(it.z);
          var r = escala * 0.32 * Math.sqrt(RAIO[el] || 0.8) * persp(it.z);
          var cor = COR[el] || '#c084fc';
          var g = ctx.createRadialGradient(pt[0] - r * 0.35, pt[1] - r * 0.35, r * 0.1, pt[0], pt[1], r);
          g.addColorStop(0, sombra('#ffffff', fa * 0.6));
          g.addColorStop(0.35, sombra(cor, fa));
          g.addColorStop(1, sombra(cor, Math.min(1, fa + 0.5)));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], r, 0, 2 * Math.PI);
          ctx.fill();
        }
      });
    }

    function girar(dx, dy) {
      ang.y += dx;
      ang.x = Math.max(-1.5, Math.min(1.5, ang.x + dy));
      desenhar();
    }

    function passo() {
      if (!giro) return;
      girar(0.012, 0);
      giro = root.requestAnimationFrame(passo);
    }
    function parar() {
      if (giro) root.cancelAnimationFrame(giro);
      giro = null;
      if (op.aoMudar) op.aoMudar(false);
    }
    function alternarGiro() {
      if (giro) { parar(); return false; }
      if (movimentoReduzido()) return false;
      giro = root.requestAnimationFrame(passo);
      if (op.aoMudar) op.aoMudar(true);
      return true;
    }

    canvas.addEventListener('pointerdown', function (e) {
      arraste = { x: e.clientX, y: e.clientY, id: e.pointerId };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      parar();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!arraste || arraste.id !== e.pointerId) return;
      girar((e.clientX - arraste.x) * 0.01, (e.clientY - arraste.y) * 0.01);
      arraste.x = e.clientX;
      arraste.y = e.clientY;
    });
    function soltar() { arraste = null; }
    canvas.addEventListener('pointerup', soltar);
    canvas.addEventListener('pointercancel', soltar);
    canvas.addEventListener('keydown', function (e) {
      var d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
      if (!d) return;
      e.preventDefault();
      parar();
      girar(d[0], d[1]);
    });
    if (root.addEventListener) root.addEventListener('resize', desenhar);
    function destruir() { parar(); if (root.removeEventListener) root.removeEventListener('resize', desenhar); }

    desenhar();
    return { girar: girar, alternarGiro: alternarGiro, parar: parar, desenhar: desenhar, destruir: destruir,
      angulos: function () { return { x: ang.x, y: ang.y }; } };
  }

  root.LabVisor3d = { criar: criar, COR: COR };
})(typeof window !== 'undefined' ? window : this);
