/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Telas de erro da LAIFT: 404.html (endereço inexistente) e erro.html (servidor fora ou sem rede), e a ligação no sw.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const Sw = createRequire(import.meta.url)(path.join(DIR, 'sw.js'));

for (const arquivo of ['404.html', 'erro.html']) {
  test(`${arquivo}: marca, saídas (Início, blog, Instagram, voltar) e CSP sem script inline`, () => {
    const html = read(arquivo);
    assert.match(html, /http-equiv="Content-Security-Policy"/);
    assert.doesNotMatch(html, /<script>(?!<\/script>)/);
    assert.doesNotMatch(html, /\son[a-z]+="/);
    assert.match(html, /class="err-marca" src="\/modulos\/cracha\/laift-marca-200\.webp" alt="LAIFT"/);
    assert.match(html, /href="\/"/);
    assert.match(html, /href="\/blog"/);
    assert.match(html, /href="https:\/\/www\.instagram\.com\/laift\.liga"[^>]* target="_blank" rel="noopener noreferrer"/);
    assert.match(html, /data-erro-voltar/);
    assert.match(html, /<link rel="stylesheet" href="\/erro\.css">/);
    assert.match(html, /<script src="\/erro\.js" defer><\/script>/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
  });
}

test('erro.html tem o botão Tentar novamente; 404.html leva ao Início', () => {
  assert.match(read('erro.html'), /data-erro="falha"[\s\S]*<button[^>]*data-erro-tentar>[\s\S]*Tentar novamente/);
  assert.match(read('404.html'), /data-erro="404"[\s\S]*Página não encontrada/);
});

test('sw.js: tela de falha no PRECACHE e no build', () => {
  // Pela URL limpa: no Cloudflare /erro.html responde 307 para /erro (resposta redirecionada quebra navegação).
  for (const f of ['erro', 'erro.css', 'erro.js']) assert.ok(Sw.PRECACHE.includes(f), f);
  assert.ok(!Sw.PRECACHE.some((f) => /\.html$/.test(f)), 'nenhuma .html no PRECACHE (o Cloudflare redireciona)');
  assert.equal(Sw.PAGINA_ERRO, 'erro');
  const build = read('scripts/build.js');
  for (const f of ['erro.html', 'erro.css', 'erro.js']) assert.ok(build.includes(`'${f}'`), f);
});

const pagina = { pagina: 'erro' };
const casa = { casa: true };
const ler = (mapa) => (alvo) => Promise.resolve(mapa[typeof alvo === 'string' ? alvo : alvo.url]);
const nav = (url) => ({ mode: 'navigate', url: 'https://laift.com.br' + url });
const resp = (status, headers = {}) => ({ status, ok: status >= 200 && status < 300, type: 'basic', headers: { get: (k) => headers[k] }, clone() { return this; } });

test('5xx numa navegação vira a tela de falha; 404, 200, manutenção marcada e pedidos que não são navegação passam', async () => {
  const r503 = resp(503);
  const mapa = ler({ erro: pagina, './': casa });
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/membros'), r503, mapa), pagina);
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/membros'), r503, ler({})), r503);
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/membros'), r503, () => Promise.reject(new Error('x'))), r503);
  for (const r of [resp(404), resp(200)]) assert.equal(await Sw.trocarFalhaDeServidor(nav('/membros'), r, mapa), r);
  const manut = resp(503, { [Sw.CABECALHO_MANUTENCAO]: '1' });
  assert.equal(await Sw.trocarFalhaDeServidor(nav('/membros'), manut, mapa), manut);
  assert.equal(await Sw.trocarFalhaDeServidor({ mode: 'cors', url: 'https://laift.com.br/a.js' }, r503, mapa), r503);
});

test('5xx com cópia da página no cache entrega a cópia (o app que funciona) antes da tela de falha', async () => {
  const copia = { copia: true };
  const r = nav('/');
  assert.equal(await Sw.trocarFalhaDeServidor(r, resp(502), ler({ [r.url]: copia, erro: pagina })), copia);
});

test('falha de navegação: cópia > (Início: casca) > tela de falha > casca; recurso sem cópia fica sem resposta', async () => {
  const copia = { copia: true };
  const membros = nav('/membros');
  assert.equal(await Sw.paginaDeFalha(membros, ler({ [membros.url]: copia, erro: pagina })), copia);
  assert.equal(await Sw.paginaDeFalha(membros, ler({ erro: pagina, './': casa })), pagina);
  assert.equal(await Sw.paginaDeFalha(membros, ler({ './': casa })), casa);
  // Início com ?query (atalho, utm) não acerta a chave exata: abre a casca do app, não a tela de falha.
  assert.equal(await Sw.paginaDeFalha(nav('/?utm_source=x'), ler({ erro: pagina, './': casa })), casa);
  assert.equal(await Sw.paginaDeFalha(nav('/index.html'), ler({ erro: pagina, './': casa })), casa);
  assert.equal(await Sw.paginaDeFalha({ mode: 'no-cors', url: 'https://laift.com.br/a.js' }, ler({ erro: pagina })), null);
});

test('atender: o 503 nunca é gravado no cache e a troca acontece só na entrega', async () => {
  const gravados = [];
  const r = nav('/membros');
  const out = Sw.atender(r, {
    fetchNetwork: () => Promise.resolve(resp(503)),
    ler: ler({ erro: pagina }),
    store: (c) => { gravados.push(c); return Promise.resolve(); },
    timeoutMs: 3000, setTimer: () => 0, clearTimer: () => {},
  });
  assert.equal(await out.response, pagina);
  await out.done;
  assert.equal(gravados.length, 0);
});

test('atender: sem rede, entrega a falha; 200 é gravado e entregue como veio', async () => {
  const r = nav('/membros');
  const base = { ler: ler({ erro: pagina }), store: () => Promise.resolve(), timeoutMs: 3000, setTimer: () => 0, clearTimer: () => {} };
  assert.equal(await Sw.atender(r, { ...base, fetchNetwork: () => Promise.reject(new TypeError('offline')) }).response, pagina);
  const gravados = [];
  const ok = resp(200);
  const out = Sw.atender(r, { ...base, fetchNetwork: () => Promise.resolve(ok), store: (c) => { gravados.push(c); return Promise.resolve(); } });
  assert.equal(await out.response, ok);
  await out.done;
  assert.equal(gravados.length, 1);
});

test('semRedirecao: resposta que não veio de redirect passa igual', () => {
  const r = { redirected: false };
  assert.equal(Sw.semRedirecao(r), r);
  assert.equal(Sw.semRedirecao(undefined), undefined);
});

test('erro.js: textos e comportamento sem rede, sem promessa sobre dados', () => {
  const js = read('erro.js');
  assert.match(js, /Sem conexão/);
  assert.match(js, /Ainda sem conexão/);
  assert.match(js, /new URL\(url\)\.origin === root\.location\.origin/);
  assert.doesNotMatch(read('erro.html'), /dados estão guardados/);
});
