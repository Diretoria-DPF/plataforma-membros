/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * laminas-sangue.e2e.js — aba "Células do sangue" do módulo Lâminas e célula (Atlas celular, sangue): a árvore da
 * hematopoese mostra as 22 células, tocar numa abre a ficha com a linhagem até a célula-tronco, as organelas, as
 * referências, a foto real do Human Protein Atlas com legenda e crédito, e os créditos; nenhuma chamada a outro domínio.
 */
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

const FLAGS = () => ({ success: true, flags: { home_v2_enabled: true } });

async function abrirLaminas(app) {
  const page = app.page;
  await page.evaluate(() => window.App.showPanel('panel-home'));
  await page.waitForSelector('#panel-home[data-v3="1"] .v3-subject', { timeout: 15000 });
  const idx = await page.$$eval('.v3-subject', (n) => n.findIndex((x) => (x.textContent || '').includes('Microscópio')));
  await page.locator('.v3-subject').nth(idx).click();
  const h = await page.waitForSelector('#learn-frames iframe[src*="modulos/microscopio/"]:not(.hidden)', { timeout: 15000 });
  const f = await h.contentFrame();
  // Lâminas e célula é submódulo do Microscópio.
  await f.waitForSelector('.mc-link-laminas', { timeout: 15000 });
  await f.click('.mc-link-laminas');
  await f.waitForSelector('.la-abas', { timeout: 15000 });
  return f;
}

module.exports = async function laminasSangue() {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    const app = await startApp({ role: 'member', viewport, workerHandlers: { apiGetFeatureFlags: FLAGS } });
    try {
      await app.login();
      const f = await abrirLaminas(app);
      const tag = viewport.width + 'px';
      const externasAntes = app.calls.external.length;
      await f.click('[data-aba="sangue"]');
      await f.waitForSelector('.sg-arvore', { timeout: 15000 });
      const n = await f.locator('.sg-celula').count();
      check(n === 22, `${tag}: a árvore mostra as 22 células (${n})`);
      check((await f.textContent('#sg-ficha-titulo')) === 'Hemácia (eritrócito)', `${tag}: começa pela hemácia`);
      // C2: a célula por dentro. Hemácia madura sem núcleo; membrana à vista.
      const hem = await f.evaluate(() => {
        const g = (id) => document.querySelector(`.sg-por-dentro [data-id="${id}"]`);
        return { tem: !!document.querySelector('.sg-por-dentro svg'), nucleoOculto: g('nucleo') && g('nucleo').classList.contains('la-oculta'), membrana: g('membrana') && !g('membrana').classList.contains('la-oculta') };
      });
      check(hem.tem && hem.nucleoOculto && hem.membrana, `${tag}: hemácia por dentro sem núcleo e com membrana (${JSON.stringify(hem)})`);
      await f.click('[data-celula="neutrofilo"]');
      const ficha = await f.evaluate(() => ({
        titulo: document.getElementById('sg-ficha-titulo').textContent,
        trilha: Array.from(document.querySelectorAll('.sg-trilha li')).map((li) => li.textContent),
        orgs: Array.from(document.querySelectorAll('.sg-chip')).map((x) => x.textContent),
        termo: (document.querySelector('.sg-referencias a') || {}).textContent,
        creditos: (document.querySelector('.sg-creditos') || {}).textContent || '',
      }));
      check(ficha.titulo === 'Neutrófilo', `${tag}: tocar abre a ficha do neutrófilo (${ficha.titulo})`);
      check(ficha.trilha[0] === 'Célula-tronco hematopoética' && ficha.trilha[ficha.trilha.length - 1] === 'Neutrófilo', `${tag}: a linhagem vai da célula-tronco ao neutrófilo (${ficha.trilha.join(' → ')})`);
      check(ficha.orgs.some((o) => /azurófilo/.test(o)), `${tag}: mostra os grânulos azurófilos`);
      check(await f.evaluate(() => document.querySelector('.sg-por-dentro [data-id="nucleo"]').classList.contains('sg-org-destaque')), `${tag}: no neutrófilo o núcleo aparece em destaque`);
      await f.focus('.sg-por-dentro [data-id="nucleo"]');
      await app.page.keyboard.press('Enter');
      check(/Núcleo/.test(await f.textContent('.sg-org-perfil')), `${tag}: o núcleo, ativado pelo teclado, mostra a função`);
      check(/CL:0000775/.test(ficha.termo || ''), `${tag}: cita o termo da Cell Ontology (${ficha.termo})`);
      check(/Cell Ontology/.test(ficha.creditos) && /Gene Ontology/.test(ficha.creditos), `${tag}: créditos das ontologias`);
      await f.evaluate(() => document.querySelector('.sg-foto').scrollIntoView({ block: 'center' })); // a foto é lazy
      await f.waitForFunction(() => { const i = document.querySelector('.sg-foto img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 15000 });
      const foto = await f.evaluate(() => ({
        legenda: document.querySelector('.sg-foto-legenda').textContent,
        credito: document.querySelector('.sg-foto-credito').textContent,
        links: Array.from(document.querySelectorAll('.sg-foto-credito a')).map((a) => a.href),
      }));
      check(/mieloperoxidase/.test(foto.legenda), `${tag}: foto real do neutrófilo com legenda (${foto.legenda})`);
      check(/Human Protein Atlas/.test(foto.credito) && foto.links.some((h) => h.includes('proteinatlas.org')) && foto.links.some((h) => h.includes('creativecommons.org/licenses/by/4.0')) && foto.links.some((h) => /v\d+\.proteinatlas\.org/.test(h)), `${tag}: crédito do HPA com licença CC BY 4.0, link da imagem na versão do atlas`);
      check(/Human Protein Atlas/.test(ficha.creditos), `${tag}: o rodapé de créditos cita o HPA`);
      await f.locator('.sg-trilha .sg-link').first().click();
      check((await f.textContent('#sg-ficha-titulo')) === 'Célula-tronco hematopoética', `${tag}: a linhagem é navegável`);
      await axeGate(f, `lâminas, células do sangue ${tag}`);
      const externas = app.calls.external.slice(externasAntes);
      check(externas.length === 0, `${tag}: nenhuma chamada a outro domínio`);
      check(app.errors.length === 0, `${tag}: sem erros de JavaScript (${app.errors.join(' | ')})`);
    } finally {
      await app.close();
    }
  }
};
