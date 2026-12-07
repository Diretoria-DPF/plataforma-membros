/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Service worker da plataforma: SÓ para o shell estático do próprio site.
//  - estratégia "rede primeiro (3 s), cache de reserva": o usuário sempre recebe a
//    versão nova quando há conexão, e abre a tela inicial mesmo offline;
//  - nunca intercepta a API (outra origem), POST, Range, o próprio sw.js nem o
//    Atlas 3D (que tem service worker e cache próprios);
//  - só guarda resposta 200 do próprio site; nada autenticado passa por aqui;
//  - cache versionado: ao subir a versão, os caches antigos (prefixo
//    laift-shell-) são apagados na ativação.
// Para desligar o PWA em emergência: publicar um sw.js que apaga os caches
// laift-shell-* e chama registration.unregister() (ver docs/DEPLOYMENT.md).
(function (root) {
  'use strict';

  var CACHE_PREFIX = 'laift-shell-';
  var CACHE_NAME = CACHE_PREFIX + 'v64';
  // SÓ o shell essencial entra no cache na instalação (MOB-07): o que o index.html carrega de
  // imediato, para a tela inicial abrir offline já na primeira visita. Os pacotes sob demanda
  // (admin e Guia, ver lazy-bundles.js) e os módulos pesados NÃO são pré-cacheados: entram no
  // cache quando forem usados, pelo próprio fetch abaixo (rede primeiro, grava a resposta 200).
  // O PNG grande do crachá (laift-marca.png, 285 KB) também fica de fora: só o crachá o usa; a interface usa as versões de 80 e
  // 336 px (MOB-05; splash, Liga e blog); a tela de falha usa a de 200 px em WebP (nítida em telas 3x, ~13 KB; fundo creme no lugar da transparência).
  // Nada de Atlas 3D/WASM aqui. Item ausente é ignorado.
  var PRECACHE = [
    './', 'client-errors.js', 'styles.css', 'ux.css', 'ux-glass.css', 'modulos/shared/charts.css', 'modulos/shared/charts-core.js', 'modulos/shared/charts.js',
    'home-editorial.css', 'engagement.css', 'engagement.js', 'modulos/shared/catalogo.js', 'daily-quiz.js', 'dashboardAdapter.js', 'modulos/shared/lia/lia.css', 'manifest.webmanifest', 'icons/icon-192.png',
    'app.js', 'shared-states.js', 'pwa.js', 'lazy-bundles.js', 'domain-notice.js', 'learning.js', 'msg-crypto.js', 'messaging.js',
    'home.js', 'mfa.js', 'credential.js', 'assistant-feedback.css', 'assistant-hints.css', 'keyboard-shortcuts.js', 'modal-a11y.js', 'onboarding.js', 'assistant-sources.js',
    'modulos/shared/safe-dom.js', 'ux-v2.js', 'modulos/shared/dpf-marca.js', 'sobre.js', 'splash.js', 'splash.css', 'modulos/shared/laift-tokens.css', 'modulos/shared/laift-dialog.css', 'blog-novidade.js', 'blog-novidade.css', 'voltar-app.js',
    'voltar-app.css', 'entrada.js', 'resend-confirmation.js', 'app-menu.js', 'app-menu.css', 'panel-history.js', 'app-update.js', 'library-cite.js',
    'library-detail.js', 'library.js', 'library.css', 'selection.js', 'selection.css', 'selection-admin.css', 'privacy.js', 'privacy.css',
    'agents-tutor.js', 'agents-tutor.css', 'memory-core.js', 'memory.js', 'memory.css', 'session-view.js', 'modulos/cracha/laift-marca-80.png', 'orgchart-edit.js',
    'roles-ui.js', 'roles.css', 'erro', 'erro.css', 'erro.js', 'modulos/cracha/laift-marca-200.webp',
  ];
  // Tela de falha da LAIFT (erro.html): servida no lugar de uma navegação quando o servidor responde 5xx ou a rede cai
  // e não há cópia da página no cache. Fica no PRECACHE para abrir sem rede. Pela URL LIMPA (/erro): no Cloudflare,
  // /erro.html responde 307 para /erro, e uma resposta redirecionada entregue a uma navegação vira erro de rede.
  var PAGINA_ERRO = 'erro';
  // 503 de manutenção de propósito: com este cabeçalho, a resposta passa como veio (não vira a tela de falha).
  var CABECALHO_MANUTENCAO = 'X-LAIFT-Manutencao';
  var ATLAS_PATH = '/modulos/anatomia-3d/';
  // Tempo máximo esperando a rede quando já há resposta em cache (F-017): passado esse prazo,
  // serve o cache e deixa a rede terminar em segundo plano, atualizando o cache.
  var NETWORK_TIMEOUT_MS = 3000;

  function shouldHandle(request, origin) {
    if (request.method !== 'GET') return false;
    var url;
    try { url = new URL(request.url); } catch (e) { return false; }
    if (url.origin !== origin) return false;
    if (url.pathname.indexOf(ATLAS_PATH) !== -1) return false;
    if (/\/sw\.js$/.test(url.pathname)) return false;
    if (request.headers && request.headers.has('range')) return false;
    return true;
  }

  function shouldStore(response) {
    return !!response && response.ok === true && response.type === 'basic';
  }

  // Rede primeiro com tempo limite. Devolve { response, done }:
  //  - response: Promise da resposta final (rede; ou cache se a rede passar do prazo/falhar);
  //  - done: Promise que só termina quando a rede encerra e o cache foi atualizado (event.waitUntil).
  // deps: fetchNetwork(), readCache() (hit ou undefined), fallback() (cache/casca/erro, usado se a rede falhar),
  //       store(response) (grava, recebe cópia), timeoutMs, setTimer, clearTimer.
  function networkFirstWithTimeout(deps) {
    var timer;
    var stored = Promise.resolve();
    var network = Promise.resolve().then(deps.fetchNetwork).then(function (response) {
      if (shouldStore(response)) {
        // cache indisponível: segue só com a rede
        stored = Promise.resolve().then(function () { return deps.store(response.clone()); }).catch(function () {});
      }
      return response;
    });
    var response = new Promise(function (resolve) {
      timer = deps.setTimer(function () {
        Promise.resolve().then(deps.readCache).then(function (hit) { if (hit) resolve(hit); }, function () {});
      }, deps.timeoutMs);
      network.then(function (r) { deps.clearTimer(timer); resolve(r); }, function () {
        deps.clearTimer(timer);
        resolve(Promise.resolve().then(deps.fallback));
      });
    });
    var done = network.then(function () { return stored; }, function () {});
    return { response: response, done: done };
  }

  // Resposta que veio de um redirecionamento não pode ser entregue a uma navegação (redirect: manual vira erro de
  // rede): guarda-se e entrega-se uma cópia limpa, sem o sinal de redirect (mesmo cuidado do blog-sw.js).
  function semRedirecao(response) {
    if (!response || !response.redirected) return response;
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: response.headers });
  }

  function ehRaiz(request) {
    try { var p = new URL(request.url).pathname; return p === '/' || p === '/index.html'; } catch (e) { return false; }
  }

  // O que entregar numa navegação que falhou (sem rede ou 5xx): a cópia da própria página; para o Início (mesmo com
  // ?query), a casca do app, que funciona offline; senão, a tela de falha; sem ela, a casca. ler(alvo) lê do cache.
  function paginaDeFalha(request, ler) {
    function tentar(lista) {
      if (!lista.length) return Promise.resolve(null);
      return Promise.resolve().then(function () { return ler(lista[0]); }).then(function (r) { return r || tentar(lista.slice(1)); }, function () { return tentar(lista.slice(1)); });
    }
    if (request.mode !== 'navigate') return tentar([request]);
    return tentar(ehRaiz(request) ? [request, './', PAGINA_ERRO] : [request, PAGINA_ERRO, './']);
  }

  // Navegação com 5xx (servidor fora, Worker com erro): troca pelo que paginaDeFalha achar. Roda DEPOIS da decisão de
  // gravar no cache (o 5xx não é gravado), para a tela de falha nunca ocupar o lugar da página. 404 passa (tem página
  // própria), e o 503 de manutenção marcado com X-LAIFT-Manutencao também.
  function trocarFalhaDeServidor(request, response, ler) {
    if (!request || request.mode !== 'navigate' || !response || response.status < 500) return Promise.resolve(response);
    if (response.headers && response.headers.get && response.headers.get(CABECALHO_MANUTENCAO)) return Promise.resolve(response);
    return paginaDeFalha(request, ler).then(function (pagina) { return pagina || response; }, function () { return response; });
  }

  // Composição do fetch: rede primeiro (grava só 200 da própria origem); se a rede cair, paginaDeFalha; se vier 5xx
  // numa navegação, troca na entrega. deps: os de networkFirstWithTimeout + ler(alvo).
  function atender(request, deps) {
    var result = networkFirstWithTimeout({
      fetchNetwork: deps.fetchNetwork,
      readCache: function () { return deps.ler(request); },
      fallback: function () { return paginaDeFalha(request, deps.ler).then(function (r) { return r || Response.error(); }); },
      store: deps.store, timeoutMs: deps.timeoutMs, setTimer: deps.setTimer, clearTimer: deps.clearTimer,
    });
    return { response: result.response.then(function (r) { return trocarFalhaDeServidor(request, r, deps.ler); }), done: result.done };
  }

  function isStaleCache(name) {
    return name.indexOf(CACHE_PREFIX) === 0 && name !== CACHE_NAME;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CACHE_PREFIX: CACHE_PREFIX, CACHE_NAME: CACHE_NAME, shouldHandle: shouldHandle,
      shouldStore: shouldStore, isStaleCache: isStaleCache,
      networkFirstWithTimeout: networkFirstWithTimeout, NETWORK_TIMEOUT_MS: NETWORK_TIMEOUT_MS,
      PRECACHE: PRECACHE, PAGINA_ERRO: PAGINA_ERRO, CABECALHO_MANUTENCAO: CABECALHO_MANUTENCAO, semRedirecao: semRedirecao,
      paginaDeFalha: paginaDeFalha, trocarFalhaDeServidor: trocarFalhaDeServidor, atender: atender,
    };
    return;
  }

  root.addEventListener('install', function (event) {
    event.waitUntil(
      root.caches.open(CACHE_NAME).then(function (cache) {
        // Um item que falhe não pode abortar a instalação inteira.
        // fetch + put sem o sinal de redirect (cache.add guardaria o 307 do Cloudflare como resposta redirecionada).
        return Promise.all(PRECACHE.map(function (url) {
          return root.fetch(url).then(function (r) { return shouldStore(r) ? cache.put(url, semRedirecao(r)) : null; }).catch(function () { return null; });
        }));
      }).then(function () { return root.skipWaiting(); })
    );
  });

  root.addEventListener('activate', function (event) {
    event.waitUntil(
      root.caches.keys().then(function (names) {
        return Promise.all(names.filter(isStaleCache).map(function (name) { return root.caches.delete(name); }));
      }).then(function () { return root.clients.claim(); })
    );
  });

  root.addEventListener('fetch', function (event) {
    var request = event.request;
    if (!shouldHandle(request, root.location.origin)) return;
    var result = atender(request, {
      fetchNetwork: function () { return root.fetch(request); },
      ler: function (alvo) { return root.caches.match(alvo).then(semRedirecao); },
      store: function (copy) { return root.caches.open(CACHE_NAME).then(function (cache) { return cache.put(request, copy); }); },
      timeoutMs: NETWORK_TIMEOUT_MS,
      setTimer: function (fn, ms) { return root.setTimeout(fn, ms); },
      clearTimer: function (id) { root.clearTimeout(id); },
    });
    event.respondWith(result.response);
    event.waitUntil(result.done);
  });
})(typeof self !== 'undefined' ? self : globalThis);
