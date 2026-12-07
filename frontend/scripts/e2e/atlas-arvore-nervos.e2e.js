/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-arvore-nervos.e2e.js — árvore de ramos do sistema nervoso (desktop e celular).
 *  - O botão só aparece com o sistema nervoso em uso (camada Nervos).
 *  - Árvore `role="tree"` navegável pelo teclado, com busca; Esc fecha.
 *  - Nó com modelo 3D seleciona a estrutura; sem modelo mostra "sem modelo 3D" e não muda a seleção.
 *  - Painel não cobre a tela inteira, tem botão de fechar e não usa as palavras proibidas.
 * Com E2E_CAPTURAS=<pasta>, grava uma captura de cada tamanho.
 */
const path = require('path');
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

const BANIDAS = /revisad|em revis|planejad|proposta|pendente|\p{Extended_Pictographic}/iu;

async function runAt(viewport, nome) {
  const label = `${viewport.width}×${viewport.height}`;
  const app = await startApp({ role: 'member', viewport, atlasFlags: { onboarding: false, hints: false } });
  try {
    await app.login();
    const frame = await app.openModule('anatomia');
    await frame.waitForFunction(() => {
      const I = window.__atlasInternals;
      return !!I && I.store.get().loadedSystems.includes('esqueletico');
    }, null, { timeout: 60000 });

    const botao = frame.locator('#atlas-toolbar-nervos');
    check(!(await botao.isVisible()), `${label}: sem botão da árvore enquanto o sistema nervoso não está em uso`);

    await frame.evaluate(() => {
      const I = window.__atlasInternals;
      const layers = I.store.get().layers;
      I.store.set({ layers: { ...layers, nervos: { ...layers.nervos, visible: true } } });
      I.bus.emit(I.bus.EVENTS.LAYER_SET, { layer: 'nervos', visible: true, opacity: 1 });
    });
    await botao.waitFor({ state: 'visible' });
    await botao.click();
    await frame.waitForSelector('.atlas-arvore [role="tree"]', { timeout: 15000 });

    const focado = () => frame.evaluate(() => document.activeElement.dataset.no || '');
    check(await focado() === 'snp', `${label}: o foco entra na raiz da árvore`);
    await frame.press('[data-no="snp"]', 'ArrowDown');
    check(await focado() === 'pares-cranianos', `${label}: seta para baixo anda na árvore`);
    await frame.press('[data-no="pares-cranianos"]', 'ArrowRight');
    check(await frame.getAttribute('[data-no="pares-cranianos"]', 'aria-expanded') === 'true', `${label}: seta para a direita abre o ramo`);
    await frame.press('[data-no="pares-cranianos"]', 'ArrowLeft');
    check(await frame.getAttribute('[data-no="pares-cranianos"]', 'aria-expanded') === 'false', `${label}: seta para a esquerda recolhe`);

    const caixa = await frame.evaluate(() => {
      const r = document.querySelector('.atlas-arvore').getBoundingClientRect();
      const f = document.querySelector('.atlas-arvore-fechar').getBoundingClientRect();
      return {
        dentro: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
        area: (r.width * r.height) / (innerWidth * innerHeight),
        fechar: f.width >= 44 && f.height >= 44,
        rolaH: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    check(caixa.dentro && !caixa.rolaH, `${label}: painel inteiro dentro da tela, sem rolagem horizontal`);
    check(caixa.area < 0.8 && caixa.fechar, `${label}: não cobre a tela inteira e tem botão de fechar (${Math.round(caixa.area * 100)}%)`);

    // Nó sem modelo: aparece, não muda a seleção.
    await frame.fill('.atlas-arvore-busca', 'frenico');
    const frenico = '[data-no="cervical-frenico"]';
    await frame.waitForSelector(`${frenico} .atlas-arvore-sem3d`);
    await frame.click(`${frenico} .atlas-arvore-nome`);
    check(await frame.evaluate(() => window.__atlasInternals.store.get().selectedSid) === null,
      `${label}: nó sem modelo 3D não seleciona nada`);

    await frame.fill('.atlas-arvore-busca', 'coclear');
    const coclear = '[data-no="nc-08-coclear"]';
    await frame.waitForSelector(coclear, { state: 'visible' });
    const texto = await frame.evaluate(() => document.querySelector('.atlas-arvore').textContent);
    check(!BANIDAS.test(texto), `${label}: sem palavras proibidas nem emoji`);
    await axeGate(frame, `árvore dos nervos ${label}`);
    if (process.env.E2E_CAPTURAS) {
      await app.page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, `arvore-${nome}.png`) });
    }

    await frame.click(`${coclear} .atlas-arvore-nome`);
    await frame.waitForFunction(() => window.__atlasInternals.store.get().selectedSid === 'za:cochlear-nerve', null, { timeout: 15000 });
    check(true, `${label}: nó com modelo 3D seleciona a estrutura`);
    const aberta = await frame.locator('.atlas-arvore').isVisible();
    check(nome === 'celular' ? !aberta : aberta, `${label}: ${nome === 'celular' ? 'o painel sai da frente do 3D' : 'o painel segue aberto'}`);

    if (!aberta) await botao.click();
    await frame.fill('.atlas-arvore-busca', '');
    await frame.locator('.atlas-arvore [role="treeitem"][tabindex="0"]').press('Escape');
    check(!(await frame.locator('.atlas-arvore').isVisible()), `${label}: Esc fecha o painel`);
    check(app.errors.length === 0, `${label}: sem erros de JavaScript${app.errors.length ? ': ' + app.errors.join(' | ') : ''}`);
  } finally {
    await app.close();
  }
}

module.exports = async function atlasArvoreNervos() {
  await runAt({ width: 1280, height: 800 }, 'desktop');
  await runAt({ width: 375, height: 812 }, 'celular');
};
