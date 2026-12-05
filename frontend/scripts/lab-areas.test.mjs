/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * lab-areas.test.mjs — navegação única entre as áreas do Laboratório (lab-areas.js).
 * Confere o roteamento (área atual e profundidade pelo endereço) e a montagem dos 7 links, nas formas barra e menu.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const LAB = path.resolve(AQUI, '../modulos/laboratorio');
const A = require(path.join(LAB, 'lab-areas.js'));

// DOM mínimo para exercitar montar() sem navegador.
function elemento(tag) {
  const classes = new Set();
  return {
    tag, filhos: [], dataset: {}, attrs: {}, textContent: '', title: '', type: '', href: '', id: '',
    classList: {
      add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
      toggle: (c) => (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)),
    },
    _classes: classes,
    setAttribute(k, v) { this.attrs[k] = v; },
    appendChild(n) { this.filhos.push(n); return n; },
    removeChild(n) { this.filhos = this.filhos.filter((x) => x !== n); },
    addEventListener() {},
    get firstChild() { return this.filhos[0] || null; },
    contains() { return false; },
  };
}
function docFalso() { return { createElement: (t) => elemento(t), addEventListener() {} }; }
function montarCom(classeMount, pathname) {
  const mount = elemento('div');
  if (classeMount) mount.classList.add(classeMount);
  A.montar(mount, docFalso(), { pathname });
  return mount.filhos[0]; // <nav>
}
function linksDe(nav) {
  const ul = nav.filhos.find((n) => n.tag === 'ul');
  return ul.filhos.map((li) => li.filhos[0]); // <a> dentro de cada <li>
}

test('roteamento: segmento, área atual e prefixo pela URL', () => {
  assert.equal(A.segmentoAtual('/modulos/laboratorio/substancias/index.html'), 'substancias');
  assert.equal(A.segmentoAtual('/modulos/laboratorio/index.html'), '');
  assert.equal(A.segmentoAtual('/modulos/laboratorio/areas.html'), '');

  assert.equal(A.areaAtual('/modulos/laboratorio/index.html'), 'bancada');
  assert.equal(A.areaAtual('/modulos/laboratorio/areas.html'), 'areas');
  assert.equal(A.areaAtual('/modulos/laboratorio/substancias/index.html'), 'catalogo');
  assert.equal(A.areaAtual('/modulos/laboratorio/produtos/index.html'), 'produtos');
  assert.equal(A.areaAtual('/modulos/laboratorio/studio/index.html'), 'studio');

  assert.equal(A.prefixoRaiz('/modulos/laboratorio/index.html'), '');
  assert.equal(A.prefixoRaiz('/modulos/laboratorio/produtos/index.html'), '../');
});

test('monta 7 links na ordem fixa, com href relativo à profundidade e a área atual destacada', () => {
  const navRaiz = montarCom('lab-areas--barra', '/modulos/laboratorio/areas.html');
  const linksRaiz = linksDe(navRaiz);
  assert.equal(linksRaiz.length, 7);
  assert.deepEqual(linksRaiz.map((l) => l.href), [
    'areas.html', 'index.html', 'substancias/index.html', 'produtos/index.html',
    'reacoes/index.html', 'studio/index.html', 'regulacao/index.html',
  ]);
  const atualRaiz = linksRaiz.find((l) => l.classList.contains('lab-areas-atual'));
  assert.equal(atualRaiz.dataset.area, 'areas');
  assert.equal(atualRaiz.attrs['aria-current'], 'page');

  // De um sub-app, os href sobem um nível e a área atual é a do sub-app.
  const navSub = montarCom('lab-areas--barra', '/modulos/laboratorio/produtos/index.html');
  const linksSub = linksDe(navSub);
  assert.deepEqual(linksSub.map((l) => l.href), [
    '../areas.html', '../index.html', '../substancias/index.html', '../produtos/index.html',
    '../reacoes/index.html', '../studio/index.html', '../regulacao/index.html',
  ]);
  assert.equal(linksSub.find((l) => l.classList.contains('lab-areas-atual')).dataset.area, 'produtos');
});

test('forma menu (bancada/estúdio) cria o botão Áreas que controla a lista', () => {
  const nav = montarCom('lab-areas--menu', '/modulos/laboratorio/index.html');
  const botao = nav.filhos.find((n) => n.tag === 'button');
  assert.ok(botao, 'tem botão de alternância');
  assert.equal(botao.attrs['aria-expanded'], 'false');
  assert.equal(botao.attrs['aria-controls'], 'labAreasLista');
  assert.equal(linksDe(nav).length, 7);
});

test('cabeçalho de licença e sem innerHTML/eval', () => {
  const src = fs.readFileSync(path.join(LAB, 'lab-areas.js'), 'utf8');
  assert.match(src, /© 2026 Daniel Pires Francisco/);
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|new Function/i.test(src));
});
