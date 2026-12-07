/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-escalas.e2e.js — "Atlas em escalas": nervo mediano → nervo por dentro → neurônio motor → junção
 * neuromuscular, no computador (1280) e no celular (375).
 *  - "Ver em escalas" só com estrutura do sistema nervoso selecionada.
 *  - Roda (computador) e botões trocam de nível; o caminho é clicável.
 *  - Árvore com chaves por nível e por peça; peça mostra nome, função e fonte com licença.
 *  - Sinapse animada, com pausa; movimento reduzido começa parado.
 *  - Fechar devolve camadas e seleção; sem erros de JavaScript.
 * Com E2E_CAPTURAS=<pasta>, grava uma captura de cada nível e tamanho.
 */
const path = require('path');
const { startApp, check } = require('./harness');
const { axeGate } = require('./axe-gate');

const BANIDAS = /revisad|em revis|planejad|proposta|pendente/i;

async function runAt(viewport, nome) {
  const label = `${viewport.width}×${viewport.height}`;
  const celular = nome === 'celular';
  const app = await startApp({ role: 'member', viewport, atlasFlags: { onboarding: false, hints: false } });
  try {
    await app.login();
    const frame = await app.openModule('anatomia');
    await frame.waitForFunction(() => {
      const I = window.__atlasInternals;
      return !!I && I.store.get().loadedSystems.includes('esqueletico');
    }, null, { timeout: 60000 });

    const selecionar = (sid) => frame.evaluate((s) => {
      const I = window.__atlasInternals;
      I.bus.emit(I.bus.EVENTS.STRUCTURE_SELECT, { sid: s, source: 'tree' });
    }, sid);
    const estado = () => frame.evaluate(() => window.__atlasEscalas.estado());
    const noNivel = (n) => frame.waitForFunction((alvo) => {
      const e = window.__atlasEscalas && window.__atlasEscalas.estado();
      const status = document.querySelector('.escalas-status');
      return !!e && e.nivel === alvo && !e.transicao && (alvo === 0 || status.textContent === '');
    }, n, { timeout: 30000 });
    const capturar = async (arquivo) => {
      if (!process.env.E2E_CAPTURAS) return;
      await app.page.waitForTimeout(500);
      await app.page.screenshot({ path: path.join(process.env.E2E_CAPTURAS, `${arquivo}-${nome}.png`) });
    };

    const barra = frame.locator('#atlas-toolbar-escalas');
    check(!(await barra.isVisible()), `${label}: sem "Ver em escalas" antes de selecionar algo do sistema nervoso`);
    const camadasAntes = await frame.evaluate(() => JSON.stringify(Object.entries(window.__atlasInternals.store.get().layers).map(([k, l]) => [k, l.visible])));

    await selecionar('za:median-nerve-r');
    await barra.waitFor({ state: 'visible' });
    const naFicha = frame.locator('.atlas-card-escalas:visible');
    await naFicha.first().waitFor({ timeout: 15000 });
    check(true, `${label}: botão na barra e na ficha com o nervo mediano selecionado`);
    await naFicha.first().click();
    await frame.waitForSelector('.escalas', { timeout: 20000 });
    await noNivel(0);
    await frame.waitForFunction(() => window.__atlasEscalas.estado().corpoPronto, null, { timeout: 60000 });
    check(await frame.locator('.escalas-migalha').count() === 4, `${label}: caminho com os 4 níveis`);
    await app.page.waitForTimeout(1200); // a câmera termina de enquadrar o nervo
    await capturar('1-nervo-mediano');
    const nervosNaCena = () => frame.evaluate(() => [...window.__atlasInternals.registry.iterate()]
      .filter((r) => r.layer === 'nervos' && r.visible !== false).map((r) => r.sid));
    const noCorpo = await nervosNaCena();
    check(noCorpo.length === 1 && noCorpo[0] === 'za:median-nerve-r', `${label}: no nível 1 só o nervo mediano aparece entre os nervos (${noCorpo.length})`);

    // Aproximar: roda do mouse no computador, botão no celular.
    const aproximarAte = async (alvo) => {
      for (let i = 0; i < 40 && (await estado()).nivel < alvo; i++) {
        if (celular) await frame.click('.escalas-controles [aria-label="Aproximar"]');
        else {
          await frame.locator('.escalas-palco').hover();
          await app.page.mouse.wheel(0, -200);
        }
        await app.page.waitForTimeout(80);
      }
      await noNivel(alvo);
    };

    const conferirTela = async (n) => {
      const m = await frame.evaluate(() => {
        const alvos = [...document.querySelectorAll('.escalas button, .escalas input')].filter((el) => el.offsetParent);
        return {
          texto: document.querySelector('.escalas').textContent,
          rolaH: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
          pequenos: alvos.filter((el) => el.getBoundingClientRect().height < 27).length,
          aviso: document.querySelector('.escalas-aviso').textContent,
        };
      });
      check(!BANIDAS.test(m.texto) && !m.rolaH && m.pequenos === 0, `${label}: nível ${n + 1} sem texto de bastidor, sem rolagem horizontal e com alvos tocáveis`);
      if (n > 0) check(/Modelo didático esquemático/.test(m.aviso), `${label}: nível ${n + 1} marcado como modelo didático esquemático`);
    };
    await conferirTela(0);

    await aproximarAte(1);
    check((await estado()).visiveis.includes('epineuro'), `${label}: aproximar abre o nervo por dentro`);
    await conferirTela(1);
    await capturar('2-por-dentro-do-nervo');

    await aproximarAte(2);
    check((await estado()).visiveis.includes('golgi'), `${label}: aproximar de novo chega ao neurônio motor`);
    await conferirTela(2);
    await capturar('3-neuronio-motor');

    await aproximarAte(3);
    check((await estado()).visiveis.includes('receptor'), `${label}: e à junção neuromuscular`);
    await conferirTela(3);

    // Animação: anda, pausa e avança por etapas.
    const t0 = (await estado()).tempo;
    await app.page.waitForTimeout(600);
    check((await estado()).tempo > t0, `${label}: a animação da sinapse anda`);
    await frame.click('.escalas-animacao [aria-label="Pausar a animação"]');
    const parado = (await estado()).tempo;
    await app.page.waitForTimeout(500);
    check((await estado()).tempo === parado, `${label}: pausar para a animação`);
    const etapas = new Set();
    for (let i = 0; i < 4; i++) {
      await frame.click('.escalas-animacao [aria-label="Próxima etapa"]');
      const e = (await estado()).quadro.etapa;
      etapas.add(e);
      if (e === 'ligacao') await capturar('4-juncao-neuromuscular');
    }
    check(etapas.size === 4, `${label}: liberação, travessia, ligação e degradação`);
    await axeGate(frame, `escalas ${label}`);

    // Toque numa peça da cena (o rótulo marca onde ela está).
    const alvo = await frame.locator('.escalas-rotulo[data-peca="fibra"]').boundingBox();
    await app.page.mouse.click(alvo.x + alvo.width / 2, alvo.y + alvo.height / 2);
    await frame.waitForFunction(() => document.querySelector('.escalas-info-nome').textContent === 'Fibra muscular', null, { timeout: 5000 });
    check(true, `${label}: tocar na peça mostra a ficha dela`);

    // Árvore: peça, ficha com fonte e licença, chaves.
    const abrirArvore = async () => { if (celular) await frame.click('.escalas-ver-arvore'); };
    await abrirArvore();
    await frame.click('.escalas-no[data-peca="ache"]');
    const ficha = await frame.evaluate(() => ({
      nome: document.querySelector('.escalas-info-nome').textContent,
      texto: document.querySelector('.escalas-info-texto').textContent,
      fontes: [...document.querySelectorAll('.escalas-info .escalas-fontes li')].map((li) => li.textContent),
    }));
    check(ficha.nome === 'Acetilcolinesterase' && /colina e acetato/.test(ficha.texto), `${label}: ficha com nome e função`);
    check(ficha.fontes.some((f) => /Wikipédia.*CC BY-SA 4\.0/.test(f)) && ficha.fontes.some((f) => /P22303.*CC BY 4\.0/.test(f)),
      `${label}: fontes com licença (Wikipédia e catálogo molecular)`);

    await abrirArvore();
    await frame.click('[aria-label="Mostrar Receptor nicotínico"]');
    check(!(await estado()).visiveis.includes('receptor'), `${label}: chave da peça esconde só a peça`);
    await frame.click('[aria-label="Mostrar a escala Junção neuromuscular"]');
    check((await estado()).visiveis.length === 0, `${label}: chave do nível esconde o nível inteiro`);
    await frame.click('[aria-label="Mostrar a escala Junção neuromuscular"]');
    const depois = (await estado()).visiveis;
    check(depois.includes('fibra') && !depois.includes('receptor'), `${label}: religar o nível preserva a chave de cada peça`);
    await frame.click('[aria-label="Mostrar Receptor nicotínico"]');
    await capturar('5-arvore');
    if (celular) await frame.click('.escalas-arvore-fechar');

    // Caminho clicável e afastar.
    await frame.click('.escalas-migalha[data-nivel="nervo"]');
    await noNivel(1);
    check(true, `${label}: o caminho leva direto ao nível`);
    await frame.click('.escalas-controles [aria-label="Afastar"]');
    await frame.click('.escalas-controles [aria-label="Afastar"]');
    await noNivel(0);
    check(true, `${label}: afastar volta ao corpo`);

    await frame.press('.escalas-palco', 'Escape');
    check(await frame.locator('.escalas').count() === 0, `${label}: Esc fecha`);
    check((await nervosNaCena()).length > 1, `${label}: fechar devolve os outros nervos`);
    await frame.waitForFunction(() => window.__atlasInternals.store.get().selectedSid === 'za:median-nerve-r', null, { timeout: 5000 });
    const camadasDepois = await frame.evaluate(() => JSON.stringify(Object.entries(window.__atlasInternals.store.get().layers).map(([k, l]) => [k, l.visible])));
    const ligadas = (json) => JSON.parse(json).filter(([, v]) => v).map(([k]) => k);
    check(ligadas(camadasAntes).every((c) => ligadas(camadasDepois).includes(c)), `${label}: fechar devolve as camadas`);

    // Movimento reduzido: a sinapse começa parada.
    await app.page.emulateMedia({ reducedMotion: 'reduce' });
    await frame.locator('.atlas-card-escalas:visible, #atlas-toolbar-escalas:visible').first().click();
    await frame.waitForSelector('.escalas', { timeout: 20000 });
    await noNivel(0);
    await frame.click('.escalas-migalha[data-nivel="sinapse"]');
    await noNivel(3);
    const r0 = await estado();
    await app.page.waitForTimeout(500);
    check(!r0.tocando && (await estado()).tempo === r0.tempo, `${label}: com movimento reduzido a animação começa parada`);

    check(app.errors.length === 0, `${label}: sem erros de JavaScript${app.errors.length ? ': ' + app.errors.join(' | ') : ''}`);
  } finally {
    await app.close();
  }
}

module.exports = async function atlasEscalas() {
  await runAt({ width: 1280, height: 800 }, 'desktop');
  await runAt({ width: 375, height: 812 }, 'celular');
};
