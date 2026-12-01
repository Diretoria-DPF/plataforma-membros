/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Visualizador 3D da tela Reações químicas. Os modelos vêm prontos em desenhos/<id>.json (campo m3d, molfile gerado
// pelo OpenChemLib com o campo de força MMFF94 em tools/lab/gerar-desenhos-reacoes.mjs). O 3Dmol.js (vendor do
// Laboratório) só é carregado quando alguém abre o 3D. Janela modal com foco preso, Esc para fechar, estilos, giro e
// legenda das cores dos elementos. Só textContent.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  var SCRIPT = '../vendor/3dmol/3Dmol-min.js';

  // Cores do esquema Jmol (o mesmo que o 3Dmol aplica) e nomes em português.
  var ELEMENTOS = {
    H: ['hidrogênio', '#ffffff'], C: ['carbono', '#909090'], N: ['nitrogênio', '#3050f8'], O: ['oxigênio', '#ff0d0d'],
    S: ['enxofre', '#ffff30'], P: ['fósforo', '#ff8000'], F: ['flúor', '#90e050'], Cl: ['cloro', '#1ff01f'],
    Br: ['bromo', '#a62929'], I: ['iodo', '#940094'],
  };
  var ESTILOS = [
    { id: 'bolas', nome: 'Bolas e bastões', estilo: { stick: { radius: 0.14 }, sphere: { scale: 0.28 } } },
    { id: 'bastoes', nome: 'Bastões', estilo: { stick: { radius: 0.2 } } },
    { id: 'esferas', nome: 'Esferas (tamanho real)', estilo: { sphere: { scale: 1 } } },
  ];

  var carga = null;
  function carregar3Dmol() {
    if (root.$3Dmol) return Promise.resolve(root.$3Dmol);
    if (carga) return carga;
    carga = new Promise(function (ok, falha) {
      var s = doc.createElement('script');
      s.src = SCRIPT;
      s.onload = function () { root.$3Dmol ? ok(root.$3Dmol) : falha(new Error('3Dmol ausente')); };
      s.onerror = function () { carga = null; falha(new Error('3Dmol não carregou')); };
      doc.head.appendChild(s);
    });
    return carga;
  }

  function temWebGL() {
    try {
      var c = doc.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }

  /** Elementos presentes nos molfiles (bloco de átomos), na ordem C, H, depois alfabética. */
  function elementos(lista) {
    var vistos = {};
    lista.forEach(function (m) {
      var l = m.m3d.split('\n');
      var n = parseInt(l[3].slice(0, 3), 10);
      l.slice(4, 4 + n).forEach(function (x) { vistos[x.slice(31, 34).trim()] = true; });
    });
    return Object.keys(vistos).sort(function (a, b) {
      var p = { C: 0, H: 1 };
      return ((a in p) ? p[a] : 2) - ((b in p) ? p[b] : 2) || a.localeCompare(b);
    });
  }

  /** Número de átomos pesados (sem H) de um molfile: escolhe a "molécula principal" de cada lado. */
  function pesados(m3d) {
    var l = m3d.split('\n');
    var n = parseInt(l[3].slice(0, 3), 10);
    return l.slice(4, 4 + n).filter(function (x) { return x.slice(31, 34).trim() !== 'H'; }).length;
  }

  function corFundo() {
    var v = root.getComputedStyle(doc.documentElement).getPropertyValue('--laift-surface').trim();
    return v || '#ffffff';
  }

  /**
   * Abre a janela 3D. lista = [{ nome, m3d }]; gatilho = botão que abriu (o foco volta para ele).
   */
  function abrir(lista, titulo, gatilho) {
    var fundo = el('div', 'rq-3d-fundo');
    var caixa = el('div', 'rq-3d');
    caixa.setAttribute('role', 'dialog');
    caixa.setAttribute('aria-modal', 'true');
    caixa.setAttribute('aria-labelledby', 'rq-3d-titulo');
    var topo = el('div', 'rq-3d-topo');
    var h = el('h3', '', titulo);
    h.id = 'rq-3d-titulo';
    topo.appendChild(h);
    var fechar = M.botao('Fechar', 'lm-btn-sec rq-3d-fechar', function () { sair(); });
    topo.appendChild(fechar);
    caixa.appendChild(topo);

    var controles = el('div', 'rq-3d-controles');
    controles.setAttribute('role', 'group');
    controles.setAttribute('aria-label', 'Estilo do modelo');
    var botoesEstilo = ESTILOS.map(function (e, i) {
      var b = M.botao(e.nome, 'lm-btn-sec rq-3d-estilo', function () { aplicarEstilo(i); });
      b.setAttribute('aria-pressed', String(i === 0));
      controles.appendChild(b);
      return b;
    });
    var girar = M.botao('Girar', 'lm-btn-sec rq-3d-girar', function () { alternarGiro(); });
    girar.setAttribute('aria-pressed', 'false');
    controles.appendChild(girar);
    caixa.appendChild(controles);

    var grade = el('div', 'rq-3d-grade' + (lista.length > 1 ? ' rq-3d-duas' : ''));
    var paineis = lista.map(function (m, i) {
      var p = el('figure', 'rq-3d-painel');
      var area = el('div', 'rq-3d-area');
      area.setAttribute('role', 'img');
      area.setAttribute('aria-label', 'Modelo 3D de ' + m.nome);
      p.appendChild(area);
      p.appendChild(el('figcaption', 'rq-3d-nome', (lista.length > 1 ? (i === 0 ? 'Antes: ' : 'Depois: ') : '') + m.nome));
      grade.appendChild(p);
      return area;
    });
    caixa.appendChild(grade);
    if (lista.length > 1) grade.insertBefore(el('span', 'rq-3d-seta', '→'), grade.children[1]);

    caixa.appendChild(el('p', 'lm-mini rq-3d-dica', 'Arraste para girar; use a roda do mouse ou dois dedos para aproximar.'));
    var leg = el('ul', 'rq-3d-legenda');
    leg.setAttribute('aria-label', 'Cores dos elementos');
    elementos(lista).forEach(function (s) {
      var info = ELEMENTOS[s] || [s, '#ff1493'];
      var li = el('li');
      var ponto = el('span', 'rq-3d-ponto');
      ponto.style.background = info[1];
      li.appendChild(ponto);
      li.appendChild(doc.createTextNode(s + ' · ' + info[0]));
      leg.appendChild(li);
    });
    caixa.appendChild(leg);
    caixa.appendChild(el('p', 'lm-mini rq-3d-nota', 'Modelo calculado pela LAIFT (OpenChemLib e campo de força MMFF94): uma conformação de baixa energia da molécula isolada, aproximada. Visualização: 3Dmol.js (BSD-3).'));
    var aviso = el('p', 'lm-mini rq-3d-aviso');
    aviso.setAttribute('role', 'status');
    caixa.appendChild(aviso);

    fundo.appendChild(caixa);
    doc.body.appendChild(fundo);
    doc.body.classList.add('rq-3d-aberto');
    fechar.focus();

    var visores = [];
    var giro = false;
    var estiloAtual = 0;

    function aplicarEstilo(i) {
      estiloAtual = i;
      botoesEstilo.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k === i)); });
      visores.forEach(function (v) { v.setStyle({}, ESTILOS[i].estilo); v.render(); });
    }
    function alternarGiro() {
      giro = !giro;
      girar.setAttribute('aria-pressed', String(giro));
      visores.forEach(function (v) { v.spin(giro ? 'y' : false); });
    }
    function teclas(ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); sair(); return; }
      if (ev.key !== 'Tab') return;
      var foco = Array.prototype.filter.call(caixa.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled; });
      if (!foco.length) return;
      var prim = foco[0];
      var ult = foco[foco.length - 1];
      if (ev.shiftKey && doc.activeElement === prim) { ev.preventDefault(); ult.focus(); }
      else if (!ev.shiftKey && doc.activeElement === ult) { ev.preventDefault(); prim.focus(); }
    }
    function sair() {
      visores.forEach(function (v) { try { v.spin(false); v.clear(); } catch (e) { /* já descartado */ } });
      doc.removeEventListener('keydown', teclas);
      fundo.remove();
      doc.body.classList.remove('rq-3d-aberto');
      if (gatilho && gatilho.focus) gatilho.focus();
    }
    doc.addEventListener('keydown', teclas);
    fundo.addEventListener('click', function (ev) { if (ev.target === fundo) sair(); });

    if (!temWebGL()) {
      aviso.textContent = 'Este aparelho não oferece 3D (WebGL). Os desenhos 2D da reação mostram a mesma estrutura.';
      return;
    }
    aviso.textContent = 'Carregando o 3D…';
    carregar3Dmol().then(function ($3Dmol) {
      var bg = corFundo();
      paineis.forEach(function (area, i) {
        var v = $3Dmol.createViewer(area, { backgroundColor: bg, antialias: true });
        v.addModel(lista[i].m3d, 'sdf');
        v.setStyle({}, ESTILOS[estiloAtual].estilo);
        v.zoomTo();
        v.zoom(1.35); // o zoomTo deixa margem larga; aproxima para a molécula ocupar o quadro
        v.render();
        visores.push(v);
      });
      aviso.textContent = '';
      fundo.dataset.pronto = '1';
    }).catch(function () {
      aviso.textContent = 'O 3D não carregou agora. Tente de novo; os desenhos 2D seguem disponíveis.';
    });
  }

  root.LabReacoes3D = { abrir: abrir, pesados: pesados };
})(typeof window !== 'undefined' ? window : globalThis);
