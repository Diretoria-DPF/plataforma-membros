/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * paginas-erro.e2e.js — telas de erro da LAIFT: 404.html (endereço inexistente) e erro.html (servidor fora ou sem
 * rede, servida pelo service worker). Marca, saídas (Início, blog, Instagram, voltar), "Tentar novamente" recarrega,
 * acessibilidade (axe), sem rolagem horizontal, no celular e no desktop. Com CAPTURAS=<pasta> e E2E_TEMA, grava as telas.
 * Depois, com o service worker de verdade (localhost) e o servidor imitando o 307 do Cloudflare (/erro.html -> /erro):
 * 503 numa navegação vira a tela de falha sem ir para o cache; sem rede, página fora do cache mostra a tela de falha
 * ("Sem conexão") e o Início abre a casca do app.
 */
const path = require('path');
const { startApp, check, startStaticServer, loadPlaywright } = require('./harness');
const { axeGate } = require('./axe-gate');

const FALHA = 'Não foi possível carregar a plataforma';

async function comServiceWorker() {
  const { chromium } = loadPlaywright();
  const server = await startStaticServer({ cf307: true, status: { '/__e2e/503': 503 }, host: 'localhost' });
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  let context;
  try {
    context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const pg = await context.newPage();
    pg.setDefaultTimeout(15000);
    await pg.goto(base, { waitUntil: 'domcontentloaded' });
    // O pwa.js não registra sob automação (navigator.webdriver): registra aqui o mesmo sw.js, no mesmo escopo.
    const pronto = await pg.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10000))]);
      for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100));
      for (let i = 0; i < 100; i++) {
        const nomes = (await caches.keys()).filter((n) => n.startsWith('laift-shell-'));
        if (nomes.length) {
          const chaves = (await (await caches.open(nomes[0])).keys()).map((r) => new URL(r.url).pathname);
          if (chaves.includes('/erro') && chaves.includes('/erro.css')) return !!navigator.serviceWorker.controller;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    });
    check(pronto, 'SW: registrado, no controle e com a tela de falha (/erro) no cache');

    await pg.goto(base + '__e2e/503', { waitUntil: 'domcontentloaded' });
    check((await pg.textContent('h1').catch(() => '')) === FALHA, 'SW: 503 numa navegação mostra a tela de falha (e não erro de rede)');
    const contaminou = await pg.evaluate(async () => {
      const em503 = await caches.match('/__e2e/503');
      const casa = await caches.match('/');
      return { em503: !!em503, casaComFalha: !!casa && (await casa.text()).includes('err-pagina') };
    });
    check(!contaminou.em503 && !contaminou.casaComFalha, `SW: o 503 não grava a tela de falha no cache (${JSON.stringify(contaminou)})`);

    await context.setOffline(true);
    await pg.goto(base + 'liga', { waitUntil: 'domcontentloaded' }).catch(() => {});
    check((await pg.textContent('h1').catch(() => '')) === FALHA, 'SW: sem rede, página fora do cache mostra a tela de falha');
    check((await pg.textContent('[data-erro-selo]').catch(() => '')) === 'Sem conexão', 'SW: sem rede, o selo diz "Sem conexão"');
    check(await pg.locator('[data-erro-online]').evaluateAll((as) => as.every((a) => a.hidden)), 'SW: sem rede, blog e Instagram ficam ocultos');
    await pg.click('[data-erro-tentar]');
    const avisou = await pg.waitForFunction(() => /Ainda sem conexão/.test(document.querySelector('[data-erro-texto]').textContent), null, { timeout: 5000 }).then(() => true, () => false);
    check(avisou, 'SW: "Tentar novamente" sem rede avisa em vez de recarregar');
    await pg.goto(base + '?utm_source=e2e', { waitUntil: 'domcontentloaded' }).catch(() => {});
    check((await pg.locator('.err-cartao').count()) === 0 && /data-app-version/.test(await pg.content()), 'SW: sem rede, o Início (mesmo com ?query) abre a casca do app');
  } finally {
    if (context) await context.setOffline(false).catch(() => {});
    await browser.close();
    server.close();
  }
}

/** O mesmo com o service worker do blog (escopo /blog): 503 e falta de rede mostram a tela de falha da LAIFT. */
async function comServiceWorkerDoBlog() {
  const { chromium } = loadPlaywright();
  const server = await startStaticServer({ cf307: true, status: { '/blog/__e2e/503': 503 }, host: 'localhost' });
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch();
  let context;
  try {
    context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const pg = await context.newPage();
    pg.setDefaultTimeout(15000);
    await pg.goto(base + 'blog', { waitUntil: 'domcontentloaded' });
    const pronto = await pg.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      await navigator.serviceWorker.register('/blog-sw.js', { scope: '/blog' });
      await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10000))]);
      for (let i = 0; i < 100 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100));
      for (let i = 0; i < 100; i++) {
        const nomes = (await caches.keys()).filter((n) => n.startsWith('laift-blog-'));
        if (nomes.length) {
          const chaves = (await (await caches.open(nomes[0])).keys()).map((r) => new URL(r.url, location.origin).pathname);
          if (chaves.includes('/erro') && chaves.includes('/erro.css')) return !!navigator.serviceWorker.controller;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    });
    check(pronto, 'SW do blog: registrado, no controle e com a tela de falha (/erro) no cache');
    await pg.goto(base + 'blog/__e2e/503', { waitUntil: 'domcontentloaded' });
    check((await pg.textContent('h1').catch(() => '')) === FALHA, 'SW do blog: 503 numa navegação mostra a tela de falha');
    // Um post lido com rede (o SW guarda a cópia); o servidor local não serve /blog como o Cloudflare (pasta blog/).
    await pg.goto(base + 'blog/bem-vindo-a-laift', { waitUntil: 'load' });
    await pg.waitForTimeout(500);
    await context.setOffline(true);
    await pg.goto(base + 'blog/post-que-nunca-abriu', { waitUntil: 'domcontentloaded' }).catch(() => {});
    check((await pg.textContent('h1').catch(() => '')) === FALHA, 'SW do blog: sem rede, post fora do cache mostra a tela de falha');
    check((await pg.textContent('[data-erro-selo]').catch(() => '')) === 'Sem conexão', 'SW do blog: sem rede, o selo diz "Sem conexão"');
    await pg.goto(base + 'blog/bem-vindo-a-laift', { waitUntil: 'domcontentloaded' }).catch(() => {});
    check((await pg.locator('.err-cartao').count()) === 0 && (await pg.locator('h1').count()) > 0, 'SW do blog: sem rede, o post já lido abre da cópia');
  } finally {
    if (context) await context.setOffline(false).catch(() => {});
    await browser.close();
    server.close();
  }
}

module.exports = async function paginasErro() {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    const app = await startApp({ role: 'member', viewport, theme: process.env.E2E_TEMA || undefined });
    const tag = viewport.width + 'px';
    const tema = process.env.E2E_TEMA || 'light';
    try {
      for (const [arquivo, titulo] of [['404.html', 'Página não encontrada'], ['erro.html', 'Não foi possível carregar a plataforma']]) {
        const pg = await app.context.newPage();
        if (tema === 'dark') await pg.emulateMedia({ colorScheme: 'dark' });
        const erros = [];
        pg.on('pageerror', (e) => erros.push(String(e)));
        await pg.goto(app.baseUrl + arquivo);
        await pg.waitForSelector('.err-cartao');
        check((await pg.textContent('h1')) === titulo, `${tag} ${arquivo}: título "${titulo}"`);
        const logo = await pg.waitForFunction(() => { const i = document.querySelector('.err-marca'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 8000 }).then(() => true, () => false);
        check(logo, `${tag} ${arquivo}: a logo da LAIFT carrega`);
        const hrefs = await pg.$$eval('.err-acoes a', (as) => as.map((a) => a.getAttribute('href')));
        for (const h of ['/', '/blog', 'https://www.instagram.com/laift.liga']) check(hrefs.includes(h), `${tag} ${arquivo}: link ${h}`);
        const alvos = await pg.$$eval('.err-botao', (bs) => bs.every((b) => b.getBoundingClientRect().height >= 44));
        check(alvos, `${tag} ${arquivo}: botões com 44 px ou mais`);
        check(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${tag} ${arquivo}: sem rolagem horizontal`);
        await axeGate(pg, `${tag} ${arquivo}`);
        if (arquivo === 'erro.html') {
          const nav = pg.waitForEvent('load', { timeout: 8000 }).then(() => true, () => false);
          await pg.click('[data-erro-tentar]');
          check(await nav, `${tag} erro.html: "Tentar novamente" recarrega a página`);
          await pg.waitForSelector('.err-cartao');
        }
        if (process.env.CAPTURAS) await pg.waitForTimeout(10500); // a entrada do emblema termina (taça cheia de veneno)
        if (process.env.CAPTURAS) await pg.screenshot({ path: path.join(process.env.CAPTURAS, `erro-${arquivo.replace('.html', '')}-${viewport.width}-${tema}.png`) });
        check(erros.length === 0, `${tag} ${arquivo}: sem erro de script (${erros.join('; ')})`);
        await pg.close();
      }
    } finally {
      await app.close();
    }
  }
  await comServiceWorker();
  await comServiceWorkerDoBlog();
};
