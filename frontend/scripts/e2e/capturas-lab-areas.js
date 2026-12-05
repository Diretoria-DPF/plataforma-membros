/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/* capturas-lab-areas.js — capturas do gate visual da nova organização do Laboratório (hub + navegação + bloqueio de
 * seleção). Não é cenário da suíte. Roda sobre o BUILD (frontend/dist/):  cd frontend && node scripts/e2e/capturas-lab-areas.js
 * Saída: diretório indicado em SAIDA (375 e 1280 px, claro e escuro). */
const fs = require('fs');
const path = require('path');
const { startApp } = require('./harness');

const SAIDA = process.env.SAIDA_CAPTURAS || path.join(__dirname, '..', '..', '..', 'docs', 'lab-organizacao', 'capturas');
const TELAS = [{ nome: '375', viewport: { width: 375, height: 812 } }, { nome: '1280', viewport: { width: 1280, height: 900 } }];
const ESQUEMAS = [['claro', 'light'], ['escuro', 'dark']];

(async () => {
  fs.mkdirSync(SAIDA, { recursive: true });
  const feitos = [];
  for (const t of TELAS) {
    for (const [rotulo, esquema] of ESQUEMAS) {
      const app = await startApp({ role: 'member', viewport: t.viewport, theme: esquema });
      const tira = async (nome) => { const f = `${nome}-${t.nome}-${rotulo}.png`; await app.page.screenshot({ path: path.join(SAIDA, f) }); feitos.push(f); };
      try {
        const { baseUrl } = app;
        await app.page.emulateMedia({ colorScheme: esquema, reducedMotion: 'reduce' });
        await app.login();
        const page = await app.openModule('lab');

        // 1) Hub (página inicial de áreas).
        await page.goto(baseUrl + 'modulos/laboratorio/areas.html');
        await page.waitForSelector('.hub-card');
        await page.waitForSelector('#labAreasMount nav.lab-areas');
        await page.waitForTimeout(200);
        await tira('hub');

        // 2) Bancada com o menu "Áreas" aberto.
        await page.goto(baseUrl + 'modulos/laboratorio/index.html');
        await page.waitForSelector('#labAreasMount .lab-areas-toggle');
        await page.waitForTimeout(400);
        await page.click('#labAreasMount .lab-areas-toggle');
        await page.waitForTimeout(200);
        await tira('bancada-menu');

        // 3) Catálogo com a navegação e as contagens por família.
        await page.goto(baseUrl + 'modulos/laboratorio/substancias/index.html');
        await page.waitForFunction(() => /substâncias no catálogo/.test(document.getElementById('csStatus').textContent));
        await page.waitForSelector('.cs-filtro-contagem');
        await page.waitForTimeout(200);
        await tira('catalogo');

        // 4) Produtos: a tabela de produção com o material (abre um processo que tem formulação).
        await page.goto(baseUrl + 'modulos/laboratorio/produtos/index.html?produto=proc_suspensao_mgoh2_v1');
        await page.waitForSelector('.pr-btn');
        await page.waitForSelector('.pr-tabela');
        await page.evaluate(() => { const c = document.querySelector('.pr-tabela-cap'); if (c) c.scrollIntoView({ block: 'center' }); });
        await page.waitForTimeout(300);
        await tira('produtos-tabela');
      } finally { await app.close(); }
    }
  }
  console.log(`${feitos.length} capturas em ${SAIDA}:\n` + feitos.join('\n'));
})();
