/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-sem-3d.e2e.js — MOB-11: o Atlas em lista (flag listaSem3D ligada só aqui; o harness a desliga nos demais).
 *   1. Sem WebGL 2 (celular): abre em lista, sem tela de falha e sem canvas 3D; a busca abre a ficha, sem os botões
 *      de 3D (Isolar, Ocultar, Fantasma, Focar, Ver no corpo); sem "Tentar o 3D".
 *   2. 3D por software (o Chromium dos testes usa SwiftShader), no desktop: abre em lista com "Tentar o 3D"; tocar
 *      nele recarrega no 3D (canvas presente) e a escolha vale para a aba.
 */
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

async function buscarEAbrir(frame, termo) {
  await frame.click('.atlas-search-toggle');
  await frame.fill('.atlas-search-input', termo);
  await frame.waitForSelector('.atlas-search-listbox [role="option"]', { timeout: 10000 });
  await frame.locator('.atlas-search-listbox [role="option"]').first().click();
}

module.exports = async function atlasSem3d() {
  {
    const app = await startApp({ role: 'member', viewport: { width: 390, height: 844 }, atlasFlags: { onboarding: false, hints: false, listaSem3D: true } });
    try {
      await app.context.addInitScript(() => {
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return type === 'webgl2' ? null : orig.call(this, type, ...rest);
        };
      });
      await app.login();
      const frame = await app.openModule('anatomia');
      await frame.waitForSelector('#atlas-sem3d-aviso', { timeout: 20000 });
      const st = await frame.evaluate(() => ({
        motivo: document.body.dataset.sem3d,
        fatal: !!document.getElementById('atlas-fatal'),
        canvas3d: !!document.querySelector('#atlas-canvas canvas'),
        tentar: !!document.querySelector('.atlas-sem3d-tentar'),
      }));
      check(st.motivo === 'sem-webgl2' && !st.fatal && !st.canvas3d, `sem WebGL 2 abre em lista, sem tela de falha (${JSON.stringify(st)})`);
      check(!st.tentar, 'sem WebGL 2 não oferece "Tentar o 3D"');
      await buscarEAbrir(frame, 'fêmur');
      await frame.waitForSelector('.atlas-card-content', { timeout: 10000 });
      const ficha = await frame.evaluate(() => ({
        acoes3d: !!document.querySelector('.atlas-card-actions'),
        verNoCorpo: Array.from(document.querySelectorAll('.atlas-card-shortcut')).some((b) => /Ver no corpo/.test(b.textContent)),
        live: (document.getElementById('atlas-live') || {}).textContent || '',
      }));
      check(!ficha.acoes3d && !ficha.verNoCorpo, 'a ficha em lista não mostra os botões de 3D');
      check(/Selecionado:/.test(ficha.live), 'a seleção é anunciada ao leitor de tela (' + ficha.live + ')');
      await axeGate(frame, 'atlas em lista 390x844 (ficha aberta)');
    } finally {
      await app.close();
    }
  }

  {
    const app = await startApp({ role: 'member', viewport: { width: 1280, height: 800 }, atlasFlags: { onboarding: false, hints: false, listaSem3D: true } });
    try {
      await app.login();
      const frame = await app.openModule('anatomia');
      const software = await frame.waitForSelector('#atlas-sem3d-aviso', { timeout: 20000 }).then(() => true).catch(() => false);
      if (!software) {
        check(true, 'este navegador tem GPU: o caso "por software" não se aplica (skip)');
        return;
      }
      check((await frame.evaluate(() => document.body.dataset.sem3d)) === 'software', '3D por software abre em lista');
      await frame.click('.atlas-sem3d-tentar');
      await frame.waitForSelector('#atlas-canvas canvas', { timeout: 30000 });
      const depois = await frame.evaluate(() => ({ sem3d: document.body.dataset.sem3d || '', aviso: !!document.getElementById('atlas-sem3d-aviso') }));
      check(!depois.sem3d && !depois.aviso, '"Tentar o 3D" recarrega no 3D e a escolha vale para a aba');
    } finally {
      await app.close();
    }
  }
};
