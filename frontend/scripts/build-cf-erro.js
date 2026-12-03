/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * build-cf-erro.js — gera as páginas de erro personalizadas do Cloudflare (dist/cf-erro-500.html e
 * dist/cf-erro-1000.html) a partir da tela de falha (erro.html + erro.css).
 *
 * O Cloudflare baixa a página uma vez e a serve quando o próprio site não responde: por isso ela é AUTOSSUFICIENTE
 * (CSS embutido, selo da LAIFT em data: URI, sem script nem arquivo externo). Cada página leva o marcador exigido pelo
 * Cloudflare (::CLOUDFLARE_ERROR_500S_BOX:: ou ::CLOUDFLARE_ERROR_1000S_BOX::), trocado pelos detalhes técnicos.
 * Configuração no Cloudflare: .github/workflows/cloudflare-paginas-erro.yml e docs/DEPLOYMENT.md.
 */
const fs = require('fs');
const path = require('path');

const MARCADORES = { 500: '::CLOUDFLARE_ERROR_500S_BOX::', 1000: '::CLOUDFLARE_ERROR_1000S_BOX::' };

function gerar(raiz, tipo) {
  let html = fs.readFileSync(path.join(raiz, 'erro.html'), 'utf8');
  const css = fs.readFileSync(path.join(raiz, 'erro.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n{2,}/g, '\n');
  const selo = 'data:image/webp;base64,' + fs.readFileSync(path.join(raiz, 'modulos/cracha/laift-marca-200.webp')).toString('base64');
  // Folhas de estilo externas viram um <style> só com a tela de erro (o site pode estar fora quando a página aparece).
  html = html.replace(/\s*<link rel="stylesheet"[^>]*>/g, '').replace('</head>', `  <style>${css}</style>\n</head>`);
  html = html.replace('src="/modulos/cracha/laift-marca-200.webp"', `src="${selo}"`);
  // Sem JavaScript: "Tentar novamente" é um link para o próprio endereço; marca d'água (depende de styles.css) sai.
  html = html.replace(/<button class="err-botao err-botao--principal" type="button" data-erro-tentar>([\s\S]*?)<\/button>/, '<a class="err-botao err-botao--principal" href="">$1</a>');
  html = html.replace(/\s*<script[^>]*><\/script>/g, '').replace(/\s*<!-- Marca d[\s\S]*?<\/svg>/, '');
  html = html.replace('<title>Não foi possível carregar · LAIFT</title>', '<title>Fora do ar por um instante · LAIFT</title>');
  html = html.replace('<p class="err-rodape">', `<details class="err-detalhes"><summary>Detalhes técnicos</summary>${MARCADORES[tipo]}</details>\n    <p class="err-rodape">`);
  return html;
}

function build({ raiz, outDir }) {
  const geradas = [];
  for (const tipo of [500, 1000]) {
    const nome = `cf-erro-${tipo}.html`;
    fs.writeFileSync(path.join(outDir, nome), gerar(raiz, tipo));
    geradas.push(nome);
  }
  return geradas;
}

module.exports = { build, gerar, MARCADORES };
