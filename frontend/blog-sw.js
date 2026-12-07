/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Service worker do blog instalável (escopo /blog). Não mexe no sw.js da
// plataforma (escopo /): cache próprio, prefixo próprio.
//  - "rede primeiro": quando há conexão, o leitor recebe a versão nova;
//  - sem conexão, abre os posts que já foram lidos e, para o resto, mostra
//    a tela de falha da LAIFT (/erro, a mesma do app: "Sem conexão"); sem ela, a página de aviso /blog/404.html;
//  - servidor com erro (5xx) numa navegação: a cópia da página ou a tela de falha, como no sw.js (o 503 de
//    manutenção, marcado com X-LAIFT-Manutencao, passa);
//  - nunca trata: outra origem, POST (ou qualquer não-GET), pedido com Range
//    e o próprio /blog-sw.js;
//  - só guarda resposta 200 "basic" (do próprio site);
//  - a chave do cache é o caminho sem ".html" no fim: /blog.html e /blog
//    ocupam a mesma entrada;
//  - na ativação apaga só os caches laift-blog-* antigos (nunca o do shell
//    da plataforma nem o do Atlas 3D).
(function (root) {
  'use strict';

  var CACHE_PREFIX = 'laift-blog-';
  var CACHE_NAME = CACHE_PREFIX + 'v4'; // v4: tema vermelho no CSS das campanhas; v3: tela de falha (/erro) no precache; v2: marca de 336 px (MOB-05)
  var PAGINA_OFFLINE = '/blog/404.html';
  // Tela de falha pela URL LIMPA (/erro): no Cloudflare, /erro.html responde 307 para /erro (ver sw.js).
  var PAGINA_ERRO = '/erro';
  var CABECALHO_MANUTENCAO = 'X-LAIFT-Manutencao';
  // Itens que falharem no precache são ignorados; a instalação segue.
  var PRECACHE = [
    '/blog', '/blog.css', '/blog-campanha.css', '/publico.css', '/static-page.js',
    '/modulos/shared/laift-tokens.css', '/modulos/cracha/laift-marca-336.png', '/modulos/cracha/laift-marca-80.png', '/blog/icones.svg',
    '/blog/feed.js', '/blog/welcome.js', '/blog/post.js', '/blog/contato.js', '/blog/campanha.js',
    '/blog/instalar.js', '/blog/index.json', '/blog/404.html', '/blog/manifest.webmanifest',
    '/icons/icon-192.png', '/icons/favicon-32.png',
    '/erro', '/erro.css', '/erro.js', '/modulos/cracha/laift-marca-200.webp',
  ];
  var BASE_CHAVE = 'https://blog.invalid';

  function chaveDe(url) {
    return new URL(url, BASE_CHAVE).pathname.replace(/\.html$/, '');
  }

  function shouldHandle(request, origin) {
    if (request.method !== 'GET') return false;
    var url;
    try { url = new URL(request.url); } catch (e) { return false; }
    if (url.origin !== origin) return false;
    if (/\/blog-sw\.js$/.test(url.pathname)) return false;
    if (request.headers && request.headers.has('range')) return false;
    return true;
  }

  function shouldStore(response) {
    return !!response && response.ok === true && response.type === 'basic';
  }

  function isStaleCache(name) {
    return name.indexOf(CACHE_PREFIX) === 0 && name !== CACHE_NAME;
  }

  // O que entregar quando não há página nova (sem rede ou 5xx): a cópia da própria página; numa navegação, depois a
  // tela de falha e, por último, o aviso do blog. ler(chave) lê do cache (promessa com a resposta ou undefined).
  function paginaDeFalha(request, ler) {
    var lista = request.mode === 'navigate' ? [chaveDe(request.url), PAGINA_ERRO, chaveDe(PAGINA_OFFLINE)] : [chaveDe(request.url)];
    function tentar(i) {
      if (i >= lista.length) return Promise.resolve(null);
      return Promise.resolve().then(function () { return ler(lista[i]); }).then(function (r) { return r || tentar(i + 1); }, function () { return tentar(i + 1); });
    }
    return tentar(0);
  }

  // 5xx numa navegação vira a cópia ou a tela de falha (nunca é gravado no cache: shouldStore exige 200).
  function trocarFalhaDeServidor(request, response, ler) {
    if (!request || request.mode !== 'navigate' || !response || response.status < 500) return Promise.resolve(response);
    if (response.headers && response.headers.get && response.headers.get(CABECALHO_MANUTENCAO)) return Promise.resolve(response);
    return paginaDeFalha(request, ler).then(function (r) { return r || response; }, function () { return response; });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CACHE_PREFIX: CACHE_PREFIX, CACHE_NAME: CACHE_NAME, PRECACHE: PRECACHE, PAGINA_ERRO: PAGINA_ERRO,
      chaveDe: chaveDe, shouldHandle: shouldHandle, shouldStore: shouldStore,
      isStaleCache: isStaleCache, paginaDeFalha: paginaDeFalha, trocarFalhaDeServidor: trocarFalhaDeServidor,
    };
    return;
  }

  function abrirCache() {
    return root.caches.open(CACHE_NAME);
  }

  // Resposta que veio de um redirecionamento (ex.: /blog/404.html -> /blog/404) não pode ser entregue a
  // uma navegação (redirect: manual vira erro de rede): guarda-se uma cópia limpa, sem o sinal de redirect.
  function semRedirecao(response) {
    if (!response.redirected) return response;
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: response.headers });
  }

  function guardarPrecache(cache, url) {
    return root.fetch(url).then(function (response) {
      if (!shouldStore(response)) return null;
      return cache.put(chaveDe(url), semRedirecao(response));
    }).catch(function () { return null; });
  }

  function ler(chave) {
    return abrirCache().then(function (cache) { return cache.match(chave); });
  }

  root.addEventListener('install', function (event) {
    event.waitUntil(
      abrirCache().then(function (cache) {
        return Promise.all(PRECACHE.map(function (url) { return guardarPrecache(cache, url); }));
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
    var chave = chaveDe(request.url);
    event.respondWith(
      root.fetch(request).then(function (response) {
        if (shouldStore(response)) {
          var copia = semRedirecao(response.clone());
          abrirCache().then(function (cache) { return cache.put(chave, copia); }).catch(function () {});
        }
        return trocarFalhaDeServidor(request, response, ler);
      }).catch(function () {
        return paginaDeFalha(request, ler).then(function (r) { return r || Response.error(); });
      })
    );
  });
})(typeof self !== 'undefined' ? self : globalThis);
