/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// C1, mapa em níveis: aba "Mapa do corpo" do módulo Lâminas e célula. Trilha (corpo › sistema › órgão › tecido › tipo
// celular), o cartão do nível atual com o texto e as ligações (foto real da lâmina do tecido, ficha da célula do sangue,
// organelas na célula interativa, área do Microscópio) e os botões do nível de baixo. Dados em mapa-dados.js. Só
// textContent. Expõe window.LaiftLaminasMapa.
(function (root) {
  'use strict';

  var M = root.LaiftModulo;
  var MD = root.LaiftLaminasMapaDados;
  if (!M || !MD) return;
  var el = M.el;
  var L = root.LaiftLaminas;
  var F = root.LaiftLaminasFotos;
  var caminho = [MD.RAIZ];

  function no(id) { return MD.NOS[id]; }

  function trilha(redesenhar) {
    var nav = el('nav', 'mp-trilha');
    nav.setAttribute('aria-label', 'Níveis do mapa');
    var ol = el('ol');
    caminho.forEach(function (id, i) {
      var li = el('li');
      var ultimo = i === caminho.length - 1;
      if (ultimo) {
        var atual = el('span', 'mp-atual', no(id).nome);
        atual.setAttribute('aria-current', 'location');
        li.appendChild(atual);
      } else {
        li.appendChild(M.botao(no(id).nome, 'mp-passo', function () { caminho = caminho.slice(0, i + 1); redesenhar(true); }));
      }
      ol.appendChild(li);
    });
    nav.appendChild(ol);
    return nav;
  }

  function nomeOrganela(id) {
    var o = L && L.organela ? L.organela(id) : null;
    return o ? o.nome : id;
  }

  function cartao(n, nav) {
    var art = el('article', 'mp-cartao');
    art.appendChild(el('p', 'mp-nivel', MD.NIVEIS[n.nivel]));
    var h = el('h3', 'mp-titulo', n.nome);
    h.id = 'mp-titulo';
    h.tabIndex = -1;
    art.appendChild(h);
    art.appendChild(el('p', '', n.texto));

    if (n.lamina && F && F.foto(n.lamina)) {
      art.appendChild(F.figura(F.foto(n.lamina), { alt: 'Foto real de microscopia: ' + n.nome }));
    }
    var acoes = el('div', 'lm-grupo-botoes mp-acoes');
    if (n.sangue && nav.abrirSangue) acoes.appendChild(M.botao('Ver a ficha em Células do sangue', 'lm-btn-sec', function () { nav.abrirSangue(n.sangue); }));
    if (n.atlas) {
      var at = el('a', 'lm-btn-sec mp-atlas', 'Ver no Atlas 3D: ' + n.atlas.rotulo);
      at.href = '../anatomia-3d/index.html#sid=' + encodeURIComponent(n.atlas.sid);
      acoes.appendChild(at);
    }
    if (n.micro) {
      var a = el('a', 'lm-btn-sec', 'Treinar no Microscópio');
      a.href = '../microscopio/index.html#area=' + n.micro;
      acoes.appendChild(a);
    }
    if (acoes.childNodes.length) art.appendChild(acoes);

    if (n.organelas && n.organelas.length) {
      art.appendChild(el('h4', 'mp-sub', 'Organelas que se destacam nesta célula'));
      var chips = el('div', 'mp-chips');
      n.organelas.forEach(function (id) {
        var b = M.botao(nomeOrganela(id), 'lm-btn-sec mp-chip', function () { if (nav.abrirOrganela) nav.abrirOrganela(id); });
        b.dataset.organela = id;
        chips.appendChild(b);
      });
      art.appendChild(chips);
      art.appendChild(el('p', 'lm-mini', 'Toque numa organela para abri-la na Célula interativa.'));
    }
    return art;
  }

  function filhos(n, redesenhar) {
    if (!n.filhos || !n.filhos.length) return null;
    var sec = el('section', 'mp-filhos');
    var nivelFilho = no(n.filhos[0]).nivel;
    sec.appendChild(el('h4', 'mp-sub', (nivelFilho === 'celula' ? 'Tipos celulares' : MD.NIVEIS[nivelFilho] + (nivelFilho === 'orgao' ? 's' : 's')) + ' de ' + n.nome.toLowerCase()));
    var ul = el('ul', 'mp-lista');
    n.filhos.forEach(function (id) {
      var f = no(id);
      var li = el('li');
      var b = M.botao(f.nome, 'mp-item', function () { caminho = caminho.concat([id]); redesenhar(true); });
      b.dataset.no = id;
      li.appendChild(b);
      ul.appendChild(li);
    });
    sec.appendChild(ul);
    return sec;
  }

  /** nav: { abrirSangue(id), abrirOrganela(id) } vem de laminas.js (troca de aba com a seleção pronta). */
  function render(nav) {
    var sec = el('section', 'lm-secao mp-mapa');
    sec.setAttribute('aria-labelledby', 'mp-h');
    var h2 = el('h2', '', 'Mapa do corpo');
    h2.id = 'mp-h';
    sec.appendChild(h2);
    sec.appendChild(el('p', '', 'Desça do corpo inteiro até a célula: sistema, órgão, tecido e tipo celular, com a foto da lâmina, a ficha da célula e as organelas.'));
    var corpo = el('div', 'mp-corpo');
    sec.appendChild(corpo);
    function redesenhar(focar) {
      var n = no(caminho[caminho.length - 1]);
      var partes = [trilha(redesenhar), cartao(n, nav || {})];
      var fl = filhos(n, redesenhar);
      if (fl) partes.push(fl);
      partes.push(el('p', 'lm-mini', 'Referência: ' + MD.FONTE + '.'));
      M.substituir(corpo, partes);
      if (focar) { var t = corpo.querySelector('#mp-titulo'); if (t) t.focus(); }
    }
    redesenhar(false);
    return sec;
  }

  root.LaiftLaminasMapa = { render: render, irPara: function (lista) { caminho = lista.slice(); } };
})(typeof window !== 'undefined' ? window : globalThis);
