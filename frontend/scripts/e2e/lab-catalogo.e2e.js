/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * lab-catalogo.e2e.js — Catálogo de substâncias do Laboratório (E6 de docs/PLANO_CATALOGO_LAB.md), em 375 px (escuro)
 * e 1280 px (claro):
 *  - busca no índice local e abre a ficha (sem rolagem horizontal, alvos de 44 px);
 *  - texto da IA só aparece aprovado (com o selo), nunca "em revisão";
 *  - "Uso em formulação" só nas fichas com papel e faixa de uso documentados;
 *  - Estúdio com ?catalogo=<InChIKey>: o 3D vem do pacote local; nenhuma chamada ao PubChem/CACTUS (o harness
 *    aborta qualquer host externo, como sem internet).
 */
const fs = require('fs');
const path = require('path');
const { startApp, check } = require('./harness');

const SAIDA = path.join(__dirname, '..', '..', '..', 'docs', 'lab-catalogo', 'capturas');

async function cenario(viewport, theme, capturar) {
  const app = await startApp({ role: 'member', viewport, theme });
  const rotulo = `${viewport.width}px/${theme}`;
  const csp = [];
  await app.context.exposeBinding('__e2eCspCatalogo', (src, v) => { csp.push(v); });
  await app.context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => { try { window.__e2eCspCatalogo(e.effectiveDirective + ' ' + e.blockedURI); } catch (err) { /* sem binding */ } });
  });
  try {
    const { baseUrl } = app;
    const pedidos = [];
    app.page.on('request', (r) => pedidos.push(r.url()));
    // Os módulos só abrem dentro da plataforma (laift-identity.js manda ao login fora dela): entra pelo Laboratório.
    await app.login();
    const page = await app.openModule('lab');
    await page.goto(baseUrl + 'modulos/laboratorio/substancias/index.html');
    await page.waitForFunction(() => /substâncias no catálogo/.test(document.getElementById('csStatus').textContent), null, { timeout: 15000 });
    const total = await page.evaluate(() => Number(document.getElementById('csStatus').textContent.replace(/\D/g, '')));
    check(total >= 5000, `${rotulo}: índice com ${total} substâncias`);
    // Filtros por tipo de dado, ordem A a Z e "mostrar mais".
    const num = (t) => Number(String(t).replace(/\D/g, ''));
    await page.click('.cs-flag[data-flag="3"]');
    const com3d = await page.evaluate(() => document.getElementById('csStatus').textContent);
    await page.click('.cs-flag[data-flag="r"]');
    const rename3d = await page.evaluate(() => document.getElementById('csStatus').textContent);
    check(num(com3d) > 1000 && num(rename3d) > 0 && num(rename3d) < num(com3d), `${rotulo}: filtros combinam (${com3d} / ${rename3d})`);
    await page.selectOption('#csOrdem', 'nome');
    const nomes = await page.evaluate(() => [...document.querySelectorAll('.cs-item-nome')].map((e) => e.textContent));
    check(nomes.length > 1 && nomes.every((n, i) => !i || nomes[i - 1].localeCompare(n, 'pt-BR') <= 0), `${rotulo}: ordem A a Z`);
    await page.click('.cs-flag[data-flag="3"]');
    await page.click('.cs-flag[data-flag="r"]');
    await page.click('.cs-flag[data-flag="3"]');
    const qtdAntes = await page.evaluate(() => document.querySelectorAll("#csResultados li").length);
    await page.click('#csMais');
    const qtdDepois = await page.evaluate(() => document.querySelectorAll("#csResultados li").length);
    check(qtdDepois > qtdAntes, `${rotulo}: mostrar mais (${qtdAntes} para ${qtdDepois})`);
    await page.click('.cs-flag[data-flag="3"]');
    await page.selectOption('#csOrdem', '');

    await page.fill('#csTermo', 'paracetamol');
    await page.waitForFunction(() => document.getElementById('csStatus').textContent.indexOf('paracetamol') !== -1);
    await page.waitForSelector('.cs-item');
    const primeiro = await page.textContent('.cs-item .cs-item-nome');
    check(/paracetamol/i.test(primeiro), `${rotulo}: busca "paracetamol" traz o paracetamol primeiro (${primeiro})`);
    await page.click('.cs-item');
    await page.waitForSelector('#csFicha:not([hidden]) h2');
    const titulo = await page.textContent('#csFicha h2');
    check(/paracetamol/i.test(titulo), `${rotulo}: ficha aberta (${titulo})`);
    const secoes = await page.$$eval('#csFicha h3', (h) => h.map((x) => x.textContent));
    check(secoes.includes('Identificação') && secoes.includes('Fontes desta ficha'), `${rotulo}: ficha com identificação e fontes (${secoes.join(', ')})`);
    const href = await page.getAttribute('#csVer3d', 'href');
    check(/studio\/index\.html\?catalogo=[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(href), `${rotulo}: link para o 3D no Estúdio (${href})`);
    await page.waitForSelector('#csCorpo:not([hidden])', { timeout: 15000 }).catch(() => {});
    const corpo = await page.evaluate(() => { const a = document.getElementById('csCorpo'); return a && !a.hidden ? a.getAttribute('href') : null; });
    check(/anatomia-3d\/index\.html#ponte=[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(corpo || ''), `${rotulo}: "Onde age no corpo" leva ao Atlas (${corpo})`);
    const excesso = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(excesso <= 0, `${rotulo}: sem rolagem horizontal (excesso ${excesso} px)`);
    const pequenos = await page.$$eval('.cs-item, .cs-filtro, #csVer3d, #csCorpo, .cs-voltar', (els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
    check(pequenos === 0, `${rotulo}: alvos com 44 px ou mais (${pequenos} menores)`);

    // Texto da IA: só aprovado, com selo; nunca "em revisão" na tela.
    const textoTela = await page.textContent('body');
    check(!/em revis[aã]o/i.test(textoTela), `${rotulo}: nenhum "em revisão" na tela`);
    const selos = await page.$$eval('.cs-selo', (s) => s.length);
    const aprovado = await page.evaluate(async (id) => {
      const f = await window.LabCatalogo.obterFicha(id);
      return Boolean(window.LabCatalogo.textoVisivel(f));
    }, href.split('catalogo=')[1]);
    check(selos === (aprovado ? 1 : 0), `${rotulo}: selo da Diretoria só com texto aprovado (selos ${selos}, aprovado ${aprovado})`);

    // Catálogo ilustrado: cartões com o 2D desenhado; ficha com 2D e 3D no topo, só o essencial aberto.
    await page.$eval('#csResultados', (el) => el.scrollIntoView()); // desenha ao entrar na tela
    await page.waitForSelector('.cs-item-2d[data-desenhado]', { timeout: 10000 }).catch(() => {});
    const desenhados = await page.$$eval('.cs-item-2d[data-desenhado]', (cs) => cs.filter((c) => {
      if (c.classList.contains('cs-sem-desenho') || !c.width) return false;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
      return false;
    }).length);
    check(desenhados >= 1, `${rotulo}: cartões com a estrutura 2D desenhada (${desenhados})`);
    await page.waitForSelector('#csFig3d:not([hidden]) canvas.cs-3d');
    const antes = await page.$eval('canvas.cs-3d', (c) => c.toDataURL());
    await page.focus('canvas.cs-3d');
    await app.page.keyboard.press('ArrowRight');
    const depois = await page.$eval('canvas.cs-3d', (c) => c.toDataURL());
    check(antes !== depois, `${rotulo}: o modelo 3D gira com as setas do teclado`);
    const fechados = await page.$$eval('#csFicha details.cs-mais', (ds) => ds.map((d) => d.open));
    check(fechados.length === 2 && fechados.every((o) => !o), `${rotulo}: "Todos os dados" e "Créditos" começam fechados`);
    check(/Essencial/.test(await page.textContent('#csFicha h3')), `${rotulo}: a primeira seção é a do essencial`);
    await page.$$eval('#csFicha details.cs-mais', (ds) => ds.forEach((d) => { d.open = true; }));

    // Conjuntos externos abertos: valor com a fonte e a referência da medição; cada fonte com link oficial e citação.
    const fisico = await page.textContent('#csFicha');
    check(/SangsterLogP.{0,80}; referência: DOI/.test(fisico), `${rotulo}: logP externo com fonte e referência`);
    const links = await page.$$eval('#csFicha a.cs-link-fonte', (as) => as.map((a) => ({ href: a.href, alvo: a.target, rel: a.rel, alt: a.getBoundingClientRect().height })));
    check(links.length >= 2 && links.every((l) => /^https:\/\//.test(l.href) && l.alvo === '_blank' && /noopener/.test(l.rel)), `${rotulo}: fontes com link oficial em nova aba (${links.length})`);
    check(links.every((l) => l.alt >= 44), `${rotulo}: links das fontes com 44 px`);
    check(/Citação: Cirino T/.test(fisico), `${rotulo}: citação pedida pelos autores do conjunto`);
    check(!/planejad|proposta|pendente/i.test(fisico), `${rotulo}: nenhum termo de bastidor na ficha`);
    // Alvos: diazepam (mecanismo ChEMBL com UniProt, também no Atlas) mostra a seção; água para injetáveis não mostra nada.
    await page.goto(baseUrl + 'modulos/laboratorio/substancias/index.html?id=AAOVKJBEBIDNHE-UHFFFAOYSA-N');
    await page.waitForSelector('#csFicha:not([hidden]) h2');
    await page.click('#csTodos > summary');
    await page.waitForSelector('#csAlvos:not([hidden])', { timeout: 15000 });
    const alvos = await page.textContent('#csAlvos');
    check(/Alvos/.test(alvos) && /ação: /.test(alvos) && /UniProt [A-Z0-9]{6}/.test(alvos) && /gene [A-Z0-9]+/.test(alvos), `${rotulo}: Alvos com ação, gene e UniProt`);
    check(/Também no Atlas \(sistema nervoso\)/.test(alvos) && !(await page.$('#csAlvos a')), `${rotulo}: indicador do Atlas, sem link`);
    check(/CC BY-SA 3\.0/.test(alvos) && /Conteúdo de referência automático/.test(alvos), `${rotulo}: Alvos com fonte, licença e aviso`);
    check(!/revisad|em revisão|planejad|proposta|pendente/i.test(alvos), `${rotulo}: Alvos sem termo de bastidor`);
    const largura = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check(largura.sw <= largura.cw, `${rotulo}: Alvos sem rolagem horizontal (${largura.sw}/${largura.cw})`);
    await page.goto(baseUrl + 'modulos/laboratorio/substancias/index.html?id=XLYOFNOQVPJJNP-UHFFFAOYSA-N');
    await page.waitForSelector('#csFicha:not([hidden]) h2');
    await page.waitForTimeout(800);
    check((await page.$('#csAlvos')) === null, `${rotulo}: sem mecanismo, nenhuma seção Alvos`);
    check(csp.length === 0, `${rotulo}: sem violação de CSP (${csp.join(' | ')})`);
    if (capturar) {
      fs.mkdirSync(SAIDA, { recursive: true });
      const tema = theme === 'dark' ? 'escuro' : 'claro';
      await page.locator('#csFicha').screenshot({ path: path.join(SAIDA, `ficha-fontes-${viewport.width}-${tema}.png`) });
      await page.$$eval('#csFicha details.cs-mais', (ds) => ds.forEach((d) => { d.open = false; }));
      await page.locator('#csFicha').screenshot({ path: path.join(SAIDA, `ficha-ilustrada-${viewport.width}-${tema}.png`) });
      await page.fill('#csTermo', 'ácido');
      await page.waitForFunction(() => document.getElementById('csStatus').textContent.indexOf('ácido') !== -1);
      await page.waitForTimeout(400);
      await page.locator('.cs-busca').screenshot({ path: path.join(SAIDA, `cartoes-${viewport.width}-${tema}.png`) });
    }

    // Formulação: a seção aparece se e somente se a ficha tem papel e faixa.
    for (const termo of ['lactose', 'estearato de magnésio', 'acetona', 'benzeno']) {
      await page.fill('#csTermo', termo);
      await page.waitForFunction((t) => document.getElementById('csStatus').textContent.indexOf(t) !== -1, termo);
      if (!(await page.$('.cs-item'))) continue;
      await page.click('.cs-item');
      await page.waitForFunction(() => !document.getElementById('csStatus').textContent.startsWith('Abrindo'));
      const r = await page.evaluate(async () => {
        const id = new URLSearchParams(location.search).get('id');
        const f = await window.LabCatalogo.obterFicha(id);
        const tem = [...document.querySelectorAll('#csFicha h3')].some((h) => h.textContent === 'Uso em formulação');
        return { nome: f.nome.pt || f.nome.en, tem, deve: window.LabCatalogo.ingredienteFormulacao(f) };
      });
      check(r.tem === r.deve, `${rotulo}: ${r.nome}: "Uso em formulação" ${r.tem ? 'aparece' : 'não aparece'} (papel e faixa: ${r.deve})`);
    }

    // Estúdio: 3D do pacote local, sem rede externa.
    const id = href.split('catalogo=')[1];
    const externosAntes = app.calls.external.length;
    await page.goto(baseUrl + 'modulos/laboratorio/studio/index.html?catalogo=' + id);
    await page.waitForFunction(() => /paracetamol/i.test((document.getElementById('studioMolNome') || {}).textContent || ''), null, { timeout: 20000 });
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/catalogo\/3d\/\d+\.json$/.test(r.name)), null, { timeout: 20000 });
    await page.waitForTimeout(800);
    const externos = app.calls.external.slice(externosAntes).map((c) => c.url).filter((u) => /cactus|record_type=3d|\/SDF|\/conformers|name\/paracetamol|acetaminophen/i.test(u));
    check(externos.length === 0, `${rotulo}: 3D e InChIKey do Estúdio sem PubChem/CACTUS (${externos.join(' | ')})`);
    check(pedidos.some((u) => /\/catalogo\/3d\/\d+\.json$/.test(u)), `${rotulo}: o Estúdio leu o 3D do pacote local`);
    const erros = app.errors.filter((e) => !/RDKit|initRDKitModule|OCL|\$3Dmol|WebGL/i.test(e));
    check(erros.length === 0, `${rotulo}: sem erro de JavaScript (${erros.join(' | ')})`);
  } finally { await app.close(); }
}

module.exports = async function () {
  const capturar = process.env.CAPTURAS === '1';
  // Nas capturas a janela é alta: o módulo roda num quadro da altura da tela e a moldura fixa cortaria a ficha.
  const alt = (h) => (capturar ? 2600 : h);
  await cenario({ width: 375, height: alt(740) }, 'dark', capturar);
  await cenario({ width: 1280, height: alt(900) }, 'light', capturar);
  if (capturar) {
    await cenario({ width: 375, height: alt(740) }, 'light', true);
    await cenario({ width: 1280, height: alt(900) }, 'dark', true);
  }
};
