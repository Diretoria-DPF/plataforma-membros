#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Escreve o conteúdo da página pública /licencas (licencas.html) a partir do registro único licencas-dados.js, entre
 * os marcadores <!-- licencas:inicio --> e <!-- licencas:fim -->. HTML estático: a página não depende de script.
 *
 *   node scripts/gerar-licencas.mjs           grava
 *   node scripts/gerar-licencas.mjs --check   só confere (usado no teste)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const ARQ = path.join(RAIZ, 'licencas.html');
const INI = '<!-- licencas:inicio -->';
const FIM = '<!-- licencas:fim -->';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (href, texto) => `<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(texto)}</a>`;

export function conteudo() {
  delete require.cache[require.resolve(path.join(RAIZ, 'licencas-dados.js'))];
  const L = require(path.join(RAIZ, 'licencas-dados.js'));
  const p = [];
  p.push('    <nav class="lic-indice" aria-label="Seções desta página"><ul>');
  for (const s of L.SECOES) p.push(`      <li><a href="#${s.id}">${esc(s.titulo)}</a></li>`);
  p.push('    </ul></nav>');
  for (const s of L.SECOES) {
    p.push(`    <h2 id="${s.id}">${esc(s.titulo)}</h2>`);
    p.push(`    <p>${esc(s.intro)}</p>`);
    p.push('    <ul class="lic-lista">');
    for (const i of s.itens) {
      p.push('      <li class="lic-item">');
      p.push(`        <h3>${link(i.site, i.nome)}${i.versao ? ` <span class="lic-versao">${esc(i.versao)}</span>` : ''}</h3>`);
      p.push('        <dl>');
      if (i.licenca) p.push(`          <dt>Licença</dt><dd>${link(i.licencaUrl, i.licenca)}</dd>`);
      else p.push(`          <dt>Termos</dt><dd>${link(i.termosUrl, 'Termos de uso da fonte')}</dd>`);
      p.push(`          <dt>Onde usamos</dt><dd>${esc(i.uso)}</dd>`);
      if (i.credito) p.push(`          <dt>Crédito</dt><dd>${esc(i.credito)}</dd>`);
      p.push('        </dl>');
      p.push('      </li>');
    }
    p.push('    </ul>');
  }
  p.push('    <h2 id="obras">Obras de referência</h2>');
  p.push(`    <p>${esc(L.NOTA_OBRAS)}</p>`);
  p.push(`    <p class="version">Lista atualizada em ${L.ATUALIZADO_EM.split('-').reverse().join('/')}. Encontrou um crédito faltando ou errado? Avise a administração da liga.</p>`);
  return p.join('\n');
}

export function pagina(html) {
  const a = html.indexOf(INI);
  const b = html.indexOf(FIM);
  if (a < 0 || b < a) throw new Error('marcadores ausentes em licencas.html');
  return html.slice(0, a + INI.length) + '\n' + conteudo() + '\n    ' + html.slice(b);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const atual = fs.readFileSync(ARQ, 'utf8');
  const novo = pagina(atual);
  if (process.argv.includes('--check')) {
    console.log(novo === atual ? 'licencas.html atualizada' : 'licencas.html DESATUALIZADA: rode node scripts/gerar-licencas.mjs');
    if (novo !== atual) process.exitCode = 1;
  } else {
    fs.writeFileSync(ARQ, novo);
    console.log(novo === atual ? 'sem mudança' : 'licencas.html gravada');
  }
}
