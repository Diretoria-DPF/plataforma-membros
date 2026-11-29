/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Regras PURAS do Mapa de saúde (sem DOM, sem rede): escala de cores por quantis, classe de cada valor, faixas da
// legenda com os números reais, formatação em pt-BR, busca de país sem acento e limites do zoom por viewBox.
// Portado de dpf-saude-treino (web/mapa/escala.js). Testado em frontend/scripts/mapa.test.mjs. A tela fica em mapa.js.
(function (root) {
  'use strict';

  var VB0 = { x: 0, y: 0, w: 1000, h: 500 };

  function finito(x) { return typeof x === 'number' && isFinite(x); }

  /** Limites dos quantis: n-1 cortes ordenados (n classes). */
  function cortesQuantis(valores, n) {
    n = n || 5;
    var v = valores.filter(finito).sort(function (a, b) { return a - b; });
    if (!v.length) return [];
    var cortes = [];
    for (var i = 1; i < n; i++) {
      var pos = (i / n) * (v.length - 1);
      var lo = Math.floor(pos), hi = Math.ceil(pos);
      cortes.push(v[lo] + (v[hi] - v[lo]) * (pos - lo));
    }
    return cortes;
  }

  /** Classe 0..n-1 do valor (igual ao corte vai para a classe de cima); sem número, -1. */
  function classeDe(valor, cortes) {
    if (!finito(valor)) return -1;
    var c = 0;
    while (c < cortes.length && valor >= cortes[c]) c++;
    return c;
  }

  function formatar(valor, casas) {
    if (!finito(valor)) return '–';
    var k = casas == null ? 1 : casas;
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: k, maximumFractionDigits: k }).format(valor);
  }

  /** Faixas da legenda com os números reais: [{de, ate, classe}]. */
  function faixas(valores, n) {
    n = n || 5;
    var v = valores.filter(finito);
    if (!v.length) return [];
    var limites = [Math.min.apply(null, v)].concat(cortesQuantis(v, n), [Math.max.apply(null, v)]);
    return limites.slice(0, -1).map(function (de, i) { return { de: de, ate: limites[i + 1], classe: i }; });
  }

  function normalizar(texto) { return String(texto == null ? '' : texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

  /** País pela busca: nome exato, depois começo do nome, depois parte do nome (sem acento). */
  function buscarPais(paises, consulta) {
    var q = normalizar(consulta);
    if (!q) return null;
    var lista = paises || [];
    return lista.filter(function (p) { return normalizar(p.nome) === q; })[0]
      || lista.filter(function (p) { return normalizar(p.nome).indexOf(q) === 0; })[0]
      || lista.filter(function (p) { return normalizar(p.nome).indexOf(q) >= 0; })[0] || null;
  }

  function disponivel(ind) { return !!ind && ind.status === 'ok' && !!ind.valores && Object.keys(ind.valores).length > 0; }

  /** Mantém o viewBox dentro do mundo: largura entre 40 e 1000, proporção 2:1. Devolve um objeto novo. */
  function limitar(vb) {
    var w = Math.min(VB0.w, Math.max(40, vb.w));
    var h = w / 2;
    return { x: Math.min(VB0.w - w, Math.max(0, vb.x)), y: Math.min(VB0.h - h, Math.max(0, vb.y)), w: w, h: h };
  }

  /** Zoom pelo fator (menor que 1 aproxima), mantendo o ponto (cx, cy) relativo (0..1) no lugar. */
  function zoomar(vb, fator, cx, cy) {
    var nw = vb.w * fator;
    var x = vb.x + (vb.w - nw) * (cx == null ? 0.5 : cx);
    var y = vb.y + (vb.h - nw / 2) * (cy == null ? 0.5 : cy);
    return limitar({ x: x, y: y, w: nw, h: nw / 2 });
  }

  /** O link da fonte só vira link se for https. */
  function urlSegura(url) {
    try { return new URL(url).protocol === 'https:'; } catch (e) { return false; }
  }

  var api = { VB0: VB0, cortesQuantis: cortesQuantis, classeDe: classeDe, formatar: formatar, faixas: faixas, normalizar: normalizar, buscarPais: buscarPais, disponivel: disponivel, limitar: limitar, zoomar: zoomar, urlSegura: urlSegura };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftMapa = api;
})(typeof window !== 'undefined' ? window : globalThis);
