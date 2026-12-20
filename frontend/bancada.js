/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Bancada: fileira de objetos (widgets) que se tocam para abrir algo e se arrastam para reorganizar. Reutilizável:
// LaiftBancada.criar(doc, { itens: [{ id, rotulo, arte }], chave, rotulo, inicial, aoEscolher }) -> { el, escolher }.
// A ordem fica só neste aparelho (localStorage, `chave`). Quem não arrasta usa "Organizar", que mostra setas em cada objeto.
(function (root) {
  'use strict';

  var LIMIAR_PX = 8; // abaixo disso é toque, não arrasto

  /** Ordem salva, sem ids desconhecidos ou repetidos; os que faltam entram no fim, na ordem original. */
  function normalizarOrdem(salva, ids) {
    var lista = Array.isArray(salva) ? salva : [];
    return lista.concat(ids).filter(function (id, i, t) { return ids.indexOf(id) >= 0 && t.indexOf(id) === i; });
  }

  /** Nova posição do objeto arrastado: quantos dos outros têm o centro à esquerda do dele. */
  function posicaoPorCentro(centro, outros) {
    return outros.filter(function (c) { return c < centro; }).length;
  }

  function ler(win, chave) {
    try { return JSON.parse(win.localStorage.getItem(chave) || 'null'); } catch (e) { return null; }
  }
  function gravar(win, chave, ordem) {
    try { win.localStorage.setItem(chave, JSON.stringify(ordem)); } catch (e) { /* sem armazenamento: vale só nesta visita */ }
  }

  function no(doc, tag, classe, texto) {
    var el = doc.createElement(tag);
    if (classe) el.className = classe;
    if (texto) el.textContent = texto;
    return el;
  }

  function criar(doc, op) {
    var win = doc.defaultView || root;
    var el = no(doc, 'div', 'bancada');
    var linha = no(doc, 'div', 'bancada-linha');
    var fala = no(doc, 'p', 'bancada-fala');
    var organizar = no(doc, 'button', 'bancada-organizar', 'Organizar');
    var pecas = {};
    var arrasto = null;
    var ignorarClique = false;

    linha.setAttribute('role', 'group');
    linha.setAttribute('aria-label', op.rotulo);
    fala.setAttribute('role', 'status');
    organizar.type = 'button';
    organizar.setAttribute('aria-pressed', 'false');

    function filhos() { return Array.prototype.slice.call(linha.children); }
    function ordem() { return filhos().map(function (p) { return p.getAttribute('data-id'); }); }
    function centro(p) { var r = p.getBoundingClientRect(); return r.left + r.width / 2; }

    /** Muda a ordem movendo só os vizinhos: tirar do DOM a peça sob o dedo interromperia o arrasto. */
    function levar(peca, destino) {
      var lista = filhos();
      var atual = lista.indexOf(peca);
      while (atual !== destino) {
        var vizinho = lista[atual < destino ? atual + 1 : atual - 1];
        var antes = vizinho.getBoundingClientRect().left;
        linha.insertBefore(vizinho, atual < destino ? peca : peca.nextSibling);
        var desvio = antes - vizinho.getBoundingClientRect().left;
        if (vizinho.animate && !win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          vizinho.animate([{ transform: 'translateX(' + desvio + 'px)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
        }
        lista = filhos();
        atual = lista.indexOf(peca);
      }
    }

    function anunciar(peca) {
      gravar(win, op.chave, ordem());
      fala.textContent = peca.getAttribute('data-rotulo') + ': posição ' + (filhos().indexOf(peca) + 1) + ' de ' + filhos().length + '.';
      pontas();
    }

    function pontas() {
      filhos().forEach(function (p, i, t) {
        p.querySelector('[data-passo="-1"]').disabled = i === 0;
        p.querySelector('[data-passo="1"]').disabled = i === t.length - 1;
      });
    }

    function escolher(id) {
      Object.keys(pecas).forEach(function (k) { pecas[k].querySelector('.bancada-objeto').setAttribute('aria-pressed', String(k === id)); });
      op.aoEscolher(id);
    }

    function soltar() {
      if (!arrasto) return;
      var a = arrasto;
      arrasto = null;
      if (!a.movendo) return;
      a.peca.classList.remove('bancada-peca--solta');
      a.peca.style.removeProperty('transform');
      ignorarClique = true;
      win.setTimeout(function () { ignorarClique = false; }, 0);
      anunciar(a.peca);
    }

    function mover(ev) {
      if (!arrasto || ev.pointerId !== arrasto.ponteiro) return;
      var dx = ev.clientX - arrasto.x;
      if (!arrasto.movendo) {
        if (Math.abs(dx) < LIMIAR_PX) return;
        arrasto.movendo = true;
        arrasto.peca.setPointerCapture(ev.pointerId);
        arrasto.peca.classList.add('bancada-peca--solta');
      }
      var peca = arrasto.peca;
      peca.style.setProperty('transform', 'translateX(' + dx + 'px)');
      var destino = posicaoPorCentro(centro(peca), filhos().filter(function (p) { return p !== peca; }).map(centro));
      if (destino === filhos().indexOf(peca)) return;
      var antes = peca.offsetLeft;
      levar(peca, destino);
      arrasto.x += peca.offsetLeft - antes; // a peça continua sob o dedo depois da troca
      peca.style.setProperty('transform', 'translateX(' + (ev.clientX - arrasto.x) + 'px)');
    }

    function seta(peca, rotulo, passo) {
      var b = no(doc, 'button', 'bancada-seta', passo < 0 ? '‹' : '›');
      b.type = 'button';
      b.setAttribute('data-passo', String(passo));
      b.setAttribute('aria-label', 'Mover ' + rotulo + ' para a ' + (passo < 0 ? 'esquerda' : 'direita'));
      b.addEventListener('click', function () {
        levar(peca, filhos().indexOf(peca) + passo);
        anunciar(peca);
        if (b.disabled) peca.querySelector('.bancada-seta:not(:disabled)').focus(); else b.focus();
      });
      return b;
    }

    op.itens.forEach(function (item) {
      var peca = no(doc, 'div', 'bancada-peca bancada-peca--' + item.id);
      var objeto = no(doc, 'button', 'bancada-objeto');
      var arte = no(doc, 'img', 'bancada-arte');
      var setas = no(doc, 'div', 'bancada-setas');
      peca.setAttribute('data-id', item.id);
      peca.setAttribute('data-rotulo', item.rotulo);
      objeto.type = 'button';
      objeto.setAttribute('aria-pressed', 'false');
      arte.src = item.arte;
      arte.alt = '';
      arte.width = 250;
      arte.height = 290;
      arte.draggable = false;
      objeto.appendChild(arte);
      objeto.appendChild(no(doc, 'span', 'bancada-rotulo', item.rotulo));
      objeto.addEventListener('click', function () { if (!ignorarClique) escolher(item.id); });
      setas.appendChild(seta(peca, item.rotulo, -1));
      setas.appendChild(seta(peca, item.rotulo, 1));
      peca.appendChild(objeto);
      peca.appendChild(setas);
      peca.addEventListener('pointerdown', function (ev) {
        if (ev.button || arrasto || ev.target.closest('.bancada-setas')) return;
        arrasto = { peca: peca, ponteiro: ev.pointerId, x: ev.clientX, movendo: false };
      });
      pecas[item.id] = peca;
    });
    normalizarOrdem(ler(win, op.chave), Object.keys(pecas)).forEach(function (id) { linha.appendChild(pecas[id]); });
    pontas();

    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', soltar);
    el.addEventListener('pointerleave', function () { if (arrasto && !arrasto.movendo) arrasto = null; });
    organizar.addEventListener('click', function () {
      var ligado = el.classList.toggle('bancada--organizando');
      organizar.setAttribute('aria-pressed', String(ligado));
      organizar.textContent = ligado ? 'Concluir' : 'Organizar';
    });

    var barra = no(doc, 'div', 'bancada-barra');
    barra.appendChild(no(doc, 'p', 'bancada-dica', 'Toque ou arraste os objetos.'));
    barra.appendChild(organizar);
    el.appendChild(linha);
    el.appendChild(barra);
    el.appendChild(fala);
    return { el: el, escolher: escolher };
  }

  var api = { criar: criar, normalizarOrdem: normalizarOrdem, posicaoPorCentro: posicaoPorCentro };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftBancada = api;
})(typeof self !== 'undefined' ? self : this);
