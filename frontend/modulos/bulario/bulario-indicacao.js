/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Seção da ficha "O que os protocolos do Brasil dizem": em que condição e etapa a substância é indicada, por quê, e
// por onde o protocolo começa. Dados em dados/indicacoes.json (gerado dos protocolos). Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  var memoria = null;
  var AVISO = 'Material educativo, não é orientação clínica. Resumo dos protocolos do Ministério da Saúde, ainda sem revisão farmacêutica. Não comece, troque nem pare um remédio por conta própria.';

  function carregar() {
    memoria = memoria || root.fetch('dados/indicacoes.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return memoria;
  }

  function par(rotulo, texto) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', rotulo + ': '));
    p.appendChild(doc.createTextNode(texto));
    return p;
  }

  function condicao(c, aberta) {
    var d = el('details', 'bu-indicacao');
    d.open = aberta;
    d.appendChild(el('summary', '', c.nome));
    c.etapas.forEach(function (e) {
      d.appendChild(par('Onde entra no tratamento', e.etapa));
      d.appendChild(par('Por que e quando', e.texto));
    });
    d.appendChild(par('Primeiro passo com remédio neste protocolo', c.primeiro.etapa + ' — ' + c.primeiro.remedios.join(', ')));
    if (/^https:\/\//.test(c.fonte.url)) {
      var a = el('a', 'bu-link', 'Fonte: ' + c.fonte.titulo);
      a.href = c.fonte.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      d.appendChild(a);
    }
    if (root.LaiftBularioPanorama) d.appendChild(root.LaiftBularioPanorama.secao(c.condicao, false));
    return d;
  }

  function secao(id) {
    var s = el('section', 'bu-secao-ficha bu-indicacoes');
    s.appendChild(el('h3', '', 'O que os protocolos do Brasil dizem'));
    s.appendChild(el('p', 'bu-aviso', AVISO));
    var lugar = el('div');
    lugar.appendChild(el('p', 'lm-mini', 'Carregando…'));
    s.appendChild(lugar);
    carregar().then(function (d) {
      if (!d) { M.substituir(lugar, [el('p', 'lm-mini', 'Não foi possível carregar os protocolos agora.')]); return; }
      var lista = d[id] || [];
      M.substituir(lugar, lista.length ? lista.map(function (c, i) { return condicao(c, i === 0); })
        : [el('p', 'bu-texto', 'Esta substância não aparece nas etapas de tratamento dos protocolos reunidos até agora. Isso não quer dizer que não tenha uso: confira a bula e pergunte ao farmacêutico.')]);
    });
    return s;
  }

  root.LaiftBularioIndicacao = { secao: secao };
})(typeof window !== 'undefined' ? window : globalThis);
