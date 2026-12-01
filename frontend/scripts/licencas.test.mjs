/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Página pública /licencas: gerada do registro único (licencas-dados.js), sem afirmar licença não conferida.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const L = require(path.join(RAIZ, 'licencas-dados.js'));
const itens = L.SECOES.flatMap((s) => s.itens);

test('licencas.html está atualizada com o registro (rode node scripts/gerar-licencas.mjs)', async () => {
  const { pagina } = await import(path.join(RAIZ, 'scripts', 'gerar-licencas.mjs'));
  const html = fs.readFileSync(path.join(RAIZ, 'licencas.html'), 'utf8');
  assert.equal(pagina(html), html);
});

test('cada item tem nome, site, onde é usado e, ou licença conferida com link, ou o link dos termos da fonte', () => {
  assert.ok(itens.length >= 25);
  for (const i of itens) {
    assert.ok(i.nome && /^https:\/\//.test(i.site) && i.uso, i.nome);
    if (i.licenca) assert.ok(/^https:\/\//.test(i.licencaUrl) && i.conferidaEm, `${i.nome}: licença sem link ou sem dizer onde foi conferida`);
    else assert.ok(/^https:\/\//.test(i.termosUrl), `${i.nome}: sem licença conferida, precisa do link dos termos`);
  }
});

test('Human Protein Atlas: CC BY 4.0 (conferido na página de licença), igual ao das fotos', () => {
  const hpa = itens.find((i) => /Human Protein Atlas/.test(i.nome));
  assert.equal(hpa.licenca, 'CC BY 4.0');
  const fotos = JSON.parse(fs.readFileSync(path.join(RAIZ, 'modulos/anatomia-3d/data/atlas/celulas/sangue-fotos.json'), 'utf8'));
  assert.ok(fotos.fotos.every((f) => f.licenca === hpa.licenca));
});

test('a página é pública: no build, no sitemap e com CSP sem script inline', () => {
  assert.match(fs.readFileSync(path.join(RAIZ, 'scripts', 'build.js'), 'utf8'), /'licencas\.html'/);
  assert.match(fs.readFileSync(path.join(RAIZ, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/laift\.com\.br\/licencas<\/loc>/);
  const html = fs.readFileSync(path.join(RAIZ, 'licencas.html'), 'utf8');
  assert.match(html, /script-src 'self';/);
  assert.ok(!/<script>(?!\s*<\/script>)/.test(html), 'sem script inline');
});
