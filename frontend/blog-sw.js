/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Service worker do blog instalável (escopo /blog). Não mexe no sw.js da
// plataforma (escopo /): cache próprio, prefixo próprio.
//  - "rede primeiro": quando há conexão, o leitor recebe a versão nova;
//  - sem conexão, abre os posts que já foram lidos; numa navegação sem cópia,
//    mostra a tela de falha da LAIFT (/erro, a mesma do sw.js da plataforma);
//  - navegação com 5xx do site: a cópia da página, se houver; senão, a tela de
//    falha (o 5xx nunca é gravado; a troca é só na entrega). O 503 de
//    manutenção com X-LAIFT-Manutencao e o 404 (/blog/404.html, servido pelo
//    Cloudflare) passam como vieram;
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
  // v2: marca de 336 px no lugar do PNG de 285 KB (MOB-05); v3: tela de falha (/erro) no lugar da 404 sem rede.
  var CACHE_NAME = CACHE_PREFIX + 'v3';
  // Tela de falha da LAIFT pela URL LIMPA: no Cloudflare /erro.html responde 307 para /erro (ver sw.js).
  var PAGINA_ERRO = '/erro';
  // Último recurso numa navegação sem cópia e sem a tela de falha: o início do blog (abre sem rede).
  var INICIO_BLOG = '/blog';
  // 503 de manutenção de propósito: com este cabeçalho, a resposta passa como veio (igual ao sw.js).
  var CABECALHO_MANUTENCAO = 'X-LAIFT-Manutencao';
  // Itens que falharem no precache são ignorados; a instalação segue.
  var PRECACHE = [
    '/blog', '/blog.css', '/blog-campanha.css', '/publico.css', '/static-page.js',
    '/modulos/shared/laift-tokens.css', '/modulos/cracha/laift-marca-336.png', '/modulos/cracha/laift-marca-80.png', '/blog/icones.svg',
    '/blog/feed.js', '/blog/welcome.js', '/blog/post.js', '/blog/contato.js', '/blog/campanha.js',
    '/blog/instalar.js', '/blog/index.json', '/blog/404.html', '/blog/manifest.webmanifest',
    '/icons/icon-192.png', '/icons/favicon-32.png',
    // Tela de falha (a marca de 80 px e os tokens já estão acima).
    '/erro', '/erro.css', '/erro.js',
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

  // Resposta que veio de um redirecionamento (ex.: /blog/404.html -> /blog/404) não pode ser entregue a
  // uma navegação (redirect: manual vira erro de rede): guarda-se uma cópia limpa, sem o sinal de redirect.
  function semRedirecao(response) {
    if (!response || !response.redirected) return response;
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers: response.headers });
  }

  // O que entregar quando a rede falha ou o site responde 5xx: a cópia da própria página; numa navegação sem
  // cópia, a tela de falha; sem ela, o início do blog. Recurso (não navegação) sem cópia fica sem resposta (null).
  // ler(chave) lê do cache pela chave de chaveDe.
  function paginaDeFalha(request, ler) {
    function tentar(lista) {
      if (!lista.length) return Promise.resolve(null);
      return Promise.resolve().then(function () { return ler(lista[0]); }).then(function (r) { return r || tentar(lista.slice(1)); }, function () { return tentar(lista.slice(1)); });
    }
    var chave = chaveDe(request.url);
    if (request.mode !== 'navigate') return tentar([chave]);
    return tentar([chave, PAGINA_ERRO, INICIO_BLOG]);
  }

  // Navegação com 5xx: troca pelo que paginaDeFalha achar. 404 (página própria do blog), 200, pedidos que não são
  // navegação e o 503 marcado com X-LAIFT-Manutencao passam como vieram.
  function trocarFalhaDeServidor(request, response, ler) {
    if (!request || request.mode !== 'navigate' || !response || response.status < 500) return Promise.resolve(response);
    if (response.headers && response.headers.get && response.headers.get(CABECALHO_MANUTENCAO)) return Promise.resolve(response);
    return paginaDeFalha(request, ler).then(function (pagina) { return pagina || response; }, function () { return response; });
  }

  // Composição do fetch: rede primeiro; grava só 200 "basic" (cópia sem redirect) ANTES da troca, para a tela de
  // falha nunca ocupar o lugar da página; 5xx numa navegação vira a falha na entrega; sem rede, paginaDeFalha.
  // deps: fetchNetwork(), ler(chave), guardar(chave, resposta).
  function atender(request, deps) {
    var chave = chaveDe(request.url);
    return Promise.resolve().then(deps.fetchNetwork).then(function (response) {
      if (shouldStore(response)) {
        var copia = semRedirecao(response.clone());
        Promise.resolve().then(function () { return deps.guardar(chave, copia); }).catch(function () {});
      }
      return trocarFalhaDeServidor(request, response, deps.ler);
    }, function () {
      return paginaDeFalha(request, deps.ler).then(function (r) { return r || Response.error(); });
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CACHE_PREFIX: CACHE_PREFIX, CACHE_NAME: CACHE_NAME, PRECACHE: PRECACHE,
      PAGINA_ERRO: PAGINA_ERRO, INICIO_BLOG: INICIO_BLOG, CABECALHO_MANUTENCAO: CABECALHO_MANUTENCAO,
      chaveDe: chaveDe, shouldHandle: shouldHandle, shouldStore: shouldStore,
      isStaleCache: isStaleCache, semRedirecao: semRedirecao,
      paginaDeFalha: paginaDeFalha, trocarFalhaDeServidor: trocarFalhaDeServidor, atender: atender,
    };
    return;
  }

  function abrirCache() {
    return root.caches.open(CACHE_NAME);
  }

  function lerDoCache(chave) {
    return abrirCache().then(function (cache) { return cache.match(chave); });
  }

  function guardarPrecache(cache, url) {
    return root.fetch(url).then(function (response) {
      if (!shouldStore(response)) return null;
      return cache.put(chaveDe(url), semRedirecao(response));
    }).catch(function () { return null; });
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
    event.respondWith(atender(request, {
      fetchNetwork: function () { return root.fetch(request); },
      ler: lerDoCache,
      guardar: function (chave, copia) { return abrirCache().then(function (cache) { return cache.put(chave, copia); }); },
    }));
  });
})(typeof self !== 'undefined' ? self : globalThis);
