/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tela do Bulário: biblioteca das fichas (busca e filtros por classe, parte do corpo e condição, "como funciona") e a
// ficha detalhada (para que serve, como usar, cuidados, guardar, descartar; linguagem simples ou técnica; termos
// explicáveis; embalagem ilustrada fictícia e analogias). Regras em bulario-core.js. Favoritas e progresso ficam só no
// aparelho (bulario-guardados.js); nada é enviado. Cada ficha tem link próprio (#bula=<id> na plataforma).
// Só DOM seguro (createElement e textContent).
(function (root) {
  'use strict';

  var doc = root.document;
  var B = root.LaiftBulario;
  var M = root.LaiftModulo;
  if (!B || !M) return;
  var el = M.el, svg = M.svg;
  var app = doc.getElementById('lm-app');

  var filtros = { busca: '', classe: '', sistema: '', condicao: '', ordem: 'nome' };
  var nivel = 'simples';
  var rolagemLista = 0;
  var fichaAtual = null;
  var soFavoritas = false;

  // ------------------------------------------------------------ biblioteca
  function seletor(chave, lista, rotuloTodos, aoMudar) {
    var s = el('select');
    s.appendChild(M.opcao('', rotuloTodos));
    lista.forEach(function (o) { s.appendChild(M.opcao(o.id, o.nome + ' (' + o.total + ')')); });
    s.value = filtros[chave];
    s.addEventListener('change', function () { filtros[chave] = s.value; aoMudar(); });
    return s;
  }

  function cartao(i) {
    var li = el('li', 'bu-item');
    var topo = el('div', 'bu-item-topo');
    topo.appendChild(el('h2', 'bu-nome', i.nome));
    topo.appendChild(el('span', 'lm-etiqueta', i.classe_nome));
    var G = root.LaiftBularioGuardados;
    if (G && G.favorita(i.id)) topo.appendChild(el('span', 'lm-etiqueta', '★ Favorita'));
    if (G && G.vista(i.id)) topo.appendChild(el('span', 'lm-mini', '✓ já aberta'));
    var chips = el('ul', 'bu-chips');
    chips.setAttribute('aria-label', 'Parte do corpo e condições');
    chips.appendChild(el('li', 'bu-chip bu-chip-sistema', i.sistema_nome));
    i.condicoes_nomes.forEach(function (c) { chips.appendChild(el('li', 'bu-chip', c)); });
    var como = el('p', 'bu-como');
    como.appendChild(el('strong', '', 'Como funciona: '));
    como.appendChild(doc.createTextNode(i.como_funciona));
    var b = M.botao('Abrir a ficha', 'lm-btn-sec bu-abrir', function () { abrirFicha(i.id); });
    b.setAttribute('aria-label', 'Abrir a ficha de ' + i.nome);
    b.dataset.med = i.id;
    var mini = el('div', 'bu-item-emb');
    mini.appendChild(embalagem(B.ficha(i.id)));
    li.appendChild(mini);
    var caixas = el('p', 'lm-mini');
    li.appendChild(topo); li.appendChild(caixas); li.appendChild(chips); li.appendChild(como); li.appendChild(b);
    var R = root.LaiftBularioReconhecer;
    if (R) R.carregar().then(function (d) {
      var nomes = R.nomesDeCaixa(d, B.principios(i.id));
      if (nomes.length) caixas.textContent = 'Na caixa também: ' + nomes.slice(0, 5).join(', ') + (nomes.length > 5 ? '…' : '');
    });
    return li;
  }

  function biblioteca(focoEm) {
    fichaAtual = null;
    var op = B.opcoesFiltros();
    var busca = el('input');
    busca.type = 'search'; busca.id = 'bu-busca'; busca.maxLength = 60; busca.autocomplete = 'off';
    busca.placeholder = 'Ex.: enalapril, insulina'; busca.value = filtros.busca;
    var contagem = el('p', 'lm-status bu-contagem');
    contagem.setAttribute('role', 'status');
    contagem.setAttribute('aria-live', 'polite');
    var grade = el('ul', 'bu-grade');

    function listar() {
      var G = root.LaiftBularioGuardados;
      var achados = B.filtrar(filtros).filter(function (i) { return !soFavoritas || !G || G.favorita(i.id); });
      contagem.textContent = achados.length + ' de ' + B.TOTAL + ' medicamentos';
      M.limpar(grade);
      if (!achados.length) grade.appendChild(el('li', 'bu-vazio', soFavoritas ? 'Nenhuma favorita aqui. Abra uma ficha e toque em "Favoritar".' : 'Nenhum medicamento encontrado. Tente outro nome ou limpe os filtros.'));
      achados.forEach(function (i) { grade.appendChild(cartao(i)); });
    }

    var sClasse = seletor('classe', op.classes, 'Todas', listar);
    var sSistema = seletor('sistema', op.sistemas, 'Todas as partes', listar);
    var sCond = seletor('condicao', op.condicoes, 'Todas', listar);
    sClasse.id = 'bu-classe'; sSistema.id = 'bu-sistema'; sCond.id = 'bu-condicao';
    var sOrdem = el('select');
    B.ORDENS.forEach(function (o) { sOrdem.appendChild(M.opcao(o.id, o.nome)); });
    sOrdem.id = 'bu-ordem'; sOrdem.value = filtros.ordem;
    sOrdem.addEventListener('change', function () { filtros.ordem = sOrdem.value; listar(); });
    busca.addEventListener('input', function () { filtros.busca = busca.value; listar(); });
    var limpar = M.botao('Limpar filtros', 'lm-btn-sec', function () {
      filtros = { busca: '', classe: '', sistema: '', condicao: '', ordem: filtros.ordem };
      soFavoritas = false;
      if (fav) fav.setAttribute('aria-pressed', 'false');
      busca.value = ''; sClasse.value = ''; sSistema.value = ''; sCond.value = '';
      listar();
      busca.focus();
    });
    var fav = root.LaiftBularioGuardados ? M.botao('Só favoritas', 'lm-btn-sec bu-favoritas', function () {
      soFavoritas = !soFavoritas;
      fav.setAttribute('aria-pressed', String(soFavoritas));
      listar();
    }) : null;
    if (fav) fav.setAttribute('aria-pressed', String(soFavoritas));
    var form = el('form', 'bu-filtros');
    form.setAttribute('role', 'search');
    form.setAttribute('aria-label', 'Filtros do bulário');
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    [M.campo('Buscar por nome, substância, classe ou condição', busca), M.campo('Ordenar por', sOrdem), M.campo('Classe farmacológica', sClasse), M.campo('Parte do corpo', sSistema), M.campo('Condição', sCond), fav, limpar]
      .forEach(function (n) { if (n) form.appendChild(n); });

    var trat = root.LaiftBularioTratamentos ? M.botao('Tratamentos por condição', 'lm-btn-sec', function () { root.LaiftBularioTratamentos.abrir(app, biblioteca); }) : null;
    var comp = root.LaiftBularioComparar ? M.botao('Comparar medicamentos', 'lm-btn-sec', function () { root.LaiftBularioComparar.abrir(app, biblioteca); }) : null;
    var rec = root.LaiftBularioReconhecer ? M.botao('Reconhecer pela caixa', 'lm-btn-sec', function () { root.LaiftBularioReconhecer.abrir(app, biblioteca); }) : null;
    // Trilha "Comece aqui": a ordem sugerida de uso, com o progresso guardado só no aparelho.
    var atalhos = el('nav', 'lm-secao bu-trilha');
    atalhos.setAttribute('aria-label', 'Comece aqui');
    atalhos.appendChild(el('h2', 'bu-nome', 'Comece aqui'));
    var passos = el('ol', 'bu-trilha-passos');
    [[rec, 'Tem uma caixa na mão? Descubra qual é a substância.'],
      [null, 'Leia a ficha do medicamento, logo abaixo.'],
      [trat, 'Entenda a condição, do básico aos estudos.'],
      [comp, 'Compare duas substâncias lado a lado.']].forEach(function (x) {
      var li = el('li');
      li.appendChild(el('span', 'bu-texto', x[1]));
      if (x[0]) li.appendChild(x[0]);
      passos.appendChild(li);
    });
    atalhos.appendChild(passos);
    var G = root.LaiftBularioGuardados;
    if (G) {
      var ids = B.itens().map(function (i) { return i.id; });
      atalhos.appendChild(el('p', 'lm-mini bu-progresso', 'Você já abriu ' + G.quantas(ids) + ' de ' + ids.length + ' fichas. Isso e as favoritas ficam só neste aparelho.'));
      if (G.temDados()) atalhos.appendChild(M.botao('Apagar favoritas e progresso', 'lm-btn-sec bu-apagar', function () { G.apagar(); soFavoritas = false; biblioteca(); }));
    }
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-label', 'Fichas de medicamentos');
    sec.appendChild(form);
    sec.appendChild(contagem);
    sec.appendChild(grade);
    M.substituir(app, [
      M.cabecalho('Bulário', 'Fichas de medicamentos: procure pelo nome e filtre por classe, parte do corpo ou condição. Toque em "Abrir a ficha" para ler tudo em linguagem simples ou técnica.', B.SELO),
      atalhos,
      sec,
      el('p', 'lm-rodape', B.FONTE + ' Para decisões sobre o seu tratamento, procure o farmacêutico ou o prescritor.'),
    ]);
    listar();
    doc.title = 'Bulário · LAIFT';
    if (focoEm) {
      var alvo = app.querySelector('.bu-abrir[data-med="' + focoEm + '"]');
      root.scrollTo(0, rolagemLista);
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  // ------------------------------------------------------------ embalagem fictícia e analogias (SVG próprio)
  var COR = { branco: '#f6f4ee', azul: '#6aa7e0', amarelo: '#f2d44d', rosa: '#f1a1c0', verde: '#7cc47f', laranja: '#f0a050' };
  function corDe(i) { return COR[B.CORES_COMPRIMIDO[i]] || COR.branco; }

  function comprimido(formato, cor, cx, cy, s) {
    s = s || 1;
    var f = corDe(cor);
    if (formato === 'oval') return svg('ellipse', { cx: cx, cy: cy, rx: 11 * s, ry: 6.5 * s, fill: f, stroke: '#7a7a72', 'stroke-width': 1.2 });
    if (formato === 'capsula') return svg('g', {},
      svg('rect', { x: cx - 12 * s, y: cy - 5.5 * s, width: 24 * s, height: 11 * s, rx: 5.5 * s, fill: f, stroke: '#7a7a72', 'stroke-width': 1.2 }),
      svg('line', { x1: cx, y1: cy - 5.5 * s, x2: cx, y2: cy + 5.5 * s, stroke: '#7a7a72', 'stroke-width': 1 }));
    return svg('circle', { cx: cx, cy: cy, r: 7.5 * s, fill: f, stroke: '#7a7a72', 'stroke-width': 1.2 });
  }

  function embalagem(f, tipo) {
    var nome = f.nome;
    var cor = B.CORES_COMPRIMIDO.indexOf((f.comprimido && f.comprimido.cor_padrao) || 'branco');
    var formato = (f.comprimido && f.comprimido.formato) || 'redondo';
    var raiz = svg('svg', { class: 'bu-embalagem', viewBox: '0 0 220 150', role: 'img', 'aria-label': nome + ': ' + B.ILUSTRACAO },
      svg('rect', { x: 0, y: 0, width: 220, height: 150, rx: 12, class: 'bu-emb-fundo' }));
    function rotulo(x, y, w) {
      return svg('g', {},
        svg('rect', { x: x, y: y, width: w, height: 30, rx: 4, fill: '#ffffff', stroke: '#b8c4bc' }),
        M.textoSvg(x + w / 2, y + 13, nome.length > 22 ? nome.slice(0, 21) + '…' : nome, 'bu-emb-nome', { 'text-anchor': 'middle' }),
        M.textoSvg(x + w / 2, y + 25, B.ILUSTRACAO, 'bu-emb-ficticia', { 'text-anchor': 'middle' }));
    }
    var forma = tipo || f.forma;
    if (forma === 'ampola') {
      raiz.appendChild(svg('path', { d: 'M100 16 h20 v22 q14 10 14 26 v36 q0 8 -8 8 h-32 q-8 0 -8 -8 v-36 q0 -16 14 -26z', fill: '#f3e3b0', stroke: '#b88a3a', 'stroke-width': 2 }));
      raiz.appendChild(svg('rect', { x: 100, y: 32, width: 20, height: 4, fill: '#c0392b' }));
      raiz.appendChild(rotulo(52, 112, 116));
    } else if (forma === 'caixa') {
      raiz.appendChild(svg('rect', { x: 40, y: 28, width: 140, height: 90, rx: 6, fill: '#e8f1ee', stroke: '#7da393', 'stroke-width': 2 }));
      raiz.appendChild(svg('rect', { x: 40, y: 28, width: 140, height: 18, fill: '#0f6f62', opacity: 0.85 }));
      raiz.appendChild(rotulo(52, 58, 116));
      raiz.appendChild(M.textoSvg(52, 108, 'FICTÍCIO', 'bu-emb-faixa'));
      raiz.appendChild(comprimido(formato, cor, 150, 100, 1.1));
    } else if (forma === 'blister') {
      raiz.appendChild(svg('rect', { x: 28, y: 22, width: 164, height: 78, rx: 8, fill: '#d9dfe3', stroke: '#8d99a1', 'stroke-width': 2 }));
      for (var i = 0; i < 4; i++) for (var j = 0; j < 2; j++) {
        raiz.appendChild(svg('ellipse', { cx: 56 + i * 36, cy: 46 + j * 30, rx: 13, ry: 11, fill: '#eef2f4', stroke: '#8d99a1' }));
        raiz.appendChild(comprimido(formato, cor, 56 + i * 36, 46 + j * 30, 0.95));
      }
      raiz.appendChild(rotulo(52, 108, 116));
    } else if (forma === 'frasco') {
      raiz.appendChild(svg('rect', { x: 66, y: 14, width: 52, height: 22, rx: 4, fill: '#0f6f62' }));
      raiz.appendChild(svg('rect', { x: 58, y: 34, width: 68, height: 100, rx: 12, fill: '#f0c987', opacity: 0.9, stroke: '#b88a3a', 'stroke-width': 2 }));
      raiz.appendChild(rotulo(50, 62, 84));
      [[160, 120], [182, 132], [170, 106]].forEach(function (p) { raiz.appendChild(comprimido(formato, cor, p[0], p[1], 1.2)); });
    } else if (forma === 'caneta') {
      raiz.appendChild(svg('rect', { x: 22, y: 56, width: 150, height: 36, rx: 10, fill: '#f4f6f5', stroke: '#8d99a1', 'stroke-width': 2 }));
      raiz.appendChild(svg('rect', { x: 22, y: 56, width: 52, height: 36, rx: 10, fill: corDe(cor), stroke: '#8d99a1', 'stroke-width': 2 }));
      raiz.appendChild(svg('rect', { x: 172, y: 63, width: 26, height: 22, rx: 4, fill: '#d9dfe3', stroke: '#8d99a1', 'stroke-width': 2 }));
      raiz.appendChild(svg('line', { x1: 198, y1: 74, x2: 212, y2: 74, stroke: '#8d99a1', 'stroke-width': 2 }));
      raiz.appendChild(svg('rect', { x: 84, y: 64, width: 40, height: 20, rx: 3, fill: '#ffffff', stroke: '#b8c4bc' }));
      raiz.appendChild(M.textoSvg(104, 78, '• • •', 'bu-emb-nome', { 'text-anchor': 'middle' }));
      raiz.appendChild(rotulo(48, 104, 124));
    } else if (forma === 'frasco_insulina') {
      raiz.appendChild(svg('rect', { x: 78, y: 14, width: 64, height: 24, rx: 5, fill: corDe(cor), stroke: '#6b756f' }));
      raiz.appendChild(svg('rect', { x: 70, y: 38, width: 80, height: 96, rx: 10, fill: '#e6f3f7', opacity: 0.95, stroke: '#6f9aa6', 'stroke-width': 2 }));
      raiz.appendChild(svg('rect', { x: 72, y: 90, width: 76, height: 42, rx: 8, fill: '#cfe8ef' }));
      raiz.appendChild(rotulo(60, 52, 100));
    } else {
      raiz.appendChild(svg('rect', { x: 46, y: 30, width: 128, height: 88, rx: 6, fill: '#f3e4c8', stroke: '#b88a3a', 'stroke-width': 2 }));
      raiz.appendChild(svg('path', { d: 'M70 108 q10 -26 28 -16 q10 -16 24 -2 q16 -4 14 14 q-26 8 -66 4z', fill: '#d9a35a', stroke: '#8a5e22' }));
      raiz.appendChild(svg('path', { d: 'M148 60 q18 -22 30 -8 q-6 20 -30 8z', fill: '#6cb26a', stroke: '#3f7d3d' }));
      raiz.appendChild(rotulo(56, 40, 100));
    }
    return raiz;
  }

  function g(cls) { return svg.apply(null, ['g', { class: cls }].concat(Array.prototype.slice.call(arguments, 1))); }

  function cena(id) {
    var r = svg('svg', { class: 'bu-anim bu-anim-' + id, viewBox: '0 0 240 140', 'data-estado': 'antes', 'aria-hidden': 'true', focusable: 'false' },
      svg('rect', { width: 240, height: 140, rx: 12, class: 'bu-anim-fundo' }));
    if (id === 'adesao') {
      r.appendChild(svg('rect', { x: 0, y: 112, width: 240, height: 28, class: 'chao' }));
      r.appendChild(g('planta', svg('line', { x1: 120, y1: 98, x2: 120, y2: 44, stroke: '#3f9a4a', 'stroke-width': 5, 'stroke-linecap': 'round' }),
        svg('ellipse', { cx: 102, cy: 60, rx: 16, ry: 8, class: 'folha', transform: 'rotate(-25 102 60)' }), svg('ellipse', { cx: 138, cy: 52, rx: 16, ry: 8, class: 'folha', transform: 'rotate(25 138 52)' })));
      r.appendChild(svg('path', { d: 'M96 96 h48 l-6 30 h-36z', fill: '#b5683c', stroke: '#7a4524' }));
      r.appendChild(g('regador', svg('rect', { x: 28, y: 22, width: 40, height: 26, rx: 5, fill: '#6aa7e0', stroke: '#3b78b0' }), svg('path', { d: 'M68 30 l22 10 l-4 5 l-18 -6z', fill: '#6aa7e0', stroke: '#3b78b0' })));
      [0, 1, 2].forEach(function (i) { r.appendChild(svg('circle', { cx: 94 + i * 7, cy: 56 + i * 4, r: 3.2, class: 'gota' })); });
    } else if (id === 'meiavida') {
      r.appendChild(svg('rect', { x: 90, y: 50, width: 60, height: 60, rx: 8, class: 'gelo-fantasma' }));
      r.appendChild(svg('ellipse', { cx: 120, cy: 112, rx: 28, ry: 6, class: 'poca' }));
      r.appendChild(svg('rect', { x: 90, y: 50, width: 60, height: 60, rx: 8, class: 'gelo' }));
      r.appendChild(svg('path', { d: 'M100 62 l12 -4', class: 'brilho' }));
      r.appendChild(M.textoSvg(120, 28, '½', 'anim-grande', { 'text-anchor': 'middle' }));
    } else if (id === 'sorvete') {
      r.appendChild(svg('circle', { cx: 200, cy: 32, r: 15, class: 'sol' }));
      for (var i = 0; i < 6; i++) r.appendChild(svg('line', { x1: 200 + Math.cos(i * 1.05) * 20, y1: 32 + Math.sin(i * 1.05) * 20, x2: 200 + Math.cos(i * 1.05) * 28, y2: 32 + Math.sin(i * 1.05) * 28, class: 'raio-sol' }));
      r.appendChild(M.textoSvg(32, 36, '❄', 'gelo-sinal', { 'font-size': 22 }));
      r.appendChild(svg('path', { d: 'M104 78 L120 126 L136 78z', fill: '#e0b070', stroke: '#a87a38' }));
      r.appendChild(g('bola', svg('circle', { cx: 120, cy: 68, r: 24, class: 'bola-sorvete' })));
      r.appendChild(svg('path', { d: 'M104 90 q0 18 6 18 q6 0 6 -18z', class: 'gota-sorvete' }));
    } else if (id === 'torneira') {
      r.appendChild(svg('rect', { x: 20, y: 26, width: 110, height: 14, rx: 4, fill: '#8d99a1' }));
      r.appendChild(svg('rect', { x: 118, y: 26, width: 14, height: 28, rx: 3, fill: '#8d99a1' }));
      r.appendChild(g('registro', svg('rect', { x: 56, y: 12, width: 34, height: 8, rx: 3, fill: '#c0392b' }), svg('rect', { x: 70, y: 18, width: 6, height: 10, fill: '#8d99a1' })));
      r.appendChild(svg('rect', { x: 122, y: 54, width: 6, height: 52, rx: 3, class: 'jato' }));
      r.appendChild(svg('path', { d: 'M104 106 h48 l-6 30 h-36z', fill: '#e8ecee', stroke: '#8d99a1', 'stroke-width': 2 }));
      r.appendChild(svg('rect', { x: 108, y: 112, width: 40, height: 20, class: 'agua-balde' }));
    } else {
      r.appendChild(svg('rect', { x: 58, y: 38, width: 116, height: 64, rx: 10, fill: 'none', class: 'bat-corpo' }));
      r.appendChild(svg('rect', { x: 174, y: 59, width: 10, height: 22, rx: 3, class: 'bat-polo' }));
      r.appendChild(svg('rect', { x: 64, y: 44, width: 104, height: 52, rx: 6, class: 'bat-nivel' }));
      r.appendChild(M.textoSvg(116, 128, '!', 'bat-alerta', { 'text-anchor': 'middle' }));
    }
    return r;
  }

  function blocoAnalogia(a) {
    var fig = el('figure', 'bu-analogia');
    var s = cena(a.id);
    var leg = el('figcaption', 'bu-analogia-leg');
    leg.appendChild(el('strong', '', a.titulo));
    leg.appendChild(el('span', '', a.legenda));
    var b = M.botao('Tocar para ver', 'lm-btn-sec bu-analogia-botao');
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', 'Tocar para ver: ' + a.titulo);
    var porque = el('p', 'bu-analogia-porque');
    porque.appendChild(el('b', '', 'Por quê: '));
    porque.appendChild(doc.createTextNode(a.porque));
    function alternar() {
      var depois = s.getAttribute('data-estado') === 'antes';
      s.setAttribute('data-estado', depois ? 'depois' : 'antes');
      b.setAttribute('aria-pressed', String(depois));
      b.textContent = depois ? 'Ver o antes' : 'Tocar para ver';
    }
    b.addEventListener('click', alternar);
    s.addEventListener('click', alternar);
    fig.appendChild(s); fig.appendChild(leg); fig.appendChild(b); fig.appendChild(porque);
    return fig;
  }

  // ------------------------------------------------------------ ficha detalhada
  function paragrafo(f, secao, destino) {
    var p = el('p', 'bu-texto');
    var nota = null;
    B.trechosDaBula(f.secoes[secao][nivel]).forEach(function (tr) {
      if (!tr.termo) { p.appendChild(doc.createTextNode(tr.texto)); return; }
      var def = f.termos.filter(function (x) { return x.chave === tr.termo; })[0];
      var b = M.botao(tr.texto, 'bu-termo');
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-label', tr.texto + ': o que isso quer dizer');
      b.addEventListener('click', function () {
        if (nota) {
          nota.parentNode.removeChild(nota); nota = null;
          Array.prototype.forEach.call(p.querySelectorAll('.bu-termo'), function (x) { x.setAttribute('aria-expanded', 'false'); });
          return;
        }
        nota = el('p', 'bu-termo-nota');
        nota.setAttribute('role', 'note');
        nota.appendChild(el('b', '', 'O que isso quer dizer: '));
        nota.appendChild(doc.createTextNode(def ? def.significa : ''));
        p.parentNode.insertBefore(nota, p.nextSibling);
        b.setAttribute('aria-expanded', 'true');
      });
      p.appendChild(b);
    });
    destino.appendChild(p);
  }

  function linkExterno(url, texto) {
    var l = el('a', 'bu-link', texto);
    l.href = url; l.target = '_blank'; l.rel = 'noopener noreferrer';
    return l;
  }

  // Link compartilhável: a plataforma abre a ficha a partir de /#bula=<id> (depois do login).
  function enderecoDaFicha(id) { return root.location.origin + '/#bula=' + id; }
  function copiarLink(id, aviso) {
    var url = enderecoDaFicha(id);
    function mostrar() {
      var campo = el('input');
      campo.type = 'text'; campo.readOnly = true; campo.value = url;
      campo.setAttribute('aria-label', 'Link desta ficha');
      M.substituir(aviso, [doc.createTextNode('Copie o link: '), campo]);
      campo.select();
    }
    var area = root.navigator && root.navigator.clipboard;
    if (!area || !area.writeText) { mostrar(); return; }
    area.writeText(url).then(function () { aviso.textContent = 'Link copiado. Quem abrir precisa entrar na plataforma.'; }, mostrar);
  }
  function limparLink() {
    if (root.location.hash && root.history && root.history.replaceState) root.history.replaceState(null, '', root.location.pathname + root.location.search);
  }
  function fichaDoEndereco() {
    var m = /^#ficha=([a-z0-9_-]{1,60})$/.exec(root.location.hash || '');
    return m && B.ficha(m[1]) ? m[1] : null;
  }

  function abrirFicha(id) {
    var f = B.ficha(id);
    if (!f) return;
    rolagemLista = root.scrollY || 0;
    fichaAtual = id;
    var item = B.itens().filter(function (i) { return i.id === id; })[0];
    var voltar = M.botao('← Voltar ao Bulário', 'lm-btn-sec bu-voltar', function () { limparLink(); biblioteca(id); });
    var acoes = el('div', 'lm-grupo-botoes');
    var G = root.LaiftBularioGuardados;
    if (G) {
      G.marcarVista(id);
      var estrela = M.botao('', 'lm-btn-sec bu-favoritar', function () { G.alternar(id); rotular(); });
      var rotular = function () {
        estrela.textContent = G.favorita(id) ? '★ Favorita' : '☆ Favoritar';
        estrela.setAttribute('aria-pressed', String(G.favorita(id)));
      };
      rotular();
      acoes.appendChild(estrela);
    }
    var aviso = el('p', 'lm-status bu-link-aviso');
    aviso.setAttribute('role', 'status');
    acoes.appendChild(M.botao('Copiar link desta ficha', 'lm-btn-sec bu-copiar', function () { copiarLink(id, aviso); }));
    var corpo = el('div', 'bu-corpo');
    var seletorNivel = el('div', 'lm-grupo-botoes');
    seletorNivel.setAttribute('role', 'group');
    seletorNivel.setAttribute('aria-label', 'Nível da linguagem');

    function desenhar() {
      M.limpar(corpo);
      B.PARTES.forEach(function (parte) {
        var sec = el('section', 'bu-secao-ficha bu-parte-' + parte.id);
        var h3 = el('h3');
        var ic = el('span', 'bu-icone', parte.icone);
        ic.setAttribute('aria-hidden', 'true');
        h3.appendChild(ic);
        h3.appendChild(doc.createTextNode(' ' + parte.titulo));
        sec.appendChild(h3);
        if (parte.de) paragrafo(f, parte.de, sec);
        else if (parte.id === 'composicao') sec.appendChild(el('p', 'bu-texto', B.principios(f.id).join(' + ') + '. Os demais componentes variam por fabricante e constam na bula.'));
        else {
          var falta = el('p', 'bu-texto bu-pendente', 'Ainda não redigido nesta ficha. Consulte este item na bula oficial: ');
          falta.appendChild(linkExterno(f.fonte.url, 'Bulário da Anvisa'));
          sec.appendChild(falta);
        }
        corpo.appendChild(sec);
      });
      var perto = B.proximos(f.id);
      var rel = el('section', 'bu-secao-ficha bu-proximos');
      rel.appendChild(el('h3', '', 'Produtos relacionados'));
      [['Mesmo princípio ativo', perto.mesmaSubstancia], ['Mesma classe, outra substância', perto.mesmaClasse]].forEach(function (grupo) {
        var p = el('p', 'bu-texto');
        p.appendChild(el('strong', '', grupo[0] + ': '));
        if (!grupo[1].length) p.appendChild(doc.createTextNode('nenhuma outra ficha neste bulário.'));
        grupo[1].forEach(function (i) { p.appendChild(M.botao(i.nome, 'lm-btn-sec bu-rel', function () { abrirFicha(i.id); })); });
        rel.appendChild(p);
      });
      rel.appendChild(el('p', 'lm-mini', 'Referência é o produto que serviu de base para registro; genérico tem o nome da substância e equivalência comprovada; similar tem nome próprio. A lista de produtos de cada tipo ainda depende dos dados abertos da Anvisa.'));
      corpo.appendChild(rel);
      var dl = el('dl', 'bu-glossario');
      f.termos.forEach(function (x) { dl.appendChild(el('dt', '', x.termo)); dl.appendChild(el('dd', '', x.significa)); });
      var det = el('details', 'bu-termos');
      det.appendChild(el('summary', '', 'O que isso quer dizer: todos os termos'));
      det.appendChild(dl);
      corpo.appendChild(det);
      Array.prototype.forEach.call(seletorNivel.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.nivel === nivel)); });
    }
    [['simples', 'Linguagem simples'], ['tecnico', 'Linguagem técnica']].forEach(function (n) {
      var b = M.botao(n[1], 'lm-btn-sec', function () { nivel = n[0]; desenhar(); });
      b.dataset.nivel = n[0];
      seletorNivel.appendChild(b);
    });

    var cab = el('div', 'bu-ficha-cab');
    var fig = el('figure', 'bu-ficha-emb');
    var tipos = B.variacoes(f);
    var quadro = el('div');
    var reais = el('div');
    var R = root.LaiftBularioReconhecer;
    if (R) R.carregar().then(function (d) {
      var bloco = R.fotosDaFicha(d, B.principios(f.id));
      if (bloco) reais.appendChild(bloco);
    });
    var legenda = el('figcaption', 'lm-mini');
    var botoes = el('div', 'lm-grupo-botoes');
    botoes.setAttribute('role', 'group');
    botoes.setAttribute('aria-label', 'Tipos de embalagem');
    function mostrar(tipo) {
      M.substituir(quadro, [embalagem(f, tipo)]);
      legenda.textContent = B.ILUSTRACAO + ': ' + B.ROTULO_FORMA[tipo] + '. Cores e formatos reais variam por fabricante.';
      Array.prototype.forEach.call(botoes.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.tipo === tipo)); });
    }
    if (tipos.length > 1) tipos.forEach(function (t) {
      var b = M.botao(B.ROTULO_FORMA[t], 'lm-btn-sec', function () { mostrar(t); });
      b.dataset.tipo = t;
      botoes.appendChild(b);
    });
    fig.appendChild(quadro); fig.appendChild(botoes); fig.appendChild(legenda);
    fig.appendChild(linkExterno('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent('caixa remédio ' + f.nome), 'Ver embalagens reais (busca de imagens, fora da LAIFT)'));
    fig.appendChild(reais);
    mostrar(tipos[0]);
    var lado = el('div', 'bu-ficha-lado');
    lado.appendChild(el('span', 'lm-etiqueta', item ? item.classe_nome : f.classe));
    if (item) {
      var chips = el('ul', 'bu-chips');
      chips.appendChild(el('li', 'bu-chip bu-chip-sistema', item.sistema_nome));
      item.condicoes_nomes.forEach(function (c) { chips.appendChild(el('li', 'bu-chip', c)); });
      lado.appendChild(chips);
      var como = el('p', 'bu-como');
      como.appendChild(el('strong', '', 'Como funciona: '));
      como.appendChild(doc.createTextNode(item.como_funciona));
      lado.appendChild(como);
    }
    lado.appendChild(seletorNivel);
    cab.appendChild(fig); cab.appendChild(lado);

    var art = el('article', 'lm-secao bu-ficha');
    art.setAttribute('aria-labelledby', 'bu-ficha-titulo');
    var h = el('h2', 'bu-ficha-titulo', f.nome);
    h.id = 'bu-ficha-titulo';
    h.tabIndex = -1;
    art.appendChild(h);
    art.appendChild(acoes);
    art.appendChild(aviso);
    art.appendChild(cab);
    art.appendChild(corpo);
    var analogias = B.analogiasDa(f);
    if (analogias.length) {
      var an = el('details', 'bu-analogias');
      an.open = true;
      an.appendChild(el('summary', '', 'Analogias do dia a dia (toque para ver)'));
      analogias.forEach(function (a) { an.appendChild(blocoAnalogia(a)); });
      art.appendChild(an);
    }
    var rod = el('footer', 'bu-ficha-rodape');
    rod.appendChild(el('p', 'lm-mini', B.AVISO_FICHA));
    rod.appendChild(el('p', 'lm-mini', 'Fonte de consulta: ' + f.fonte.nome + '. ' + f.fonte.nota + ' Texto redigido em ' + B.DATA_TEXTO + ', ainda sem revisão farmacêutica.'));
    // CON-01: aviso de erro para a diretoria (feedback já existente, pela plataforma); sem sessão, o diálogo explica.
    if (root.LaiftReviewSeal) {
      rod.appendChild(M.botao('Reportar erro', 'lm-btn-sec lm-reportar', function () {
        root.LaiftReviewSeal.report({ kind: 'ficha', module: 'bulario', id: id, topic: f.nome, excerpt: item ? item.como_funciona : f.nome });
      }));
    }
    art.appendChild(rod);

    M.substituir(app, [M.cabecalho('Bulário', '', B.SELO), voltar, art]);
    desenhar();
    doc.title = f.nome + ' · Bulário · LAIFT';
    root.scrollTo(0, 0);
    h.focus({ preventScroll: true });
  }

  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && fichaAtual) { limparLink(); biblioteca(fichaAtual); }
  });

  root.LaiftBularioTela = { abrirFicha: abrirFicha, biblioteca: biblioteca };
  root.addEventListener('hashchange', function () { var id = fichaDoEndereco(); if (id) abrirFicha(id); });
  biblioteca();
  if (fichaDoEndereco()) abrirFicha(fichaDoEndereco());
})(typeof window !== 'undefined' ? window : globalThis);
