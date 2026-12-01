/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tela "Reações químicas" do Laboratório (plano docs/planos/QUIMICA-E-ATLAS-CELULAR.md, Q1 a Q3): lista organizada por
// classe, com busca; cada reação mostra a equação com as estruturas desenhadas pelo RDKit e os grupos funcionais
// destacados nas cores da legenda, o que muda entre reagentes e produtos, as etapas passo a passo, as condições, a
// relevância e a referência. Os desenhos e os grupos vêm prontos de desenhos/<id>.json (gerados pelo RDKit no Node por
// tools/lab/gerar-desenhos-reacoes.mjs), sem RDKit no navegador. Sem o arquivo, mostra os nomes e o aviso; nada quebra.
// Texto só por textContent; o SVG (do próprio repositório) entra por DOMParser + importNode, sem script.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  var D = root.LabReacoesDados;
  if (!M || !D) return;
  var el = M.el;
  var app = doc.getElementById('lm-app');

  var estado = { categoria: '', busca: '', etapa: 0 };
  var CATEGORIA = {};
  D.CATEGORIAS.forEach(function (c) { CATEGORIA[c.id] = c.nome; });

  // ------------------------------------------------------------------ desenhos prontos (por reação, sob demanda)
  var atual = null; // { reacao, especies: { 'smiles|largura': { svg, grupos } } }
  var cache = {};

  function carregarDesenhos(id) {
    if (cache[id]) return cache[id];
    cache[id] = root.fetch('desenhos/' + encodeURIComponent(id) + '.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('sem desenhos'); return r.json(); })
      .catch(function () { delete cache[id]; return null; });
    return cache[id];
  }

  function info(smiles, largura) {
    return atual && atual.especies ? atual.especies[smiles + '|' + largura] || null : null;
  }

  function grupos(smiles, largura) {
    var i = info(smiles, largura || 220);
    return i ? i.grupos.map(function (g) { return { id: g.id, nome: g.nome, cor: g.cor, texto: g.texto, ocorrencias: new Array(g.n) }; }) : [];
  }

  /** Desenho pronto da estrutura (grupos já destacados); null sem o arquivo. */
  function desenho(smiles, largura) {
    var i = info(smiles, largura);
    if (!i) return null;
    try {
      var svg = new root.DOMParser().parseFromString(i.svg, 'image/svg+xml').documentElement;
      if (!svg || svg.nodeName.toLowerCase() !== 'svg') return null;
      Array.prototype.forEach.call(svg.querySelectorAll('script, foreignObject'), function (n) { n.remove(); });
      var no = doc.importNode(svg, true);
      no.setAttribute('role', 'img');
      no.setAttribute('focusable', 'false');
      return no;
    } catch (e) {
      return null;
    }
  }

  // ------------------------------------------------------------------ peças
  function chipsGrupos(lista) {
    var ul = el('ul', 'rq-grupos');
    lista.forEach(function (g) {
      var li = el('li', 'rq-grupo');
      var ponto = el('span', 'rq-ponto');
      ponto.style.background = g.cor;
      ponto.setAttribute('aria-hidden', 'true');
      li.appendChild(ponto);
      li.appendChild(doc.createTextNode(g.nome + (g.ocorrencias && g.ocorrencias.length > 1 ? ' ×' + g.ocorrencias.length : '')));
      li.title = g.texto;
      ul.appendChild(li);
    });
    return ul;
  }

  function cartaoEspecie(p) {
    var f = el('figure', 'rq-especie');
    var caixa = el('div', 'rq-estrutura');
    var d = desenho(p.smiles, 220);
    if (d) {
      d.setAttribute('aria-label', 'Estrutura de ' + p.nomePt);
      caixa.appendChild(d);
    } else {
      caixa.appendChild(el('p', 'lm-mini', 'Desenho indisponível agora.'));
    }
    f.appendChild(caixa);
    var leg = el('figcaption', 'rq-legenda');
    leg.appendChild(el('strong', 'rq-nome', (p.coef > 1 ? p.coef + ' × ' : '') + p.nomePt));
    leg.appendChild(el('span', 'rq-ingles', p.nomeEn));
    var gs = grupos(p.smiles);
    if (gs.length) leg.appendChild(chipsGrupos(gs));
    f.appendChild(leg);
    var i3 = info(p.smiles, 220);
    if (i3 && i3.m3d && root.LabReacoes3D) {
      var b3 = M.botao('Ver em 3D', 'lm-btn-sec rq-ver3d', function () {
        root.LabReacoes3D.abrir([{ nome: p.nomePt, m3d: i3.m3d }], 'Modelo 3D: ' + p.nomePt, b3);
      });
      // O nome acessível começa pelo texto visível (WCAG 2.5.3, regra label-content-name-mismatch do axe)
      b3.setAttribute('aria-label', 'Ver em 3D: ' + p.nomePt);
      f.appendChild(b3);
    }
    return f;
  }

  function equacao(r) {
    var linha = el('div', 'rq-equacao');
    function lado(lista) {
      lista.forEach(function (p, i) {
        if (i) linha.appendChild(el('span', 'rq-sinal', '+'));
        linha.appendChild(cartaoEspecie(p));
      });
    }
    lado(r.reagentes);
    var seta = el('span', 'rq-seta', '→');
    seta.setAttribute('aria-label', 'forma');
    linha.appendChild(seta);
    lado(r.produtos);
    return linha;
  }

  /**
   * "Antes e depois em 3D": a molécula com mais átomos pesados de cada lado (a principal da reação), lado a lado.
   * Sem 3D nos dois lados (ex.: só sais), não aparece.
   */
  function antesDepois3D(r) {
    if (!root.LabReacoes3D) return null;
    function principal(lado) {
      var melhor = null;
      lado.forEach(function (p) {
        var i = info(p.smiles, 220);
        if (!i || !i.m3d) return;
        var n = root.LabReacoes3D.pesados(i.m3d);
        if (!melhor || n > melhor.n) melhor = { n: n, nome: p.nomePt, m3d: i.m3d };
      });
      return melhor;
    }
    var a = principal(r.reagentes);
    var d = principal(r.produtos);
    if (!a || !d) return null;
    var b = M.botao('Antes e depois em 3D', 'lm-btn rq-antes-depois', function () {
      root.LabReacoes3D.abrir([a, d], 'Antes e depois: ' + a.nome.split(' (')[0] + ' → ' + d.nome.split(' (')[0], b);
    });
    return b;
  }

  function idsGrupos(lista) {
    var s = {};
    lista.forEach(function (p) { grupos(p.smiles).forEach(function (g) { s[g.id] = g; }); });
    return s;
  }

  function oQueMuda(r) {
    if (!atual) return null;
    var a = idsGrupos(r.reagentes);
    var b = idsGrupos(r.produtos);
    var ka = Object.keys(a);
    var kb = Object.keys(b);
    var c = { somem: ka.filter(function (k) { return kb.indexOf(k) === -1; }), aparecem: kb.filter(function (k) { return ka.indexOf(k) === -1; }) };
    if (!c.somem.length && !c.aparecem.length) return null;
    var sec = el('section', 'lm-secao rq-muda');
    sec.appendChild(el('h3', '', 'O que muda nos grupos funcionais'));
    if (c.somem.length) {
      sec.appendChild(el('p', 'rq-muda-rotulo', 'Somem:'));
      sec.appendChild(chipsGrupos(c.somem.map(function (id) { return a[id]; })));
    }
    if (c.aparecem.length) {
      sec.appendChild(el('p', 'rq-muda-rotulo', 'Aparecem:'));
      sec.appendChild(chipsGrupos(c.aparecem.map(function (id) { return b[id]; })));
    }
    return sec;
  }

  function etapas(r) {
    var sec = el('section', 'lm-secao rq-etapas');
    sec.appendChild(el('h3', '', 'Passo a passo'));
    var corpo = el('div', 'rq-etapa');
    corpo.setAttribute('aria-live', 'polite');
    var nav = el('div', 'lm-grupo-botoes rq-etapa-nav');
    var ant = M.botao('← Anterior', 'lm-btn-sec', function () { mostrar(estado.etapa - 1); });
    var prox = M.botao('Próxima →', 'lm-btn', function () { mostrar(estado.etapa + 1); });
    nav.appendChild(ant);
    nav.appendChild(prox);
    function mostrar(i) {
      estado.etapa = Math.max(0, Math.min(r.etapas.length - 1, i));
      var e = r.etapas[estado.etapa];
      M.limpar(corpo);
      corpo.appendChild(el('p', 'rq-etapa-num', 'Etapa ' + (estado.etapa + 1) + ' de ' + r.etapas.length));
      corpo.appendChild(el('h4', '', e.titulo));
      corpo.appendChild(el('p', '', e.texto));
      if (e.especies && e.especies.length) {
        var fila = el('div', 'rq-etapa-especies');
        e.especies.forEach(function (s) {
          var caixa = el('div', 'rq-estrutura rq-estrutura-mini');
          var d = desenho(s, 160);
          if (d) { d.setAttribute('aria-label', 'Estrutura desta etapa'); caixa.appendChild(d); }
          else caixa.appendChild(el('p', 'lm-mini', s));
          fila.appendChild(caixa);
        });
        corpo.appendChild(fila);
      }
      ant.disabled = estado.etapa === 0;
      prox.disabled = estado.etapa === r.etapas.length - 1;
    }
    sec.appendChild(corpo);
    if (r.etapas.length > 1) sec.appendChild(nav);
    mostrar(0);
    return sec;
  }

  function rodape(r) {
    var f = el('footer', 'lm-secao rq-rodape');
    f.appendChild(el('h3', '', 'Referências'));
    var ul = el('ul', 'rq-fontes');
    r.fontes.forEach(function (x) { ul.appendChild(el('li', '', x.livro + ' — ' + x.tema)); });
    f.appendChild(ul);
    f.appendChild(el('h3', '', 'Créditos'));
    f.appendChild(el('p', 'lm-mini', 'Estruturas desenhadas e grupos funcionais identificados com o RDKit (licença BSD-3-Clause), gerados pela LAIFT a partir do banco de reações. Textos e organização: LAIFT.'));
    if (root.LaiftReviewSeal) {
      f.appendChild(M.botao('Reportar erro', 'lm-btn-sec lm-reportar', function () {
        root.LaiftReviewSeal.report({ kind: 'reação', module: 'laboratorio-reacoes', id: r.id, topic: r.nome, excerpt: r.condicoes });
      }));
    }
    return f;
  }

  // ------------------------------------------------------------------ telas
  function detalhe(id) {
    var r = D.REACOES.filter(function (x) { return x.id === id; })[0];
    if (!r) { lista(); return; }
    M.substituir(app, [cabecalhoTela(), el('p', 'lm-mini', 'Carregando a reação…')]);
    carregarDesenhos(id).then(function (dados) {
      atual = dados && dados.reacao === id ? dados : null;
      montarDetalhe(r, id);
    });
  }

  function montarDetalhe(r, id) {
    estado.etapa = 0;
    var voltar = M.botao('← Voltar às reações', 'lm-btn-sec rq-voltar', function () { lista(id); });
    var art = el('article', 'lm-secao rq-reacao');
    var h = el('h2', 'rq-titulo', r.nome);
    h.tabIndex = -1;
    art.appendChild(h);
    art.appendChild(el('span', 'lm-etiqueta', CATEGORIA[r.categoria] + ' · nível ' + r.nivel));
    art.appendChild(equacao(r));
    var ad = atual ? antesDepois3D(r) : null;
    if (ad) art.appendChild(ad);
    if (!atual) art.appendChild(el('p', 'lm-mini', 'Os desenhos e os grupos funcionais não carregaram agora. Tente abrir a reação de novo.'));
    var cond = el('p', 'rq-condicoes');
    cond.appendChild(el('strong', '', 'Condições: '));
    cond.appendChild(doc.createTextNode(r.condicoes));
    art.appendChild(cond);
    var rel = el('p', 'rq-relevancia');
    rel.appendChild(el('strong', '', 'Por que importa: '));
    rel.appendChild(doc.createTextNode(r.relevancia));
    art.appendChild(rel);
    M.substituir(app, [cabecalhoTela(), voltar, art, oQueMuda(r), etapas(r), rodape(r)]);
    doc.title = r.nome + ' · Reações · LAIFT';
    root.scrollTo(0, 0);
    h.focus({ preventScroll: true });
  }

  function cabecalhoTela() {
    var cab = M.cabecalho('Reações químicas', 'Veja cada reação acontecer: as estruturas, os grupos funcionais que somem e aparecem e cada etapa do caminho.', 'Conteúdo educativo');
    var volta = el('a', 'lm-btn-sec rq-voltar-lab', '← Voltar ao Laboratório');
    volta.href = '../index.html';
    cab.insertBefore(volta, cab.firstChild);
    return cab;
  }

  function filtradas() {
    var b = M.semAcento(estado.busca.trim());
    return D.REACOES.filter(function (r) {
      if (estado.categoria && r.categoria !== estado.categoria) return false;
      if (!b) return true;
      var esp = r.reagentes.concat(r.produtos);
      var alvo = [r.nome, r.relevancia, CATEGORIA[r.categoria]].concat(r.sinonimos || [], esp.map(function (p) { return p.nomePt + ' ' + p.nomeEn; })).join(' ');
      return M.semAcento(alvo).indexOf(b) !== -1;
    });
  }

  function lista(focar) {
    var sec = el('section', 'lm-secao rq-lista');
    var filtros = el('div', 'rq-filtros');
    var sel = el('select', 'lm-select');
    sel.id = 'rq-categoria';
    sel.appendChild(M.opcao('', 'Todas as classes'));
    D.CATEGORIAS.forEach(function (c) { sel.appendChild(M.opcao(c.id, c.nome)); });
    sel.value = estado.categoria;
    var busca = el('input', 'lm-input');
    busca.type = 'search';
    busca.id = 'rq-busca';
    busca.placeholder = 'Ex.: éster, aspirina, hidrólise';
    busca.value = estado.busca;
    filtros.appendChild(M.campo('Classe de reação', sel));
    filtros.appendChild(M.campo('Buscar', busca));
    sec.appendChild(filtros);
    var total = el('p', 'lm-mini rq-total');
    sec.appendChild(total);
    var grade = el('div', 'rq-grade');
    sec.appendChild(grade);
    function desenhar() {
      M.limpar(grade);
      var rs = filtradas();
      total.textContent = rs.length + (rs.length === 1 ? ' reação' : ' reações');
      D.CATEGORIAS.forEach(function (c) {
        var daClasse = rs.filter(function (r) { return r.categoria === c.id; });
        if (!daClasse.length) return;
        var bloco = el('section', 'rq-classe');
        bloco.appendChild(el('h3', 'rq-classe-titulo', c.nome));
        daClasse.forEach(function (r) {
          var card = el('article', 'rq-card');
          card.appendChild(el('h4', '', r.nome));
          card.appendChild(el('p', 'lm-mini', r.reagentes.map(function (p) { return p.nomePt.split(' (')[0]; }).join(' + ') + ' → ' + r.produtos.map(function (p) { return p.nomePt.split(' (')[0]; }).join(' + ')));
          card.appendChild(el('span', 'lm-etiqueta', 'nível ' + r.nivel));
          var b = M.botao('Ver a reação', 'lm-btn-sec rq-abrir', function () { detalhe(r.id); });
          b.dataset.reacao = r.id;
          card.appendChild(b);
          bloco.appendChild(card);
        });
        grade.appendChild(bloco);
      });
      if (!rs.length) grade.appendChild(el('p', '', 'Nenhuma reação com esse filtro.'));
    }
    sel.addEventListener('change', function () { estado.categoria = sel.value; desenhar(); });
    busca.addEventListener('input', function () { estado.busca = busca.value; desenhar(); });
    desenhar();
    M.substituir(app, [cabecalhoTela(), sec]);
    doc.title = 'Reações químicas · LAIFT';
    if (focar) {
      var alvo = app.querySelector('[data-reacao="' + focar + '"]');
      if (alvo) alvo.focus();
    }
  }

  lista();
  root.LaiftReacoes = { lista: lista, detalhe: detalhe };
})(window);
