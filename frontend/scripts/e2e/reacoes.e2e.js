/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * reacoes.e2e.js — tela Reações químicas do Laboratório: abre pela bancada, lista por classe com busca, abre uma
 * reação com as estruturas desenhadas pelo RDKit e os grupos funcionais, mostra o que muda e anda pelas etapas.
 * Os desenhos vêm prontos de reacoes/desenhos/<id>.json: nenhuma chamada externa (o RDKit não roda no navegador).
 */
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

module.exports = async function reacoes() {
  for (const viewport of [{ width: 375, height: 812 }, { width: 1280, height: 800 }]) {
    const app = await startApp({ role: 'member', viewport });
    try {
      await app.login();
      const lab = await app.openModule('lab');
      await lab.waitForSelector('#btnOpenReacoes', { state: 'attached', timeout: 20000 });
      const externasAntes = app.calls.external.length; // a bancada já busca a imagem do reagente selecionado
      await lab.evaluate(() => window.abrirReacoes());
      await lab.waitForSelector('.rq-lista', { timeout: 20000 });
      const tag = viewport.width + 'px';
      const n = await lab.locator('.rq-card').count();
      check(n >= 30, `${tag}: a lista mostra pelo menos 30 reações (${n})`);
      await lab.fill('#rq-busca', 'aspirina');
      const filtradas = await lab.locator('.rq-card').count();
      check(filtradas >= 1 && filtradas < n, `${tag}: a busca filtra (${filtradas})`);
      await lab.fill('#rq-busca', '');
      const respostas = [];
      app.page.on('response', (r) => { if (/\/reacoes\/desenhos\//.test(r.url())) respostas.push(`${r.status()} ${r.url().split('/reacoes/')[1]}`); });
      app.page.on('requestfailed', (r) => { if (/\/reacoes\/desenhos\//.test(r.url())) respostas.push(`falhou ${r.failure() && r.failure().errorText} ${r.url().split('/reacoes/')[1]}`); });
      await lab.locator('[data-reacao="sintese-aas"]').click();
      const desenhou = await lab.waitForSelector('.rq-equacao .rq-estrutura svg', { timeout: 30000 }).then(() => true, () => false);
      if (!desenhou) {
        const aviso = await lab.evaluate(() => (document.querySelector('.rq-reacao') || document.body).textContent.slice(0, 160));
        check(false, `${tag}: os desenhos não apareceram (respostas: ${respostas.join('; ') || 'nenhuma'}; tela: ${aviso})`);
        continue;
      }
      const info = await lab.evaluate(() => ({
        desenhos: document.querySelectorAll('.rq-equacao .rq-estrutura svg').length,
        grupos: Array.from(document.querySelectorAll('.rq-equacao .rq-grupo')).map((g) => g.textContent),
        somem: Array.from(document.querySelectorAll('.rq-muda .rq-grupo')).map((g) => g.textContent),
        etapa: (document.querySelector('.rq-etapa-num') || {}).textContent,
      }));
      check(info.desenhos === 4, `${tag}: as 4 espécies da síntese do AAS aparecem desenhadas (${info.desenhos})`);
      check(info.grupos.some((g) => /Fenol/.test(g)) && info.grupos.some((g) => /Éster/.test(g)), `${tag}: os grupos fenol e éster aparecem (${info.grupos.join(', ')})`);
      check(info.somem.some((g) => /Fenol/.test(g)), `${tag}: "o que muda" mostra o fenol sumindo`);
      check(info.etapa === 'Etapa 1 de 3', `${tag}: começa na etapa 1 de 3 (${info.etapa})`);
      await lab.click('.rq-etapa-nav .lm-btn');
      check((await lab.textContent('.rq-etapa-num')) === 'Etapa 2 de 3', `${tag}: "Próxima" avança a etapa`);
      await axeGate(lab, `reações ${tag} (síntese do AAS)`);
      // 3D: "Antes e depois" abre o ácido salicílico e o AAS lado a lado; a página não viola a CSP; Esc fecha e devolve o foco.
      await lab.evaluate(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + (e.blockedURI || ''))); });
      check((await lab.locator('.rq-ver3d').count()) >= 3, `${tag}: as espécies moleculares têm "Ver em 3D"`);
      await lab.click('.rq-antes-depois');
      await lab.waitForSelector('.rq-3d-fundo[data-pronto="1"]', { timeout: 20000 });
      const tres = await lab.evaluate(() => ({
        titulo: document.getElementById('rq-3d-titulo').textContent,
        canvas: Array.from(document.querySelectorAll('.rq-3d-area canvas')).filter((c) => c.width > 0 && c.height > 0).length,
        legenda: Array.from(document.querySelectorAll('.rq-3d-legenda li')).map((li) => li.textContent),
        foco: document.activeElement && document.activeElement.textContent,
        csp: window.__csp,
      }));
      check(/ácido 2-hidroxibenzoico/.test(tres.titulo) && /acetilsalicílico|2-acetoxibenzoico/.test(tres.titulo), `${tag}: "antes e depois" mostra o ácido salicílico e o AAS (${tres.titulo})`);
      check(tres.canvas === 2, `${tag}: dois modelos 3D desenhados (${tres.canvas})`);
      check(tres.legenda.some((x) => /carbono/.test(x)) && tres.legenda.some((x) => /oxigênio/.test(x)), `${tag}: legenda das cores dos elementos (${tres.legenda.join(', ')})`);
      check(tres.foco === 'Fechar', `${tag}: o foco vai para "Fechar" ao abrir`);
      await lab.click('.rq-3d-estilo:nth-child(2)');
      check((await lab.getAttribute('.rq-3d-estilo:nth-child(2)', 'aria-pressed')) === 'true', `${tag}: troca o estilo do modelo`);
      await axeGate(lab, `reações ${tag} (janela 3D)`);
      await lab.press('.rq-3d-fechar', 'Escape');
      check((await lab.locator('.rq-3d-fundo').count()) === 0, `${tag}: Esc fecha a janela 3D`);
      check(await lab.evaluate(() => document.activeElement && document.activeElement.classList.contains('rq-antes-depois')), `${tag}: o foco volta ao botão que abriu`);
      const csp = await lab.evaluate(() => window.__csp);
      check(csp.length === 0, `${tag}: o 3D não viola a CSP da página (${csp.join(' | ')})`);
      const externas = app.calls.external.slice(externasAntes);
      check(externas.length === 0, `${tag}: a tela de reações não chama outro domínio (${externas.map((c) => c.url).slice(0, 2).join(', ')})`);
      const erros = app.errors.filter((e) => !/favicon/.test(e));
      check(erros.length === 0, `${tag}: sem erros de JavaScript (${erros.join(' | ')})`);
    } finally {
      await app.close();
    }
  }
};
