/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tela de falha da LAIFT no service worker do blog (blog-sw.js): 5xx ou sem rede numa navegação viram /erro;
// a 404 do blog fica só para endereço inexistente. Espelha scripts/erro-pagina.test.mjs (sw.js da plataforma).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const Sw = require(path.join(DIR, 'blog-sw.js'));
const SwPlataforma = require(path.join(DIR, 'sw.js'));

test('blog-sw.js: tela de falha no PRECACHE pela URL limpa, com CSS, JS e a marca de 80 px', () => {
  for (const f of ['/erro', '/erro.css', '/erro.js', '/modulos/cracha/laift-marca-80.png']) assert.ok(Sw.PRECACHE.includes(f), f);
  // No Cloudflare /erro.html responde 307 para /erro: a página entra pela URL limpa.
  assert.ok(!Sw.PRECACHE.includes('/erro.html'), 'sem /erro.html no PRECACHE');
  assert.equal(Sw.PAGINA_ERRO, '/erro');
  assert.equal(Sw.chaveDe(Sw.PAGINA_ERRO), '/erro');
  assert.ok(Sw.PRECACHE.includes('/blog/404.html'), 'a 404 do blog continua no cache (endereço inexistente)');
});

test('blog-sw.js: mesmo cabeçalho de manutenção do sw.js da plataforma', () => {
  assert.equal(Sw.CABECALHO_MANUTENCAO, SwPlataforma.CABECALHO_MANUTENCAO);
});

const pagina = { pagina: 'erro' };
const inicio = { inicio: true };
const ler = (mapa) => (chave) => Promise.resolve(mapa[chave]);
const nav = (url) => ({ mode: 'navigate', url: 'https://laift.com.br' + url });
const resp = (status, headers = {}) => ({ status, ok: status >= 200 && status < 300, type: 'basic', headers: { get: (k) => headers[k] }, clone() { return this; } });

test('5xx numa navegação vira a tela de falha; 404, 200, manutenção marcada e pedidos que não são navegação passam', async () => {
  const r503 = resp(503);
  const mapa = ler({ '/erro': pagina, '/blog': inicio });
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/blog/post-x'), r503, mapa), pagina);
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/blog/post-x'), r503, ler({})), r503);
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/blog/post-x'), r503, () => Promise.reject(new Error('x'))), r503);
  for (const r of [resp(404), resp(200)]) assert.equal(await Sw.trocarFalhaDeServidor(nav('/blog/post-x'), r, mapa), r);
  const manut = resp(503, { [Sw.CABECALHO_MANUTENCAO]: '1' });
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/blog/post-x'), manut, mapa), manut);
  assert.equal(await Sw.trocarFalhaDeServidor({ mode: 'cors', url: 'https://laift.com.br/blog/feed.js' }, r503, mapa), r503);
});

test('5xx com cópia da página no cache entrega a cópia (chave sem .html) antes da tela de falha', async () => {
  const copia = { copia: true };
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/blog/post-x.html'), resp(502), ler({ '/blog/post-x': copia, '/erro': pagina })), copia);
});

test('falha de navegação: cópia > tela de falha > início do blog; nunca a 404; recurso sem cópia fica sem resposta', async () => {
  const copia = { copia: true };
  const quatro = { quatro: true };
  const post = nav('/blog/post-x');
  assert.equal(await Sw.paginaDeFalha(post, ler({ '/blog/post-x': copia, '/erro': pagina })), copia);
  assert.equal(await Sw.paginaDeFalha(post, ler({ '/erro': pagina, '/blog': inicio, '/blog/404': quatro })), pagina);
  assert.equal(await Sw.paginaDeFalha(post, ler({ '/blog': inicio, '/blog/404': quatro })), inicio);
  assert.equal(await Sw.paginaDeFalha(post, ler({ '/blog/404': quatro })), null, 'a 404 não é página de falha');
  assert.equal(await Sw.paginaDeFalha(post, () => Promise.reject(new Error('cache fora'))), null);
  assert.equal(await Sw.paginaDeFalha({ mode: 'no-cors', url: 'https://laift.com.br/blog/feed.js' }, ler({ '/erro': pagina })), null);
  const feed = { feed: true };
  assert.equal(await Sw.paginaDeFalha({ mode: 'no-cors', url: 'https://laift.com.br/blog/feed.js' }, ler({ '/blog/feed.js': feed })), feed);
});

test('atender: o 503 nunca é gravado no cache e a troca acontece só na entrega', async () => {
  const gravados = [];
  const out = await Sw.atender(nav('/blog/post-x'), {
    fetchNetwork: () => Promise.resolve(resp(503)),
    ler: ler({ '/erro': pagina }),
    guardar: (chave, c) => { gravados.push([chave, c]); return Promise.resolve(); },
  });
  assert.equal(out, pagina);
  await new Promise((r) => setImmediate(r));
  assert.equal(gravados.length, 0);
});

test('atender: sem rede, entrega a falha; 200 é gravado pela chave sem .html e entregue como veio', async () => {
  const base = { ler: ler({ '/erro': pagina }), guardar: () => Promise.resolve() };
  assert.equal(await Sw.atender(nav('/blog/post-x'), { ...base, fetchNetwork: () => Promise.reject(new TypeError('offline')) }), pagina);
  const gravados = [];
  const ok = resp(200);
  const out = await Sw.atender(nav('/blog/post-x.html'), { ...base, fetchNetwork: () => Promise.resolve(ok), guardar: (chave, c) => { gravados.push([chave, c]); return Promise.resolve(); } });
  assert.equal(out, ok);
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(gravados, [['/blog/post-x', ok]]);
});

test('atender: falha ao gravar no cache não derruba a resposta', async () => {
  const ok = resp(200);
  const out = await Sw.atender(nav('/blog'), { ler: ler({}), fetchNetwork: () => Promise.resolve(ok), guardar: () => Promise.reject(new Error('quota')) });
  assert.equal(out, ok);
});

test('semRedirecao: resposta que não veio de redirect passa igual', () => {
  const r = { redirected: false };
  assert.equal(Sw.semRedirecao(r), r);
  assert.equal(Sw.semRedirecao(undefined), undefined);
});
