/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * emblema.e2e.js — emblema animado da LAIFT nas esperas (modulos/shared/emblema/, pacote sob demanda "emblema"):
 *  - abertura (splash): o emblema entra no lugar do selo estático;
 *  - módulo abrindo (cartão por cima do iframe): o emblema entra no lugar do esqueleto;
 *  - Guia respondendo ("Guia está digitando…"): emblema pequeno, sem o selo;
 *  - decorativo (aria-hidden), SVG via DOM (sem innerHTML), sem erro de JavaScript; com movimento reduzido fica parado.
 * Com CAPTURAS=1 grava as capturas do portão visual em docs/emblema/capturas/ (375 e 1280 px, claro e escuro).
 */
const fs = require('fs');
const path = require('path');
const { startApp, check } = require('./harness');

const SAIDA = path.join(__dirname, '..', '..', '..', 'docs', 'emblema', 'capturas');
const CAPTURAS = process.env.CAPTURAS === '1';
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function captura(page, nome) {
  if (!CAPTURAS) return;
  fs.mkdirSync(SAIDA, { recursive: true });
  await page.screenshot({ path: path.join(SAIDA, nome) });
}

async function cenario(viewport, theme, reduzido) {
  const rotulo = `${viewport.width}px/${theme}${reduzido ? '/reduzido' : ''}`;
  const app = await startApp({
    role: 'member', viewport, theme,
    workerHandlers: {
      apiGetFeatureFlags: () => ({ success: true, flags: { chatbot_enabled: true } }),
      // A Guia demora para responder: dá tempo de ver a espera.
      apiAssistantChat: async () => { await esperar(4000); return { success: true, source: 'kb', reply: 'Pronto.', actions: [], suggestions: [] }; },
    },
  });
  const { page } = app;
  if (reduzido) await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    // 1. Abertura: o pacote do emblema chega e troca o selo estático.
    await page.goto(app.baseUrl + 'index.html');
    const naAbertura = await page.waitForSelector('.splash .laift-emblema.laift-emblema-pronto svg.emb', { timeout: 4000 }).then(() => true).catch(() => false);
    // Com movimento reduzido a abertura não tem tempo mínimo (sai assim que o app fica pronto): o emblema é opcional.
    if (!reduzido) check(naAbertura, `${rotulo}: abertura mostra o emblema animado`);
    if (naAbertura) {
      check(await page.$eval('.splash .laift-emblema', (e) => e.getAttribute('aria-hidden') === 'true'), `${rotulo}: emblema decorativo (aria-hidden)`);
      await esperar(400);
      await captura(page, `abertura-${viewport.width}-${theme}.png`);
    }

    // 2. Módulo abrindo: a página do módulo demora; o cartão de carregamento mostra o emblema.
    await page.route('**/modulos/laboratorio/index.html', async (route) => { await esperar(3500); await route.fallback(); });
    await app.login();
    if (await page.locator('#panel-learn.hidden').count()) await app.showPanel('panel-learn');
    await page.click('.learn-card[data-module="lab"]');
    const noModulo = await page.waitForSelector('.learn-frame-state:not(.hidden) .learn-frame-emblema.laift-emblema-pronto svg.emb', { timeout: 3000 }).then(() => true).catch(() => false);
    check(noModulo, `${rotulo}: módulo abrindo mostra o emblema no lugar do esqueleto`);
    if (noModulo) {
      check(await page.$('.learn-frame-state:not(.hidden) .skeleton') === null, `${rotulo}: sem esqueleto junto com o emblema`);
      const anim = await page.$eval('.learn-frame-emblema', (e) => e.getAnimations({ subtree: true }).length);
      check(reduzido ? anim === 0 : anim > 0, `${rotulo}: ${reduzido ? 'parado com movimento reduzido' : 'animado'} (${anim} animações)`);
      await esperar(500);
      await captura(page, `modulo-${viewport.width}-${theme}.png`);
    }
    await page.waitForSelector('.learn-frame-state:not(.hidden)', { state: 'detached', timeout: 8000 }).catch(() => {});
    const some = await page.waitForFunction(() => !document.querySelector('.learn-frame-state:not(.hidden)'), null, { timeout: 8000 }).then(() => true).catch(() => false);
    check(some, `${rotulo}: o cartão de carregamento sai quando o módulo abre`);

    // 3. Guia respondendo.
    await page.click('#app-back, .learn-back, [data-action="closeModule"]').catch(() => {});
    await page.waitForSelector('#lia-launcher:not(.hidden)', { timeout: 8000 });
    await page.click('#lia-launcher');
    await page.fill('#lia-input', 'oi');
    await page.press('#lia-input', 'Enter');
    const naGuia = await page.waitForSelector('#lia-log .lia-typing .lia-typing-emblema.laift-emblema-pronto svg.emb', { timeout: 3000 }).then(() => true).catch(() => false);
    check(naGuia, `${rotulo}: "Guia está digitando…" com o emblema ao lado`);
    if (naGuia) {
      check(await page.$('#lia-log .lia-typing .laift-emblema-marca') === null, `${rotulo}: emblema da Guia sem o selo (pequeno)`);
      check(/Guia está digitando/.test(await page.textContent('#lia-log .lia-typing')), `${rotulo}: o texto da espera continua lá (leitores de tela)`);
      await esperar(300);
      await captura(page, `guia-${viewport.width}-${theme}.png`);
    }
    await page.waitForSelector('#lia-log .lia-typing', { state: 'detached', timeout: 8000 });
    check(app.errors.length === 0, `${rotulo}: sem erro de JavaScript (${app.errors.join(' | ')})`);
  } finally { await app.close(); }
}

module.exports = async function () {
  await cenario({ width: 375, height: 812 }, 'light', false);
  await cenario({ width: 1280, height: 900 }, 'dark', false);
  await cenario({ width: 1280, height: 900 }, 'light', true);
  if (CAPTURAS) {
    await cenario({ width: 375, height: 812 }, 'dark', false);
    await cenario({ width: 1280, height: 900 }, 'light', false);
  }
};
