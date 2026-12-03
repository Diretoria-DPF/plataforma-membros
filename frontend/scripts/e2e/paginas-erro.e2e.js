/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * paginas-erro.e2e.js — telas de erro da LAIFT: 404.html (endereço inexistente) e erro.html (servidor fora ou sem
 * rede, servida pelo service worker). Marca, saídas (Início, blog, Instagram, voltar), "Tentar novamente" recarrega,
 * acessibilidade (axe), sem rolagem horizontal, no celular e no desktop. Com CAPTURAS=<pasta> e E2E_TEMA, grava as telas.
 */
const path = require('path');
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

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
        if (process.env.CAPTURAS) await pg.screenshot({ path: path.join(process.env.CAPTURAS, `erro-${arquivo.replace('.html', '')}-${viewport.width}-${tema}.png`) });
        check(erros.length === 0, `${tag} ${arquivo}: sem erro de script (${erros.join('; ')})`);
        await pg.close();
      }
    } finally {
      await app.close();
    }
  }
};
