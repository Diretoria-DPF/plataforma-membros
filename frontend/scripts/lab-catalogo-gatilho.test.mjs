/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Pipeline do catálogo: só roda em push se a PRÓPRIA branch mudou execucao.json, e a coleta é retomável.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = (p) => import(pathToFileURL(path.join(RAIZ, 'tools/lab/catalogo', p)).href);
const { branchPediuExecucao, ARQUIVO } = await imp('gatilho.mjs');

function repositorio(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gatilho-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, stdio: 'pipe' });
  const comitar = (arq, texto) => {
    fs.mkdirSync(path.dirname(path.join(dir, arq)), { recursive: true });
    fs.writeFileSync(path.join(dir, arq), texto);
    git('add', '-A');
    git('commit', '-qm', arq);
  };
  git('init', '-q', '-b', 'main');
  comitar('leia.txt', 'a');
  return { dir, git, comitar };
}

test('branch antiga que só incorporou a main não roda o pipeline (caso da PR 300)', (t) => {
  const { dir, git, comitar } = repositorio(t);
  git('checkout', '-qb', 'blog');
  comitar('blog.txt', 'texto');
  git('checkout', '-q', 'main');
  comitar(ARQUIVO, '{"pedido":1}');
  git('checkout', '-q', 'blog');
  git('merge', '-q', '--no-edit', 'main');
  assert.equal(branchPediuExecucao({ base: 'main', cwd: dir }), false);
});

test('branch que muda execucao.json roda o pipeline', (t) => {
  const { dir, git, comitar } = repositorio(t);
  comitar(ARQUIVO, '{"pedido":1}');
  git('checkout', '-qb', 'pedido');
  comitar(ARQUIVO, '{"pedido":2}');
  assert.equal(branchPediuExecucao({ base: 'main', cwd: dir }), true);
});

test('workflow: usa o gatilho, limita a coleta e a nova tentativa consegue salvar o cache', () => {
  const yml = fs.readFileSync(path.join(RAIZ, '.github/workflows/catalogo-lab.yml'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(yml, /node tools\/lab\/catalogo\/gatilho\.mjs/);
  assert.match(yml, /needs\.gatilho\.outputs\.rodar == 'true'/);
  assert.equal(yml.match(/key: catalogo-lab-\$\{\{ github\.run_id \}\}-\$\{\{ github\.run_attempt \}\}/g)?.length, 2);
  assert.match(yml, /name: Coleta \(PubChem[^\n]*\n(?:[^\n]*\n){0,3}\s+timeout-minutes: 240/);
});

test('erro 5xx ou de rede aparece no log (antes a nova tentativa era silenciosa)', async (t) => {
  const { buscar } = await imp('lib/rede.mjs');
  const linhas = [];
  t.mock.method(console, 'log', (l) => linhas.push(String(l)));
  const respostas = [new Response('', { status: 504 }), new Error('The operation was aborted due to timeout')];
  t.mock.method(globalThis, 'fetch', async () => {
    const r = respostas.shift();
    if (r instanceof Error) throw r;
    return r;
  });
  await assert.rejects(buscar('https://exemplo.invalid/a', { tentativas: 2 }));
  assert.equal(linhas.length, 2);
  assert.match(linhas[0], /exemplo\.invalid: HTTP 504.*tentativa 1\/2/);
  assert.match(linhas[1], /exemplo\.invalid: .*timeout.*tentativa 2\/2/);
});
