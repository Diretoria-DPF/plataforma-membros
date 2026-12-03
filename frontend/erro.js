/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Telas de erro (404.html e erro.html). Script externo por causa da CSP sem 'unsafe-inline'; sem rede, sem armazenamento.
// - "Voltar": volta pelo histórico se a pessoa veio de uma página do próprio site; senão, vai ao Início (href="/").
// - Tela de falha: o texto do HTML é o do servidor fora. Sem internet no aparelho, troca o selo e o texto, esconde o que
//   não abre sem rede (blog, Instagram) e recarrega sozinha quando a conexão volta. "Tentar novamente" sem rede avisa em
//   vez de recarregar a mesma tela.
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;

  function mesmaOrigem(url) {
    try { return new URL(url).origin === root.location.origin; } catch (e) { return false; }
  }

  var voltar = doc.querySelector('[data-erro-voltar]');
  if (voltar) {
    voltar.addEventListener('click', function (ev) {
      if (root.history.length > 1 && doc.referrer && mesmaOrigem(doc.referrer)) { ev.preventDefault(); root.history.back(); }
    });
  }

  if (!doc.body || doc.body.getAttribute('data-erro') !== 'falha') return;
  var nav = root.navigator || {};
  var selo = doc.querySelector('[data-erro-selo]');
  var texto = doc.querySelector('[data-erro-texto]');
  function semRede() { return nav.onLine === false; }

  if (semRede()) {
    if (selo) selo.textContent = 'Sem conexão';
    if (texto) texto.textContent = 'Seu aparelho está sem internet. Assim que a conexão voltar, esta página recarrega sozinha.';
    Array.prototype.forEach.call(doc.querySelectorAll('[data-erro-online]'), function (a) { a.hidden = true; });
  }

  var tentar = doc.querySelector('[data-erro-tentar]');
  if (tentar) {
    tentar.addEventListener('click', function () {
      if (semRede()) { if (texto) texto.textContent = 'Ainda sem conexão. Vamos recarregar quando ela voltar.'; return; }
      root.location.reload();
    });
  }
  // O evento chega antes de DNS e TLS estarem prontos: espera 1 s.
  root.addEventListener('online', function () { root.setTimeout(function () { root.location.reload(); }, 1000); });
})(typeof window !== 'undefined' ? window : globalThis);
