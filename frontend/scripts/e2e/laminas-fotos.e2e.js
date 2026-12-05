/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * laminas-fotos.e2e.js — quiz do módulo Lâminas com foto real de microscopia (fotos/fotos.json): a foto carrega do
 * próprio site, antes da resposta o crédito não traz o link da página (que entregaria o nome do tecido) e a imagem
 * tem boa resolução; sem chamadas a outro domínio. Com CAPTURAS=<pasta>, grava as telas em 375/1280, claro e escuro.
 */
const path = require('path');
const { startApp, check } = require('./harness');

const FLAGS = () => ({ success: true, flags: { home_v2_enabled: true } });

module.exports = async function laminasFotos() {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    for (const theme of ['light', 'dark']) {
      const app = await startApp({ role: 'member', viewport, theme, workerHandlers: { apiGetFeatureFlags: FLAGS } });
      try {
        await app.login();
        const page = app.page;
        const tag = viewport.width + 'px/' + theme;
        await page.evaluate(() => window.App.showPanel('panel-home'));
        await page.waitForSelector('#panel-home[data-v3="1"] .v3-subject', { timeout: 15000 });
        const idx = await page.$$eval('.v3-subject', (n) => n.findIndex((x) => (x.textContent || '').includes('Microscópio')));
        await page.locator('.v3-subject').nth(idx).click();
        const h = await page.waitForSelector('#learn-frames iframe[src*="modulos/microscopio/"]:not(.hidden)', { timeout: 15000 });
        const f = await h.contentFrame();
        await f.waitForSelector('.mc-link-laminas', { timeout: 15000 });
        await f.click('.mc-link-laminas');
        await f.waitForSelector('.la-quiz', { timeout: 15000 });
        const externas = app.calls.external.length;
        // As 8 lâminas têm foto; o laço só protege contra uma foto que não carregue.
        let achou = false;
        for (let i = 0; i < 6 && !achou; i++) {
          if (await f.locator('.la-quiz figure.lf-foto img').count()) { achou = true; break; }
          await f.locator('.la-quiz input[type="radio"]').first().check();
          await f.locator('.la-quiz button', { hasText: /Responder|Conferir/ }).first().click();
          await f.locator('.la-quiz button', { hasText: /Próxima/ }).first().click();
        }
        check(achou, `${tag}: o quiz mostra uma foto real`);
        if (!achou) continue;
        const info = await f.evaluate(() => {
          const img = document.querySelector('.la-quiz figure.lf-foto img');
          const cr = document.querySelector('.la-quiz .lf-credito');
          return new Promise((ok) => {
            const fim = () => ok({ w: img.naturalWidth, src: img.getAttribute('src'), credito: cr ? cr.textContent : '', links: cr ? Array.from(cr.querySelectorAll('a')).map((a) => a.href) : [] });
            if (img.complete) fim(); else img.addEventListener('load', fim, { once: true });
          });
        });
        check(info.w >= 580, `${tag}: foto em boa resolução (${info.w} px)`);
        check(/^fotos\/lamina-\d{2}\.webp$/.test(info.src), `${tag}: foto servida pelo próprio site (${info.src})`);
        check(/Foto: \S/.test(info.credito) && /Licença (CC0|CC BY)/.test(info.credito), `${tag}: crédito com autor e licença (${info.credito.slice(0, 80)})`);
        check(!info.links.some((u) => /commons\.wikimedia\.org\/wiki/.test(u)), `${tag}: antes da resposta o crédito não traz o link da página`);
        check(app.calls.external.length === externas, `${tag}: nenhuma chamada a outro domínio`);
        if (process.env.CAPTURAS) {
          await f.locator('.la-quiz figure.lf-foto').scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(process.env.CAPTURAS, `laminas-foto-${viewport.width}-${theme}.png`) });
        }
      } finally {
        await app.close();
      }
    }
  }
};
