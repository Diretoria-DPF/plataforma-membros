/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Comparar duas substâncias lado a lado com os registros ativos da Anvisa (dados/anvisa.json): produtos novos,
// genéricos, similares e em que condições os protocolos levantados citam cada uma. Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;

  function lista(x) { return (x || []).join(', ') || 'nenhum registro ativo encontrado'; }

  var LINHAS = [
    ['Classe na Anvisa', function (s) { return lista(s.classes); }],
    ['Citada nos protocolos para', function (s) { return (s.condicoes || []).join(', ') || 'não citada no levantamento'; }],
    ['Produtos de categoria "Novo"', function (s) { return lista(s.novos); }],
    ['Registros de genérico', function (s) { return String(s.genericos); }],
    ['Similares (nomes)', function (s) { return lista(s.similares) + (s.total_similares > (s.similares || []).length ? ' e outros' : ''); }],
    ['Produtos biológicos', function (s) { return (s.biologicos || []).join(', ') || 'não se aplica'; }],
  ];

  function abrir(app, voltar) {
    var sA = el('select'), sB = el('select');
    sA.id = 'bu-comp-a'; sB.id = 'bu-comp-b';
    var corpo = el('div', 'bu-corpo');
    var status = el('p', 'lm-status', 'Carregando…');
    status.setAttribute('role', 'status');
    var dados = null;

    function desenhar() {
      M.limpar(corpo);
      if (!dados) return;
      var dois = [dados.substancias[Number(sA.value)], dados.substancias[Number(sB.value)]];
      LINHAS.forEach(function (l) {
        var s = el('section', 'bu-secao-ficha');
        s.appendChild(el('h3', '', l[0]));
        var par = el('div', 'bu-par');
        dois.forEach(function (x) {
          var c = el('div');
          c.appendChild(el('strong', '', x.nome));
          c.appendChild(el('p', 'bu-texto', l[1](x)));
          par.appendChild(c);
        });
        s.appendChild(par);
        corpo.appendChild(s);
      });
      corpo.appendChild(el('p', 'lm-mini', 'Fonte: ' + dados.fonte + ', baixado em ' + dados.baixadoEm + '. Conta só produtos com uma única substância.'));
      var a = el('a', 'bu-link', 'Ler a bula oficial no Bulário Eletrônico da Anvisa');
      a.href = 'https://consultas.anvisa.gov.br/#/bulario/'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      corpo.appendChild(a);
    }

    sA.addEventListener('change', desenhar);
    sB.addEventListener('change', desenhar);
    var form = el('form', 'bu-filtros');
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.appendChild(M.campo('Primeira substância', sA));
    form.appendChild(M.campo('Segunda substância', sB));
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-label', 'Comparar substâncias');
    sec.appendChild(form);
    sec.appendChild(status);
    sec.appendChild(corpo);
    M.substituir(app, [
      M.cabecalho('Comparar medicamentos', 'Duas substâncias lado a lado: quem as vende e para quais condições aparecem nos protocolos.'),
      M.botao('← Voltar à biblioteca', 'lm-btn-sec bu-voltar', voltar),
      el('p', 'bu-aviso', 'Material de estudo. Não diz qual é melhor nem se um pode substituir o outro para você. Pergunte ao farmacêutico.'),
      sec,
    ]);
    doc.title = 'Comparar · Bulário · LAIFT';
    root.scrollTo(0, 0);
    root.fetch('dados/anvisa.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d) { status.textContent = 'Dados da Anvisa indisponíveis.'; return; }
      dados = d;
      d.substancias.forEach(function (s, i) { sA.appendChild(M.opcao(String(i), s.nome)); sB.appendChild(M.opcao(String(i), s.nome)); });
      sB.value = d.substancias.length > 1 ? '1' : '0';
      status.textContent = '';
      desenhar();
    }).catch(function () { status.textContent = 'Não foi possível carregar. Tente de novo.'; });
  }

  root.LaiftBularioComparar = { abrir: abrir };
})(typeof window !== 'undefined' ? window : globalThis);
