/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * guia-coletas.e2e.js — X4 (docs/PLANO_EXTRATOR.md): a Guia aberta dentro de um módulo manda o módulo em uso (o servidor
 * busca os trechos das coletas daquele módulo) e mostra a fonte de uma coleta como link para a página de origem — só
 * para host da lista fixa de assistant-sources.js; endereço fora da lista vira texto.
 */
const { startApp, check } = require('./harness');

module.exports = async function guiaColetas() {
  const pedidos = [];
  const app = await startApp({
    role: 'member',
    viewport: { width: 375, height: 812 },
    workerHandlers: {
      apiGetFeatureFlags: () => ({ success: true, flags: { chatbot_enabled: true } }),
      apiAssistantChat: (args) => {
        pedidos.push(args[1] || {});
        return {
          success: true, source: 'ai',
          reply: 'O paracetamol é analgésico e antipirético.\n\n(Fontes: seção Paracetamol (chebi))',
          sources: [
            { source: 'coleta/substancias/chebi/0a/0a11aa22bb33cc44', section: 'Paracetamol (chebi)', url: 'https://www.ebi.ac.uk/chebi/CHEBI:46195' },
            { source: 'coleta/normas/gov-br/1b/1b22', section: 'Página de fora', url: 'https://evil.example/phish' },
          ],
          actions: [], suggestions: [],
        };
      },
    },
  });
  try {
    await app.login();
    await app.openModule('lab');
    const page = app.page;
    await page.waitForSelector('#lia-launcher:not(.hidden)');
    await page.click('#lia-launcher');
    await page.fill('#lia-input', 'o que é paracetamol?');
    await page.press('#lia-input', 'Enter');
    await page.waitForSelector('#lia-log .lia-sources');
    check(pedidos.length === 1 && pedidos[0].context && pedidos[0].context.module === 'lab', `a pergunta leva o módulo em uso (${JSON.stringify(pedidos[0] && pedidos[0].context)})`);
    const links = await page.$$eval('#lia-log .lia-sources a', (as) => as.map((a) => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel'), target: a.getAttribute('target'), texto: a.textContent })));
    check(links.length === 1 && links[0].href === 'https://www.ebi.ac.uk/chebi/CHEBI:46195' && /noopener/.test(links[0].rel) && links[0].target === '_blank',
      `fonte da coleta vira link para a página de origem (${JSON.stringify(links)})`);
    check(/Fonte externa · Paracetamol \(chebi\)/.test(links[0] ? links[0].texto : ''), 'rótulo legível, sem o caminho interno');
    const textos = await page.$$eval('#lia-log .lia-sources li', (lis) => lis.map((li) => li.textContent));
    check(textos.some((t) => /Página de fora/.test(t)) && !(await page.$('#lia-log .lia-sources a[href*="evil"]')), 'host fora da lista fica só como texto');
    check(app.errors.length === 0, `sem erro de JavaScript (${app.errors.join(' | ')})`);
  } finally { await app.close(); }
};
