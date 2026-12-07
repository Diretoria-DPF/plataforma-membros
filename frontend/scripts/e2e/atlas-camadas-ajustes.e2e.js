/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-camadas-ajustes.e2e.js — "Mostrar tudo", "Só esta" e transparência
 * guardada neste aparelho; rótulos legíveis (>= 12 px) e alvos de 44 px.
 */
const { startApp, check } = require('./harness');

async function runAt(viewport) {
  const label = `${viewport.width}×${viewport.height}`;
  const app = await startApp({ role: 'member', viewport });
  try {
    await app.login();
    const frame = await app.openModule('anatomia');
    await frame.waitForFunction(() => !!window.__atlasInternals, null, { timeout: 30000 });
    await frame.waitForTimeout(500);
    await frame.evaluate(() => window.AtlasShell.toggleLayers());
    await frame.waitForTimeout(300);
    const r = await frame.evaluate(async () => {
      const I = window.__atlasInternals;
      const wait = (ms) => new Promise((x) => setTimeout(x, ms));
      const host = document.querySelector('.atlas-layers-host');
      const out = {};
      host.querySelector('.atlas-layers-show-all').click();
      await wait(150);
      const L1 = I.store.get().layers;
      const unavail = new Set(I.store.get().unavailableSystems || []);
      out.allOn = Object.keys(L1).filter((k) => !unavail.has(k)).every((k) => L1[k].visible);
      // Só esta: abre a linha de Esqueleto e aciona
      const row = [...host.querySelectorAll('.atlas-layers-row')].find((x) => /Esqueleto/.test(x.textContent));
      row.querySelector('.atlas-layers-expand-btn').click();
      const solo = row.querySelector('.atlas-layers-solo');
      const sr = solo.getBoundingClientRect();
      out.soloH = Math.round(sr.height); out.soloW = Math.round(sr.width);
      solo.click();
      await wait(150);
      const L2 = I.store.get().layers;
      out.soloOnly = Object.keys(L2).filter((k) => L2[k].visible).join(',');
      // Transparência persistente
      const slider = row.querySelector('.atlas-layers-opacity-slider');
      slider.value = '40';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(100);
      out.saved = JSON.parse(localStorage.getItem('laift_atlas_layer_opacity_v1') || '{}').esqueleto;
      const btn = host.querySelector('.atlas-layers-show-all').getBoundingClientRect();
      out.showAllH = Math.round(btn.height);
      return out;
    });
    check(r.allOn, `${label}: "Mostrar tudo" liga todas as camadas`);
    check(r.soloOnly === 'esqueleto', `${label}: "Só esta" deixa só o esqueleto (${r.soloOnly})`);
    check(r.soloH >= 44 && r.soloW >= 44 && r.showAllH >= 44, `${label}: alvos de 44 px (${r.soloW}×${r.soloH}, ${r.showAllH})`);
    check(Math.abs(r.saved - 0.4) < 0.01, `${label}: transparência guardada no aparelho (${r.saved})`);
    // Recarrega o módulo: a transparência volta
    await frame.evaluate(() => location.reload());
    await app.page.waitForTimeout(1500);
    const frame2 = app.page.frames().find((f) => f !== app.page.mainFrame() && /anatomia-3d/.test(f.url())) || frame;
    await frame2.waitForFunction(() => !!window.__atlasInternals, null, { timeout: 30000 });
    await frame2.waitForTimeout(800);
    const back = await frame2.evaluate(() => (window.__atlasInternals.store.get().layers.esqueleto || {}).opacity);
    check(Math.abs(back - 0.4) < 0.01, `${label}: transparência volta ao reabrir (${back})`);
    const fs = await frame2.evaluate(() => {
      const el = document.createElement('div'); el.className = 'atlas-label';
      document.body.appendChild(el); const v = parseFloat(getComputedStyle(el).fontSize); el.remove(); return v;
    });
    check(fs >= 12, `${label}: rótulo com fonte >= 12 px (${fs})`);
    const scrollX = await frame2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    check(scrollX, `${label}: sem rolagem horizontal`);
  } finally {
    await app.close();
  }
}

module.exports = async function atlasCamadasAjustes() {
  for (const vp of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) await runAt(vp);
};
