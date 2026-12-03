/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Telas de erro (404.html e erro.html): "Tentar novamente" recarrega o endereço em que a pessoa estava (a tela de falha
// é servida no lugar dele pelo service worker) e "Voltar" volta pelo histórico, ou vai ao Início se não houver para
// onde voltar. Script externo por causa da CSP sem 'unsafe-inline'. Sem rede, sem armazenamento.
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc) return;
  var tentar = doc.querySelector('[data-erro-tentar]');
  if (tentar) tentar.addEventListener('click', function () { root.location.reload(); });
  var voltar = doc.querySelector('[data-erro-voltar]');
  if (voltar) {
    voltar.addEventListener('click', function (ev) {
      if (root.history.length > 1 && doc.referrer && doc.referrer.indexOf(root.location.origin) === 0) { ev.preventDefault(); root.history.back(); }
    });
  }
  // Volta sozinho quando a conexão retorna (só na tela de falha).
  if (doc.body && doc.body.getAttribute('data-erro') === 'falha') {
    root.addEventListener('online', function () { root.location.reload(); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
