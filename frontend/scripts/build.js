/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * build.js
 * Gera frontend/dist/ para publicação: index.html e styles.css são
 * copiados sem alteração (não há segredo nem lógica neles para proteger);
 * app.js é apenas minificado (terser) antes de publicar.
 *
 * app.js continua sendo a fonte de verdade legível no repositório — é o
 * que se lê, revisa e testa. dist/app.js é gerado, nunca editado à mão, e
 * não é commitado (ver .gitignore) — o workflow do GitHub Actions roda
 * este build antes de cada publicação (ver ../../.github/workflows/deploy-frontend.yml).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

// Trava do conteúdo curado (PR 3.2, O2): nenhuma ficha de curated/ vai para
// produção sem a revisão do conselho assinada (docs/atlas-conteudo/ata-revisao-3-2.md).
{
  const check = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'atlas', 'check-curated-signed.mjs')], { encoding: 'utf8' });
  if (check.status !== 0) {
    process.stderr.write(check.stderr || check.stdout || '');
    throw new Error('Build bloqueado: há fichas curadas sem assinatura do conselho (scripts/atlas/check-curated-signed.mjs).');
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// Só minificação (terser): sem ofuscação, de propósito — atrito sem ganho de segurança real e custo
// de tamanho/parse no celular.
const min = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'minify.js'), path.join(ROOT, 'app.js'), path.join(DIST, 'app.js')], { encoding: 'utf8' });
if (min.status !== 0) throw new Error('Build bloqueado: a minificação de app.js falhou. ' + (min.stderr || ''));

// Páginas estáticas (HTML/CSS puro, sem lógica a proteger) — copiadas sem
// alteração. Adicione aqui qualquer nova página estática do site.
// robots.txt, sitemap.xml e llms.txt precisam estar na RAIZ do domínio para
// buscadores e crawlers de IA os encontrarem (por isso exigem domínio próprio).
['index.html', 'demo.html', 'demo.js', 'demo.css', 'client-errors.js', 'lazy-bundles.js', 'styles.css', 'termos.html', 'privacidade.html', 'licencas.html', '404.html', 'erro.html', 'erro.css', 'erro.js', 'robots.txt', 'sitemap.xml', 'llms.txt', 'domain-notice.js', 'ux.css', 'ux-glass.css', 'home-editorial.css', 'engagement.css', 'engagement.js', 'daily-quiz.js', 'dashboardAdapter.js', 'shared-states.js', 'manifest.webmanifest', 'sw.js', 'pwa.js', 'panel-history.js', 'app-update.js', 'home.js', 'mfa.js', 'credential.js', 'assistant.js', 'assistant-moderation.js', 'assistant-drag.js', 'assistant-mood-glue.js', 'assistant-feedback.js', 'assistant-feedback.css', 'assistant-research.js', 'assistant-hints.js', 'admin-moderation.js', 'admin-usage.js', 'admin-extrator.js', 'admin-extrator.css', 'keyboard-shortcuts.js', 'modal-a11y.js', 'onboarding.js', 'assistant-typing.js', 'assistant-sources.js', 'assistant-suggestions.js', 'assistant-turnstile.js', 'assistant-hints.css', 'ux-v2.js', 'splash.js', 'splash.css', 'liga.html', 'liga.css', 'liga.js', 'liga-ciclo.json', 'blog.html', 'blog.css', 'blog-campanha.css', 'processo-seletivo.html', 'edital.html', 'como-entrar.html', 'publico.css', 'processo.css', 'liga-mapa.js', 'blog-novidade.js', 'blog-novidade.css', 'voltar-app.js', 'voltar-app.css', 'blog-sw.js', 'entrada.js', 'resend-confirmation.js', 'app-menu.js', 'app-menu.css', 'library-cite.js', 'library-detail.js', 'library.js', 'library.css', 'selection.js', 'selection.css', 'selection-admin.js', 'selection-admin.css', 'privacy.js', 'privacy-admin.js', 'privacy.css', 'agents-tutor.js', 'agents-tutor.css', 'tutor-persona.js', 'tutor-persona.css', 'memory-core.js', 'memory.js', 'memory.css', 'memory-journey.js','admin-library-extras.js', 'admin-library-publicar.js', 'admin-library-lote.js', 'admin-library.js', 'biblioteca.css'].forEach((name) => {
  fs.copyFileSync(path.join(ROOT, name), path.join(DIST, name));
});

// Cargos funcionais (ADR 0010, ROL-03): menu Gestão, data-cap e o painel Cargos.
['session-view.js', 'orgchart-edit.js', 'roles-ui.js', 'admin-roles.js', 'roles.css', 'highlights.js', 'highlights-manage.js', 'highlights.css', 'whats-new.js', 'creditos.js', 'creditos.css', 'sobre.js', 'humans.txt', 'mentoring.js', 'mentoring.css', 'home-v3.js', 'home-v3.css', 'desempenho.js', 'desempenho.css', 'para-hoje.js', 'assistant-next.js', 'profile-v2.js', 'profile-v2.css', 'messages-v2.js', 'messages-v2.css', 'team-v2.js', 'team-v2.css', 'bancada.js', 'entrada-atividades.js', 'entrada-v2.js', 'entrada-v2.css', 'events-v2.js', 'events-v2.css', 'proposals-v2.js', 'proposals-v2.css', 'tasks-v2.js', 'tasks-v2.css', 'library-v2.js', 'library-v2.css', 'learn-v2.js', 'learn-v2.css', 'learn-metricas.js', 'admin-v2.js', 'admin-v2.css', 'mentoring-v2.js', 'mentoring-v2.css', 'selection-v2.js', 'selection-v2.css'].forEach((name) => {
  fs.copyFileSync(path.join(ROOT, name), path.join(DIST, name));
});

// Conferência pública do certificado (cursos, Onda 1): /certificado/ e /certificado/<código>. O 404.html da pasta é a
// mesma página: o Cloudflare serve o 404.html mais próximo para /certificado/LAIFT-..., e o script lê o código do endereço.
{
  const dir = path.join(DIST, 'certificado');
  fs.mkdirSync(dir, { recursive: true });
  ['index.html', 'certificado.js', 'certificado.css'].forEach((name) => fs.copyFileSync(path.join(ROOT, 'certificado', name), path.join(dir, name)));
  fs.copyFileSync(path.join(ROOT, 'certificado', 'index.html'), path.join(dir, '404.html'));
}

// Cabeçalhos HTTP (Cloudflare Workers static assets): o runtime lê este arquivo
// da raiz do diretório publicado. O GitHub Pages simplesmente o ignora.
fs.copyFileSync(path.join(ROOT, '_headers'), path.join(DIST, '_headers'));

// /favicon.ico para quem pede o ícone sem ler o <head>: ICO com uma imagem PNG de 32x32 (icons/favicon-32.png).
{
  const png = fs.readFileSync(path.join(ROOT, 'icons', 'favicon-32.png'));
  const cabecalho = Buffer.alloc(22);
  cabecalho.writeUInt16LE(1, 2); cabecalho.writeUInt16LE(1, 4);
  cabecalho.writeUInt8(32, 6); cabecalho.writeUInt8(32, 7);
  cabecalho.writeUInt16LE(1, 10); cabecalho.writeUInt16LE(32, 12);
  cabecalho.writeUInt32LE(png.length, 14); cabecalho.writeUInt32LE(22, 18);
  fs.writeFileSync(path.join(DIST, 'favicon.ico'), Buffer.concat([cabecalho, png]));
}

// Módulos ES da mensageria E2EE (frontend/msg-crypto.js e messaging.js):
// copiados sem ofuscação, de propósito — ao contrário de app.js, este é
// código de criptografia genuinamente sensível, e mantê-lo legível em
// produção (view-source) é uma escolha deliberada de auditabilidade, não
// um descuido. A segurança do sistema vem da matemática (X25519/AES-GCM/
// PBKDF2+HKDF), nunca de esconder o código-fonte — e ofuscar um módulo ES
// com import dinâmico é uma superfície extra de risco de quebra silenciosa
// sem nenhum ganho de segurança real, o mesmo raciocínio já documentado
// acima.
['msg-crypto.js', 'messaging.js'].forEach((name) => {
  fs.copyFileSync(path.join(ROOT, name), path.join(DIST, name));
});

// Área "Aprender" (unificação com o o-bala-vip — docs/PLANO_UNIFICACAO_LAIFT.md):
// learning.js não guarda segredo nenhum e é copiado sem ofuscação, como os
// módulos acima. modulos/ (as
// páginas autônomas de cada módulo, com dados, CSS e o modelo 3D) e vendor/
// (bibliotecas de terceiros versionadas no repositório) vão inteiros —
// cópia recursiva para nenhum arquivo novo ficar de fora da publicação,
// o mesmo tipo de esquecimento que já derrubou um deploy antes.
fs.copyFileSync(path.join(ROOT, 'learning.js'), path.join(DIST, 'learning.js'));
// Decoração das páginas estáticas (404/termos/privacidade): script externo
// em vez de inline, para a CSP delas não precisar de 'unsafe-inline'.
fs.copyFileSync(path.join(ROOT, 'static-page.js'), path.join(DIST, 'static-page.js'));
// Fase 3 — painel admin de IA: sem segredo (só chama a Worker com o token da
// sessão, como o resto), copiado sem ofuscação, como learning.js.
fs.copyFileSync(path.join(ROOT, 'admin-ai.js'), path.join(DIST, 'admin-ai.js'));
// Ferramentas de revisão da arte da Guia (preview, Guia Lab) e o README ficam só no repositório (ADR 0003).
const LIA_REVIEW_ONLY = /[\\/]shared[\\/]lia[\\/](?:preview[^\\/]*|lab[^\\/]*|build-lab[^\\/]*|build-lia-art[^\\/]*|README\.md)$/;
// Atlas: dev/ (harnesses com innerHTML) e a base antiga bio-database.js não são publicados
// (build-atlas-excludes.js); ATLAS_KEEP_DEV=1 mantém dev/ só para o e2e `atlas-assets`.
const { isAtlasUnpublished } = require('./build-atlas-excludes.js');
const KEEP_ATLAS_DEV = process.env.ATLAS_KEEP_DEV === '1';
['modulos', 'vendor', 'icons'].forEach((dir) => {
  fs.cpSync(path.join(ROOT, dir), path.join(DIST, dir), {
    recursive: true,
    filter: (src) => !LIA_REVIEW_ONLY.test(src) && !isAtlasUnpublished(src, { keepDev: KEEP_ATLAS_DEV }),
  });
});

// Laboratório (F-005): as fontes guardam marcas [NV] e o objeto interno `conferencia` para o revisor farmacêutico
// (fila em docs/LABORATORIO_NV_FILA.md, gerada por scripts/lab-nv-fila.js). Em dist saem só as versões limpas.
{
  const alterados = require('./lab-nv-fila.js').sanitizarDist(path.join(DIST, 'modulos', 'laboratorio'));
  console.log(`[laboratorio] ${alterados} JSON publicado(s) sem marcas internas de conferência.`);
}

// Blog "Conheça a LAIFT": os módulos e o sprite de blog/ vão como estão; blog/conteudo/ (JSON dos posts)
// fica só no repositório e vira dist/blog/<slug>.html + index.json + URLs do sitemap pelo gerador.
fs.cpSync(path.join(ROOT, 'blog'), path.join(DIST, 'blog'), { recursive: true, filter: (src) => !/[\\/]blog[\\/]conteudo(?:[\\/]|$)/.test(src) });
require('./build-blog.js').build({ outDir: DIST });

// Biblioteca LAIFT (/biblioteca, CONTRATO-B2 §2.1): recente.json (CI) ou reserva.json; item inválido vira aviso,
// nunca derruba o build. A página sai sempre (o catálogo chega ao vivo pela API); sem artigos no instantâneo
// ela leva noindex e fica fora do sitemap e do llms.txt. biblioteca/conteudo/ não é copiada.
const biblioteca = require('./build-biblioteca.js').build({ outDir: DIST });
biblioteca.avisos.forEach((aviso) => console.warn(`[biblioteca] ${aviso}`));
const estadoBiblioteca = biblioteca.indexavel ? 'indexável' : 'sem artigos no instantâneo, noindex';
console.log(`[biblioteca] página ${biblioteca.gerada ? `gerada com ${biblioteca.itens} artigo(s) (${estadoBiblioteca})` : 'não gerada (erro no gerador)'}.`);

// Modelos 3D também em .glb.gz (PR 3.1, meta de boot < 10 s em Fast 3G):
// o GitHub Pages não comprime .glb, e o gzip tira ~43% do esqueleto. O atlas
// baixa o .gz e descomprime no navegador (DecompressionStream); sem suporte,
// cai no .glb — por isso os dois ficam publicados.
const zlib = require('zlib');
(function gzipModels(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) gzipModels(full);
    else if (entry.name.endsWith('.glb')) fs.writeFileSync(`${full}.gz`, zlib.gzipSync(fs.readFileSync(full), { level: 9 }));
  }
})(path.join(DIST, 'modulos', 'anatomia-3d')); // models/ e data/atlas/fixtures/models/

// Atlas (F-022, Fast 3G): os 14 CSS da página viram um só arquivo no dist. No
// servidor HTTP/1.1 do e2e (6 conexões) e em 3G cada pedido custa uma ida e
// volta; 14 pedidos de CSS somavam >1 s. Mesma ordem, sem url()/@import
// nesses arquivos. O index.html da fonte segue com os links originais (dev);
// os CSS soltos continuam no dist para as demais páginas do módulo.
(function bundleAtlasCss() {
  const A3D = path.join(DIST, 'modulos', 'anatomia-3d');
  const htmlPath = path.join(A3D, 'index.html');
  if (!fs.existsSync(htmlPath)) return;
  let html = fs.readFileSync(htmlPath, 'utf8');
  const linkRe = /^[ \t]*<link rel="stylesheet" href="((?:\.\.\/shared\/|css\/)[^"]+\.css)">\r?\n/gm;
  const hrefs = [...html.matchAll(linkRe)].map((m) => m[1]);
  if (!hrefs.length) return;
  const parts = hrefs.map((h) => {
    const css = fs.readFileSync(path.join(A3D, h), 'utf8');
    if (/url\(|@import/.test(css)) throw new Error(`bundleAtlasCss: ${h} usa url()/@import; ajuste o bundle.`);
    return `/* ${h} */\n${css}`;
  });
  fs.writeFileSync(path.join(A3D, 'css', 'atlas.bundle.css'), parts.join('\n'));
  let first = true;
  html = html.replace(linkRe, () => { if (!first) return ''; first = false; return '  <link rel="stylesheet" href="css/atlas.bundle.css">\n'; });
  html = html.replace(/^[ \t]*<link rel="preload" href="(?:\.\.\/shared\/|css\/)[^"]+\.css" as="style">\r?\n/gm, '');
  html = html.replace('  <!-- Scripts clássicos e CSS do caminho crítico', '  <link rel="preload" href="css/atlas.bundle.css" as="style">\n  <!-- Scripts clássicos e CSS do caminho crítico');
  fs.writeFileSync(htmlPath, html);
})();

// Atlas offline (Onda 3.5, A.1): hash do conteúdo de modulos/anatomia-3d (sem
// o próprio sw.js e sem os .gz, que derivam dos .glb) → nome do cache do SW;
// precache.json lista o que o SW baixa ao instalar (código, estilos e o
// esqueleto; os demais modelos e as fichas entram no cache ao serem usados).
{
  const crypto = require('crypto');
  const A3D = path.join(DIST, 'modulos', 'anatomia-3d');
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else files.push(path.relative(A3D, full).split(path.sep).join('/'));
    }
  })(A3D);
  files.sort();
  const hash = crypto.createHash('sha256');
  for (const f of files) {
    if (f === 'sw.js' || f === 'precache.json' || f.endsWith('.gz')) continue;
    hash.update(f).update('\0').update(fs.readFileSync(path.join(A3D, f))).update('\0');
  }
  const build = hash.digest('hex').slice(0, 16);
  const swPath = path.join(A3D, 'sw.js');
  fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replace(/__ATLAS_BUILD__/g, build));
  const precache = files.filter((f) => /\.(js|css|html|wasm)$/.test(f)
    && f !== 'sw.js' && !/^(revisao\/|js\/revisao\/|vendor\/draco\/|data\/atlas\/fixtures\/|dev\/|scripts\/)/.test(f));
  precache.push('data/atlas/generated/structures.boot.json', 'data/atlas/generated/review-status.json',
    'data/atlas/legacy/index.legacy.json', 'data/atlas/molecular/nervoso.json', 'data/atlas/nervos/arvore.json', 'data/atlas/escalas/sinapse.json', 'models/manifest.json', 'models/zanatomy/esqueletico.lod1.glb.gz');
  // ../shared/ (identidade, safe-dom, tokens) é carregado pela página do atlas
  const SHARED = path.join(DIST, 'modulos', 'shared');
  for (const f of fs.readdirSync(SHARED)) if (/\.(js|css)$/.test(f)) precache.push(`../shared/${f}`);
  fs.writeFileSync(path.join(A3D, 'precache.json'), JSON.stringify({ build, urls: [...new Set(precache)].filter((f) => f.startsWith('../') || files.includes(f)) }));
  console.log(`Atlas offline: build ${build}, ${precache.length} arquivos no precache.`);
}

// CSP por ambiente (F-048): no deploy, tira da connect-src os hosts que o destino não chama (csp-ambiente.js).
// Fica fora de modulos/ (o precache do Atlas acima já foi calculado) e não age sem LAIFT_DEPLOY_ENV.
{
  const paginas = require('./csp-ambiente.js').enxugarDist(DIST, process.env.LAIFT_DEPLOY_ENV);
  if (paginas) console.log(`[csp] ${paginas} página(s) com a connect-src enxuta para ${process.env.LAIFT_DEPLOY_ENV}.`);
}

// Páginas de erro personalizadas do Cloudflare (autossuficientes; ver scripts/build-cf-erro.js).
console.log(`[cf-erro] ${require('./build-cf-erro.js').build({ raiz: ROOT, outDir: DIST }).join(', ')} gerada(s).`);

console.log('Build gerado em frontend/dist/ (app.js minificado; demais páginas, módulos e vendor copiados).');
