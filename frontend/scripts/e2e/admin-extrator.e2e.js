/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * admin-extrator.e2e.js — cartão "Extrator de dados" no painel admin de IA (X3; admin-extrator.js):
 *  - o admin vê chaves (só o final e o uso), modelos gratuitos e a fila;
 *  - adicionar chave manda a chave uma vez e o campo fica vazio; ela nunca aparece na tela;
 *  - pedir coleta e cancelar o que está na fila; status em português;
 *  - alvos de 44 px, sem rolagem horizontal, sem erro de JavaScript, sem violação de CSP; 375 e 1280 px.
 * Com CAPTURAS=1 grava as capturas do portão visual em docs/extrator/capturas/ (claro e escuro).
 */
const fs = require('fs');
const path = require('path');
const { startApp, check } = require('./harness');

const SAIDA = path.join(__dirname, '..', '..', '..', 'docs', 'extrator', 'capturas');
const CHAVE = 'gsk_' + 'z'.repeat(40) + 'K9QX';

function servidor() {
  const estado = {
    chaves: [
      { id: 'c1', provedor: 'groq', final: 'A1B2', ativa: true, chamadas: 128, tokens: 214000, erros: 3, criadaEm: '2026-12-01T10:00:00Z', ultimoUso: '2026-12-04T09:00:00Z' },
      { id: 'c2', provedor: 'gemini', final: 'Q7RT', ativa: false, chamadas: 0, tokens: 0, erros: 0, criadaEm: '2026-12-02T10:00:00Z', ultimoUso: null },
    ],
    pedidos: [
      { id: 12, colecao: 'normas', urls: ['https://www.gov.br/anvisa/x'], limite: 10, status: 'concluido', criadoEm: '2026-12-03T12:00:00Z', resultado: { ok: 8, pulados: 1, bloqueados: 0, erros: 1, mensagem: '' } },
      { id: 13, colecao: 'literatura', urls: [], limite: 50, status: 'na_fila', criadoEm: '2026-12-04T08:00:00Z', resultado: null },
    ],
    recebidas: [],
  };
  let prox = 14;
  const handlers = {
    apiAdminExtratorPainel: () => ({
      success: true, cadastroLigado: true, actionsLigado: true,
      provedores: ['groq', 'openrouter', 'gemini', 'workers-ai'], colecoes: ['literatura', 'normas', 'substancias'],
      chaves: estado.chaves, pedidos: estado.pedidos.slice().reverse(),
      modelos: { groq: ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b'], openrouter: ['meta-llama/llama-3.3-70b-instruct:free'] },
      modelosEm: '2026-12-04T09:10:00Z',
    }),
    apiAdminExtratorAdicionarChave: (args) => {
      const i = args[1] || {};
      estado.recebidas.push(i.chave);
      estado.chaves.push({ id: 'c' + prox++, provedor: i.provedor, final: String(i.chave).slice(-4), ativa: true, chamadas: 0, tokens: 0, erros: 0 });
      return { success: true };
    },
    apiAdminExtratorAlterarChave: (args) => {
      const i = args[1] || {};
      const c = estado.chaves.find((x) => x.id === i.id);
      if (i.acao === 'remover') estado.chaves = estado.chaves.filter((x) => x.id !== i.id);
      else if (c) c.ativa = i.acao === 'ligar';
      return { success: true };
    },
    apiAdminExtratorPedir: (args) => {
      const i = args[1] || {};
      estado.pedidos.push({ id: prox++, colecao: i.colecao, urls: i.urls, limite: i.limite, agente: i.agente, status: 'na_fila', criadoEm: new Date().toISOString(), resultado: null });
      return { success: true };
    },
    apiAdminExtratorCancelar: (args) => {
      const p = estado.pedidos.find((x) => x.id === (args[1] || {}).id);
      if (p) p.status = 'cancelado';
      return { success: true };
    },
  };
  return { estado, handlers };
}

async function cenario(viewport, theme, capturar) {
  const { estado, handlers } = servidor();
  const app = await startApp({ role: 'admin', viewport, theme, workerHandlers: handlers });
  const rot = `${viewport.width}px/${theme}`;
  const { page } = app;
  const csp = [];
  await app.context.exposeBinding('__e2eCspExtrator', (src, v) => { csp.push(v); });
  await app.context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => { try { window.__e2eCspExtrator(e.effectiveDirective + ' ' + e.blockedURI); } catch (err) { /* sem binding */ } });
  });
  try {
    await app.login();
    await page.click('#btn-enter-admin-mode');
    await app.showPanel('panel-admin-ai');
    await page.waitForSelector('#admin-extrator .extrator-item');
    const texto = await page.textContent('#admin-extrator-card');
    check(/Groq/.test(texto) && /…A1B2 · 128 chamadas · 214\.000 tokens · 3 erros/.test(texto), `${rot}: chave com o final e o uso`);
    check(/desligada/.test(texto), `${rot}: chave desligada aparece como desligada`);
    check(/Modelos gratuitos/.test(texto) && /Groq \(2 modelos\)/.test(texto), `${rot}: modelos gratuitos por provedor`);
    check(/#12 · Normas/.test(texto) && /Concluída/.test(texto) && /8 itens guardados · 1 sem mudança · 1 erro/.test(texto), `${rot}: coleta concluída com o resumo`);
    check(/#13 · Literatura/.test(texto) && /Na fila/.test(texto), `${rot}: pedido na fila`);
    check(!/em revis[aã]o|planejad|pendente/i.test(texto), `${rot}: nenhum termo de bastidor`);
    if (capturar) {
      await page.locator('#admin-extrator-card').scrollIntoViewIfNeeded();
      // Só para a captura de um elemento alto: cabeçalho e menu fixos sairiam carimbados por cima do cartão.
      await page.evaluate(() => {
        const card = document.getElementById('admin-extrator-card');
        document.querySelectorAll('body *').forEach((el) => {
          const pos = getComputedStyle(el).position;
          if ((pos === 'fixed' || pos === 'sticky') && !card.contains(el) && !el.contains(card)) el.style.visibility = 'hidden';
        });
      });
      fs.mkdirSync(SAIDA, { recursive: true });
      await page.locator('#admin-extrator-card').screenshot({ path: path.join(SAIDA, `painel-${viewport.width}-${theme}.png`) });
    }

    // Adicionar chave: vai uma vez, o campo esvazia e ela não aparece em lugar nenhum da tela.
    await page.selectOption('#extrator-provedor', 'openrouter');
    await page.fill('#extrator-chave', CHAVE);
    await page.click('#admin-extrator .extrator-form button[type=submit]');
    await page.waitForFunction(() => /Chave adicionada/.test(document.getElementById('msg-admin-extrator').textContent));
    await page.waitForFunction(() => /OpenRouter/.test(document.getElementById('admin-extrator').textContent));
    check(estado.recebidas.length === 1 && estado.recebidas[0] === CHAVE, `${rot}: a chave foi enviada uma vez`);
    check(!(await page.content()).includes(CHAVE), `${rot}: a chave não fica na página (nem no campo)`);
    check((await page.inputValue('#extrator-chave')) === '', `${rot}: o campo da chave fica vazio`);

    // Ligar a chave desligada e pedir coleta.
    await page.click('button[aria-label="Ligar a chave Google Gemini terminada em Q7RT"]');
    await page.waitForFunction(() => /Chave ligada/.test(document.getElementById('msg-admin-extrator').textContent));
    await page.selectOption('#extrator-colecao', 'substancias');
    await page.fill('#extrator-urls', 'https://www.ebi.ac.uk/chebi/a\nhttps://www.ebi.ac.uk/chebi/a');
    await page.fill('#extrator-limite', '20');
    await page.click('label[for="extrator-agente"]');
    await page.click('#admin-extrator .extrator-secao:last-child .extrator-form button[type=submit]');
    await page.waitForFunction(() => /Coleta pedida/.test(document.getElementById('msg-admin-extrator').textContent));
    const novo = estado.pedidos[estado.pedidos.length - 1];
    check(novo.colecao === 'substancias' && novo.urls.length === 1 && novo.limite === 20 && novo.agente === true, `${rot}: pedido com a coleção, endereços sem repetição e limite (${JSON.stringify(novo)})`);

    // Cancelar o pedido 13 (na fila).
    await page.click('button[aria-label="Cancelar o pedido 13"]');
    await page.waitForFunction(() => /Pedido cancelado/.test(document.getElementById('msg-admin-extrator').textContent));
    check(/Cancelada/.test(await page.textContent('#admin-extrator')), `${rot}: o pedido cancelado aparece como Cancelada`);

    // Leiaute: alvos de 44 px, sem rolagem horizontal.
    const pequenos = await page.$$eval('#admin-extrator-card button, #admin-extrator-card summary, #admin-extrator-card input:not([type=checkbox]), #admin-extrator-card select, #admin-extrator-card label.extrator-marcar',
      (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 44; }).map((e) => e.textContent || e.id));
    check(pequenos.length === 0, `${rot}: alvos de 44 px (${pequenos.join(', ')})`);
    const excesso = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(excesso <= 0, `${rot}: sem rolagem horizontal (${excesso} px)`);
    check(app.errors.length === 0, `${rot}: sem erro de JavaScript (${app.errors.join(' | ')})`);
    check(csp.length === 0, `${rot}: sem violação de CSP (${csp.join(' | ')})`);
  } finally { await app.close(); }
}

module.exports = async function () {
  const capturar = process.env.CAPTURAS === '1';
  await cenario({ width: 375, height: 812 }, 'light', capturar);
  await cenario({ width: 1280, height: 900 }, 'dark', capturar);
  if (capturar) {
    await cenario({ width: 375, height: 812 }, 'dark', true);
    await cenario({ width: 1280, height: 900 }, 'light', true);
  }
};
