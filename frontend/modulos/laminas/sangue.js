/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Aba "Sangue" do módulo Lâminas e célula (Atlas celular, plano docs/planos/QUIMICA-E-ATLAS-CELULAR.md, C5): a
// hematopoese navegável, da célula-tronco às células maduras. Lê os dados conferidos do Atlas
// (anatomia-3d/data/atlas/celulas/sangue.json, termos da Cell Ontology e da Gene Ontology) e as obras aprovadas
// (fontes.json). Cada célula mostra de onde vem, o que origina, onde vive, as organelas e as funções e, quando há,
// uma foto real do Human Protein Atlas (celulas/sangue-fotos.json, CC BY 4.0) com legenda e crédito. Só textContent.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  var BASE = '../anatomia-3d/data/atlas/';
  var dados = null;
  var carga = null;
  var selecionada = 'hemacia';

  function carregar() {
    if (carga) return carga;
    function json(u) { return root.fetch(u, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }
    // As fotos são opcionais: se o arquivo faltar, a aba segue sem elas.
    var fotos = json(BASE + 'celulas/sangue-fotos.json').catch(function () { return { fotos: [] }; });
    var reais = root.LaiftLaminasFotos ? root.LaiftLaminasFotos.carregar() : Promise.resolve();
    carga = Promise.all([json(BASE + 'celulas/sangue.json'), json(BASE + 'fontes.json'), fotos, reais]).then(function (x) {
      var obras = {};
      x[1].obras.forEach(function (o) { obras[o.id] = o; });
      var porId = {};
      x[0].celulas.forEach(function (c) { porId[c.id] = c; });
      var orgs = {};
      x[0].organelas.forEach(function (o) { orgs[o.id] = o; });
      var fotoDe = {};
      (x[2].fotos || []).forEach(function (f) { fotoDe[f.celula] = f; });
      dados = { s: x[0], obras: obras, porId: porId, orgs: orgs, fotoDe: fotoDe };
      return dados;
    }).catch(function () { carga = null; return null; });
    return carga;
  }

  function filhos(id) { return dados.s.celulas.filter(function (c) { return c.pai === id; }); }
  function linhagem(c) {
    var cadeia = [];
    var at = c;
    while (at) { cadeia.unshift(at); at = at.pai ? dados.porId[at.pai] : null; }
    return cadeia;
  }

  function arvore(redesenhar) {
    function ramo(c) {
      var li = el('li', 'sg-no');
      var b = M.botao(c.nome, 'sg-celula' + (c.madura ? ' sg-madura' : ''), function () { selecionada = c.id; redesenhar(c.id); });
      b.setAttribute('aria-pressed', String(c.id === selecionada));
      b.dataset.celula = c.id;
      li.appendChild(b);
      var fs = filhos(c.id);
      if (fs.length) {
        var ul = el('ul', 'sg-ramo');
        fs.forEach(function (f) { ul.appendChild(ramo(f)); });
        li.appendChild(ul);
      }
      return li;
    }
    var nav = el('nav', 'sg-arvore');
    nav.setAttribute('aria-label', 'Árvore da hematopoese');
    var raiz = dados.s.celulas.filter(function (c) { return c.pai === null; })[0];
    var ul = el('ul', 'sg-ramo sg-raiz');
    ul.appendChild(ramo(raiz));
    nav.appendChild(ul);
    var leg = el('ul', 'lm-mini sg-legenda');
    [['sg-ponto sg-ponto-madura', 'célula madura'], ['sg-ponto', 'célula em formação (medula óssea)']].forEach(function (x) {
      var li = el('li');
      li.appendChild(el('span', x[0]));
      li.appendChild(doc.createTextNode(' ' + x[1]));
      leg.appendChild(li);
    });
    nav.appendChild(leg);
    return nav;
  }

  function link(texto, href) {
    var a = el('a', '', texto);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  // Organelas que o desenho da célula (celula-desenho.js) tem e que aparecem na lista de destaque do sangue.
  var DESENHADAS = { nucleo: 1, mitocondria: 1, ribossomo: 1, rer: 1, golgi: 1, lisossomo: 1, citoesqueleto: 1, membrana: 1 };

  /**
   * "A célula por dentro" (plano C2): o desenho da célula do módulo com as organelas em destaque daquele tipo celular
   * realçadas, as comuns mais apagadas e as ausentes (ex.: núcleo da hemácia madura) fora do desenho. Cada organela
   * visível é um botão que mostra o perfil (estrutura e função, do Lâminas).
   */
  function porDentro(c) {
    var L = root.LaiftLaminas;
    var CD = root.LaiftCelulaDesenho;
    if (!L || !CD) return null;
    var aus = c.ausentes || [];
    var dest = c.organelas.filter(function (id) { return DESENHADAS[id]; });
    var nomes = { __geral: 'Esquema de ' + c.nome + ' por dentro; cada organela visível é um botão' };
    L.ORGANELAS.forEach(function (o) { nomes[o.id] = o.nome; });
    var d = CD.desenharCelula({ nomes: nomes });
    var box = el('div', 'sg-por-dentro');
    box.appendChild(el('h4', '', 'A célula por dentro'));
    var perfil = el('div', 'sg-org-perfil');
    perfil.setAttribute('aria-live', 'polite');
    function mostrar(id) {
      var o = L.organela(id);
      if (!o) return;
      Object.keys(d.grupos).forEach(function (k) { d.grupos[k].setAttribute('aria-pressed', String(k === id)); d.grupos[k].classList.toggle('la-selecionada', k === id); });
      M.substituir(perfil, [el('h5', '', o.nome), el('p', 'lm-mini', dest.indexOf(id) >= 0 ? 'Em destaque nesta célula.' : 'Comum a toda célula.'), el('p', '', o.funcao)]);
    }
    Object.keys(d.grupos).forEach(function (id) {
      var g = d.grupos[id];
      if (aus.indexOf(id) >= 0) {
        g.classList.add('la-oculta');
        g.setAttribute('aria-hidden', 'true');
        g.removeAttribute('tabindex');
        return;
      }
      var emDest = dest.indexOf(id) >= 0;
      g.classList.add(emDest ? 'sg-org-destaque' : 'sg-org-comum');
      if (emDest) g.setAttribute('aria-label', nomes[id] + ', em destaque nesta célula');
      g.addEventListener('click', function () { mostrar(id); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mostrar(id); } });
    });
    var fig = el('figure', 'sg-por-dentro-fig');
    fig.appendChild(d.raiz);
    var leg = el('figcaption', 'lm-mini');
    leg.textContent = 'Esquema fora de escala. Em cor forte, as organelas que marcam esta célula; mais claras, as comuns a toda célula.' +
      (aus.length ? ' ' + c.ausentesNota : '') + ' Toque numa organela para ver a função.';
    fig.appendChild(leg);
    box.appendChild(fig);
    perfil.appendChild(el('p', 'lm-mini', 'Toque numa organela do desenho.'));
    box.appendChild(perfil);
    return box;
  }

  /**
   * Foto real com legenda e o crédito que o HPA pede (proteinatlas.org/about/licence): "image credit: Human Protein
   * Atlas", link direto para a imagem na versão do atlas, licença CC BY 4.0 com link e as alterações feitas.
   */
  function figura(f) {
    var fig = el('figure', 'sg-foto');
    var img = el('img');
    img.src = BASE + 'celulas/' + f.arquivo;
    img.alt = 'Microscopia: ' + f.tecido + ' corada para ' + f.proteina + ' (a legenda abaixo descreve a foto)';
    img.width = 640;
    img.height = 640;
    img.loading = 'lazy';
    img.decoding = 'async';
    fig.appendChild(img);
    var cap = el('figcaption');
    cap.appendChild(el('p', 'sg-foto-legenda', f.legenda));
    var cr = el('p', 'lm-mini sg-foto-credito');
    cr.appendChild(link(f.credito, f.pagina));
    cr.appendChild(doc.createTextNode(' · Licença '));
    cr.appendChild(link(f.licenca, f.licencaUrl));
    cr.appendChild(doc.createTextNode(' · ' + f.alteracoes[0].toUpperCase() + f.alteracoes.slice(1) + '.'));
    cap.appendChild(cr);
    fig.appendChild(cap);
    return fig;
  }

  function ficha(c, redesenhar) {
    var art = el('article', 'lm-secao sg-ficha');
    art.setAttribute('aria-labelledby', 'sg-ficha-titulo');
    var h = el('h3', 'sg-titulo', c.nome);
    h.id = 'sg-ficha-titulo';
    h.tabIndex = -1;
    art.appendChild(h);
    art.appendChild(el('span', 'lm-etiqueta', (c.madura ? 'Madura' : 'Em formação') + ' · ' + c.local));
    art.appendChild(el('p', 'sg-resumo', c.resumo));
    var foto = dados.fotoDe[c.id];
    var esfregaco = root.LaiftLaminasFotos ? root.LaiftLaminasFotos.foto('sangue-' + c.id) : null;
    if (esfregaco) {
      // Foto real do esfregaço (como no microscópio) em destaque; a imuno-histoquímica do HPA fica como complemento.
      art.appendChild(root.LaiftLaminasFotos.figura(esfregaco, { alt: 'Foto de ' + c.nome + ' num esfregaço de sangue corado' }));
      if (foto) {
        var mais = el('details', 'sg-pesquisa');
        mais.appendChild(el('summary', '', 'Na pesquisa: a proteína marcada (imuno-histoquímica)'));
        mais.appendChild(figura(foto));
        art.appendChild(mais);
      }
    } else if (foto) art.appendChild(figura(foto));

    var cadeia = linhagem(c);
    if (cadeia.length > 1) {
      art.appendChild(el('h4', '', 'De onde vem'));
      var trilha = el('ol', 'sg-trilha');
      cadeia.forEach(function (x) {
        var li = el('li');
        if (x.id === c.id) li.appendChild(el('strong', '', x.nome));
        else li.appendChild(M.botao(x.nome, 'sg-link', function () { selecionada = x.id; redesenhar(x.id); }));
        trilha.appendChild(li);
      });
      art.appendChild(trilha);
    }
    var fs = filhos(c.id);
    if (fs.length) {
      art.appendChild(el('h4', '', 'Dá origem a'));
      var g = el('div', 'lm-grupo-botoes');
      fs.forEach(function (f) { g.appendChild(M.botao(f.nome, 'lm-btn-sec', function () { selecionada = f.id; redesenhar(f.id); })); });
      art.appendChild(g);
    }
    if (c.funcoes && c.funcoes.length) {
      art.appendChild(el('h4', '', 'Funções'));
      var uf = el('ul', 'sg-lista');
      c.funcoes.forEach(function (t) { uf.appendChild(el('li', '', t)); });
      art.appendChild(uf);
    }
    art.appendChild(el('h4', '', 'Organelas e estruturas em destaque'));
    var uo = el('ul', 'sg-chips');
    c.organelas.forEach(function (id) {
      var o = dados.orgs[id];
      if (!o) return;
      var li = el('li', 'sg-chip', o.nome);
      li.title = 'Gene Ontology ' + o.go;
      uo.appendChild(li);
    });
    art.appendChild(uo);
    var pd = porDentro(c);
    if (pd) art.appendChild(pd);

    var ref = el('div', 'sg-referencias');
    ref.appendChild(el('h4', '', 'Referências'));
    var ur = el('ul', 'sg-lista');
    c.fontes.forEach(function (f) {
      var o = dados.obras[f.obraId];
      ur.appendChild(el('li', '', (o ? o.autores + ' — ' + o.titulo + (o.edicao ? ', ' + o.edicao : '') : f.obraId) + '. Tema: ' + f.tema + '.'));
    });
    if (c.ausentesFonte) {
      var oa = dados.obras[c.ausentesFonte.obraId];
      ur.appendChild(el('li', '', (oa ? oa.autores + ' — ' + oa.titulo : c.ausentesFonte.obraId) + '. Tema: ' + c.ausentesFonte.tema + ' (organelas ausentes).'));
    }
    ref.appendChild(ur);
    var termo = el('p', 'lm-mini');
    termo.appendChild(doc.createTextNode('Termo na Cell Ontology: '));
    var a = el('a', '', c.cl + ' (' + c.clRotulo + ')');
    a.href = 'https://www.ebi.ac.uk/ols4/ontologies/cl/classes?obo_id=' + encodeURIComponent(c.cl);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    termo.appendChild(a);
    ref.appendChild(termo);
    art.appendChild(ref);

    var cred = el('footer', 'sg-creditos');
    cred.appendChild(el('h4', '', 'Créditos'));
    cred.appendChild(el('p', 'lm-mini', 'Tipos celulares: Cell Ontology (CC BY 4.0). Organelas: Gene Ontology (CC BY 4.0). Termos consultados pela EBI (OLS).' + (esfregaco ? ' Foto do esfregaço: Wikimedia Commons, autor e licença na legenda.' : '') + (foto ? ' Foto de imuno-histoquímica: Human Protein Atlas (CC BY 4.0), crédito na legenda; Uhlén M. et al., Science 2015, DOI 10.1126/science.1260419.' : '') + ' Textos e organização: LAIFT.'));
    if (root.LaiftReviewSeal) {
      cred.appendChild(M.botao('Reportar erro', 'lm-btn-sec lm-reportar', function () {
        root.LaiftReviewSeal.report({ kind: 'célula', module: 'laminas-sangue', id: c.id, topic: c.nome, excerpt: c.resumo });
      }));
    }
    art.appendChild(cred);
    return art;
  }

  /** Seção da aba. Monta de forma assíncrona (busca os dados na primeira vez). */
  function render() {
    var sec = el('section', 'lm-secao sg-sangue');
    sec.appendChild(el('h2', '', 'Células do sangue'));
    sec.appendChild(el('p', '', 'Todas as células do sangue nascem de uma célula-tronco da medula óssea. Toque numa célula da árvore para ver de onde ela vem, o que faz e as organelas que mais se destacam nela.'));
    var corpo = el('div', 'sg-corpo');
    corpo.appendChild(el('p', 'lm-mini', 'Carregando as células…'));
    sec.appendChild(corpo);
    carregar().then(function (d) {
      M.limpar(corpo);
      if (!d) { corpo.appendChild(el('p', '', 'Não foi possível carregar as células agora. Tente de novo.')); return; }
      function redesenhar(foco) {
        M.substituir(corpo, [arvore(redesenhar), ficha(dados.porId[selecionada] || dados.porId.hemacia, redesenhar)]);
        if (foco) {
          var t = doc.getElementById('sg-ficha-titulo');
          if (t && root.matchMedia && !root.matchMedia('(min-width: 900px)').matches) t.focus();
          else { var b = corpo.querySelector('[data-celula="' + foco + '"]'); if (b) b.focus(); }
        }
      }
      redesenhar();
    });
    return sec;
  }

  root.LaiftLaminasSangue = { render: render, carregar: carregar, selecionar: function (id) { if (typeof id === 'string' && id) selecionada = id; } };
})(typeof window !== 'undefined' ? window : globalThis);
