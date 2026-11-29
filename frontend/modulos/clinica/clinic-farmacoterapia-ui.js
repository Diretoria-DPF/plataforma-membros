/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * clinic-farmacoterapia-ui.js
 * Aba "Farmacoterapia (PW)" da consulta: Tabela PW por caixas de seleção e, depois de confirmada, o Plano de cuidado
 * (problema, objetivo terapêutico, intervenção, monitoramento), cada um com devolutiva (acertou, faltou, marcou a mais).
 * As regras ficam em clinic-farmacoterapia.js (window.ClinicPW). O motor (clinic-engine.js) chama onCaseStart.
 * O estado vive só na tela, por caso (sobrevive à pausa do leito); nada é gravado nem enviado. Não muda a nota do preceptor.
 * Segurança: tudo entra no DOM por createElement/textContent.
 */
(function () {
  'use strict';

  var PW = window.ClinicPW;
  if (!PW) return;

  var estados = new Map(); // caseId -> { pw: {marcadas, confirmado}, plano: {linhas, confirmado} }
  var atual = null;
  var contador = 0;

  function byId(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  function caseKey(caso) { return String((caso && caso.id) || ''); }

  function estadoVazio(caso) {
    return {
      pw: { marcadas: {}, confirmado: false },
      plano: {
        linhas: PW.problemas(caso).map(function () { return { objetivo: {}, intervencao: {}, monitoramento: {} }; }),
        confirmado: false,
      },
    };
  }

  function estadoDe(caso) {
    var k = caseKey(caso);
    if (!estados.has(k)) estados.set(k, estadoVazio(caso));
    return estados.get(k);
  }

  function marcadasDe(obj) { return Object.keys(obj).filter(function (k) { return obj[k]; }); }

  // Caixa de seleção com rótulo clicável (alvo de 44 px). O resultado entra como texto visível, não só cor.
  function caixa(opts) {
    var id = 'pwcx-' + (++contador);
    var linha = el('div', 'pw-caixa');
    var input = el('input');
    input.type = 'checkbox';
    input.id = id;
    input.name = opts.nome;
    input.value = opts.valor;
    input.checked = !!opts.marcada;
    input.disabled = !!opts.desabilitada;
    input.addEventListener('change', function () { opts.aoMudar(opts.valor, input.checked); });
    var rotulo = el('label', 'pw-caixa-rotulo');
    rotulo.htmlFor = id;
    rotulo.appendChild(el('span', 'pw-caixa-texto', opts.rotulo));
    if (opts.resultado) {
      linha.classList.add('pw-res-' + opts.resultado.tipo);
      rotulo.appendChild(el('span', 'pw-selo pw-selo-' + opts.resultado.tipo, opts.resultado.texto));
    }
    linha.appendChild(input);
    linha.appendChild(rotulo);
    return linha;
  }

  function grupo(titulo, dica) {
    var f = el('fieldset', 'pw-grupo');
    f.appendChild(el('legend', '', titulo));
    if (dica) f.appendChild(el('p', 'pw-dica', dica));
    return f;
  }

  function conjunto(lista) {
    var s = {};
    (lista || []).forEach(function (i) { s[i.id] = true; });
    return s;
  }

  function resultadoDe(id, ok, falta, extra) {
    if (ok[id]) return { tipo: 'ok', texto: 'Acertou' };
    if (falta[id]) return { tipo: 'falta', texto: 'Faltou marcar' };
    if (extra[id]) return { tipo: 'extra', texto: 'Marcado a mais' };
    return null;
  }

  function botaoConfirmar(texto, aoClicar) {
    var b = el('button', 'btn btn-primary', texto);
    b.type = 'button';
    b.addEventListener('click', aoClicar);
    return b;
  }

  function devolutiva() {
    var d = el('div', 'pw-devolutiva');
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    return d;
  }

  function listaItens(titulo, itens, formatar) {
    var frag = document.createDocumentFragment();
    if (!itens.length) return frag;
    frag.appendChild(el('h5', '', titulo));
    var ul = el('ul', 'pw-lista');
    itens.forEach(function (i) { ul.appendChild(el('li', '', formatar(i))); });
    frag.appendChild(ul);
    return frag;
  }

  // ---------------------------------------------------------------------
  // Tabela PW
  // ---------------------------------------------------------------------
  function renderPw(raiz, caso, st) {
    var res = st.pw.confirmado ? PW.avaliarPw(caso, marcadasDe(st.pw.marcadas)) : null;
    var ok = conjunto(res && res.acertos), falta = conjunto(res && res.faltas), extra = conjunto(res && res.excessos);
    var grade = el('div', 'pw-grade');
    PW.NECESSIDADES.forEach(function (n) {
      var g = grupo('Necessidade: ' + n.nome, n.pergunta);
      g.classList.add('pw-nec-' + n.id);
      PW.categoriasDaNecessidade(n.id).forEach(function (c) {
        g.appendChild(caixa({
          nome: 'pw', valor: c.id, rotulo: c.numero + '. ' + c.nome, marcada: !!st.pw.marcadas[c.id], desabilitada: st.pw.confirmado,
          resultado: resultadoDe(c.id, ok, falta, extra),
          aoMudar: function (v, marcada) { st.pw.marcadas[v] = marcada; },
        }));
      });
      grade.appendChild(g);
    });
    raiz.appendChild(grade);

    var saida = devolutiva();
    if (res) {
      saida.appendChild(el('h4', '', 'Resultado da tabela PW: ' + res.acertos.length + ' de ' + (res.acertos.length + res.faltas.length) + ' certos' + (res.excessos.length ? ' · ' + res.excessos.length + ' marcado(s) a mais' : '')));
      saida.appendChild(el('p', 'cf-nota', 'Pontuação: ' + res.percentual + '% (cada marcação a mais desconta um acerto).'));
      if (res.completo) saida.appendChild(el('p', 'pw-ok-texto', 'Tudo certo: as caixas marcadas batem com o gabarito do caso.'));
      var fmt = function (i) { return i.numero + '. ' + i.nome + ': ' + i.explicacao; };
      saida.appendChild(listaItens('O que você acertou', res.acertos, fmt));
      saida.appendChild(listaItens('O que faltou', res.faltas, fmt));
      saida.appendChild(listaItens('O que marcou a mais', res.excessos, fmt));
      saida.appendChild(el('p', 'pw-mini', PW.AVISO_EXERCICIO));
    }
    raiz.appendChild(saida);
    if (!st.pw.confirmado) {
      raiz.appendChild(botaoConfirmar('Confirmar a tabela PW e ver a devolutiva', function () {
        st.pw.confirmado = true;
        render();
        var h = raiz.querySelector('.pw-devolutiva h4');
        if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest' });
      }));
    }
  }

  // ---------------------------------------------------------------------
  // Plano de cuidado
  // ---------------------------------------------------------------------
  function renderPlano(raiz, caso, st) {
    if (!st.pw.confirmado) {
      raiz.appendChild(el('p', 'pw-mini', 'O plano libera depois de você confirmar a tabela PW, para não entregar a resposta.'));
      return;
    }
    raiz.appendChild(el('p', 'pw-mini', PW.STATUS + ' · Fonte: ' + PW.FONTE_PLANO));
    var probs = PW.problemas(caso);
    var dev = st.plano.confirmado ? PW.avaliarPlano(caso, st.plano.linhas.map(function (l) {
      return { objetivo: marcadasDe(l.objetivo), intervencao: marcadasDe(l.intervencao), monitoramento: marcadasDe(l.monitoramento) };
    })) : null;

    probs.forEach(function (p, i) {
      var cartao = el('div', 'pw-linha-plano');
      var cat = PW.categoria(PW.categoriaDoPrm(p));
      cartao.appendChild(el('h4', '', 'Problema ' + (i + 1) + (cat ? ' (PW ' + cat.numero + '. ' + cat.nome + ')' : '')));
      cartao.appendChild(el('p', 'pw-problema', p.descricao));
      var grade = el('div', 'pw-grade');
      PW.COLUNAS.forEach(function (col) {
        var g = grupo(PW.ROTULO_COLUNA[col]);
        var r = dev && dev.linhas[i].colunas[col];
        var ok = conjunto(r && r.acertos), falta = conjunto(r && r.faltas), extra = conjunto(r && r.excessos);
        PW.OPCOES[col].forEach(function (o) {
          g.appendChild(caixa({
            nome: 'plano-' + i + '-' + col, valor: o.id, rotulo: o.nome, marcada: !!st.plano.linhas[i][col][o.id], desabilitada: st.plano.confirmado,
            resultado: resultadoDe(o.id, ok, falta, extra),
            aoMudar: function (v, m) { st.plano.linhas[i][col][v] = m; },
          }));
        });
        grade.appendChild(g);
      });
      cartao.appendChild(grade);
      raiz.appendChild(cartao);
    });

    var saida = devolutiva();
    if (dev) {
      saida.appendChild(el('h4', '', 'Resultado do plano de cuidado: ' + dev.percentual + '%'));
      if (dev.completo) saida.appendChild(el('p', 'pw-ok-texto', 'Tudo certo: o plano bate com o gabarito do caso.'));
      dev.linhas.forEach(function (l, i) {
        var itens = [];
        PW.COLUNAS.forEach(function (col) {
          l.colunas[col].faltas.forEach(function (x) { itens.push(PW.ROTULO_COLUNA[col] + ' (faltou marcar): ' + x.nome + '. ' + x.explicacao); });
          l.colunas[col].excessos.forEach(function (x) { itens.push(PW.ROTULO_COLUNA[col] + ' (marcado a mais): ' + x.nome + '. ' + x.explicacao); });
        });
        saida.appendChild(listaItens('Problema ' + (i + 1), itens, function (t) { return t; }));
      });
      saida.appendChild(el('p', 'pw-mini', PW.AVISO_EXERCICIO));
    }
    raiz.appendChild(saida);
    if (!st.plano.confirmado) {
      raiz.appendChild(botaoConfirmar('Confirmar o plano e ver a devolutiva', function () {
        st.plano.confirmado = true;
        render();
        var h = raiz.querySelector('.pw-devolutiva h4');
        if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest' });
      }));
    }
  }

  function render() {
    var pwBox = byId('pwTabelaBox');
    var planoBox = byId('pwPlanoBox');
    if (!pwBox || !planoBox) return;
    clear(pwBox);
    clear(planoBox);
    var caso = atual;
    if (!caso || !PW.temGabarito(caso)) {
      pwBox.appendChild(el('p', 'pw-mini', 'Este caso ainda não tem gabarito de farmacoterapia (casos gerados por IA e do acervo não trazem). Escolha um caso do plantão para treinar a tabela PW e o plano de cuidado.'));
      planoBox.appendChild(el('p', 'pw-mini', 'Sem gabarito, o plano fica indisponível neste caso.'));
      return;
    }
    var st = estadoDe(caso);
    renderPw(pwBox, caso, st);
    renderPlano(planoBox, caso, st);
  }

  /** Gancho do motor: caso novo zera a tabela; caso retomado da pausa mantém o que já foi marcado. */
  function onCaseStart(caso, restored) {
    atual = caso || null;
    if (!restored && caso) estados.set(caseKey(caso), estadoVazio(caso));
    render();
  }

  function init() {
    var fonte = byId('pwFonte');
    if (fonte) fonte.textContent = PW.STATUS + ' · Fonte: ' + PW.FONTE;
    var aviso = byId('pwAvisoPlano');
    if (aviso) aviso.textContent = PW.AVISO_PLANO;
    render();
  }

  window.ClinicPwUI = { onCaseStart: onCaseStart, render: render, init: init };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
