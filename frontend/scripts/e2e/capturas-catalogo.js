/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * capturas-catalogo.js — capturas do Catálogo de substâncias do Laboratório para o portão visual do dono (E6).
 * Não é cenário da suíte (não termina em .e2e.js). Roda sobre o BUILD (frontend/dist/):
 *   cd frontend && node scripts/e2e/capturas-catalogo.js
 * Grava os PNGs em docs/lab-catalogo/capturas/ (375 e 1280 px, claro e escuro): busca, ficha de um fármaco,
 * ficha de um excipiente (uso em formulação) e o Estúdio com o 3D do catálogo.
 */
const fs = require('fs');
const path = require('path');
const { startApp } = require('./harness');

const SAIDA = path.join(__dirname, '..', '..', '..', 'docs', 'lab-catalogo', 'capturas');
const TELAS = [{ nome: '375', viewport: { width: 375, height: 812 } }, { nome: '1280', viewport: { width: 1280, height: 900 } }];
const ESQUEMAS = [['claro', 'light'], ['escuro', 'dark']];

async function abrirFicha(page, termo) {
  await page.fill('#csTermo', termo);
  await page.waitForSelector('.cs-item');
  await page.click('.cs-item');
  await page.waitForSelector('#csFicha:not([hidden]) h2');
  await page.waitForTimeout(300);
}

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const feitos = [];
  for (const t of TELAS) {
    for (const [rotulo, esquema] of ESQUEMAS) {
      const app = await startApp({ viewport: t.viewport, theme: esquema });
      try {
        const { page, baseUrl } = app;
        await page.emulateMedia({ colorScheme: esquema, reducedMotion: 'reduce' });
        await page.goto(baseUrl + 'modulos/laboratorio/substancias/index.html');
        await page.waitForFunction(() => /substâncias no catálogo/.test(document.getElementById('csStatus').textContent));
        await page.fill('#csTermo', 'ácido');
        await page.waitForSelector('.cs-item');
        const a = `busca-${t.nome}-${rotulo}.png`;
        await page.screenshot({ path: path.join(SAIDA, a), fullPage: false });
        await abrirFicha(page, 'paracetamol');
        const b = `ficha-farmaco-${t.nome}-${rotulo}.png`;
        await page.locator('#csFicha').screenshot({ path: path.join(SAIDA, b) });
        await abrirFicha(page, 'lactose');
        const c = `ficha-excipiente-${t.nome}-${rotulo}.png`;
        await page.locator('#csFicha').screenshot({ path: path.join(SAIDA, c) });
        const id = (await page.getAttribute('#csVer3d', 'href')).split('catalogo=')[1];
        await page.goto(baseUrl + 'modulos/laboratorio/studio/index.html?catalogo=' + id);
        await page.waitForFunction(() => ((document.getElementById('studioMolNome') || {}).textContent || '').length > 2, null, { timeout: 20000 });
        await page.waitForTimeout(2500);
        const d = `estudio-3d-${t.nome}-${rotulo}.png`;
        await page.screenshot({ path: path.join(SAIDA, d) });
        feitos.push(a, b, c, d);
      } finally { await app.close(); }
    }
  }
  console.log(`${feitos.length} capturas em ${SAIDA}:\n` + feitos.join('\n'));
})();
