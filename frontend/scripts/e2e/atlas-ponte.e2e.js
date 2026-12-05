/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-ponte.e2e.js — modo Substâncias (ponte substância → alvo → célula → órgão).
 *  - O link #ponte=<InChIKey> do AAS abre o modo e mostra COX-1/COX-2 como inibidor (ChEMBL);
 *  - trilha de etapas com contadores; plaquetas entre as células da COX-1; órgãos com "Ver no 3D";
 *  - órgãos acesos no 3D (cor diferente da original) e apagados ao sair do modo;
 *  - busca por nome; alvos de 44 px; sem erro de JavaScript nem violação de CSP.
 * CAPTURAS=1 grava docs/atlas-ponte/capturas/ (375 e 1280, claro e escuro) para o portão visual.
 */
const path = require('path');
const fs = require('fs');
const { startApp, check } = require('./harness');

const AAS = 'BSYNRYMUTXBXSQ-UHFFFAOYSA-N';
const SAIDA = path.join(__dirname, '..', '..', '..', 'docs', 'atlas-ponte', 'capturas');

async function cenario(viewport, theme, capturar) {
  const rotulo = `${viewport.width}px/${theme}`;
  const app = await startApp({ role: 'member', viewport, theme });
  const csp = [];
  app.page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) csp.push(m.text()); });
  try {
    await app.login();
    const frame = await app.openModule('anatomia');
    await frame.waitForFunction(() => !!window.__atlasInternals && !!window.AtlasShell, null, { timeout: 60000 });
    await frame.evaluate((ik) => { window.location.hash = `ponte=${ik}`; }, AAS);
    await frame.waitForSelector('.ponte-trilha button[aria-current="step"]', { timeout: 30000 });
    const estado = await frame.evaluate(() => ({
      modo: document.querySelector('.ponte') !== null,
      alvos: [...document.querySelectorAll('.ponte-etapa .ponte-nome')].map((e) => e.textContent),
      acoes: document.querySelector('.ponte-etapa')?.textContent || '',
      trilha: [...document.querySelectorAll('.ponte-trilha button')].map((b) => b.textContent),
      status: document.querySelector('.ponte-status')?.textContent || ''
    }));
    check(estado.modo, `${rotulo}: #ponte= abre o modo Substâncias`);
    check(estado.alvos.some((t) => /^PTGS1 · prostaglandina/.test(t)) && estado.alvos.some((t) => /^PTGS2 · prostaglandina/.test(t)), `${rotulo}: AAS → COX-1 e COX-2 (${estado.alvos.join(' | ')})`);
    check(/inibidor \(ChEMBL\)/.test(estado.acoes), `${rotulo}: ação em português com a fonte`);
    check(estado.trilha.length === 4 && /Alvos/.test(estado.trilha[1]), `${rotulo}: trilha com 4 etapas e contadores (${estado.trilha.join(' › ')})`);
    await frame.waitForFunction(() => /estrutura\(s\) acesa\(s\) no 3D/.test(document.querySelector('.ponte-status')?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
    const st = await frame.evaluate(() => document.querySelector('.ponte-status')?.textContent || '');
    check(/estrutura\(s\) acesa\(s\) no 3D/.test(st), `${rotulo}: órgãos acesos no 3D, com aviso do que aconteceu (${st})`);
    const ingles = await frame.evaluate(() => /synthase|receptor\b|protein\b/i.test(document.querySelector('.ponte-etapa')?.textContent || ''));
    check(!ingles, `${rotulo}: nada em inglês na lista de alvos`);

    // Escala nano: estrutura atômica da COX-1 (PDB) desenhada no canvas próprio.
    const abriu = await frame.evaluate(() => {
      const linha = [...document.querySelectorAll('.ponte-etapa .ponte-linha')].find((l) => /^PTGS1 ·/.test(l.querySelector('.ponte-nome')?.textContent || ''));
      const b = [...(linha?.querySelectorAll('button') || [])].find((x) => x.textContent === 'Ver estrutura atômica');
      if (b) b.click();
      return !!b;
    });
    check(abriu, `${rotulo}: COX-1 tem o botão "Ver estrutura atômica"`);
    await frame.waitForSelector('.ponte-atomico-tela', { timeout: 30000 }).catch(() => {});
    const atom = await frame.evaluate(() => {
      const c = document.querySelector('.ponte-atomico-tela');
      if (!c) return { ok: false, pintados: 0, leg: document.querySelector('[data-ponte-atomico]')?.textContent || '' };
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let pintados = 0;
      for (let i = 3; i < d.length; i += 16) if (d[i] > 0) pintados++;
      const leg = document.querySelector('.ponte-atomico-fig figcaption')?.textContent || '';
      const giro = [...document.querySelectorAll('.ponte-atomico-fig button')].find((x) => /Girar sozinho/.test(x.textContent));
      return { ok: true, pintados, leg, giro: !!giro && giro.getBoundingClientRect().height >= 44, ingles: /X-ray|electron microscopy|ligand\b/i.test(leg) };
    });
    check(atom.ok && atom.pintados > 200, `${rotulo}: estrutura atômica desenhada (${atom.pintados} px)`);
    check(/PDB/.test(atom.leg) && !atom.ingles, `${rotulo}: legenda com código PDB e método em português (${atom.leg.slice(0, 120)})`);
    check(atom.giro, `${rotulo}: botão "Girar sozinho" com 44 px`);
    if (capturar) {
      fs.mkdirSync(SAIDA, { recursive: true });
      await frame.evaluate(() => document.querySelector('.ponte-atomico-fig')?.scrollIntoView({ block: 'center' }));
      await app.page.screenshot({ path: path.join(SAIDA, `ponte-atomico-${viewport.width}-${theme === 'dark' ? 'escuro' : 'claro'}.png`) });
    }

    await frame.evaluate(() => document.querySelectorAll('.ponte-trilha button')[2].click());
    const celulas = await frame.evaluate(() => [...document.querySelectorAll('.ponte-etapa .ponte-nome')].map((e) => e.textContent));
    check(celulas.includes('plaquetas'), `${rotulo}: plaquetas entre as células (${celulas.slice(0, 5).join(', ')})`);

    await frame.evaluate(() => document.querySelectorAll('.ponte-trilha button')[3].click());
    const orgaos = await frame.evaluate(() => ({ n: document.querySelectorAll('.ponte-etapa .ponte-linha').length, ver: document.querySelectorAll('.ponte-ver').length }));
    check(orgaos.n > 0 && orgaos.ver > 0, `${rotulo}: órgãos listados com "Ver no 3D" (${orgaos.n}, ${orgaos.ver} no 3D)`);
    const alvosToque = await frame.evaluate(() => [...document.querySelectorAll('.ponte-trilha button, .ponte-ver')].every((b) => b.getBoundingClientRect().height >= 44));
    check(alvosToque, `${rotulo}: botões com 44 px`);

    if (capturar) {
      fs.mkdirSync(SAIDA, { recursive: true });
      await app.page.screenshot({ path: path.join(SAIDA, `ponte-orgaos-${viewport.width}-${theme === 'dark' ? 'escuro' : 'claro'}.png`) });
      await frame.evaluate(() => document.querySelectorAll('.ponte-trilha button')[1].click());
      await app.page.screenshot({ path: path.join(SAIDA, `ponte-alvos-${viewport.width}-${theme === 'dark' ? 'escuro' : 'claro'}.png`) });
    }

    const busca = await frame.evaluate(async () => {
      const c = document.getElementById('ponte-busca');
      c.value = 'cafe';
      c.dispatchEvent(new Event('input'));
      return [...document.querySelectorAll('.ponte-opcao')].map((b) => b.textContent);
    });
    check(busca.length > 0, `${rotulo}: busca por nome (${busca.slice(0, 3).join(', ')})`);

    await frame.evaluate(() => window.AtlasShell.setMode('explorar'));
    check(csp.length === 0, `${rotulo}: sem violação de CSP (${csp.join(' | ')})`);
    check(app.errors.length === 0, `${rotulo}: sem erro de JavaScript (${app.errors.join(' | ')})`);
  } finally { await app.close(); }
}

module.exports = async function atlasPonte() {
  const capturar = process.env.CAPTURAS === '1';
  await cenario({ width: 1280, height: 800 }, 'light', capturar);
  await cenario({ width: 375, height: 740 }, 'dark', capturar);
  if (capturar) {
    await cenario({ width: 1280, height: 800 }, 'dark', true);
    await cenario({ width: 375, height: 740 }, 'light', true);
  }
};
