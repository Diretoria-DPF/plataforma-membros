/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Páginas de erro personalizadas do Cloudflare (scripts/build-cf-erro.js): autossuficientes, com o marcador exigido e
// a identidade da tela de falha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CF = createRequire(import.meta.url)(path.join(DIR, 'scripts/build-cf-erro.js'));

for (const tipo of [500, 1000]) {
  test(`cf-erro-${tipo}: autossuficiente, com o marcador do Cloudflare e a identidade da LAIFT`, () => {
    const html = CF.gerar(DIR, tipo);
    assert.ok(html.includes(`::CLOUDFLARE_ERROR_${tipo}S_BOX::`), 'marcador do Cloudflare');
    assert.equal((html.match(/::CLOUDFLARE_ERROR_/g) || []).length, 1);
    assert.doesNotMatch(html, /<script\b/, 'sem script');
    assert.doesNotMatch(html, /<link rel="stylesheet"/, 'sem CSS externo');
    assert.doesNotMatch(html, /src="\/(?!\/)/, 'sem imagem do próprio site (pode estar fora)');
    assert.match(html, /<style>[\s\S]*\.err-pagina[\s\S]*<\/style>/);
    assert.match(html, /class="err-marca" src="data:image\/webp;base64,/);
    assert.match(html, /class="emb"/, 'emblema');
    assert.match(html, /<a class="err-botao err-botao--principal" href="">/, 'Tentar novamente sem JavaScript');
    assert.match(html, /http-equiv="Content-Security-Policy"/);
    assert.ok(Buffer.byteLength(html) < 1400 * 1024, 'abaixo do limite do Cloudflare');
  });
}

test('build.js gera as páginas do Cloudflare; o workflow as liga e o _headers as tira dos buscadores', () => {
  assert.match(fs.readFileSync(path.join(DIR, 'scripts/build.js'), 'utf8'), /build-cf-erro\.js/);
  const wf = fs.readFileSync(path.join(DIR, '..', '.github/workflows/cloudflare-paginas-erro.yml'), 'utf8');
  assert.match(wf, /custom_pages\/\$id/);
  assert.match(wf, /500_errors:500/);
  assert.match(wf, /1000_errors:1000/);
  assert.doesNotMatch(wf, /workflow_run:/, 'só sob demanda: no plano Free a API recusa (1219) e falharia a cada publicação');
  const headers = fs.readFileSync(path.join(DIR, '_headers'), 'utf8');
  assert.match(headers, /\/cf-erro-\*\n  X-Robots-Tag: noindex/);
});
