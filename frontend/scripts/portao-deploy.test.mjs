/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Portão de testes dos deploys (pedido da Diretoria, 01/12/2026: "nada sobe sem os testes de validação").
// Falha se um deploy de produção deixar de depender dos testes ou de conferir o ambiente depois de publicar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ler = (f) => fs.readFileSync(path.join(RAIZ, '.github', 'workflows', f), 'utf8');

test('workflows de teste podem ser chamados pelos deploys (workflow_call)', () => {
  for (const f of ['worker-test.yml', 'e2e-modulos.yml', 'atlas-e2e.yml']) {
    assert.match(ler(f), /^\s{2}workflow_call:/m, `${f} sem workflow_call`);
  }
});

test('deploy do front só publica depois de todos os testes, com dependências antes dos unitários', () => {
  const y = ler('deploy-frontend-cloudflare.yml');
  for (const w of ['worker-test.yml', 'e2e-modulos.yml', 'atlas-e2e.yml']) assert.match(y, new RegExp(`uses: \\./\\.github/workflows/${w.replace('.', '\\.')}`), `não chama ${w}`);
  assert.match(y, /publicar:\n\s+needs: \[testes, validacao-worker-e-unitarios, validacao-modulos, validacao-atlas\]/);
  assert.ok(y.indexOf('npm ci || npm install') < y.indexOf('node --test frontend/scripts/*.test.mjs'), 'instalar as dependências antes dos unitários (RDKit)');
  assert.match(y, /node scripts\/e2e\/run\.js csp smoke/);
  assert.match(y, /node tools\/ci\/smoke\.mjs --retry/, 'confere o ambiente depois de publicar');
});

test('deploy da Worker só publica depois dos testes e confere a produção', () => {
  const y = ler('deploy-worker.yml');
  assert.match(y, /validacao:\n\s+uses: \.\/\.github\/workflows\/worker-test\.yml/);
  assert.match(y, /deploy:\n\s+needs: validacao/);
  assert.match(y, /SMOKE_API_URL: https:\/\/api\.laift\.com\.br[\s\S]*node tools\/ci\/smoke\.mjs --retry/);
});
