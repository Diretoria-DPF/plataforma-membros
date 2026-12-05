/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Emblema de carregamento (modulos/shared/emblema/): gerado do emblema das telas de erro e sempre em dia com ele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerar } from './gerar-emblema.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(RAIZ, 'modulos', 'shared', 'emblema');

test('emblema.svg e emblema.css estão em dia com erro.html e erro.css (rode scripts/gerar-emblema.mjs)', () => {
  for (const [nome, conteudo] of Object.entries(gerar())) {
    assert.equal(fs.readFileSync(path.join(DIR, nome), 'utf8'), conteudo, `${nome} desatualizado`);
  }
});

test('SVG só com desenho: sem script, foreignObject, handler nem URL externa', () => {
  const svg = fs.readFileSync(path.join(DIR, 'emblema.svg'), 'utf8');
  assert.match(svg, /^<!--[^]*?-->\n<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" class="emb"/);
  assert.doesNotMatch(svg, /<script|foreignObject|\son[a-z]+=|javascript:|https?:\/\/(?!www\.w3\.org)/i);
});

test('modo carregamento: só ciclos (sem a entrada de 6 s) e parado com movimento reduzido', () => {
  const css = fs.readFileSync(path.join(DIR, 'emblema.css'), 'utf8');
  for (const entrada of ['emb-sobe-cobra', 'emb-segue', 'emb-enche', 'emb-ergue', 'emb-traco', 'emb-clarao', 'emb-goteja']) {
    assert.ok(!css.includes(entrada), `animação de entrada ${entrada} não deveria estar no modo carregamento`);
  }
  const movimento = css.slice(css.indexOf('@media (prefers-reduced-motion:no-preference){'));
  assert.ok(movimento.length > 0);
  const antes = css.slice(0, css.indexOf('@media (prefers-reduced-motion:no-preference){'));
  assert.doesNotMatch(antes, /animation:/, 'toda animação fica dentro do bloco sem movimento reduzido');
  assert.match(css, /\.laift-emblema\{--e-roxo/);
  assert.match(css, /:root\[data-theme="dark"\] \.laift-emblema\{/);
});

test('componente: cria a caixa decorativa na hora e o selo só aparece com o desenho', async () => {
  const api = (await import('../modulos/shared/emblema/emblema.js')).default;
  assert.equal(typeof api.criar, 'function');
  assert.equal(api._base('https://x.test/modulos/shared/emblema/emblema.js'), 'https://x.test/modulos/shared/emblema/');
  const js = fs.readFileSync(path.join(DIR, 'emblema.js'), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write|\.style\./);
  assert.match(js, /setAttribute\('aria-hidden', 'true'\)/);
});
