/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Atividades curtas da tela de abertura, sem conta e sem rede: uma questão, um caso, o indicador de pH e uma molécula.
// A questão é a nº 1 do banco do Simulador (modulos/quiz/questions.js). Expõe window.LaiftAtividades { mostrar, ... }.
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var QUESTOES = {
    questoes: {
      pergunta: 'Um fármaco que se liga a um receptor e produz o efeito máximo é um:',
      opcoes: ['Antagonista competitivo', 'Agonista parcial', 'Agonista pleno', 'Agonista inverso'], certa: 2,
      porque: 'O agonista pleno ativa o receptor com eficácia máxima, como a chave que abre a porta por completo.',
    },
    casos: {
      contexto: 'Caso fictício: pessoa sonolenta após uso de opioide, com pupilas muito contraídas e 6 respirações por minuto.',
      pergunta: 'Qual antídoto você escolhe?',
      opcoes: ['Flumazenil', 'Naloxona', 'N-acetilcisteína', 'Atropina'], certa: 1,
      porque: 'A naloxona é antagonista dos receptores opioides e reverte a depressão respiratória.',
    },
  };
  var CORES_PH = ['#c9252d', '#d8412b', '#e8702a', '#f19a2b', '#f3c32f', '#e2d43a', '#6fb545', '#3f9c62', '#2f8f8c', '#2d74a8', '#3558a5', '#48419a', '#5b2f8a'];
  var EXEMPLOS_PH = { 2: 'Como o suco de limão', 3: 'Como o vinagre', 5: 'Como o café', 7: 'Como a água pura', 8: 'Como a água do mar', 12: 'Como a água sanitária' };
  // Cafeína: coordenadas 2D geradas pelo RDKit a partir de CN1C=NC2=C1C(=O)N(C(=O)N2C)C, centralizadas. Ligação: [a, b, dupla].
  var ATOMOS = [[3.18, 1.9, 'C'], [1.68, 1.9, 'N'], [0.79, 3.11, 'C'], [-0.63, 2.65, 'N'], [-0.63, 1.15, 'C'], [0.79, 0.69, 'C'], [1.11, -0.78, 'C'],
    [2.53, -1.24, 'O'], [-0.01, -1.78, 'N'], [-1.44, -1.32, 'C'], [-2.55, -2.32, 'O'], [-1.75, 0.15, 'N'], [-3.17, 0.61, 'C'], [0.3, -3.25, 'C']];
  var LIGACOES = [[0, 1], [1, 2], [2, 3, 1], [3, 4], [4, 5, 1], [5, 6], [6, 7, 1], [6, 8], [8, 9], [9, 10, 1], [9, 11], [11, 12], [8, 13], [5, 1], [11, 4]];
  var CORES_ATOMO = { C: ['#a9b8bb', '#5c6f73'], N: ['#6fa8ff', '#2154b8'], O: ['#ff8577', '#bf2a1c'] };

  function tipoPh(v) { return v < 7 ? 'Ácido' : v > 7 ? 'Básico' : 'Neutro'; }

  function no(doc, tag, classe, texto) {
    var el = doc.createElement(tag);
    if (classe) el.className = classe;
    if (texto) el.textContent = texto;
    return el;
  }
  function svg(doc, tag, attrs) {
    var el = doc.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  function questao(doc, el, q) {
    if (q.contexto) el.appendChild(no(doc, 'p', 'atv-contexto', q.contexto));
    el.appendChild(no(doc, 'h2', null, q.pergunta));
    var grupo = no(doc, 'div', 'atv-opcoes');
    var resposta = no(doc, 'p', 'atv-resposta', 'Toque em uma resposta.');
    resposta.setAttribute('role', 'status');
    var botoes = q.opcoes.map(function (texto, i) {
      var b = no(doc, 'button', null, texto);
      b.type = 'button';
      b.addEventListener('click', function () {
        botoes.forEach(function (x) { x.setAttribute('aria-disabled', 'true'); x.classList.remove('atv-errada'); });
        botoes[q.certa].classList.add('atv-certa');
        if (i !== q.certa) b.classList.add('atv-errada');
        resposta.textContent = (i === q.certa ? 'Isso mesmo. ' : 'Ainda não: a resposta é ' + q.opcoes[q.certa].toLowerCase() + '. ') + q.porque;
      });
      grupo.appendChild(b);
      return b;
    });
    el.appendChild(grupo);
    el.appendChild(resposta);
  }

  function laboratorio(doc, el) {
    el.appendChild(no(doc, 'h2', null, 'Mude o pH e veja o indicador'));
    var caixa = no(doc, 'div', 'atv-lab');
    var copo = svg(doc, 'svg', { viewBox: '0 0 150 180', 'aria-hidden': 'true', class: 'atv-copo' });
    copo.appendChild(svg(doc, 'path', { d: 'M30 22h90v128a16 16 0 0 1-16 16H46a16 16 0 0 1-16-16z', fill: '#eaf3f1' }));
    var liquido = svg(doc, 'path', { d: 'M30 74h90v76a16 16 0 0 1-16 16H46a16 16 0 0 1-16-16z' });
    copo.appendChild(liquido);
    copo.appendChild(svg(doc, 'ellipse', { cx: 75, cy: 74, rx: 45, ry: 6, fill: '#fff', opacity: 0.35 }));
    copo.appendChild(svg(doc, 'path', { d: 'M32 24h12v138a14 14 0 0 1-12-12z', fill: '#fff', opacity: 0.4 }));
    copo.appendChild(svg(doc, 'path', { d: 'M20 20h110M28 22v128a16 16 0 0 0 16 16h62a16 16 0 0 0 16-16V22M100 60h14M100 85h14M100 110h14M100 135h14', fill: 'none', stroke: '#7d9a98', 'stroke-width': 4, 'stroke-linecap': 'round' }));
    caixa.appendChild(copo);
    var lado = no(doc, 'div');
    var valor = no(doc, 'p', 'atv-ph');
    var exemplo = no(doc, 'p', 'atv-exemplo');
    var rotulo = no(doc, 'label', null, 'pH da solução');
    var faixa = no(doc, 'input');
    rotulo.htmlFor = faixa.id = 'atv-ph';
    faixa.type = 'range';
    faixa.min = 1;
    faixa.max = 13;
    faixa.value = 3;
    function atualizar() {
      var v = Number(faixa.value);
      liquido.setAttribute('fill', CORES_PH[v - 1]);
      valor.textContent = 'pH ' + v + ' · ' + tipoPh(v);
      exemplo.textContent = EXEMPLOS_PH[v] || 'Cores aproximadas do indicador universal';
      faixa.setAttribute('aria-valuetext', 'pH ' + v + ', ' + tipoPh(v));
    }
    faixa.addEventListener('input', atualizar);
    atualizar();
    [valor, exemplo, rotulo, faixa].forEach(function (n) { lado.appendChild(n); });
    caixa.appendChild(lado);
    el.appendChild(caixa);
  }

  function desenhar(cv, giro) {
    var win = cv.ownerDocument.defaultView;
    var d = win.devicePixelRatio || 1;
    var W = cv.clientWidth;
    var H = cv.clientHeight;
    if (!W) return;
    cv.width = W * d;
    cv.height = H * d;
    var x = cv.getContext('2d');
    x.scale(d, d);
    var s = Math.min(W / 8, H / 7.6);
    var cy = Math.cos(giro.y), sy = Math.sin(giro.y), cx = Math.cos(giro.x), sx = Math.sin(giro.x);
    var P = ATOMOS.map(function (a) {
      var z0 = -a[0] * sy;
      var z = a[1] * sx + z0 * cx;
      var k = 1 + z * 0.05;
      return { x: W / 2 + a[0] * cy * s * k, y: H / 2 - (a[1] * cx - z0 * sx) * s * k, z: z, k: k, e: a[2] };
    });
    x.strokeStyle = '#8b9b9e';
    x.lineCap = 'round';
    LIGACOES.forEach(function (l) {
      var a = P[l[0]], b = P[l[1]];
      var c = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      var px = -(b.y - a.y) / c * s * 0.13, py = (b.x - a.x) / c * s * 0.13;
      (l[2] ? [-1, 1] : [0]).forEach(function (t) {
        x.lineWidth = s * (l[2] ? 0.13 : 0.19);
        x.beginPath();
        x.moveTo(a.x + px * t, a.y + py * t);
        x.lineTo(b.x + px * t, b.y + py * t);
        x.stroke();
      });
    });
    P.sort(function (a, b) { return a.z - b.z; }).forEach(function (p) {
      var r = s * 0.43 * p.k;
      var g = x.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.3, CORES_ATOMO[p.e][0]);
      g.addColorStop(1, CORES_ATOMO[p.e][1]);
      x.fillStyle = g;
      x.beginPath();
      x.arc(p.x, p.y, r, 0, 7);
      x.fill();
      if (p.e === 'C') return;
      x.fillStyle = '#fff';
      x.font = '700 ' + r * 1.05 + 'px system-ui, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(p.e, p.x, p.y);
    });
  }

  function molecula(doc, el) {
    var win = doc.defaultView;
    var giro = { x: -0.3, y: -0.55 };
    var pega = null;
    el.appendChild(no(doc, 'h2', null, 'Esta é a cafeína. Arraste para girar.'));
    var caixa = no(doc, 'div', 'atv-molecula');
    var cv = no(doc, 'canvas');
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Molécula de cafeína: dois anéis, quatro nitrogênios e dois oxigênios');
    function girar(dx, dy) { giro.y += dx; giro.x += dy; desenhar(cv, giro); }
    cv.addEventListener('pointerdown', function (ev) { pega = [ev.clientX, ev.clientY]; cv.setPointerCapture(ev.pointerId); });
    cv.addEventListener('pointermove', function (ev) {
      if (!pega) return;
      girar((ev.clientX - pega[0]) * 0.011, (ev.clientY - pega[1]) * 0.011);
      pega = [ev.clientX, ev.clientY];
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { cv.addEventListener(t, function () { pega = null; }); });
    [['‹', 'esquerda', -0.4], ['›', 'direita', 0.4]].forEach(function (g, i) {
      var b = no(doc, 'button', 'atv-girar', g[0]);
      b.type = 'button';
      b.setAttribute('aria-label', 'Girar para a ' + g[1]);
      b.addEventListener('click', function () { girar(g[2], 0); });
      if (i) caixa.appendChild(cv);
      caixa.appendChild(b);
    });
    el.appendChild(caixa);
    el.appendChild(no(doc, 'p', 'atv-resposta', 'Ela bloqueia receptores de adenosina e, por isso, reduz a sonolência.'));
    if (win.ResizeObserver) new win.ResizeObserver(function () { desenhar(cv, giro); }).observe(cv);
    else desenhar(cv, giro);
  }

  /** Troca o conteúdo de `el` pela atividade pedida. */
  function mostrar(doc, el, id) {
    el.textContent = '';
    if (QUESTOES[id]) questao(doc, el, QUESTOES[id]);
    else if (id === 'laboratorio') laboratorio(doc, el);
    else molecula(doc, el);
  }

  var api = { mostrar: mostrar, tipoPh: tipoPh, QUESTOES: QUESTOES, CORES_PH: CORES_PH, ATOMOS: ATOMOS, LIGACOES: LIGACOES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftAtividades = api;
})(typeof self !== 'undefined' ? self : this);
