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
  await page.waitForFunction((t) => document.getElementById('csStatus').textContent.indexOf(t) !== -1, termo);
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
      const app = await startApp({ role: 'member', viewport: t.viewport, theme: esquema });
      try {
        const { baseUrl } = app;
        await app.page.emulateMedia({ colorScheme: esquema, reducedMotion: 'reduce' });
        // Os módulos só abrem dentro da plataforma: entra pelo Laboratório e navega no quadro do módulo.
        await app.login();
        const page = await app.openModule('lab');
        await page.goto(baseUrl + 'modulos/laboratorio/substancias/index.html');
        await page.waitForFunction(() => /substâncias no catálogo/.test(document.getElementById('csStatus').textContent));
        await page.fill('#csTermo', 'ácido');
        await page.waitForFunction(() => document.getElementById('csStatus').textContent.indexOf('ácido') !== -1);
        await page.waitForSelector('.cs-item');
        const a = `busca-${t.nome}-${rotulo}.png`;
        await app.page.screenshot({ path: path.join(SAIDA, a), fullPage: false });
        await abrirFicha(page, 'paracetamol');
        const b = `ficha-farmaco-${t.nome}-${rotulo}.png`;
        await page.evaluate(() => document.getElementById('csFicha').scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(200);
        await app.page.screenshot({ path: path.join(SAIDA, b) });
        await page.evaluate(() => { const f = document.getElementById('csFicha'); const h3 = f.querySelectorAll('h3'); (h3[2] || h3[h3.length - 1]).scrollIntoView({ block: 'start' }); });
        await page.waitForTimeout(200);
        await app.page.screenshot({ path: path.join(SAIDA, b.replace('.png', '-2.png')) });
        await abrirFicha(page, 'lactose');
        const c = `ficha-excipiente-${t.nome}-${rotulo}.png`;
        await page.evaluate(() => document.getElementById('csFicha').scrollIntoView({ block: 'start' }));
        await page.waitForTimeout(200);
        await app.page.screenshot({ path: path.join(SAIDA, c) });
        await page.evaluate(() => { const f = document.getElementById('csFicha'); const h3 = f.querySelectorAll('h3'); (h3[2] || h3[h3.length - 1]).scrollIntoView({ block: 'start' }); });
        await page.waitForTimeout(200);
        await app.page.screenshot({ path: path.join(SAIDA, c.replace('.png', '-2.png')) });
        const id = (await page.getAttribute('#csVer3d', 'href')).split('catalogo=')[1];
        await page.goto(baseUrl + 'modulos/laboratorio/studio/index.html?catalogo=' + id);
        await page.waitForFunction(() => /lactose/i.test((document.getElementById('studioMolNome') || {}).textContent || ''), null, { timeout: 20000 });
        await page.waitForTimeout(2500);
        const d = `estudio-3d-${t.nome}-${rotulo}.png`;
        await app.page.screenshot({ path: path.join(SAIDA, d) });
        feitos.push(a, b, b.replace('.png', '-2.png'), c, c.replace('.png', '-2.png'), d);
      } finally { await app.close(); }
    }
  }
  console.log(`${feitos.length} capturas em ${SAIDA}:\n` + feitos.join('\n'));
})();
