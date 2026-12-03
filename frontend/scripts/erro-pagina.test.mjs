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
    assert.match(html, /class="err-marca" src="\/modulos\/cracha\/laift-marca-80\.png" alt="LAIFT"/);
    assert.match(html, /href="\/"/);
    assert.match(html, /href="\/blog"/);
    assert.match(html, /href="https:\/\/www\.instagram\.com\/laift\.liga" target="_blank" rel="noopener noreferrer"/);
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
  for (const f of ['erro.html', 'erro.css', 'erro.js']) assert.ok(Sw.PRECACHE.includes(f), f);
  const build = read('scripts/build.js');
  for (const f of ['erro.html', 'erro.css', 'erro.js']) assert.ok(build.includes(`'${f}'`), f);
});

const pagina = { pagina: 'erro' };
const ler = (mapa) => (alvo) => Promise.resolve(mapa[typeof alvo === 'string' ? alvo : alvo.url]);

test('5xx numa navegação vira a tela de falha; 404, 200 e pedidos que não são navegação passam como vieram', async () => {
  const nav = { mode: 'navigate' };
  const r503 = { status: 503 };
  assert.equal(await Sw.trocarFalhaDeServidor(nav, r503, () => pagina), pagina);
  assert.equal(await Sw.trocarFalhaDeServidor(nav, r503, () => undefined), r503);
  assert.equal(await Sw.trocarFalhaDeServidor(nav, r503, () => Promise.reject(new Error('x'))), r503);
  const r404 = { status: 404 };
  assert.equal(await Sw.trocarFalhaDeServidor(nav, r404, () => pagina), r404);
  const r200 = { status: 200 };
  assert.equal(await Sw.trocarFalhaDeServidor(nav, r200, () => pagina), r200);
  assert.equal(await Sw.trocarFalhaDeServidor({ mode: 'cors' }, r503, () => pagina), r503);
});

test('sem rede: cópia da página > tela de falha > casca do Início; recurso sem cópia fica sem resposta', async () => {
  const nav = { mode: 'navigate', url: '/membros' };
  const copia = { copia: true };
  const casa = { casa: true };
  assert.equal(await Sw.respostaSemRede(nav, ler({ '/membros': copia, 'erro.html': pagina })), copia);
  assert.equal(await Sw.respostaSemRede(nav, ler({ 'erro.html': pagina, './': casa })), pagina);
  assert.equal(await Sw.respostaSemRede(nav, ler({ './': casa })), casa);
  assert.equal(await Sw.respostaSemRede({ mode: 'no-cors', url: '/a.js' }, ler({ 'erro.html': pagina })), null);
});
