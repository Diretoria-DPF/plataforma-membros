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
    const excesso = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(excesso <= 0, `${rotulo}: sem rolagem horizontal (excesso ${excesso} px)`);
    const pequenos = await page.$$eval('.cs-item, .cs-filtro, #csVer3d, .cs-voltar', (els) => els.filter((e) => e.getBoundingClientRect().height < 44).length);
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

    // Conjuntos externos abertos: valor com a fonte e a referência da medição; cada fonte com link oficial e citação.
    const fisico = await page.textContent('#csFicha');
    check(/SangsterLogP.{0,80}; referência: DOI/.test(fisico), `${rotulo}: logP externo com fonte e referência`);
    const links = await page.$$eval('#csFicha a.cs-link-fonte', (as) => as.map((a) => ({ href: a.href, alvo: a.target, rel: a.rel, alt: a.getBoundingClientRect().height })));
    check(links.length >= 2 && links.every((l) => /^https:\/\//.test(l.href) && l.alvo === '_blank' && /noopener/.test(l.rel)), `${rotulo}: fontes com link oficial em nova aba (${links.length})`);
    check(links.every((l) => l.alt >= 44), `${rotulo}: links das fontes com 44 px`);
    check(/Citação: Cirino T/.test(fisico), `${rotulo}: citação pedida pelos autores do conjunto`);
    check(!/planejad|proposta|pendente/i.test(fisico), `${rotulo}: nenhum termo de bastidor na ficha`);
    if (capturar) {
      fs.mkdirSync(SAIDA, { recursive: true });
      await page.locator('#csFicha').screenshot({ path: path.join(SAIDA, `ficha-fontes-${viewport.width}-${theme === 'dark' ? 'escuro' : 'claro'}.png`) });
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
  await cenario({ width: 375, height: 740 }, 'dark', capturar);
  await cenario({ width: 1280, height: 900 }, 'light', capturar);
  if (capturar) {
    await cenario({ width: 375, height: 740 }, 'light', true);
    await cenario({ width: 1280, height: 900 }, 'dark', true);
  }
};
