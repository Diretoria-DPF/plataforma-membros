/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * laminas-mapa.e2e.js — C1, mapa em níveis (aba "Mapa do corpo" do Lâminas e célula): descer do corpo até o tipo
 * celular pela trilha, ver a foto real da lâmina do tecido, abrir a organela na célula interativa e a célula do sangue
 * na árvore, e o link para a área do Microscópio. Com CAPTURAS=<pasta> e E2E_TEMA, grava as telas.
 */
const path = require('path');
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

const FLAGS = () => ({ success: true, flags: { home_v2_enabled: true } });
const semRolagem = (f) => f.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function abrirMapa(app) {
  const page = app.page;
  await page.evaluate(() => window.App.showPanel('panel-home'));
  await page.waitForSelector('#panel-home[data-v3="1"] .v3-subject', { timeout: 15000 });
  const idx = await page.$$eval('.v3-subject', (n) => n.findIndex((x) => (x.textContent || '').includes('Microscópio')));
  await page.locator('.v3-subject').nth(idx).click();
  const h = await page.waitForSelector('#learn-frames iframe[src*="modulos/microscopio/"]:not(.hidden)', { timeout: 15000 });
  const f = await h.contentFrame();
  await f.waitForSelector('.mc-link-laminas', { timeout: 15000 });
  await f.click('.mc-link-laminas');
  await f.waitForSelector('.la-abas [data-aba="mapa"]', { timeout: 15000 });
  await f.click('.la-abas [data-aba="mapa"]');
  await f.waitForSelector('.mp-cartao');
  return f;
}

module.exports = async function laminasMapa() {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    const app = await startApp({ role: 'member', viewport, theme: process.env.E2E_TEMA || undefined, workerHandlers: { apiGetFeatureFlags: FLAGS } });
    const tag = viewport.width + 'px';
    try {
      await app.login();
      const f = await abrirMapa(app);
      const externas = app.calls.external.length;
      check((await f.textContent('.mp-titulo')) === 'Corpo humano', `${tag}: o mapa começa no corpo humano`);
      check((await f.locator('.mp-item').count()) === 8, `${tag}: 8 sistemas`);
      await axeGate(f, `${tag} mapa do corpo (corpo)`);

      for (const [no, nivel] of [['sis-resp', 'Sistema'], ['org-pulmao', 'Órgão'], ['tec-alveolo', 'Tecido']]) {
        await f.click(`.mp-item[data-no="${no}"]`);
        await f.waitForFunction((n) => (document.querySelector('.mp-nivel') || {}).textContent === n, nivel);
        if (no === 'org-pulmao') {
          const atlas = await f.getAttribute('.mp-atlas', 'href');
          check(/^\.\.\/anatomia-3d\/index\.html#sid=za%3Asuperior-lobe-of-right-lung$/.test(atlas || ''), `${tag}: o órgão abre no Atlas 3D (${atlas})`);
        }
      }
      check((await f.locator('.mp-trilha li').count()) === 4, `${tag}: a trilha mostra corpo › sistema › órgão › tecido`);
      const foto = await f.evaluate(() => { const i = document.querySelector('.mp-cartao figure.lf-foto img'); return i ? { src: i.getAttribute('src'), credito: (document.querySelector('.mp-cartao .lf-credito') || {}).textContent || '' } : null; });
      check(!!foto && /fotos\/lamina-\d{2}\.webp$/.test(foto.src) && /Licença/.test(foto.credito), `${tag}: o tecido mostra a foto real da lâmina com crédito (${foto && foto.src})`);
      const carregou = await f.waitForFunction(() => { const i = document.querySelector('.mp-cartao figure.lf-foto img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).then(() => true, () => false);
      check(carregou, `${tag}: a foto da lâmina carrega`);
      check(await semRolagem(f), `${tag}: mapa sem rolagem horizontal`);
      if (process.env.CAPTURAS) await app.page.waitForTimeout(600);
      if (process.env.CAPTURAS) await app.page.screenshot({ path: path.join(process.env.CAPTURAS, `mapa-tecido-${viewport.width}-${process.env.E2E_TEMA || 'light'}.png`) });

      await f.click('.mp-item[data-no="cel-pneumocito2"]');
      await f.waitForFunction(() => (document.querySelector('.mp-nivel') || {}).textContent === 'Tipo celular');
      check((await f.locator('.mp-chip').count()) === 3, `${tag}: o pneumócito tipo II mostra 3 organelas`);
      await axeGate(f, `${tag} mapa do corpo (célula)`);
      if (process.env.CAPTURAS) await app.page.screenshot({ path: path.join(process.env.CAPTURAS, `mapa-celula-${viewport.width}-${process.env.E2E_TEMA || 'light'}.png`) });

      // Organela na célula interativa, já selecionada.
      await f.click('.mp-chip[data-organela="golgi"]');
      await f.waitForSelector('svg.celula-svg');
      check(((await f.textContent('.la-perfil')) || '').includes('Golgi'), `${tag}: a organela abre selecionada na célula interativa`);

      // Voltar ao mapa preserva o caminho; subir pela trilha.
      await f.click('.la-abas [data-aba="mapa"]');
      await f.waitForSelector('.mp-cartao');
      check((await f.textContent('.mp-titulo')) === 'Pneumócito tipo II', `${tag}: voltar ao mapa mantém o lugar`);
      await f.locator('.mp-passo').first().click();
      await f.waitForFunction(() => (document.querySelector('.mp-titulo') || {}).textContent === 'Corpo humano');

      // Célula do sangue na árvore.
      for (const no of ['sis-sangue', 'org-sangue', 'tec-sangue', 'cel-neutrofilo']) await f.click(`.mp-item[data-no="${no}"]`);
      const micro = await f.getAttribute('.mp-cartao a[href*="microscopio"]', 'href').catch(() => null);
      await f.click('.mp-acoes button');
      await f.waitForSelector('#sg-ficha-titulo');
      check((await f.textContent('#sg-ficha-titulo')) === 'Neutrófilo', `${tag}: a célula do sangue abre a ficha certa na árvore`);
      check(micro === null, `${tag}: o tipo celular não repete o link do Microscópio`);
      check(app.calls.external.length === externas, `${tag}: nenhuma chamada a outro domínio`);
      check(app.errors.length === 0, `${tag}: sem erros no console (${app.errors.join(' | ')})`);
    } finally {
      await app.close();
    }
  }
};
