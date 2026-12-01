/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * lab-processo.e2e.js — painel do processo (plano Q4) na aba "Processo" da bancada: depois de adicionar o ácido
 * salicílico e aquecer, mostra a espécie com a quantidade e os grupos funcionais (ácido carboxílico e fenol), o gráfico
 * de temperatura e a linha do tempo com o grupo que apareceu. Sem chamada a outro domínio vinda do painel, sem erro e axe.
 */
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

module.exports = async function labProcesso() {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 375, height: 812 }]) {
    const app = await startApp({ role: 'member', viewport });
    const tag = viewport.width + 'px';
    try {
      await app.login();
      const lab = await app.openModule('lab');
      await lab.waitForSelector('#lpProcesso', { state: 'attached', timeout: 15000 });
      check((await lab.textContent('[data-tab="tabLog"]')).includes('Processo'), `${tag}: a aba se chama Processo`);
      await lab.evaluate(() => { document.getElementById('qtdInput').value = '5'; window.iniciarAdicao(); });
      await lab.waitForFunction(() => window.sys.especies.size > 0, null, { timeout: 5000 });
      await lab.evaluate(() => window.setModoTermico('aquecendo'));
      await lab.waitForTimeout(1600);
      await lab.evaluate(() => { window.switchRightTab('tabLog'); if (window.innerWidth < 640) window.setMobileView('analise'); });
      await lab.waitForFunction(() => document.querySelectorAll('#lpProcesso .lp-especie').length > 0 && document.querySelector('#lpProcesso .lp-grafico polyline'), null, { timeout: 5000 });
      const p = await lab.evaluate(() => ({
        especies: Array.from(document.querySelectorAll('#lpProcesso .lp-especie')).map((li) => li.textContent),
        grupos: Array.from(document.querySelectorAll('#lpProcesso > .lp-chips .lp-chip')).map((x) => x.textContent),
        eventos: Array.from(document.querySelectorAll('#lpProcesso .lp-evento')).map((x) => x.textContent),
        rotulo: document.querySelector('#lpProcesso .lp-grafico').getAttribute('aria-label'),
        linhas: document.querySelectorAll('#lpProcesso .lp-grafico polyline').length,
      }));
      check(p.especies.some((t) => /Ácido Salicílico/.test(t) && /mmol/.test(t)), `${tag}: mostra o ácido salicílico com a quantidade (${p.especies.join(' | ')})`);
      check(p.grupos.some((g) => /Ácido carboxílico/.test(g)) && p.grupos.some((g) => /Fenol/.test(g)), `${tag}: grupos presentes: ácido carboxílico e fenol (${p.grupos.join(', ')})`);
      check(p.eventos.some((e) => /Aparece: Fenol/.test(e)), `${tag}: a linha do tempo registra o fenol aparecendo (${p.eventos.slice(0, 3).join(' | ')})`);
      check(p.linhas >= 1 && /temperatura variou/.test(p.rotulo), `${tag}: gráfico de temperatura com descrição para leitor de tela (${p.rotulo})`);
      await axeGate(lab, `laboratório ${tag} (aba Processo)`);
      check(app.errors.length === 0, `${tag}: sem erro de JavaScript (${app.errors.join(' | ')})`);
    } finally { await app.close(); }
  }
};
