/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Atalhos do app instalado (MOB-08): entrar com #tela=<nome> abre a tela pedida e limpa o hash; nome desconhecido
 * fica no Início.
 */
const { startApp, check } = require('./harness');

async function entrarCom(hash) {
  const app = await startApp({ role: 'member' });
  try {
    await app.page.goto(app.baseUrl + hash);
    await app.page.fill('#login-email', app.ctx.profile.email);
    await app.page.fill('#login-password', 'senha-de-teste-123');
    await app.page.click('#form-login button[type=submit]');
    await app.page.waitForSelector('#app-root:not(.hidden)');
    return {
      aprender: await app.page.isVisible('#panel-learn'),
      inicio: await app.page.isVisible('#panel-home'),
      hash: await app.page.evaluate(() => window.location.hash),
    };
  } finally {
    await app.close();
  }
}

module.exports = async function atalhos() {
  const a = await entrarCom('#tela=aprender');
  check(a.aprender && !a.inicio, 'atalho #tela=aprender abre o Aprender depois do login');
  check(a.hash === '', 'o hash do atalho é limpo');
  const b = await entrarCom('#tela=naoexiste');
  check(b.inicio && !b.aprender, 'atalho desconhecido fica no Início');
};
