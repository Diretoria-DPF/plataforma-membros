/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Peças comuns dos módulos nativos (Bulário, Saúde, Lâminas e célula, Mapa de saúde): criação de elementos HTML e SVG,
// cabeçalho do módulo com selo, campo com rótulo e opção de lista. Todo texto entra por textContent (sem innerHTML).
// Expõe window.LaiftModulo (ou module.exports, no Node, para os testes).
(function (root) {
  'use strict';

  var NS = 'http:' + '//www.w3.org/2000/svg';

  function doc() { return root.document; }

  /** Elemento HTML com classe e texto opcionais. */
  function el(tag, classe, texto) {
    var n = doc().createElement(tag);
    if (classe) n.className = classe;
    if (texto !== undefined && texto !== null) n.textContent = String(texto);
    return n;
  }

  /** Elemento SVG com atributos (os nulos são ignorados) e filhos (listas são achatadas). */
  function svg(tag, atributos) {
    var n = doc().createElementNS(NS, tag);
    var a = atributos || {};
    Object.keys(a).forEach(function (k) { if (a[k] !== undefined && a[k] !== null) n.setAttribute(k, String(a[k])); });
    var filhos = Array.prototype.slice.call(arguments, 2);
    (function anexar(lista) {
      lista.forEach(function (f) { if (Array.isArray(f)) anexar(f); else if (f) n.appendChild(f); });
    })(filhos);
    return n;
  }

  function textoSvg(x, y, conteudo, classe, extra) {
    var n = svg('text', Object.assign({ x: x, y: y, class: classe || null }, extra || {}));
    n.textContent = conteudo;
    return n;
  }

  function limpar(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }

  function substituir(n, filhos) {
    limpar(n);
    (filhos || []).forEach(function (f) { if (f) n.appendChild(f); });
  }

  function botao(texto, classe, aoClicar) {
    var b = el('button', classe || 'lm-btn', texto);
    b.type = 'button';
    if (aoClicar) b.addEventListener('click', aoClicar);
    return b;
  }

  /** Cabeçalho do módulo: título, subtítulo e selo de aviso (rascunho, conteúdo educativo). */
  function cabecalho(titulo, subtitulo, selo) {
    var h = el('header', 'lm-cabeca');
    h.appendChild(el('p', 'lm-marca', 'LAIFT · Aprender'));
    var t = el('h1', 'lm-titulo', titulo);
    t.tabIndex = -1;
    h.appendChild(t);
    if (subtitulo) h.appendChild(el('p', 'lm-sub', subtitulo));
    if (selo) h.appendChild(el('p', 'lm-selo', selo));
    return h;
  }

  /** Rótulo visível com o controle dentro (filtros, formulários). */
  function campo(rotulo, controle) {
    var l = el('label', 'lm-campo');
    l.appendChild(el('span', 'lm-campo-rotulo', rotulo));
    l.appendChild(controle);
    return l;
  }

  function opcao(valor, rotulo) {
    var o = el('option', '', rotulo);
    o.value = valor;
    return o;
  }

  /** Minúsculas e sem acento (busca). */
  function semAcento(texto) {
    return String(texto == null ? '' : texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  var api = { el: el, svg: svg, textoSvg: textoSvg, limpar: limpar, substituir: substituir, botao: botao, cabecalho: cabecalho, campo: campo, opcao: opcao, semAcento: semAcento };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftModulo = api;
})(typeof window !== 'undefined' ? window : globalThis);
