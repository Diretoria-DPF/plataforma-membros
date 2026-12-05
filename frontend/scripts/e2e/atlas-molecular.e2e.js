/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-molecular.e2e.js — aba "Molecular" da ficha (sistema nervoso).
 *  - Aparece numa estrutura do sistema nervoso e não aparece no esquelético.
 *  - Lista os 38 itens agrupados, cada um com fonte (link rel=noopener) e licença,
 *    texto marcado como "da fonte, em inglês"; sem palavras proibidas na interface.
 *  - O filtro reduz a lista; sem rolagem horizontal em 375 e 1280 px.
 */
const { startApp, check } = require('./harness');

const BANIDAS = /revisad|em revis|planejad|pendente/i;

async function runAt(viewport) {
  const label = `${viewport.width}×${viewport.height}`;
  const app = await startApp({ role: 'member', viewport });
  try {
    await app.login();
    const frame = await app.openModule('anatomia');
    await frame.waitForFunction(() => {
      const I = window.__atlasInternals;
      return !!I && I.store.get().loadedSystems.includes('esqueletico');
    }, null, { timeout: 60000 });
    await frame.evaluate(() => window.__atlasInternals.loadSystem('nervoso'));

    const card = viewport.width < 600 ? '#atlas-sheet' : '#atlas-inspector';
    const select = async (sid) => {
      await frame.evaluate((s) => {
        const I = window.__atlasInternals;
        I.bus.emit(I.bus.EVENTS.STRUCTURE_SELECT, { sid: s, source: 'search' });
      }, sid);
      await frame.waitForTimeout(500);
    };
    const tab = `${card} .atlas-card-tab[data-tab-id="molecular"]`;

    await select('za:femur-r');
    check(await frame.locator(tab).count() === 0, `${label}: sem aba Molecular no sistema esquelético`);

    await select('za:fourth-ventricle');
    check(await frame.locator(tab).count() === 1, `${label}: aba Molecular no sistema nervoso`);
    await frame.locator(tab).click();
    await frame.waitForSelector(`${card} .atlas-mol-item`, { timeout: 15000 });

    const r = await frame.evaluate((c) => {
      const root = document.querySelector(c);
      const itens = [...root.querySelectorAll('.atlas-mol-item')];
      const links = itens.map((i) => i.querySelector('.atlas-mol-fonte a'));
      const area = root.querySelector('.atlas-card-content');
      return {
        n: itens.length,
        grupos: root.querySelectorAll('.atlas-mol-grupo').length,
        comFonte: links.filter((a) => a && /^https:\/\//.test(a.href) && /noopener/.test(a.rel)).length,
        comLicenca: itens.filter((i) => /Licença: CC BY/.test(i.querySelector('.atlas-mol-fonte').textContent)).length,
        marcados: itens.filter((i) => /Texto da fonte, em inglês/.test(i.textContent)).length,
        texto: root.textContent,
        rolaH: area.scrollWidth > area.clientWidth + 1,
        docRolaH: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    }, card);
    check(r.n === 38 && r.grupos === 5, `${label}: 38 itens em 5 grupos (${r.n}/${r.grupos})`);
    check(r.comFonte === 38 && r.comLicenca === 38, `${label}: todos com fonte (link seguro) e licença`);
    check(r.marcados > 30, `${label}: textos marcados como da fonte, em inglês (${r.marcados})`);
    check(!BANIDAS.test(r.texto), `${label}: sem palavras proibidas na aba`);
    check(!r.rolaH && !r.docRolaH, `${label}: sem rolagem horizontal`);

    await frame.locator(`${card} .atlas-mol-busca`).fill('acetylcholin');
    await frame.waitForTimeout(200);
    const filtrados = await frame.locator(`${card} .atlas-mol-item`).count();
    check(filtrados > 0 && filtrados < 38, `${label}: filtro reduz a lista (${filtrados})`);
    check(app.errors.length === 0, `${label}: sem erros de JavaScript${app.errors.length ? ': ' + app.errors.join(' | ') : ''}`);
  } finally {
    await app.close();
  }
}

module.exports = async function atlasMolecular() {
  await runAt({ width: 1280, height: 800 });
  await runAt({ width: 375, height: 812 });
};
