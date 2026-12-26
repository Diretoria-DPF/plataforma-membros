/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Login rápido (login-rapido.js, sql/063). Sem navegador: lógica pura, registro sob demanda e a CSP intacta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const read = (rel) => fs.readFileSync(path.join(frontend, rel), 'utf8');
const { provedoresVisiveis, lerVolta, destinoSeguro, novaChave, proximoPasso, validarCadastro } = require('../login-rapido.js');

test('provedoresVisiveis: só com a flag ligada e provedor conhecido', () => {
  assert.deepEqual(provedoresVisiveis({ success: true, enabled: false, providers: [{ provider: 'google' }] }), []);
  assert.deepEqual(provedoresVisiveis(null), []);
  const lista = provedoresVisiveis({ success: true, enabled: true, providers: [{ provider: 'google' }, { provider: 'facebook' }, { provider: 'apple' }] });
  assert.deepEqual(lista.map((p) => p.provider), ['google', 'apple']);
});

test('lerVolta: ticket, erro conhecido, erro desconhecido vira genérico, outros fragmentos são ignorados', () => {
  assert.deepEqual(lerVolta('#login-rapido=abcDEF0123456789_-xyz'), { ticket: 'abcDEF0123456789_-xyz' });
  assert.equal(lerVolta('#login-rapido-erro=cancelado').erro, 'cancelado');
  assert.equal(lerVolta('#login-rapido-erro=qualquer').erro, 'conta');
  assert.equal(lerVolta('#login-rapido=<script>'), null);
  assert.equal(lerVolta('#tela=perfil'), null);
  assert.equal(lerVolta(''), null);
});

test('destinoSeguro: só a página do Google ou da Apple', () => {
  assert.ok(destinoSeguro('https://accounts.google.com/o/oauth2/v2/auth?x=1'));
  assert.ok(destinoSeguro('https://appleid.apple.com/auth/authorize?x=1'));
  assert.ok(!destinoSeguro('https://accounts.google.com.evil.example/'));
  assert.ok(!destinoSeguro('javascript:alert(1)'));
  assert.ok(!destinoSeguro(undefined));
});

test('novaChave: 43 caracteres base64url, diferente a cada vez', () => {
  const btoa = (s) => Buffer.from(s, 'binary').toString('base64');
  const a = novaChave(webcrypto, btoa);
  const b = novaChave(webcrypto, btoa);
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, b);
});

test('proximoPasso: erro, MFA, cadastro curto e entrada', () => {
  assert.deepEqual(proximoPasso({ success: false, message: 'Banida.' }), { tipo: 'erro', mensagem: 'Banida.' });
  assert.equal(proximoPasso(null).tipo, 'erro');
  assert.deepEqual(proximoPasso({ success: true, mfaRequired: true, mfaToken: 't' }), { tipo: 'mfa', mfaToken: 't' });
  assert.deepEqual(proximoPasso({ success: true, signupRequired: true, signupToken: 's', email: 'a@b.c', suggestedName: 'Ana' }),
    { tipo: 'cadastro', signupToken: 's', email: 'a@b.c', nome: 'Ana' });
  assert.deepEqual(proximoPasso({ success: true, sessionToken: 'cookie' }), { tipo: 'entrar' });
  assert.equal(proximoPasso({ success: true }).tipo, 'erro');
});

test('validarCadastro: nome, usuário, telefone e os dois aceites', () => {
  const ok = { fullName: 'Ana Souza', username: 'ana.souza', phone: '71999990000', termsAccepted: true, privacyAccepted: true };
  assert.equal(validarCadastro(ok), '');
  assert.match(validarCadastro({ ...ok, fullName: 'A' }), /nome completo/);
  assert.match(validarCadastro({ ...ok, username: 'a b' }), /usuário/);
  assert.match(validarCadastro({ ...ok, phone: '123' }), /telefone/);
  assert.match(validarCadastro({ ...ok, termsAccepted: false }), /Termos/);
  assert.match(validarCadastro({ ...ok, privacyAccepted: 'sim' }), /Privacidade/);
});

test('registro: espaço vazio e escondido no index.html, pacote sob demanda e app.js monta com a flag ou na volta', () => {
  const html = read('index.html');
  assert.match(html, /<div id="login-rapido" class="login-rapido" hidden><\/div>/);
  assert.ok(!html.includes('src="login-rapido.js"'), 'não entra no carregamento inicial');
  assert.match(read('lazy-bundles.js'), /loginRapido: \['login-rapido\.js'\]/);
  const app = read('app.js');
  assert.match(app, /data-flag-social-login-enabled/);
  assert.match(app, /#login-rapido/);
  assert.match(read('scripts/build.js'), /'login-rapido\.js', 'login-rapido\.css'/);
});

test('CSP intacta: nenhum endereço do Google ou da Apple no index.html (nada de script de terceiros)', () => {
  const csp = read('index.html').match(/http-equiv="Content-Security-Policy"[^>]*content="([^"]+)"/)[1];
  assert.ok(!/google|apple/i.test(csp));
});
