/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * microscopio.e2e.js — módulo Microscópio (docs/planos/MICROSCOPIO-JOGO.md): abre pela Início, mostra a Guia, o nível,
 * a missão da semana, o inventário e as conquistas; rodada de uma célula por vez (resposta, explicação, XP salvo no
 * aparelho); campo do microscópio (10x não identifica, 40x marca um leucócito pelo teclado); contador da contagem
 * diferencial; caso clínico; o submódulo Lâminas e célula abre dentro dele. Sem rolagem horizontal, sem chamada a
 * outro domínio e com o portão de acessibilidade (axe).
 */
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

const FLAGS = () => ({ success: true, flags: { home_v2_enabled: true } });

async function abrirMicroscopio(app) {
  const page = app.page;
  await page.evaluate(() => window.App.showPanel('panel-home'));
  await page.waitForSelector('#panel-home[data-v3="1"] .v3-subject', { timeout: 15000 });
  const idx = await page.$$eval('.v3-subject', (n) => n.findIndex((x) => (x.textContent || '').includes('Microscópio')));
  await page.locator('.v3-subject').nth(idx).click();
  const h = await page.waitForSelector('#learn-frames iframe[src*="modulos/microscopio/"]:not(.hidden)', { timeout: 15000 });
  const f = await h.contentFrame();
  await f.waitForSelector('.mc-inicio', { timeout: 15000 });
  return f;
}

const semRolagem = (f) => f.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

module.exports = async function microscopio() {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    const app = await startApp({ role: 'member', viewport, theme: process.env.E2E_TEMA || undefined, workerHandlers: { apiGetFeatureFlags: FLAGS } });
    const tag = viewport.width + 'px';
    try {
      await app.login();
      const f = await abrirMicroscopio(app);
      const externasAntes = app.calls.external.length;
      const ini = await f.evaluate(() => ({
        titulo: document.querySelector('.lm-titulo').textContent,
        guia: !!document.querySelector('.mc-guia .lia svg'),
        modos: document.querySelectorAll('.mc-modo [data-modo]').length,
        itens: document.querySelectorAll('.mc-inventario .mc-item').length,
        bloqueados: document.querySelectorAll('.mc-inventario .mc-bloqueado').length,
        conquistas: document.querySelectorAll('.mc-conquistas .mc-item').length,
        missao: !!document.querySelector('.mc-missao button'),
      }));
      check(ini.titulo === 'Microscópio', `${tag}: abre o Microscópio pela Início`);
      check(ini.guia, `${tag}: a Guia aparece como mentora`);
      check(ini.modos === 5 && ini.missao, `${tag}: cinco modalidades e a missão da semana`);
      check(ini.itens === 7 && ini.bloqueados === 3, `${tag}: inventário com 7 artefatos, 3 a desbloquear (${ini.itens}/${ini.bloqueados})`);
      check(ini.conquistas === 10, `${tag}: 10 conquistas (7 da hematologia e 1 por área nova)`);
      check(await semRolagem(f), `${tag}: início sem rolagem horizontal`);
      await axeGate(f, `${tag} microscópio início`);

      // uma célula por vez
      await f.click('[data-modo="uma"]');
      await f.waitForSelector('.mc-ocular img.mc-foto');
      await f.waitForFunction(() => { const i = document.querySelector('.mc-ocular img.mc-foto'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
      const foto = await f.evaluate(() => { const i = document.querySelector('.mc-ocular img.mc-foto'); return { ok: i.complete && i.naturalWidth >= 340, src: i.getAttribute('src'), credito: document.querySelector('.mc-quadro-uma figcaption').textContent }; });
      check(foto.ok && /fotos\/sangue\/pbc-\d{3}\.webp$/.test(foto.src), `${tag}: a célula aparece em foto real (${foto.src})`);
      check(/CellaVision/.test(foto.credito) && /CC BY 4\.0/.test(foto.credito), `${tag}: a foto tem crédito e licença na legenda`);
      await f.click('.mc-ferramentas button[aria-pressed]');
      await f.waitForSelector('.mc-ocular svg.mc-retrato');
      check(true, `${tag}: dá para comparar a foto com o desenho`);
      await f.click('.mc-ferramentas button[aria-pressed="true"]');
      await f.waitForSelector('.mc-ocular img.mc-foto');
      check((await f.locator('.mc-alt').count()) === 4, `${tag}: quatro alternativas`);
      await f.locator('.mc-alt').first().click();
      await f.waitForSelector('.mc-proxima');
      check((await f.locator('.mc-alt.mc-certa').count()) === 1, `${tag}: a resposta certa fica marcada`);
      check(((await f.textContent('.mc-guia-fala')) || '').length > 40, `${tag}: a Guia explica a célula`);
      const salvo = await f.evaluate(() => JSON.parse(localStorage.getItem('laift_microscopio_perfil_v1') || 'null'));
      check(salvo && salvo.acertos + salvo.erros === 1, `${tag}: progresso salvo no aparelho`);
      check(await semRolagem(f), `${tag}: rodada sem rolagem horizontal`);
      await axeGate(f, `${tag} microscópio uma por vez`);
      await f.click('.mc-voltar');

      // campo do microscópio
      await f.waitForSelector('.mc-inicio');
      await f.click('[data-modo="campo"]');
      await f.waitForSelector('svg.mc-campo');
      await f.locator('g[role="button"]').first().press('Enter');
      check(((await f.textContent('.mc-guia-fala')) || '').includes('10x'), `${tag}: em 10x a Guia pede mais aumento`);
      await f.click('.mc-obj[data-obj="obj40"]');
      await f.locator('g[role="button"]').first().press('Enter');
      await f.waitForSelector('.mc-opcoes .mc-alt');
      check((await f.locator('.mc-opcoes .mc-alt').count()) === 5, `${tag}: em 40x abre os 5 tipos de leucócito`);
      await f.locator('.mc-opcoes .mc-alt').first().click();
      await f.waitForSelector('.mc-etiqueta');
      check(((await f.textContent('.mc-progresso')) || '').startsWith('1 de'), `${tag}: leucócito marcado no campo`);
      check(await semRolagem(f), `${tag}: campo sem rolagem horizontal`);
      await axeGate(f, `${tag} microscópio campo`);
      await f.click('.mc-voltar');

      // campo com fotos reais
      await f.waitForSelector('.mc-inicio');
      await f.click('[data-modo="fotos"]');
      await f.waitForSelector('.mc-mosaico .mc-tile img');
      const mosaico = await f.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('.mc-mosaico .mc-tile img'));
        return { n: imgs.length, neutros: imgs.every((i) => /fotos\/sangue\/pbc-\d{3}\.webp$/.test(i.src)), unicos: new Set(imgs.map((i) => i.src)).size, credito: (document.querySelector('.mc-quadro-fotos figcaption') || {}).textContent || '' };
      });
      check(mosaico.n === 8 && mosaico.unicos === 8 && mosaico.neutros, `${tag}: campo com 8 fotos reais diferentes, de nome neutro (${JSON.stringify(mosaico)})`);
      check(/CellaVision/.test(mosaico.credito) && /CC BY 4\.0/.test(mosaico.credito), `${tag}: o campo de fotos tem crédito e licença`);
      await f.locator('.mc-tile').first().click();
      await f.waitForSelector('.mc-opcoes .mc-alt');
      check((await f.locator('.mc-opcoes .mc-alt').count()) === 5, `${tag}: tocar numa foto abre os 5 tipos`);
      await f.locator('.mc-opcoes .mc-alt').first().click();
      await f.waitForSelector('.mc-tile .mc-tile-nome');
      check(((await f.textContent('.mc-progresso')) || '').startsWith('1 de 8'), `${tag}: foto marcada no campo, com o nome do tipo`);
      check(await semRolagem(f), `${tag}: campo de fotos sem rolagem horizontal`);
      await axeGate(f, `${tag} microscópio campo de fotos`);
      if (process.env.CAPTURAS) await app.page.screenshot({ path: require('path').join(process.env.CAPTURAS, `micro-fotos-${viewport.width}-${process.env.E2E_TEMA || 'light'}.png`) });
      await f.click('.mc-voltar');

      // contagem diferencial
      await f.waitForSelector('.mc-inicio');
      await f.click('[data-modo="contagem"]');
      await f.waitForSelector('.mc-contador .mc-tecla');
      await f.locator('g[role="button"]').first().press('Enter');
      await f.locator('.mc-tecla').first().click();
      check(((await f.textContent('.mc-progresso')) || '').startsWith('1 de 100'), `${tag}: o contador soma a célula tocada`);
      await f.click('.mc-voltar');

      // caso clínico
      await f.waitForSelector('.mc-inicio');
      await f.click('.mc-missao button');
      await f.waitForSelector('.mc-caso h2');
      check(((await f.textContent('.mc-progresso')) || '').includes('de 50'), `${tag}: o caso pede 50 leucócitos`);
      await f.click('.mc-voltar');

      // áreas M2 a M4: seletor, uma estrutura por vez e caso clínico
      for (const [area, nomeArea] of [['parasitologia', 'Parasitologia'], ['urinalise', 'Urinálise'], ['microbiologia', 'Microbiologia']]) {
        await f.waitForSelector('.mc-areas');
        await f.click(`.mc-area[data-area="${area}"]`);
        await f.waitForSelector('[data-modo="area-uma"]');
        check((await f.getAttribute(`.mc-area[data-area="${area}"]`, 'aria-pressed')) === 'true', `${tag}: ${nomeArea} selecionada (aria-pressed)`);
        await f.click('[data-modo="area-uma"]');
        await f.waitForSelector('.mc-ocular svg.mc-retrato, .mc-ocular img.mc-foto');
        const leg = (await f.textContent('.mc-quadro figcaption')) || '';
        const foto = (await f.locator('.mc-ocular img.mc-foto').count()) > 0;
        check(foto ? /Foto real/.test(leg) && /Licença/.test(leg) && !/commons\.wikimedia/.test(await f.innerHTML('.mc-quadro figcaption')) : /escala/.test(leg) && /Referência:/.test(leg),
          `${tag}: ${nomeArea}: ${foto ? 'foto real com autor e licença, sem o link que entrega a resposta' : 'desenho em escala com a referência'} (${leg.slice(0, 60)})`);
        check((await f.locator('.mc-opcoes .mc-alt').count()) === 4, `${tag}: ${nomeArea}: quatro alternativas`);
        await f.locator('.mc-opcoes .mc-alt').first().click();
        await f.waitForSelector('.mc-alt.mc-certa');
        check(((await f.textContent('.mc-guia-fala')) || '').length > 60, `${tag}: ${nomeArea}: a Guia explica as pistas`);
        check(await semRolagem(f), `${tag}: ${nomeArea}: sem rolagem horizontal`);
        if (area === 'parasitologia') await axeGate(f, `${tag} microscópio ${area}`);
        await f.click('.mc-voltar');
        await f.waitForSelector('[data-modo="area-casos"]');
        await f.click('[data-modo="area-casos"]');
        await f.waitForSelector('[data-caso]');
        check((await f.locator('[data-caso]').count()) === 3, `${tag}: ${nomeArea}: três casos clínicos`);
        await f.locator('[data-caso]').first().click();
        await f.waitForSelector('.mc-caso h2');
        await f.locator('.mc-opcoes .mc-alt').first().click();
        await f.waitForSelector('.mc-alt.mc-certa');
        check(((await f.textContent('.mc-guia-fala')) || '').length > 60, `${tag}: ${nomeArea}: o caso traz a explicação`);
        await f.click('.mc-voltar');
        await f.waitForSelector('[data-caso]');
        await f.click('.mc-voltar');
      }
      if (process.env.CAPTURAS) {
        await f.click('.mc-area[data-area="parasitologia"]');
        await f.click('[data-modo="area-uma"]');
        await f.waitForSelector('.mc-ocular svg.mc-retrato, .mc-ocular img.mc-foto');
        await app.page.screenshot({ path: require('path').join(process.env.CAPTURAS, `micro-area-${viewport.width}-${process.env.E2E_TEMA || 'light'}.png`) });
        // Procura uma imagem em foto real na rodada (as áreas têm fotos em parte das estruturas).
        for (let i = 0; i < 10 && !(await f.locator('.mc-ocular img.mc-foto').count()); i++) {
          await f.locator('.mc-opcoes .mc-alt').first().click();
          await f.locator('.mc-proxima').click();
          await f.waitForSelector('.mc-ocular svg.mc-retrato, .mc-ocular img.mc-foto');
        }
        if (await f.locator('.mc-ocular img.mc-foto').count()) {
          await f.waitForFunction(() => { const i = document.querySelector('.mc-ocular img.mc-foto'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 8000 }).catch(() => {});
          await app.page.waitForTimeout(500);
          await app.page.screenshot({ path: require('path').join(process.env.CAPTURAS, `micro-areafoto-${viewport.width}-${process.env.E2E_TEMA || 'light'}.png`) });
        }
        await f.click('.mc-voltar');
      }
      await f.click('.mc-area[data-area="hematologia"]');

      // submódulo Lâminas e célula
      await f.waitForSelector('.mc-link-laminas');
      await f.click('.mc-link-laminas');
      await f.waitForSelector('.la-abas', { timeout: 15000 });
      check(((await f.textContent('.lm-titulo')) || '').includes('Lâminas'), `${tag}: Lâminas e célula abre dentro do Microscópio`);
      check(app.calls.external.length === externasAntes, `${tag}: nenhuma chamada a outro domínio`);
      check(app.errors.length === 0, `${tag}: sem erros no console (${app.errors.join(' | ')})`);
    } finally {
      await app.close();
    }
  }
};
