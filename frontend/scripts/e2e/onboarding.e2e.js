/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * onboarding.e2e.js — onboarding por papel (frontend/onboarding.js). Na primeira entrada
 * autenticada, um <dialog> modal com 3 passos (4 com a Guia ligada), diferente por papel.
 * Verifica: passos de visitante, membro e admin; foco inicial e preso no diálogo; Esc e
 * "Pular" fecham e marcam como visto; nova entrada (logout e login) não reabre; logout e
 * sessão expirada fecham sem marcar; o passo da Guia só com chatbot_enabled; os botões da
 * Guia e do crachá; 375x812 sem rolagem horizontal, alvos >= 44 px e axe (axe-gate.js).
 */
const { startApp, check, E2E_PROFILE_ID, ONBOARDING_SEEN_PREFIX } = require('./harness');
const { axeGate } = require('./axe-gate');

const DIALOG = 'dialog.onboarding-dialog';
const KEY = ONBOARDING_SEEN_PREFIX + E2E_PROFILE_ID;
const MOBILE = { width: 375, height: 812 };
const TARGET_MIN_PX = 44;
const LIA_TITLE = 'Conheça a Guia';
const FLAGS_LIA = { ux_v2_enabled: true, chatbot_enabled: true };
const FLAGS_SEM_LIA = { ux_v2_enabled: true, chatbot_enabled: false };
const PASSOS = {
  visitor: ['Bem-vindo(a) à LAIFT', 'Aprender e eventos', LIA_TITLE, 'Seu crachá'],
  member: ['Bem-vindo(a) de volta', 'Tarefas, equipe e votações', LIA_TITLE, 'Seu QR de presença'],
  admin: ['Bem-vindo(a), administrador(a)', 'Moderação e IA', LIA_TITLE, 'Seu crachá'],
};
const PISTA_PAPEL = { visitor: 'Você entrou como visitante', member: 'Você entrou como membro', admin: 'Além da área de membro' };

function comFlags(flags) {
  return { apiGetFeatureFlags: () => ({ success: true, flags }) };
}

async function esperaDialogo(page) {
  await page.waitForSelector(`${DIALOG}[open]`, { timeout: 15000 });
}

function dialogoAberto(page) {
  return page.locator(`${DIALOG}[open]`).count();
}

async function tituloAtual(page) {
  return page.textContent(`${DIALOG} h2`);
}

async function progresso(page) {
  return page.textContent(`${DIALOG} .onboarding-progress`);
}

async function focoNoDialogo(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    return !!el && !!el.closest && !!el.closest('dialog.onboarding-dialog');
  });
}

/** Anda com "Próximo" até o último passo ("Concluir") e devolve os títulos, na ordem. */
async function percorrer(page) {
  const titulos = [];
  for (let i = 0; i < 6; i += 1) {
    titulos.push(await tituloAtual(page));
    if ((await page.locator(`${DIALOG} button`, { hasText: 'Concluir' }).count()) === 1) break;
    await page.click(`${DIALOG} button:has-text("Próximo")`);
  }
  return titulos;
}

/** Avança com "Próximo" até o passo com o título dado. */
async function irAte(page, titulo) {
  for (let i = 0; i < 6; i += 1) {
    if ((await tituloAtual(page)) === titulo) return true;
    await page.click(`${DIALOG} button:has-text("Próximo")`);
  }
  return false;
}

/** Tab e Shift+Tab repetidos: o foco tem de ficar sempre dentro do diálogo. */
async function prendeFoco(page, rotulo) {
  const dentro = [];
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Tab');
    dentro.push(await focoNoDialogo(page));
  }
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press('Shift+Tab');
    dentro.push(await focoNoDialogo(page));
  }
  check(dentro.every(Boolean), `${rotulo}: Tab e Shift+Tab mantêm o foco dentro do diálogo`);
}

/** Dentro da página: botões visíveis do diálogo que medem menos que o mínimo. */
function alvosPequenos(min) {
  return Array.from(document.querySelectorAll('dialog.onboarding-dialog button'))
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { label: (el.textContent || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) };
    })
    .filter((t) => t.w < min || t.h < min);
}

async function checaMobile(page, rotulo) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(overflow <= 1, `${rotulo}: sem rolagem horizontal a 375 px (${overflow}px além da largura)`);
  // O diálogo entra com animação (scale 0.97 -> 1): mede depois que ela termina, senão 44 px vira 43.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 3000 }).catch(() => {});
  const small = await page.evaluate(alvosPequenos, TARGET_MIN_PX);
  const lista = small.map((t) => `"${t.label}" ${t.w}x${t.h}`).join('; ');
  check(small.length === 0, `${rotulo}: botões do diálogo abaixo de ${TARGET_MIN_PX}x${TARGET_MIN_PX}${lista ? ': ' + lista : ''}`);
}

/** Passos por papel: 4 passos com a Guia ligada, títulos próprios e progresso correto. */
async function passosPorPapel() {
  for (const role of Object.keys(PASSOS)) {
    const app = await startApp({ role, firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
    try {
      await app.login();
      await esperaDialogo(app.page);
      check((await progresso(app.page)) === 'Passo 1 de 4', `${role}: o progresso começa em "Passo 1 de 4"`);
      check((await app.page.textContent(`${DIALOG} p:not(.onboarding-progress)`)).includes(PISTA_PAPEL[role]), `${role}: o primeiro passo fala com o papel da pessoa`);
      check(await focoNoDialogo(app.page), `${role}: o foco inicial está dentro do diálogo`);
      const titulos = await percorrer(app.page);
      check(JSON.stringify(titulos) === JSON.stringify(PASSOS[role]), `${role}: passos da primeira entrada (${titulos.join(' → ')})`);
    } finally {
      await app.close();
    }
  }
}

/** Esc fecha, grava "visto" e, depois de sair e entrar de novo, o diálogo não reabre. */
async function escEnovaEntrada() {
  const app = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    const page = app.page;
    await app.login();
    await esperaDialogo(page);
    await prendeFoco(page, 'membro');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.onboarding-dialog').open, null, { timeout: 5000 });
    check((await page.evaluate((k) => localStorage.getItem(k), KEY)) === '1', 'Esc fecha o diálogo e grava "visto"');
    await page.click('#btn-logout');
    await app.login();
    await page.waitForTimeout(300);
    check((await dialogoAberto(page)) === 0, 'nova entrada depois de "visto" não reabre o diálogo');
  } finally {
    await app.close();
  }
}

/** "Pular" fecha e grava "visto" (admin). */
async function pular() {
  const app = await startApp({ role: 'admin', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await app.login();
    await esperaDialogo(app.page);
    await app.page.click(`${DIALOG} button:has-text("Pular")`);
    check((await dialogoAberto(app.page)) === 0, 'Pular fecha o diálogo');
    check((await app.page.evaluate((k) => localStorage.getItem(k), KEY)) === '1', 'Pular grava "visto"');
  } finally {
    await app.close();
  }
}

/** Logout com o diálogo aberto fecha sem gravar "visto" (o clique por script passa por cima da inércia do modal). */
async function logoutFecha() {
  const app = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await app.login();
    await esperaDialogo(app.page);
    await app.page.evaluate(() => document.getElementById('btn-logout').click());
    await app.page.waitForFunction(() => !document.querySelector('dialog.onboarding-dialog').open, null, { timeout: 5000 });
    check((await app.page.evaluate((k) => localStorage.getItem(k), KEY)) === null, 'logout fecha o diálogo sem gravar "visto"');
  } finally {
    await app.close();
  }
}

/** Sessão expirada (30 min) fecha o diálogo sem gravar "visto". Usa o relógio falso do Playwright. */
async function sessaoExpirada() {
  const app = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await app.page.clock.install();
    await app.login();
    await esperaDialogo(app.page);
    await app.page.clock.fastForward(31 * 60 * 1000);
    await app.page.waitForFunction(() => !document.querySelector('dialog.onboarding-dialog').open, null, { timeout: 5000 });
    check((await app.page.evaluate((k) => localStorage.getItem(k), KEY)) === null, 'sessão expirada fecha o diálogo sem gravar "visto"');
    check((await app.page.textContent('#msg-login')).includes('Sua sessão expirou'), 'sessão expirada volta à tela de login com aviso');
  } finally {
    await app.close();
  }
}

/** Sem chatbot_enabled, o passo da Guia não existe: são 3 passos. */
async function semLia() {
  const app = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_SEM_LIA) });
  try {
    await app.login();
    await esperaDialogo(app.page);
    const titulos = await percorrer(app.page);
    check(titulos.length === 3 && !titulos.includes(LIA_TITLE), `sem a flag da Guia: são 3 passos e nenhum é da Guia (${titulos.join(' → ')})`);
  } finally {
    await app.close();
  }
}

/** Botões do passo da Guia (abre a Guia) e do crachá (abre o crachá); ambos fecham e gravam "visto". */
async function botoesAbremLiaECracha() {
  const lia = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await lia.login();
    await esperaDialogo(lia.page);
    check(await irAte(lia.page, LIA_TITLE), 'o passo "Conheça a Guia" é alcançado com Próximo');
    await lia.page.click(`${DIALOG} button:has-text("Abrir a Guia")`);
    await lia.page.waitForSelector('#lia-panel:not(.hidden)', { timeout: 10000 });
    check((await dialogoAberto(lia.page)) === 0, 'o botão "Abrir a Guia" fecha o diálogo e abre a Guia');
    check((await lia.page.evaluate((k) => localStorage.getItem(k), KEY)) === '1', 'abrir a Guia pelo diálogo grava "visto"');
  } finally {
    await lia.close();
  }
  const cracha = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await cracha.login();
    await esperaDialogo(cracha.page);
    await irAte(cracha.page, 'Seu QR de presença');
    await cracha.page.click(`${DIALOG} button:has-text("Abrir meu crachá")`);
    await cracha.page.waitForSelector('#modal-learn-credential:not(.hidden)', { timeout: 10000 });
    check((await dialogoAberto(cracha.page)) === 0, 'o botão "Abrir meu crachá" fecha o diálogo e abre o crachá');
  } finally {
    await cracha.close();
  }
}

/** 375x812: sem rolagem, alvos >= 44 px, axe nos passos (com e sem a Guia). */
async function celularEAxe() {
  const app = await startApp({ role: 'member', firstLogin: true, viewport: MOBILE, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await app.login();
    await esperaDialogo(app.page);
    await checaMobile(app.page, 'passo 1');
    await axeGate(app.page, 'onboarding 375x812 (passo 1)');
    await irAte(app.page, LIA_TITLE);
    await checaMobile(app.page, 'passo da Guia');
    await axeGate(app.page, 'onboarding 375x812 (Guia)');
  } finally {
    await app.close();
  }
}

// ---------- ENG-04: primeiro quiz em até 2 toques ----------
const MAX_TOQUES = 2;
const PRIMEIRO_QUIZ = 'Fazer o primeiro quiz';
const IGNORAVEL = /\b(THREE|QRCode|\$3Dmol|SmilesDrawer|Chart|OCL|Html5QrcodeScanner|initRDKitModule)\b/;

function engajamento(last) {
  return {
    apiGetFeatureFlags: () => ({ success: true, flags: FLAGS_SEM_LIA }),
    apiLearnGetEngagement: () => ({
      success: true,
      engagement: {
        today: '2026-11-01', streak: { current: last ? 2 : 0, best: last ? 3 : 0, activeToday: false },
        goal: { target: 10, todayQuestions: 0, reached: false, persisted: false }, dailyQuizDone: false,
        last: last ? { module: 'toxicologia', activity: 'quiz_estudo', at: '2026-10-31T14:00:00.000Z' } : null,
      },
    }),
  };
}

/** Conta só toques/cliques reais (isTrusted) do documento principal, a partir de zerarToques(). */
async function contarToques(app) {
  await app.context.addInitScript(() => {
    window.__toques = 0;
    document.addEventListener('click', (e) => { if (e.isTrusted) window.__toques += 1; }, true);
  });
}
const zerarToques = (page) => page.evaluate(() => { window.__toques = 0; });
const toques = (page) => page.evaluate(() => window.__toques);

/** O quiz de Farmacologia está aberto e já na questão 1, sem passar pelo hub Aprender. */
async function naPrimeiraQuestao(app, rotulo) {
  const el = await app.page.waitForSelector('.learn-frame:not(.hidden)', { timeout: 15000 });
  const frame = await el.contentFrame();
  await frame.waitForSelector('#quizContainer:not([hidden]) .option', { timeout: 15000 });
  const numero = await frame.textContent('#currentQuestion');
  const total = await frame.textContent('#totalQuestions');
  check(numero.trim() === '1' && Number(total) >= 1, `${rotulo}: o quiz abre direto na questão 1 de ${total.trim()}`);
  check(await app.page.locator('#learn-hub.hidden').count() === 1, `${rotulo}: sem passar pelo hub Aprender`);
  const erros = app.errors.filter((e) => !IGNORAVEL.test(e));
  check(erros.length === 0, `${rotulo}: sem erros de JavaScript` + (erros.length ? ': ' + erros.join(' | ') : ''));
}

/** Anda com "Próximo" até o último passo. */
async function percorrerAteUltimo(page) {
  for (let i = 0; i < 6; i += 1) {
    if ((await page.locator(`${DIALOG} button:has-text("Concluir")`).count()) === 1) return;
    await page.click(`${DIALOG} button:has-text("Próximo")`);
  }
}

/** Último passo do onboarding: 1 toque em "Fazer o primeiro quiz" abre a questão 1. */
async function primeiroQuizNoOnboarding() {
  const app = await startApp({ role: 'member', firstLogin: true, workerHandlers: engajamento(false) });
  try {
    await contarToques(app);
    await app.login();
    await esperaDialogo(app.page);
    await percorrerAteUltimo(app.page);
    check(await app.page.locator(`${DIALOG} button:has-text("${PRIMEIRO_QUIZ}")`).isVisible(), 'último passo: botão "Fazer o primeiro quiz" visível');
    await zerarToques(app.page);
    await app.page.click(`${DIALOG} button:has-text("${PRIMEIRO_QUIZ}")`);
    await naPrimeiraQuestao(app, 'onboarding');
    const n = await toques(app.page);
    check(n <= MAX_TOQUES, `onboarding: do último passo à questão 1 em ${n} toque(s) (máximo ${MAX_TOQUES})`);
    check((await dialogoAberto(app.page)) === 0, 'onboarding: o diálogo fecha');
    check((await app.page.evaluate((k) => localStorage.getItem(k), KEY)) === '1', 'onboarding: grava "visto"');
  } finally {
    await app.close();
  }
}

/** Início de quem nunca fez quiz: "Pular" no onboarding (1 toque) + "Fazer o primeiro quiz" (2º toque). */
async function primeiroQuizNaInicio() {
  const app = await startApp({ role: 'member', firstLogin: true, workerHandlers: engajamento(false) });
  try {
    await contarToques(app);
    await app.login();
    await esperaDialogo(app.page);
    await zerarToques(app.page);
    await app.page.click(`${DIALOG} button:has-text("Pular")`);
    await app.page.waitForSelector(`.eng-first button:has-text("${PRIMEIRO_QUIZ}")`, { timeout: 15000 });
    const primarios = await app.page.locator('.eng-panel .eng-btn-primary').allTextContents();
    check(primarios.length === 1 && primarios[0] === PRIMEIRO_QUIZ, `Início: o único botão primário é "${PRIMEIRO_QUIZ}" (${primarios.join(' | ')})`);
    await app.page.click(`.eng-first button:has-text("${PRIMEIRO_QUIZ}")`);
    await naPrimeiraQuestao(app, 'Início');
    const n = await toques(app.page);
    check(n <= MAX_TOQUES, `Início: do onboarding à questão 1 em ${n} toque(s) (Pular + primeiro quiz; máximo ${MAX_TOQUES})`);
  } finally {
    await app.close();
  }
}

/** Quem já tem histórico: a Início não ganha o botão do primeiro quiz. */
async function inicioComHistoricoIgual() {
  const app = await startApp({ role: 'member', workerHandlers: engajamento(true) });
  try {
    await app.login();
    await app.page.waitForSelector('.eng-panel', { timeout: 15000 });
    check(await app.page.locator('.eng-first').count() === 0, 'Início com histórico: sem o bloco do primeiro quiz');
    check((await app.page.locator('.eng-panel').textContent()).includes('Continuar de onde parou'), 'Início com histórico: segue com "Continuar de onde parou"');
  } finally {
    await app.close();
  }
}

const MEM_TITLE = 'Memória de estudo (opcional)';
const MEM_GET = () => ({
  success: true, alpha: true, available: true, consent: { status: 'none', current: false, needsReconsent: false, purposeVersion: 'memoria-2026-10-v1' },
  items: [], vocabulary: { topics: [], preferences: [], goals: [] }, limits: { maxItems: 60, retentionUnusedDays: 180, retentionMaxMonths: 12 },
});

/** Passo da memória de estudo: só com o cartão disponível; leva ao Perfil; "Pular" é o "agora não" e não ativa nada. 375 e 320 px, axe. */
async function passoDaMemoria() {
  for (const width of [375, 320]) {
    const handlers = Object.assign({}, comFlags(FLAGS_LIA), { apiMemoryGet: MEM_GET });
    const app = await startApp({ role: 'member', firstLogin: true, viewport: { width, height: 812 }, workerHandlers: handlers });
    try {
      await app.login();
      await esperaDialogo(app.page);
      check((await progresso(app.page)) === 'Passo 1 de 5', `${width}px: com o cartão disponível são 5 passos`);
      check(await irAte(app.page, MEM_TITLE), `${width}px: o passo "${MEM_TITLE}" é alcançado`);
      const corpo = await app.page.textContent('#onboarding-body');
      check(/A Guia explica/.test(corpo) && /Nada é ativado sem o seu aceite/.test(corpo), `${width}px: o texto é da Guia e diz que nada é ativado sem aceite`);
      await checaMobile(app.page, `onboarding ${width}px (memória)`);
      if (width === 375) await axeGate(app.page, 'onboarding 375x812 (memória)');
      await app.page.click(`${DIALOG} button:has-text("Conhecer a memória de estudo")`);
      await app.page.waitForSelector('#panel-profile:not(.hidden)');
      await app.page.waitForSelector('#memory-card [data-key="guide-next"]');
      check((await dialogoAberto(app.page)) === 0, `${width}px: o botão fecha o diálogo e leva ao cartão no Perfil`);
      check(app.calls.worker.filter((c) => c.action === 'apiMemorySetConsent').length === 0, `${width}px: nada é ativado pelo onboarding`);
      check(app.errors.length === 0, `sem erros de página (${app.errors.join('; ')})`);
    } finally {
      await app.close();
    }
  }
  const sem = await startApp({ role: 'member', firstLogin: true, workerHandlers: comFlags(FLAGS_LIA) });
  try {
    await sem.login();
    await esperaDialogo(sem.page);
    check((await progresso(sem.page)) === 'Passo 1 de 4', 'sem o cartão (flag desligada) o passo da memória não aparece');
  } finally {
    await sem.close();
  }
}

module.exports = async function onboarding() {
  await primeiroQuizNoOnboarding();
  await primeiroQuizNaInicio();
  await inicioComHistoricoIgual();
  await passosPorPapel();
  await escEnovaEntrada();
  await pular();
  await logoutFecha();
  await sessaoExpirada();
  await semLia();
  await botoesAbremLiaECracha();
  await passoDaMemoria();
  await celularEAxe();
};
