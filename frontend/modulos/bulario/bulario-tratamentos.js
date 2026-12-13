/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tratamentos por condição: lê os levantamentos em dados/protocolos (linhas, doses como no documento, exames,
// especialidades, comparação entre países e referências). A OMS é a base; o usuário troca a origem. Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;

  // Ordem das condições: da mais frequente na população adulta (PNS 2019) para a menos.
  var CONDICOES = [
    ['hipertensao', 'Hipertensão arterial'], ['dor-cronica', 'Dor crônica e coluna'], ['dislipidemia', 'Colesterol e triglicerídeos'],
    ['depressao', 'Depressão'], ['diabetes-tipo-2', 'Diabetes tipo 2'], ['doenca-coronariana', 'Doenças do coração'], ['asma', 'Asma'],
  ];
  var BRASIL = 'brasil';
  var TIPO = { base: 'Base de comparação', concorda: 'Concorda com a OMS', diverge: '⚠ Diverge da OMS', complementa: 'Complementa a OMS' };

  function ler(nome) {
    return root.fetch('dados/protocolos/' + nome + '.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function link(url, texto) {
    if (!/^https?:\/\//.test(String(url || ''))) return el('span', '', texto);
    var a = el('a', 'bu-link', texto);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }

  function secao(titulo) {
    var s = el('section', 'bu-secao-ficha');
    s.appendChild(el('h3', '', titulo));
    return s;
  }

  function lista(itens, linha) {
    var ul = el('ul', 'bu-lista');
    itens.forEach(function (x) { ul.appendChild(linha(x)); });
    return ul;
  }

  function par(titulo, texto) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', titulo + ': '));
    p.appendChild(doc.createTextNode(texto || 'não informado'));
    return p;
  }

  function doBrasil(c) {
    var saida = [];
    var fontes = {};
    (c.fontes || []).forEach(function (f) { fontes[f.id] = f; });
    function nomeFonte(id, local) {
      var f = fontes[id];
      return (f ? f.orgao + ' ' + f.ano : 'fonte não identificada') + (local ? ', ' + local : '');
    }
    (c.linhas || []).forEach(function (l) {
      var s = secao(l.etapa);
      s.appendChild(el('p', 'bu-texto', l.texto));
      if ((l.medicamentos || []).length) {
        s.appendChild(lista(l.medicamentos, function (m) {
          var li = el('li');
          li.appendChild(el('strong', '', m.nome));
          li.appendChild(doc.createTextNode(' · ' + (m.dose || 'dose não informada no levantamento')));
          li.appendChild(el('span', 'lm-mini bu-fonte', nomeFonte(m.fonte, m.local)));
          if (m.conferir) li.appendChild(el('span', 'bu-alerta', '⚠ a conferir'));
          return li;
        }));
      }
      saida.push(s);
    });
    [['Exames', c.exames, 'para_que'], ['Especialidades', c.especialidades, 'quando']].forEach(function (b) {
      if (!(b[1] || []).length) return;
      var s = secao(b[0]);
      s.appendChild(lista(b[1], function (x) {
        var li = el('li');
        li.appendChild(el('strong', '', x.nome));
        li.appendChild(doc.createTextNode(': ' + x[b[2]]));
        return li;
      }));
      saida.push(s);
    });
    var f = secao('Fontes');
    f.appendChild(lista(c.fontes || [], function (x) {
      var li = el('li');
      li.appendChild(link(x.url, x.titulo));
      li.appendChild(doc.createTextNode(' · ' + x.orgao + ', ' + x.ano));
      return li;
    }));
    saida.push(f);
    if ((c.lacunas || []).length) {
      var lac = secao('⚠ O que ainda falta conferir');
      lac.appendChild(lista(c.lacunas, function (t) { return el('li', '', t); }));
      saida.push(lac);
    }
    return saida;
  }

  function doExterior(e) {
    var s = secao(e.pais_ou_orgao + (e.ano ? ' · ' + e.ano : ''));
    s.appendChild(el('p', 'bu-chip', TIPO[e.tipo] || e.tipo || 'sem comparação'));
    s.appendChild(par('Primeira linha', e.primeira_linha));
    if (e.observacao) s.appendChild(par('Observação', e.observacao));
    s.appendChild(link(e.url, e.titulo || 'Abrir a fonte'));
    return [s];
  }

  function abrir(app, voltar) {
    var sCond = el('select');
    sCond.id = 'bu-trat-condicao';
    CONDICOES.forEach(function (c) { sCond.appendChild(M.opcao(c[0], c[1])); });
    var sOrigem = el('select');
    sOrigem.id = 'bu-trat-origem';
    var corpo = el('div', 'bu-corpo');
    var status = el('p', 'lm-status');
    status.setAttribute('role', 'status');
    var inter = null, refs = null, condicao = null;

    function origens(id) { return (inter && inter[id]) || []; }

    function desenhar() {
      var id = sCond.value;
      M.limpar(corpo);
      if (sOrigem.value === BRASIL) {
        if (!condicao) corpo.appendChild(el('p', 'bu-texto bu-pendente', 'Levantamento desta condição ainda não concluído.'));
        else {
          corpo.appendChild(el('p', 'bu-texto', condicao.resumo_simples || ''));
          doBrasil(condicao).forEach(function (n) { corpo.appendChild(n); });
        }
      } else {
        var e = origens(id)[Number(sOrigem.value)];
        if (e) doExterior(e).forEach(function (n) { corpo.appendChild(n); });
        else corpo.appendChild(el('p', 'bu-texto bu-pendente', 'Comparação internacional ainda não concluída.'));
      }
      var r = refs && refs[id];
      if (r && r.length) {
        var det = el('details', 'bu-termos');
        det.appendChild(el('summary', '', 'Para estudar: teses, livros, artigos e patentes (' + r.length + ')'));
        det.appendChild(lista(r, function (x) {
          var li = el('li');
          li.appendChild(el('span', 'lm-etiqueta', x.tipo));
          li.appendChild(doc.createTextNode(' '));
          li.appendChild(link(x.url, x.titulo));
          li.appendChild(el('span', 'lm-mini bu-fonte', [x.autores, x.onde, x.ano, x.nota].filter(Boolean).join(' · ')));
          return li;
        }));
        det.appendChild(el('p', 'lm-mini', 'Registro de patente não comprova que o medicamento funciona.'));
        corpo.appendChild(det);
      }
    }

    function carregar() {
      var id = sCond.value;
      status.textContent = 'Carregando…';
      return ler(id).then(function (c) {
        if (sCond.value !== id) return;
        condicao = c;
        M.limpar(sOrigem);
        var lst = origens(id);
        lst.forEach(function (e, i) { sOrigem.appendChild(M.opcao(String(i), e.pais_ou_orgao + (e.tipo === 'base' ? ' (base)' : ''))); });
        sOrigem.appendChild(M.opcao(BRASIL, 'Brasil: protocolo detalhado'));
        var base = lst.map(function (e) { return e.tipo; }).indexOf('base');
        sOrigem.value = base >= 0 ? String(base) : BRASIL;
        status.textContent = '';
        desenhar();
      });
    }

    sCond.addEventListener('change', carregar);
    sOrigem.addEventListener('change', desenhar);
    var form = el('form', 'bu-filtros');
    form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    form.appendChild(M.campo('Condição (da mais frequente para a menos)', sCond));
    form.appendChild(M.campo('Orientação de', sOrigem));
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-label', 'Tratamentos por condição');
    sec.appendChild(form);
    sec.appendChild(status);
    sec.appendChild(corpo);
    M.substituir(app, [
      M.cabecalho('Tratamentos por condição', 'O que os protocolos orientam, por etapa. A OMS é a base; troque a origem para comparar.'),
      M.botao('← Voltar à biblioteca', 'lm-btn-sec bu-voltar', voltar),
      el('p', 'bu-aviso', 'Material de estudo, ainda sem revisão farmacêutica. As doses são as escritas nos documentos, não uma indicação para você. Não comece, troque nem pare remédio sem orientação de um profissional de saúde.'),
      sec,
    ]);
    doc.title = 'Tratamentos · Bulário · LAIFT';
    root.scrollTo(0, 0);
    Promise.all([ler('internacional'), ler('referencias')]).then(function (r) { inter = r[0]; refs = r[1]; carregar(); });
  }

  root.LaiftBularioTratamentos = { abrir: abrir, CONDICOES: CONDICOES };
})(typeof window !== 'undefined' ? window : globalThis);
