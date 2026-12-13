/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tela do Mapa de saúde: mapa-múndi em SVG próprio com camadas (saúde e doenças da OMS, clima e ambiente do Banco
// Mundial), legenda por quantis com os números reais, busca de país, zoom e arrasto, e ficha do país com o valor, o
// ano e a fonte de cada indicador. Os dados vêm de dados/*.json do próprio site: nenhuma chamada a terceiros.
// Regras em mapa-core.js. Só DOM seguro (createElement/createElementNS e textContent).
(function (root) {
  'use strict';

  var doc = root.document;
  var K = root.LaiftMapa;
  var M = root.LaiftModulo;
  if (!K || !M) return;
  var NS = 'http:' + '//www.w3.org/2000/svg';
  var GRUPOS = { saude: 'Saúde (OMS)', clima: 'Clima e ambiente (Banco Mundial)', doencas: 'Doenças (OMS)' };
  function $(id) { return doc.getElementById(id); }
  var svgEl = $('mp-svg');
  var estado = { indicadores: [], atual: null, paises: [], elems: new Map(), porIso: new Map(), vb: Object.assign({}, K.VB0), sel: null };
  var arrastou = false;

  function el(tag, attrs, texto) {
    var e = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (texto != null) e.textContent = texto;
    return e;
  }

  function json(nome) {
    return root.fetch('dados/' + nome, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(nome);
      return r.json();
    });
  }

  function desenharPaises(fronteiras) {
    estado.paises = fronteiras.paises;
    var frag = doc.createDocumentFragment();
    fronteiras.paises.forEach(function (p) {
      var path = doc.createElementNS(NS, 'path');
      path.setAttribute('d', p.d);
      path.setAttribute('class', 'mp-pais');
      path.setAttribute('tabindex', '0');
      path.setAttribute('role', 'button');
      path.setAttribute('data-iso', p.iso3);
      path.addEventListener('click', function () { if (!arrastou) abrirFicha(p.iso3); });
      path.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirFicha(p.iso3); } });
      frag.appendChild(path);
      estado.elems.set(p.iso3, path);
      estado.porIso.set(p.iso3, p);
    });
    svgEl.appendChild(frag);
    var dl = $('mp-lista-paises');
    fronteiras.paises.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); })
      .forEach(function (p) { dl.appendChild(el('option', { value: p.nome })); });
  }

  function textoValor(ind, v) { return K.formatar(v.valor, ind.casas == null ? 1 : ind.casas) + ' ' + ind.unidade + ' (' + v.ano + ')'; }
  function motivo(ind) { return String(ind.status).replace(/^não baixado:\s*/, ''); }

  function aplicarCamada(ind) {
    estado.atual = ind;
    Array.prototype.forEach.call(doc.querySelectorAll('#mp-camadas button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === ind.indicador)); });
    var leg = $('mp-legenda');
    M.limpar(leg);
    var aviso = $('mp-indisponivel');
    var ok = K.disponivel(ind);
    aviso.hidden = ok;
    leg.appendChild(el('p', { class: 'mp-leg-titulo' }, ind.nome + (ind.unidade ? ' (' + ind.unidade + ')' : '')));
    var ul = el('ul', { class: 'mp-leg-lista' });
    var cortes = [];
    if (ok) {
      var vals = Object.keys(ind.valores).map(function (k) { return ind.valores[k].valor; });
      cortes = K.cortesQuantis(vals, 5);
      K.faixas(vals, 5).forEach(function (f) {
        var li = el('li');
        li.appendChild(el('span', { class: 'mp-amostra mp-c-' + f.classe, 'aria-hidden': 'true' }));
        li.appendChild(el('span', {}, K.formatar(f.de, ind.casas == null ? 1 : ind.casas) + ' a ' + K.formatar(f.ate, ind.casas == null ? 1 : ind.casas)));
        ul.appendChild(li);
      });
      leg.appendChild(el('p', { class: 'mp-leg-titulo lm-mini' }, 'Ano de referência mais comum: ' + ind.ano + '. Cada país mostra o seu ano.'));
    } else {
      aviso.textContent = 'Dados indisponíveis para esta camada: ' + motivo(ind);
    }
    var sem = el('li');
    sem.appendChild(el('span', { class: 'mp-amostra mp-c-sem', 'aria-hidden': 'true' }));
    sem.appendChild(el('span', {}, 'Sem dados'));
    ul.appendChild(sem);
    leg.appendChild(ul);
    estado.elems.forEach(function (path, iso) {
      var v = ok ? ind.valores[iso] : undefined;
      var c = v ? K.classeDe(v.valor, cortes) : -1;
      path.setAttribute('class', 'mp-pais' + (c >= 0 ? ' mp-c' + c : '') + (estado.sel === iso ? ' mp-sel' : ''));
      var nome = estado.porIso.get(iso).nome;
      path.setAttribute('aria-label', v ? nome + ': ' + textoValor(ind, v) : nome + ': sem dados nesta camada');
    });
    if (estado.sel) abrirFicha(estado.sel, false);
  }

  function montarCamadas() {
    var cont = $('mp-camadas');
    Object.keys(GRUPOS).forEach(function (g) {
      var itens = estado.indicadores.filter(function (i) { return i.grupo === g; });
      if (!itens.length) return;
      cont.appendChild(el('h2', { class: 'mp-grupo' }, GRUPOS[g]));
      var linha = el('div', { class: 'mp-linha', role: 'group', 'aria-label': GRUPOS[g] });
      itens.forEach(function (ind) {
        var b = el('button', { type: 'button', class: 'lm-btn-sec', 'aria-pressed': 'false' }, ind.nome);
        b.dataset.id = ind.indicador;
        b.addEventListener('click', function () { aplicarCamada(ind); });
        linha.appendChild(b);
      });
      cont.appendChild(linha);
    });
  }

  // Diretrizes, estudos e notícias do país. Carrega só quando a primeira ficha é aberta.
  var porPais = null;
  function linkSeguro(url, texto) {
    var a = el('a', {}, texto);
    if (K.urlSegura(url)) { a.setAttribute('href', url); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
    return a;
  }
  function blocoSaude(titulo, nota, itens, linha) {
    var s = el('section', { class: 'mp-item' });
    s.appendChild(el('h3', {}, titulo));
    if (nota) s.appendChild(el('p', { class: 'mp-meta' }, nota));
    var ul = el('ul', { class: 'mp-fontes' });
    itens.forEach(function (x) { ul.appendChild(linha(x)); });
    s.appendChild(ul);
    return s;
  }
  function fonteColetada(x) {
    var li = el('li');
    li.appendChild(linkSeguro(x.url, x.titulo));
    li.appendChild(el('div', { class: 'mp-meta' }, [x.origem, x.data, x.paises > 1 ? 'repetido em ' + x.paises + ' países' : ''].filter(Boolean).join(' · ')));
    return li;
  }
  function anexarSaude(iso) {
    porPais = porPais || json('saude-por-pais.json').catch(function () { porPais = null; return null; });
    porPais.then(function (d) {
      var corpo = $('mp-ficha-corpo');
      var p = d && d.paises[iso];
      if (!p || estado.sel !== iso || corpo.querySelector('.mp-saude')) return;
      var bloco = el('div', { class: 'mp-saude' });
      if (p.diretrizes.length) {
        bloco.appendChild(blocoSaude('Diretrizes de tratamento', '⚠ marca quando a orientação diverge da OMS.', p.diretrizes, function (x) {
          var li = el('li');
          li.appendChild(linkSeguro(x.url, x.condicao + ': ' + x.orgao));
          if (x.diverge) li.appendChild(el('div', { class: 'mp-meta' }, '⚠ Diverge da OMS'));
          return li;
        }));
      }
      if (p.artigos.length) bloco.appendChild(blocoSaude('Estudos com autores deste país', 'Busca automática, sem avaliação de qualidade.', p.artigos, fonteColetada));
      if (p.noticias.length) bloco.appendChild(blocoSaude('Notícias de saúde do país', 'Triagem automática. Notícia não é prova científica.', p.noticias, fonteColetada));
      corpo.appendChild(bloco);
    });
  }

  function abrirFicha(iso, foco) {
    var p = estado.porIso.get(iso);
    if (!p) return;
    estado.sel = iso;
    estado.elems.forEach(function (e, i) { e.classList.toggle('mp-sel', i === iso); });
    var ficha = $('mp-ficha');
    $('mp-ficha-nome').textContent = p.nome;
    var dl = el('dl');
    estado.indicadores.forEach(function (ind) {
      var item = el('div', { class: 'mp-item' });
      item.appendChild(el('dt', {}, ind.nome));
      var dd = el('dd');
      var v = K.disponivel(ind) ? ind.valores[iso] : null;
      if (v) {
        dd.appendChild(doc.createTextNode(K.formatar(v.valor, ind.casas == null ? 1 : ind.casas) + ' ' + ind.unidade));
        dd.appendChild(el('div', { class: 'mp-meta' }, 'Ano ' + v.ano));
      } else if (K.disponivel(ind)) dd.appendChild(el('span', { class: 'mp-meta' }, 'Sem dado para este país'));
      else dd.appendChild(el('span', { class: 'mp-meta' }, 'Dados indisponíveis (' + motivo(ind) + ')'));
      var fonte = el('div', { class: 'mp-meta' });
      var a = el('a', {}, ind.fonte);
      if (K.urlSegura(ind.url)) { a.setAttribute('href', ind.url); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
      fonte.appendChild(doc.createTextNode('Fonte: '));
      fonte.appendChild(a);
      fonte.appendChild(doc.createTextNode(' · ' + ind.licenca + ' · baixado em ' + String(ind.baixadoEm).slice(0, 10)));
      dd.appendChild(fonte);
      item.appendChild(dd);
      dl.appendChild(item);
    });
    M.substituir($('mp-ficha-corpo'), [dl]);
    anexarSaude(iso);
    ficha.hidden = false;
    if (foco !== false) { ficha.focus({ preventScroll: true }); if (ficha.scrollIntoView) ficha.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  }

  function fecharFicha() {
    var iso = estado.sel;
    estado.sel = null;
    $('mp-ficha').hidden = true;
    estado.elems.forEach(function (e) { e.classList.remove('mp-sel'); });
    var alvo = iso && estado.elems.get(iso);
    if (alvo) alvo.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ zoom e arrasto por viewBox
  function aplicarVB() {
    var v = estado.vb;
    svgEl.setAttribute('viewBox', v.x.toFixed(1) + ' ' + v.y.toFixed(1) + ' ' + v.w.toFixed(1) + ' ' + v.h.toFixed(1));
  }
  function zoom(fator, cx, cy) { estado.vb = K.zoomar(estado.vb, fator, cx, cy); aplicarVB(); }
  function mover(dx, dy) { estado.vb = K.limitar({ x: estado.vb.x + dx, y: estado.vb.y + dy, w: estado.vb.w }); aplicarVB(); }

  function ligarZoom() {
    $('mp-z-mais').addEventListener('click', function () { zoom(0.6); });
    $('mp-z-menos').addEventListener('click', function () { zoom(1 / 0.6); });
    $('mp-z-reset').addEventListener('click', function () { estado.vb = Object.assign({}, K.VB0); aplicarVB(); });
    svgEl.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = svgEl.getBoundingClientRect();
      zoom(e.deltaY < 0 ? 0.8 : 1.25, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    }, { passive: false });
    var ponteiros = new Map();
    var dist0 = 0, base = null, inicio = null;
    svgEl.addEventListener('pointerdown', function (e) {
      ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      arrastou = false;
      inicio = { x: e.clientX, y: e.clientY, vb: Object.assign({}, estado.vb) };
      if (ponteiros.size === 2) {
        var pts = Array.from(ponteiros.values());
        dist0 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        base = Object.assign({}, estado.vb);
      }
    });
    root.addEventListener('pointermove', function (e) {
      if (!ponteiros.has(e.pointerId) || !inicio) return;
      ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var r = svgEl.getBoundingClientRect();
      if (ponteiros.size === 2 && dist0) {
        var pts = Array.from(ponteiros.values());
        var f = dist0 / Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        estado.vb = K.zoomar(base, f);
        aplicarVB();
        arrastou = true;
        return;
      }
      var dx = e.clientX - inicio.x, dy = e.clientY - inicio.y;
      if (!arrastou && Math.hypot(dx, dy) < 5) return;
      arrastou = true;
      svgEl.classList.add('mp-arrastando');
      estado.vb = K.limitar({ x: inicio.vb.x - (dx / r.width) * inicio.vb.w, y: inicio.vb.y - (dy / r.width) * inicio.vb.w, w: inicio.vb.w });
      aplicarVB();
    });
    function fim(e) {
      ponteiros.delete(e.pointerId);
      if (ponteiros.size < 2) dist0 = 0;
      if (!ponteiros.size) { svgEl.classList.remove('mp-arrastando'); root.setTimeout(function () { arrastou = false; }, 0); }
    }
    root.addEventListener('pointerup', fim);
    root.addEventListener('pointercancel', fim);
    svgEl.addEventListener('keydown', function (e) {
      if (e.target !== svgEl) return;
      var passo = estado.vb.w * 0.1;
      if (e.key === '+' || e.key === '=') zoom(0.6);
      else if (e.key === '-') zoom(1 / 0.6);
      else if (e.key === 'ArrowLeft') mover(-passo, 0);
      else if (e.key === 'ArrowRight') mover(passo, 0);
      else if (e.key === 'ArrowUp') mover(0, -passo);
      else if (e.key === 'ArrowDown') mover(0, passo);
      else return;
      e.preventDefault();
    });
  }

  function ligarBusca() {
    var entrada = $('mp-busca');
    function buscar() {
      if (!K.normalizar(entrada.value)) return;
      var p = K.buscarPais(estado.paises, entrada.value);
      var aviso = $('mp-aviso-busca');
      if (!p) { aviso.textContent = 'País não encontrado.'; return; }
      aviso.textContent = 'Ficha de ' + p.nome + ' aberta.';
      abrirFicha(p.iso3);
    }
    $('mp-busca-form').addEventListener('submit', function (e) { e.preventDefault(); buscar(); });
    entrada.addEventListener('change', buscar);
  }

  function iniciar() {
    return Promise.all([json('fronteiras.json'), json('indice.json')]).then(function (r) {
      var fronteiras = r[0], indice = r[1];
      return Promise.all(indice.indicadores.map(function (i) { return json(i.arquivo); })).then(function (inds) {
        estado.indicadores = inds;
        desenharPaises(fronteiras);
        montarCamadas();
        ligarZoom();
        ligarBusca();
        $('mp-ficha-fechar').addEventListener('click', fecharFicha);
        doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('mp-ficha').hidden) fecharFicha(); });
        if (root.matchMedia && root.matchMedia('(max-width: 800px)').matches) $('mp-legenda-caixa').open = false;
        aplicarCamada(estado.indicadores.filter(K.disponivel)[0] || estado.indicadores[0]);
        doc.documentElement.setAttribute('data-mapa-pronto', '1');
      });
    });
  }

  iniciar().catch(function (e) {
    var a = $('mp-indisponivel');
    a.hidden = false;
    a.textContent = 'Não foi possível carregar o mapa. Tente de novo mais tarde.';
    if (root.console) root.console.warn('mapa:', e && e.message);
  });
})(typeof window !== 'undefined' ? window : globalThis);
