/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Painel do processo (plano docs/planos/QUIMICA-E-ATLAS-CELULAR.md, Q4): na aba "Processo" da bancada, a linha do
// tempo da reação — temperatura e pH ao longo do tempo, o que há na vidraria agora (quantidade de cada espécie e os
// grupos funcionais de cada uma) e os acontecimentos (grupo funcional que aparece ou some, produto formado). Só LÊ o
// estado que o motor já calcula (window.sys, o pH do painel de leituras e window.labInfoEspecie); não muda a física.
// Carregado depois que a bancada abre (fora da carga inicial). Grupos pré-calculados pelo RDKit no Node
// (painel/grupos-especies.json, tools/lab/gerar-grupos-bancada.mjs). Só textContent.
(function (root) {
  'use strict';

  var doc = root.document;
  var AMOSTRA_MS = 500;
  var MAX_PONTOS = 240; // 2 minutos de história
  var MAX_EVENTOS = 40;

  var dados = { grupos: {}, especies: {} };
  var pontos = [];
  var eventos = [];
  var inicio = Date.now();
  var gruposAntes = null;
  var produtoAntes = null;
  var tinhaConteudo = false;
  var el = {};

  function no(tag, classe, texto) {
    var n = doc.createElement(tag);
    if (classe) n.className = classe;
    if (texto !== undefined) n.textContent = texto;
    return n;
  }
  function svg(tag, attrs) {
    var n = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function relogio(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function num(v, casas) { return v.toFixed(casas).replace('.', ','); }
  /** Duração legível: "12 s" ou "2 min 05 s" (curto, no gráfico) e "12 segundos" ou "2 minutos e 5 segundos" (leitor de tela). */
  function duracao(ms, extenso) {
    var s = Math.max(0, Math.round(ms / 1000));
    var m = Math.floor(s / 60);
    var r = s % 60;
    if (!extenso) return m ? m + ' min ' + String(r).padStart(2, '0') + ' s' : s + ' s';
    var seg = r + (r === 1 ? ' segundo' : ' segundos');
    return m ? m + (m === 1 ? ' minuto' : ' minutos') + (r ? ' e ' + seg : '') : seg;
  }

  function info(id) {
    try { return (root.labInfoEspecie && root.labInfoEspecie(id)) || null; } catch (e) { return null; }
  }
  function nomeDe(id) {
    var i = info(id);
    if (i && i.label) return i.label;
    return String(id).replace(/_(s|l|g|aq)$/, '').replace('_2-', '²⁻').replace('_2+', '²⁺');
  }
  function gruposDe(id) {
    var i = info(id);
    return (i && i.smiles && dados.especies[i.smiles]) || [];
  }
  function lerPH() {
    var t = (doc.getElementById('hudPH') || {}).textContent || '';
    var v = parseFloat(t.replace(',', '.'));
    return isFinite(v) ? v : null;
  }

  // ------------------------------------------------------------------ montagem
  function montar() {
    var aba = doc.getElementById('tabLog');
    var painel = aba && aba.querySelector('.panel');
    if (!painel || doc.getElementById('lpProcesso')) return false;
    var sec = no('section', 'lp-processo');
    sec.id = 'lpProcesso';
    sec.setAttribute('aria-label', 'Painel do processo');

    sec.appendChild(no('h4', 'lp-titulo', 'Temperatura e pH'));
    el.grafico = svg('svg', { viewBox: '0 0 300 120', class: 'lp-grafico', role: 'img', 'aria-label': 'Sem leituras ainda.' });
    sec.appendChild(el.grafico);
    var leg = no('ul', 'lp-legenda');
    [['lp-cor-temp', 'Temperatura (°C, escala à esquerda)'], ['lp-cor-ph', 'pH (0 a 14, escala à direita)']].forEach(function (x) {
      var li = no('li');
      li.appendChild(no('span', 'lp-traco ' + x[0]));
      li.appendChild(doc.createTextNode(x[1]));
      leg.appendChild(li);
    });
    sec.appendChild(leg);

    sec.appendChild(no('h4', 'lp-titulo', 'Na vidraria agora'));
    el.especies = no('ul', 'lp-especies');
    sec.appendChild(el.especies);

    sec.appendChild(no('h4', 'lp-titulo', 'Grupos funcionais presentes'));
    el.grupos = no('ul', 'lp-chips');
    sec.appendChild(el.grupos);

    sec.appendChild(no('h4', 'lp-titulo', 'Linha do tempo'));
    el.eventos = no('ol', 'lp-eventos');
    sec.appendChild(el.eventos);

    var cab = painel.querySelector('.panel-section-header');
    painel.insertBefore(sec, cab ? cab.nextSibling : painel.firstChild);
    doc.documentElement.classList.add('lp-ativo');
    return true;
  }

  // ------------------------------------------------------------------ eventos
  function evento(texto, tipo) {
    eventos.unshift({ t: Date.now() - inicio, texto: texto, tipo: tipo || '' });
    if (eventos.length > MAX_EVENTOS) eventos.length = MAX_EVENTOS;
  }

  // ------------------------------------------------------------------ amostragem
  function amostrar() {
    var sys = root.sys;
    if (!sys || !sys.especies) return;
    var agora = Date.now() - inicio;
    var vol = sys.vol || 0;
    pontos.push({ t: agora, temp: sys.temp, ph: vol > 0 ? lerPH() : null });
    if (pontos.length > MAX_PONTOS) pontos.shift();

    // grupos presentes (de quem ainda tem quantidade) e o que mudou
    var presentes = {};
    var origem = {};
    sys.especies.forEach(function (mmol, id) {
      if (!(mmol > 1e-6)) return;
      gruposDe(id).forEach(function (g) { presentes[g] = true; if (!origem[g]) origem[g] = nomeDe(id); });
    });
    if (gruposAntes) {
      Object.keys(presentes).forEach(function (g) {
        if (!gruposAntes[g]) evento('Aparece: ' + nomeGrupo(g) + ' (em ' + origem[g] + ')', 'lp-aparece');
      });
      Object.keys(gruposAntes).forEach(function (g) {
        if (!presentes[g]) evento('Some: ' + nomeGrupo(g), 'lp-some');
      });
    }
    gruposAntes = presentes;

    if (sys.ultimoProdutoFormado && sys.ultimoProdutoFormado !== produtoAntes) {
      evento('Produto formado: ' + nomeDe(sys.ultimoProdutoFormado), 'lp-produto');
    }
    produtoAntes = sys.ultimoProdutoFormado;

    var temConteudo = vol > 0 || sys.especies.size > 0;
    if (tinhaConteudo && !temConteudo) evento('Vidraria esvaziada', 'lp-limpa');
    tinhaConteudo = temConteudo;

    if (doc.getElementById('tabLog') && doc.getElementById('tabLog').classList.contains('active')) desenhar();
  }

  function nomeGrupo(id) { return (dados.grupos[id] && dados.grupos[id].nome) || id; }

  // ------------------------------------------------------------------ desenho
  function desenhar() {
    desenharGrafico();
    desenharEspecies();
    desenharGrupos();
    desenharEventos();
  }

  function desenharGrafico() {
    var g = el.grafico;
    while (g.firstChild) g.removeChild(g.firstChild);
    if (pontos.length < 2) { g.setAttribute('aria-label', 'Sem leituras ainda.'); return; }
    var x0 = 34, x1 = 266, y0 = 10, y1 = 100;
    var t0 = pontos[0].t, t1 = pontos[pontos.length - 1].t || 1;
    var temps = pontos.map(function (p) { return p.temp; });
    var tmin = Math.min.apply(null, temps), tmax = Math.max.apply(null, temps);
    if (tmax - tmin < 10) { var meio = (tmax + tmin) / 2; tmin = meio - 5; tmax = meio + 5; }
    var X = function (t) { return x0 + (x1 - x0) * (t - t0) / Math.max(1, t1 - t0); };
    var YT = function (v) { return y1 - (y1 - y0) * (v - tmin) / (tmax - tmin); };
    var YP = function (v) { return y1 - (y1 - y0) * v / 14; };
    g.appendChild(svg('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, class: 'lp-area' }));
    [[x0 - 4, YT(tmax), num(tmax, 0) + '°', 'end'], [x0 - 4, YT(tmin) + 4, num(tmin, 0) + '°', 'end'], [x1 + 4, YP(14) + 4, '14', 'start'], [x1 + 4, YP(7) + 4, '7', 'start'], [x1 + 4, YP(0), '0', 'start']]
      .forEach(function (r) { var t = svg('text', { x: r[0], y: r[1], 'text-anchor': r[3], class: 'lp-eixo' }); t.textContent = r[2]; g.appendChild(t); });
    var tt = svg('text', { x: (x0 + x1) / 2, y: 116, 'text-anchor': 'middle', class: 'lp-eixo' });
    tt.textContent = 'últimos ' + duracao(t1 - t0);
    g.appendChild(tt);
    g.appendChild(svg('polyline', { points: pontos.map(function (p) { return X(p.t).toFixed(1) + ',' + YT(p.temp).toFixed(1); }).join(' '), class: 'lp-linha lp-cor-temp' }));
    var trechos = [];
    var atual = [];
    pontos.forEach(function (p) {
      if (p.ph == null) { if (atual.length) trechos.push(atual); atual = []; return; }
      atual.push(X(p.t).toFixed(1) + ',' + YP(p.ph).toFixed(1));
    });
    if (atual.length) trechos.push(atual);
    trechos.forEach(function (tr) { if (tr.length > 1) g.appendChild(svg('polyline', { points: tr.join(' '), class: 'lp-linha lp-cor-ph' })); });
    var ult = pontos[pontos.length - 1];
    g.setAttribute('aria-label', 'Nos últimos ' + duracao(t1 - t0, true) + ', a temperatura variou de ' + num(Math.min.apply(null, temps), 1) + ' a ' + num(Math.max.apply(null, temps), 1) + ' °C e está em ' + num(ult.temp, 1) + ' °C' + (ult.ph != null ? '; o pH está em ' + num(ult.ph, 2) : '; sem líquido para medir o pH') + '.');
  }

  function desenharEspecies() {
    var lista = el.especies;
    while (lista.firstChild) lista.removeChild(lista.firstChild);
    var itens = [];
    root.sys.especies.forEach(function (mmol, id) { if (mmol > 1e-6) itens.push([id, mmol]); });
    if (!itens.length) { lista.appendChild(no('li', 'lp-vazio', 'A vidraria está vazia. Escolha um reagente e toque em Adicionar.')); return; }
    itens.sort(function (a, b) { return b[1] - a[1]; });
    var max = itens[0][1];
    itens.slice(0, 12).forEach(function (x) {
      var li = no('li', 'lp-especie');
      var topo = no('div', 'lp-especie-topo');
      topo.appendChild(no('span', 'lp-especie-nome', nomeDe(x[0])));
      topo.appendChild(no('span', 'lp-especie-qtd', num(x[1], x[1] < 10 ? 2 : 1) + ' mmol'));
      li.appendChild(topo);
      var barra = no('span', 'lp-barra');
      var cheio = no('span', 'lp-barra-cheia');
      cheio.style.width = Math.max(3, Math.round(100 * x[1] / max)) + '%';
      barra.appendChild(cheio);
      li.appendChild(barra);
      var gs = gruposDe(x[0]);
      if (gs.length) {
        var ul = no('ul', 'lp-chips lp-chips-mini');
        gs.forEach(function (g) { ul.appendChild(chip(g)); });
        li.appendChild(ul);
      }
      lista.appendChild(li);
    });
    if (itens.length > 12) lista.appendChild(no('li', 'lp-vazio', 'e mais ' + (itens.length - 12) + ' espécies em pequena quantidade.'));
  }

  function chip(g) {
    var li = no('li', 'lp-chip');
    var ponto = no('span', 'lp-ponto');
    ponto.style.background = (dados.grupos[g] && dados.grupos[g].cor) || '#64748b';
    li.appendChild(ponto);
    li.appendChild(doc.createTextNode(nomeGrupo(g)));
    return li;
  }

  function desenharGrupos() {
    var ul = el.grupos;
    while (ul.firstChild) ul.removeChild(ul.firstChild);
    var ids = Object.keys(gruposAntes || {});
    if (!ids.length) { ul.appendChild(no('li', 'lp-vazio', 'Nenhum grupo funcional orgânico na vidraria agora.')); return; }
    ids.forEach(function (g) { ul.appendChild(chip(g)); });
  }

  function desenharEventos() {
    var ol = el.eventos;
    while (ol.firstChild) ol.removeChild(ol.firstChild);
    if (!eventos.length) { ol.appendChild(no('li', 'lp-vazio', 'Os acontecimentos da reação aparecem aqui.')); return; }
    eventos.forEach(function (e) {
      var li = no('li', 'lp-evento ' + e.tipo);
      li.appendChild(no('time', 'lp-hora', relogio(e.t)));
      li.appendChild(doc.createTextNode(' ' + e.texto));
      ol.appendChild(li);
    });
  }

  // ------------------------------------------------------------------ início
  function iniciar() {
    if (!montar()) return;
    root.fetch('painel/grupos-especies.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) dados = j; })
      .catch(function () { /* sem grupos: o painel segue com temperatura, pH e espécies */ })
      .then(function () {
        amostrar();
        desenhar();
        root.setInterval(function () { if (!doc.hidden) amostrar(); }, AMOSTRA_MS);
        // Ao abrir a aba, desenha na hora (fora dela só amostra).
        doc.addEventListener('click', function (ev) {
          var b = ev.target && ev.target.closest && ev.target.closest('[data-tab="tabLog"]');
          if (b) root.setTimeout(desenhar, 0);
        });
      });
  }

  root.LabProcesso = { iniciar: iniciar, desenhar: function () { if (el.grafico) desenhar(); }, eventos: function () { return eventos.slice(); } };
  iniciar();
})(typeof window !== 'undefined' ? window : globalThis);
