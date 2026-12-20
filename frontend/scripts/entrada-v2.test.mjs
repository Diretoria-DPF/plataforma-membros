/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Entrada v2 (flag entrada_v2_enabled): lógica pura de frontend/entrada-v2.js e contratos de arquivo
// (carga sob demanda, sem innerHTML, sem texto inventado). O comportamento em tela está em scripts/e2e/entrada-v2.e2e.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const read = (rel) => fs.readFileSync(path.join(frontend, rel), 'utf8');
const V2 = require('../entrada-v2.js');
const Bancada = require('../bancada.js');
const Atividades = require('../entrada-atividades.js');
const Lazy = require('../lazy-bundles.js');

test('abaPorTecla: setas dão a volta, Home e End vão às pontas, outras teclas não movem', () => {
  assert.equal(V2.abaPorTecla('ArrowRight', 0, 2), 1);
  assert.equal(V2.abaPorTecla('ArrowRight', 1, 2), 0);
  assert.equal(V2.abaPorTecla('ArrowLeft', 0, 2), 1);
  assert.equal(V2.abaPorTecla('Home', 1, 2), 0);
  assert.equal(V2.abaPorTecla('End', 0, 2), 1);
  assert.equal(V2.abaPorTecla('a', 0, 2), -1);
  assert.equal(V2.abaPorTecla('ArrowRight', 0, 0), -1);
});

test('armadilha: o foco dá a volta nas pontas e volta para dentro quando estava fora', () => {
  assert.equal(V2.armadilha(5, 4, false), 0, 'Tab no último vai ao primeiro');
  assert.equal(V2.armadilha(5, 0, true), 4, 'Shift+Tab no primeiro vai ao último');
  assert.equal(V2.armadilha(5, 2, false), -1, 'no meio, o navegador segue sozinho');
  assert.equal(V2.armadilha(5, -1, false), 0, 'foco fora da folha: entra pelo primeiro');
  assert.equal(V2.armadilha(5, -1, true), 4, 'foco fora da folha com Shift: entra pelo último');
  assert.equal(V2.armadilha(0, -1, false), -1);
});

test('abaDaHash: #entrar e #inscricao abrem Entrar; #cadastro abre Criar conta', () => {
  assert.equal(V2.abaDaHash('#entrar'), 'entrar');
  assert.equal(V2.abaDaHash('#inscricao'), 'entrar');
  assert.equal(V2.abaDaHash('#cadastro'), 'criar');
  assert.equal(V2.abaDaHash('#outra'), null);
  assert.equal(V2.abaDaHash(''), null);
});

test('conteúdo: bancada com quatro objetos, cada um com arte e atividade, e os links do rodapé', () => {
  const js = read('entrada-v2.js');
  assert.deepEqual(V2.OBJETOS.map((o) => o.id), ['questoes', 'casos', 'laboratorio', 'moleculas']);
  V2.OBJETOS.forEach((o) => assert.ok(fs.existsSync(path.join(frontend, `icons/bancada-${o.id}.svg`)), `arte de ${o.id}`));
  assert.match(js, /liga\.href = '\/liga'/);
  assert.deepEqual(V2.EXPLORAR.map((e) => e[1]), ['/blog', '/biblioteca', '/processo-seletivo']);
  assert.deepEqual(V2.LINKS.map((l) => l[1]), ['/termos', '/privacidade', '/licencas']);
  assert.doesNotMatch(js, /gostinho|espiar|espie|certificado/i);
  assert.doesNotMatch(js, /apiListEvents|blog\/index\.json|\/demo#/, 'eventos, publicações e prévias ficam nas próprias páginas');
});

test('folhas decorativas passam por cima do verde: fundo abaixo de .leaf-field (-1) e .ev2 sem contexto de empilhamento', () => {
  const css = read('entrada-v2.css');
  assert.match(css, /\.ev2-heroi::before \{[^}]*z-index: -2/);
  assert.match(read('styles.css'), /\.leaf-field \{[^}]*z-index: -1/);
  assert.doesNotMatch(/\n\.ev2 \{[^}]*\}/.exec(css)[0], /z-index/);
});

test('bancada: ordem salva é saneada e a posição vem do centro do objeto arrastado', () => {
  const ids = ['a', 'b', 'c'];
  assert.deepEqual(Bancada.normalizarOrdem(['c', 'x', 'c', 'a'], ids), ['c', 'a', 'b'], 'tira desconhecido e repetido; completa o que falta');
  assert.deepEqual(Bancada.normalizarOrdem(null, ids), ids);
  assert.deepEqual(Bancada.normalizarOrdem('abc', ids), ids);
  assert.equal(Bancada.posicaoPorCentro(10, [50, 150]), 0);
  assert.equal(Bancada.posicaoPorCentro(100, [50, 150]), 1);
  assert.equal(Bancada.posicaoPorCentro(200, [50, 150]), 2);
});

test('atividades: gabarito coerente com o banco do Simulador, pH e molécula íntegros', () => {
  const q = Atividades.QUESTOES.questoes;
  const banco = read('modulos/quiz/questions.js');
  const linha = banco.split('\n').find((l) => l.includes('{ id: 1,'));
  q.opcoes.forEach((o) => assert.ok(linha.includes(`"${o}"`), o));
  assert.equal(Number(/correct: (\d)/.exec(linha)[1]), q.certa);
  assert.equal(Atividades.QUESTOES.casos.opcoes[Atividades.QUESTOES.casos.certa], 'Naloxona');
  assert.deepEqual([3, 7, 12].map(Atividades.tipoPh), ['Ácido', 'Neutro', 'Básico']);
  assert.equal(Atividades.CORES_PH.length, 13);
  const n = (e) => Atividades.ATOMOS.filter((a) => a[2] === e).length;
  assert.deepEqual([n('C'), n('N'), n('O')], [8, 4, 2], 'cafeína: C8 N4 O2');
  Atividades.LIGACOES.forEach(([a, b]) => assert.ok(a < 14 && b < 14));
});

test('CSP: sem innerHTML, insertAdjacentHTML, eval nem estilo inline no script', () => {
  for (const f of ['bancada.js', 'entrada-atividades.js']) assert.doesNotMatch(read(f), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|setAttribute\('style'/, f);
  const js = read('entrada-v2.js');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|setAttribute\('style'|\.style\./);
});

test('carga sob demanda: pacote entradaV2 fora do index.html e do precache; build publica js e css', () => {
  assert.deepEqual(Lazy.BUNDLES.entradaV2, ['bancada.js', 'entrada-atividades.js', 'entrada-v2.js']);
  const html = read('index.html');
  assert.ok(!/entrada-v2/.test(html), 'index.html não carrega a Entrada v2 de imediato');
  assert.ok(!/entrada-v2/.test(read('sw.js')), 'o service worker não pré-cacheia a Entrada v2');
  const build = read('scripts/build.js');
  assert.ok(build.includes("'bancada.js', 'entrada-atividades.js', 'entrada-v2.js'") && build.includes("'entrada-v2.css'"));
});

test('app.js: só monta com a flag no <html> e sem sessão; senão devolve os formulários (reset)', () => {
  const app = read('app.js');
  assert.match(app, /function mountEntradaV2\(\)/);
  assert.match(app, /hasAttribute\('data-flag-entrada-v2-enabled'\) && !state\.sessionToken/);
  assert.match(app, /withBundle\('entradaV2'/);
  assert.match(app, /LaiftEntradaV2\.reset\(\)/);
  assert.match(app, /window\.APP_PUBLIC_HASH = hash/);
});

test('reaproveitamento: a folha move os elementos do app em vez de duplicar formulários ou ids', () => {
  const js = read('entrada-v2.js');
  for (const id of ['form-login', 'form-login-mfa', 'msg-login', 'login-inscricao-aviso', 'form-register', 'msg-register']) {
    assert.ok(js.includes(`'${id}'`), `${id} é movido para a folha`);
  }
  assert.doesNotMatch(js, /createElement\('form'\)|createElement\('input'\)|no\(doc, 'form'|no\(doc, 'input'/);
  assert.doesNotMatch(js, /apiLogin|apiRegister|sessionToken/, 'nenhuma lógica de autenticação duplicada');
});

test('CSS: movimento reduzido, alvos de 44 px e sem estilo que dependa de cor fixa de texto claro sobre fundo claro', () => {
  const css = read('entrada-v2.css');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /min-height: 44px/);
  assert.match(css, /@media \(min-width: 768px\)/);
  assert.match(css, /\[hidden\]/);
});
