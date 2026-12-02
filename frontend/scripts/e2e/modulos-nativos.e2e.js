/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * modulos-nativos.e2e.js — os quatro módulos nativos (Bulário, Saúde, Lâminas e célula, Mapa de saúde) e o OSCE
 * farmacêutico dentro da Clínica Virtual:
 *  - cada módulo abre pela Início (home_v2_enabled), herda a identidade da LAIFT, mostra o cabeçalho "LAIFT · Aprender"
 *    e nunca a marca de outro produto, sem erro de JavaScript e sem rolagem horizontal (desktop e celular);
 *  - a interação principal de cada um funciona (filtro e ficha; lembrete e "apagar tudo"; resposta de lâmina e célula;
 *    camadas e ficha do país);
 *  - a Clínica tem a aba Farmacoterapia (PW) com a Tabela PW e o Plano de cuidado, com devolutiva.
 */
const { startApp, check } = require('./harness');

const FLAGS = () => ({ success: true, flags: { home_v2_enabled: true } });
const NATIVOS = [
  { id: 'bulario', titulo: 'Bulário' },
  { id: 'saude', titulo: 'Saúde' },
  { id: 'laminas', titulo: 'Microscópio', pasta: 'microscopio' },
  { id: 'mapa', titulo: 'Mapa de saúde' },
];
const IGNORABLE = /\b(THREE|QRCode|\$3Dmol|SmilesDrawer|Chart|OCL|Html5QrcodeScanner|initRDKitModule)\b/;

/** Abre o módulo tocando no assunto da Início e devolve o Frame dele. */
async function abrirPelaInicio(app, id) {
  const page = app.page;
  await page.evaluate(() => window.App.showPanel('panel-home'));
  await page.waitForSelector('#panel-home[data-v3="1"] .v3-subject', { timeout: 15000 });
  const idx = await page.$$eval('.v3-subject', (nodes, name) => nodes.findIndex((n) => (n.textContent || '').includes(name)), NATIVOS.find((m) => m.id === id).titulo);
  await page.locator('.v3-subject').nth(idx).click();
  const handle = await page.waitForSelector(`#learn-frames iframe[src*="modulos/${NATIVOS.find((m) => m.id === id).pasta || id}/"]:not(.hidden)`, { timeout: 15000 });
  const frame = await handle.contentFrame();
  await frame.waitForLoadState('load').catch(() => {});
  await frame.waitForSelector('.lm-cabeca .lm-titulo', { timeout: 10000 });
  return frame;
}

async function basico(app, frame, m, rotulo) {
  const info = await frame.evaluate(() => ({
    titulo: (document.querySelector('.lm-titulo') || {}).textContent || '',
    marca: (document.querySelector('.lm-marca') || {}).textContent || '',
    texto: document.body.textContent,
    largura: document.documentElement.scrollWidth <= window.innerWidth + 1,
    identidade: !!(window.LaiftIdentity && window.LaiftIdentity.get()),
    tokens: getComputedStyle(document.documentElement).getPropertyValue('--laift-primary').trim() !== '',
  }));
  check(info.titulo === m.titulo, `${rotulo} ${m.id}: abre com o título "${m.titulo}"`);
  check(info.marca.includes('LAIFT') && info.tokens && info.identidade, `${rotulo} ${m.id}: identidade e tokens da LAIFT`);
  check(!/DPF Saúde|Saúde & Treino|Treino OSCE/.test(info.texto), `${rotulo} ${m.id}: sem a marca de outro produto`);
  check(info.largura, `${rotulo} ${m.id}: sem rolagem horizontal`);
}

async function interacoes(frame, id) {
  if (id === 'bulario') {
    await frame.selectOption('#bu-sistema', { index: 1 });
    const n = await frame.locator('.bu-item').count();
    check(n >= 1 && n < 18, `bulário: o filtro por parte do corpo reduz a lista (${n} de 18)`);
    await frame.fill('#bu-busca', 'insulina');
    await frame.selectOption('#bu-sistema', '');
    check((await frame.locator('.bu-item').count()) === 2, 'bulário: a busca "insulina" acha as duas insulinas');
    await frame.locator('.bu-abrir').first().click();
    await frame.waitForSelector('.bu-ficha');
    const ficha = await frame.evaluate(() => ({ secoes: document.querySelectorAll('.bu-secao-ficha').length, selo: document.body.textContent.includes('não substitui a bula oficial nem o farmacêutico'), emb: !!document.querySelector('.bu-embalagem') }));
    check(ficha.secoes === 5 && ficha.selo && ficha.emb, 'bulário: ficha detalhada com 5 seções, embalagem fictícia e o selo educativo');
    await frame.click('.bu-voltar');
    await frame.waitForSelector('.bu-grade');
  } else if (id === 'saude') {
    check((await frame.locator('.sa-atalho').count()) === 5, 'saúde: cinco atalhos oficiais');
    const links = await frame.$$eval('.sa-atalho-link', (a) => a.map((x) => x.getAttribute('href')));
    check(links.every((h) => /^tel:\d{3}$/.test(h) || /^https:\/\/([a-z0-9-]+\.)*gov\.br/.test(h)), 'saúde: só https de gov.br e telefones de 3 dígitos');
    await frame.fill('#sa-titulo', 'Consulta na UBS');
    await frame.fill('#sa-data', '2099-01-10');
    await frame.fill('#sa-hora', '09:30');
    await frame.click('.sa-form button[type=submit]');
    check((await frame.locator('.sa-lembrete').count()) === 1, 'saúde: lembrete adicionado');
    check(((await frame.evaluate(() => localStorage.getItem('laift_saude_agenda'))) || '').includes('Consulta na UBS'), 'saúde: lembrete guardado só no aparelho (localStorage)');
    await frame.fill('#sa-titulo', 'Sr. Pedro');
    await frame.click('.sa-form button[type=submit]');
    check(((await frame.textContent('.sa-msg')) || '').includes('Não escreva nome'), 'saúde: título com nome próprio é recusado');
    await frame.click('#sa-apagar');
    await frame.click('.laift-dialog button:has-text("Sim, apagar tudo")');
    await frame.waitForFunction(() => !document.querySelector('.sa-lembrete'));
    check((await frame.evaluate(() => localStorage.getItem('laift_saude_agenda'))) === null, 'saúde: "Apagar toda a agenda" limpa o aparelho');
  } else if (id === 'laminas') {
    // O item abre o Microscópio; Lâminas e célula é submódulo dele.
    await frame.click('.mc-link-laminas');
    await frame.waitForSelector('.la-abas', { timeout: 15000 });
    // A lâmina abre na foto real quando há uma (fotos/fotos.json); senão, no esquema desenhado.
    check((await frame.locator('svg.lamina, .la-quiz figure.lf-foto img').count()) === 1, 'lâminas: lâmina em foto real ou desenhada em SVG');
    await frame.click('.la-visoes button:has-text("Esquema (campo todo)")');
    check((await frame.locator('svg.lamina').count()) === 1, 'lâminas: lâmina desenhada em SVG');
    await frame.click('.la-visoes button:has-text("Esquema (detalhe)")');
    check(await frame.locator('svg.lamina-zoom').count() === 1, 'lâminas: visão zoom');
    await frame.locator('.la-opcao input').first().check();
    await frame.click('.la-acao');
    await frame.waitForSelector('.la-devolutiva h3');
    check((await frame.locator('.la-selo-ok').count()) === 1, 'lâminas: devolutiva marca a resposta correta');
    await frame.click('.la-abas button[data-aba="celula"]');
    await frame.waitForSelector('svg.celula-svg');
    await frame.click('.la-chip:has-text("Mitocôndria")');
    check(((await frame.textContent('.la-perfil')) || '').includes('Função'), 'célula: perfil da organela aparece');
    check((await frame.locator('.la-chip').count()) === 14, 'célula: 13 organelas e o citosol na lista');
  } else if (id === 'mapa') {
    await frame.waitForFunction(() => document.documentElement.getAttribute('data-mapa-pronto') === '1', null, { timeout: 15000 });
    const n = await frame.locator('.mp-pais').count();
    check(n > 150, `mapa: países desenhados (${n})`);
    check((await frame.locator('.mp-pais.mp-c0, .mp-pais.mp-c4').count()) > 10, 'mapa: a camada pinta os países por faixa');
    await frame.fill('#mp-busca', 'Brasil');
    await frame.press('#mp-busca', 'Enter');
    await frame.waitForSelector('#mp-ficha:not([hidden])');
    check(((await frame.textContent('#mp-ficha')) || '').includes('Fonte'), 'mapa: ficha do país com a fonte de cada número');
  }
}

async function clinicaPw(app) {
  const page = app.page;
  await page.evaluate(() => { window.App.showPanel('panel-learn'); window.LaiftLearning.openModule('clinica'); });
  const handle = await page.waitForSelector('#learn-frames iframe[src*="modulos/clinica/"]:not(.hidden)', { timeout: 15000 });
  const f = await handle.contentFrame();
  await f.waitForLoadState('load').catch(() => {});
  await f.evaluate(() => window.ClinicEngine.openBed('caso_clin_02'));
  await f.click('#tab-farmacoterapia');
  await f.waitForSelector('#pwTabelaBox .pw-grupo');
  check((await f.locator('#pwTabelaBox .pw-grupo').count()) === 4 && (await f.locator('#pwTabelaBox input[type=checkbox]').count()) === 7, 'clínica: Tabela PW com 4 necessidades e 7 categorias');
  await f.check('#pwTabelaBox input[value="PW-5"]');
  await f.click('#pwTabelaBox button:has-text("Confirmar")');
  const pw = await f.evaluate(() => ({ falta: !!document.querySelector('#pwTabelaBox .pw-res-falta'), extra: !!document.querySelector('#pwTabelaBox .pw-res-extra'), txt: document.getElementById('pwTabelaBox').textContent }));
  check(pw.falta && pw.extra && /Faltou marcar/.test(pw.txt) && /Marcado a mais/.test(pw.txt), 'clínica: devolutiva da tabela PW (faltou e marcou a mais)');
  check((await f.locator('#pwPlanoBox .pw-linha-plano').count()) === 1, 'clínica: plano de cuidado liberado depois da tabela, uma linha por problema');
  for (const v of ['OBJ-seguranca', 'educar', 'prescritor', 'monitorar', 'urgencia', 'sintomas', 'labs', 'alarme']) await f.check(`#pwPlanoBox input[value="${v}"]`);
  await f.click('#pwPlanoBox button:has-text("Confirmar")');
  check(((await f.textContent('#pwPlanoBox')) || '').includes('Tudo certo'), 'clínica: plano completo recebe "Tudo certo"');
  check(!/prescrever o|aumente a dose/i.test(await f.textContent('#pwPlanoBox .pw-grade')), 'clínica: nenhuma opção de prescrever ou mudar dose');
}

async function cenario(viewport, rotulo, comInteracoes) {
  const app = await startApp({ role: 'member', viewport, workerHandlers: { apiGetFeatureFlags: FLAGS } });
  try {
    await app.login();
    await app.page.waitForSelector('#panel-home[data-v3="1"] .v3-subject', { timeout: 15000 });
    check((await app.page.locator('.v3-subject').count()) === 9, `${rotulo}: a Início mostra os 9 assuntos`);
    const nomes = await app.page.$$eval('.v3-subject', (n) => n.map((x) => x.textContent).join(' | '));
    check(!/Treino OSCE|DPF Saúde/.test(nomes), `${rotulo}: sem "Treino OSCE" nem a marca do outro app na Início`);
    for (const m of NATIVOS) {
      const frame = await abrirPelaInicio(app, m.id);
      await basico(app, frame, m, rotulo);
      if (comInteracoes) await interacoes(frame, m.id);
      await app.page.click('#learn-back');
    }
    if (comInteracoes) await clinicaPw(app);
    const reais = app.errors.filter((e) => !IGNORABLE.test(e));
    check(reais.length === 0, `${rotulo}: sem erros de JavaScript` + (reais.length ? ': ' + reais.join(' | ') : ''));
    const fora = app.calls.external.filter((c) => !/cdn\.jsdelivr\.net/.test(c.url));
    check(fora.length === 0, `${rotulo}: nenhuma chamada a serviço externo` + (fora.length ? ': ' + fora.map((c) => c.url).join(', ') : ''));
  } finally {
    await app.close();
  }
}

module.exports = async function modulosNativos() {
  console.log('\n— desktop 1366x820');
  await cenario({ width: 1366, height: 820 }, 'desktop', true);
  console.log('\n— celular 390x844');
  await cenario({ width: 390, height: 844 }, 'celular', false);
};
