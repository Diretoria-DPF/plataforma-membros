/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Telas de erro (404.html, erro.html); externo por causa da CSP. Voltar: histórico se veio do site, senão o Início.
// Tela de falha: texto do HTML = servidor fora; sem internet troca o texto, oculta blog/Instagram e recarrega na volta.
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

  // Limpa e regrava: o leitor de tela anuncia mesmo repetido.
  function avisar(msg) {
    if (!texto) return;
    texto.textContent = '';
    (root.requestAnimationFrame || root.setTimeout)(function () { texto.textContent = msg; });
  }
  function mostrarSemRede() {
    if (selo) selo.textContent = 'Sem conexão';
    if (texto) texto.textContent = 'Seu aparelho está sem internet. Assim que a conexão voltar, esta página recarrega sozinha.';
    Array.prototype.forEach.call(doc.querySelectorAll('[data-erro-online]'), function (a) { a.hidden = true; });
  }
  if (semRede()) mostrarSemRede();
  root.addEventListener('offline', mostrarSemRede);

  var tentar = doc.querySelector('[data-erro-tentar]');
  if (tentar) {
    tentar.addEventListener('click', function () {
      if (semRede()) { avisar('Ainda sem conexão. Vamos recarregar quando ela voltar.'); return; }
      root.location.reload();
    });
  }
  // Espera 1 s (o evento vem antes de DNS/TLS); um só agendamento.
  var recarga = null;
  root.addEventListener('online', function () {
    if (recarga) root.clearTimeout(recarga);
    recarga = root.setTimeout(function () { root.location.reload(); }, 1000);
  });
})(typeof window !== 'undefined' ? window : globalThis);
