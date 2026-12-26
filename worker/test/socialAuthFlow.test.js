/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * socialAuthFlow.test.js — login rápido com Google e Apple de ponta a ponta (PGlite com TODAS as migrações).
 * Provedor de mentira (helpers/oidcTestKeys.js): chaves RSA reais, nenhuma rede. O caminho inteiro passa pelo roteador
 * do Worker: apiSocialStart → (provedor) → POST /v1/oauth/callback (form_post, 303 para o site) → apiSocialRedeem.
 * Prova: flag desligada barra tudo; o endereço de autorização é o do provedor com form_post e o callback fixo;
 * primeira entrada pede o cadastro curto e cria VISITANTE com e-mail confirmado, aceites e conta ligada; a volta
 * reusa a ligação; state/nonce/ticket são de uso único; o ticket só vale no navegador que começou (login CSRF);
 * token falso não entra; e-mail de perfil confirmado liga, não confirmado não; banida não entra; MFA segue exigido.
 */
import { jest } from '@jest/globals';
import { createMigratedDb, toSql } from './helpers/pgliteSql.js';
import { makeEnv } from './helpers/mockEnv.js';
import * as S from '../src/security.js';
import { __resetFlagCacheForTests } from '../src/services/featureFlagService.js';
import { PROVIDERS, __resetJwksCacheForTests } from '../src/auth/oidc.js';
import { GOOGLE_CLIENT, APPLE_CLIENT, makeKeyPair, signToken, jwksFetch, googleClaims, appleClaims } from './helpers/oidcTestKeys.js';

let db;
let sql;
let env;
let google;
let apple;
let impostor;
let ipSeq = 0;
let worker;
let API_REGISTRY;

// O roteador do Worker (index.js) usa o PGlite deste teste no lugar do Neon.
jest.unstable_mockModule('../src/db.js', () => ({
  createDb: () => sql,
  createMemoryDb: () => null,
}));

const SITE = 'https://laift.com.br/';
const CALLBACK = 'https://api.laift.com.br/v1/oauth/callback';
const KEY = 'chave-do-navegador-0123456789abcdefABCDEF';
const call = (action, ...args) => API_REGISTRY[action](sql, env, args);
const one = async (text, params = []) => (await db.query(text, params)).rows[0];
const setFlag = async (on) => {
  await db.query("UPDATE feature_flags SET enabled = $1 WHERE key = 'social_login_enabled'", [on]);
  __resetFlagCacheForTests();
};

/** Volta do provedor como o navegador faria: POST form-urlencoded no roteador real do Worker. */
async function postCallback(fields) {
  const res = await worker.fetch(new Request(CALLBACK, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': env.clientIp },
    body: new URLSearchParams(fields).toString(),
  }), env, {});
  return res;
}

function fragmentOf(res) {
  const loc = res.headers.get('Location') || '';
  expect(loc.startsWith(SITE + '#')).toBe(true);
  return new URLSearchParams(loc.slice(loc.indexOf('#') + 1));
}

/** Começa, "vai ao provedor" (assina o token com o nonce do endereço) e volta. Devolve o ticket. */
async function goAndBack(provider, claims, { key = KEY, extraForm = {}, signer } = {}) {
  const start = await call('apiSocialStart', { provider, browserKey: key });
  expect(start).toMatchObject({ success: true, provider });
  const url = new URL(start.authorizeUrl);
  const keys = signer || (provider === 'google' ? google : apple);
  const base = provider === 'google' ? googleClaims(claims) : appleClaims(claims);
  const idToken = await signToken(keys, { ...base, nonce: url.searchParams.get('nonce') });
  const res = await postCallback({ state: url.searchParams.get('state'), id_token: idToken, ...extraForm });
  expect(res.status).toBe(303);
  return { res, frag: fragmentOf(res), url };
}

async function login(provider, claims, opts = {}) {
  const { frag } = await goAndBack(provider, claims, opts);
  const ticket = frag.get('login-rapido');
  expect(ticket).toBeTruthy();
  return call('apiSocialRedeem', { ticket, browserKey: opts.key || KEY });
}

async function addProfile(email, { confirmed = true, status = 'active', role = 'member', username } = {}) {
  const row = await one(
    `INSERT INTO profiles (full_name, email, password_hash, phone, role, status, email_confirmed_at, username)
     VALUES ('Pessoa Teste', $1, crypt('senha-de-teste-123', gen_salt('bf', 4)), '71999990000', $2, $3, $4, $5) RETURNING id`,
    [email, role, status, confirmed ? new Date() : null, username || email.split('@')[0].replace(/[^a-z0-9]/g, '').slice(0, 20)]
  );
  return row.id;
}

beforeAll(async () => {
  db = await createMigratedDb();
  sql = toSql(db);
  ({ API_REGISTRY } = await import('../src/handlers.js'));
  worker = (await import('../src/index.js')).default;
  google = await makeKeyPair('g-1');
  apple = await makeKeyPair('a-1');
  impostor = await makeKeyPair('g-1');
}, 60000);
afterAll(async () => { await db.close(); });

beforeEach(async () => {
  __resetJwksCacheForTests();
  // IP diferente a cada teste: os limites por IP não se misturam entre casos.
  ipSeq += 1;
  env = makeEnv({
    APP_BASE_URL: SITE,
    OAUTH_CALLBACK_URL: CALLBACK,
    GOOGLE_CLIENT_ID: GOOGLE_CLIENT,
    APPLE_SERVICE_ID: APPLE_CLIENT,
    APPLE_LOGIN_ENABLED: 'true', // nos testes a Apple fica ligada para provar o caminho; em produção nasce desligada
    clientIp: '198.51.100.' + ipSeq,
    fetchImpl: jwksFetch({ [PROVIDERS.google.jwksUrl]: [google.jwk], [PROVIDERS.apple.jwksUrl]: [apple.jwk] }),
  });
  global.fetch = jest.fn().mockResolvedValue({ ok: true, text: async () => '', json: async () => ({}) });
  await setFlag(true);
});

describe('flag social_login_enabled e configuração', () => {
  test('desligada (padrão da migração): config vazia; start, redeem, signup e a volta recusam', async () => {
    await setFlag(false);
    await expect(call('apiSocialConfig')).resolves.toEqual({ success: true, enabled: false, providers: [] });
    expect(await call('apiSocialStart', { provider: 'google', browserKey: KEY })).toMatchObject({ success: false });
    expect(await call('apiSocialRedeem', { ticket: 'x'.repeat(40), browserKey: KEY })).toMatchObject({ success: false });
    expect(await call('apiSocialSignup', { signupToken: 'x' })).toMatchObject({ success: false });
    const res = await postCallback({ state: 'y'.repeat(40), id_token: 'a.b.c' });
    expect(res.status).toBe(303);
    expect(fragmentOf(res).get('login-rapido-erro')).toBe('indisponivel');
    expect((await one('SELECT count(*)::int AS n FROM oauth_nonces')).n).toBe(0);
  });

  test('ligada: a config mostra só os botões configurados, sem client ID, endereço ou segredo', async () => {
    expect(await call('apiSocialConfig')).toEqual({ success: true, enabled: true, providers: [{ provider: 'google', label: 'Google' }, { provider: 'apple', label: 'Apple' }] });
    env.APPLE_SERVICE_ID = '';
    expect((await call('apiSocialConfig')).providers.map((p) => p.provider)).toEqual(['google']);
    expect(await call('apiSocialStart', { provider: 'apple', browserKey: KEY })).toMatchObject({ success: false, message: 'Forma de login indisponível.' });
    env.OAUTH_CALLBACK_URL = 'http://inseguro.example/cb'; // sem https: nada aparece
    expect((await call('apiSocialConfig')).enabled).toBe(false);
  });

  test('Apple desligada por padrão: sem APPLE_LOGIN_ENABLED="true" o botão some e o começo recusa, mesmo com o Services ID', async () => {
    delete env.APPLE_LOGIN_ENABLED;
    expect((await call('apiSocialConfig')).providers.map((p) => p.provider)).toEqual(['google']);
    expect(await call('apiSocialStart', { provider: 'apple', browserKey: KEY })).toMatchObject({ success: false, message: 'Forma de login indisponível.' });
    env.APPLE_LOGIN_ENABLED = 'false';
    expect((await call('apiSocialConfig')).providers.map((p) => p.provider)).toEqual(['google']);
    // A volta de uma tentativa da Apple começada antes de desligar também não vira login.
    env.APPLE_LOGIN_ENABLED = 'true';
    const a = new URL((await call('apiSocialStart', { provider: 'apple', browserKey: KEY })).authorizeUrl);
    delete env.APPLE_LOGIN_ENABLED;
    const token = await signToken(apple, { ...appleClaims({ sub: 'apple-desligada' }), nonce: a.searchParams.get('nonce') });
    expect(fragmentOf(await postCallback({ state: a.searchParams.get('state'), id_token: token })).get('login-rapido-erro')).toBe('indisponivel');
    expect((await one("SELECT count(*)::int AS n FROM oauth_tickets WHERE subject = 'apple-desligada'")).n).toBe(0);
  });

  test('o endereço de autorização é do provedor, com form_post, o callback fixo e nonce/state que só o banco conhece em hash', async () => {
    const g = new URL((await call('apiSocialStart', { provider: 'google', browserKey: KEY })).authorizeUrl);
    expect(g.origin + g.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(Object.fromEntries(g.searchParams)).toMatchObject({
      client_id: GOOGLE_CLIENT, redirect_uri: CALLBACK, response_type: 'id_token', response_mode: 'form_post', scope: 'openid email profile',
    });
    const a = new URL((await call('apiSocialStart', { provider: 'apple', browserKey: KEY })).authorizeUrl);
    expect(a.origin + a.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(Object.fromEntries(a.searchParams)).toMatchObject({ client_id: APPLE_CLIENT, redirect_uri: CALLBACK, response_type: 'code id_token', response_mode: 'form_post', scope: 'name email' });
    const raw = g.searchParams.get('nonce');
    expect((await one('SELECT count(*)::int AS n FROM oauth_nonces WHERE nonce_hash = $1', [raw])).n).toBe(0);
    expect((await one('SELECT count(*)::int AS n FROM oauth_nonces WHERE nonce_hash = $1', [await S.hashToken(raw, env.SESSION_TOKEN_PEPPER)])).n).toBe(1);
  });

  test('chave do navegador curta ou ausente é recusada', async () => {
    expect(await call('apiSocialStart', { provider: 'google', browserKey: 'curta' })).toMatchObject({ success: false });
    expect(await call('apiSocialStart', { provider: 'google' })).toMatchObject({ success: false });
  });
});

describe('primeira entrada, cadastro curto e volta', () => {
  test('Google: pede o cadastro; cria visitante confirmado, com aceites e conta ligada; a sessão vale', async () => {
    const first = await login('google', { sub: 'g-novo-1', email: 'nova@gmail.com', name: 'Nova Pessoa' });
    expect(first).toMatchObject({ success: true, signupRequired: true, email: 'nova@gmail.com', suggestedName: 'Nova Pessoa' });
    expect(first.sessionToken).toBeUndefined();
    expect((await one("SELECT count(*)::int AS n FROM profiles WHERE email = 'nova@gmail.com'")).n).toBe(0);

    const done = await call('apiSocialSignup', {
      signupToken: first.signupToken, fullName: 'Nova Pessoa', username: 'nova.pessoa', phone: '71988887777', termsAccepted: true, privacyAccepted: true,
    });
    expect(done).toMatchObject({ success: true, profile: { fullName: 'Nova Pessoa', role: 'visitor' } });
    const p = await one("SELECT id, role, status, email_confirmed_at FROM profiles WHERE email = 'nova@gmail.com'");
    expect(p).toMatchObject({ role: 'visitor', status: 'active' });
    expect(p.email_confirmed_at).not.toBeNull();
    expect((await one('SELECT count(*)::int AS n FROM consents WHERE profile_id = $1', [p.id])).n).toBe(2);
    expect(await one('SELECT provider, subject FROM auth_identities WHERE profile_id = $1', [p.id])).toEqual({ provider: 'google', subject: 'g-novo-1' });

    // A sessão devolvida é real: requireSession resolve a mesma pessoa, como visitante.
    expect(await S.requireSession(sql, env.SESSION_TOKEN_PEPPER, done.sessionToken)).toMatchObject({ profileId: p.id, role: 'visitor' });

    // O token de cadastro é de uso único.
    const again = await call('apiSocialSignup', {
      signupToken: first.signupToken, fullName: 'Nova Pessoa', username: 'outro.nome', phone: '71988887777', termsAccepted: true, privacyAccepted: true,
    });
    expect(again).toMatchObject({ success: false, message: expect.stringMatching(/expirou/) });

    // Volta: a mesma conta Google entra direto, sem cadastro.
    const back = await login('google', { sub: 'g-novo-1', email: 'nova@gmail.com' });
    expect(back).toMatchObject({ success: true, profile: { id: p.id } });
    expect(typeof back.sessionToken).toBe('string');
  });

  test('Apple: o nome vem do campo user da primeira volta; o e-mail de retransmissão vira o e-mail do perfil', async () => {
    const first = await login('apple', { sub: 'apple-sub-1', email: 'xyz@privaterelay.appleid.com' }, {
      extraForm: { user: JSON.stringify({ name: { firstName: 'Bia', lastName: 'Lima' }, email: 'xyz@privaterelay.appleid.com' }) },
    });
    expect(first).toMatchObject({ signupRequired: true, suggestedName: 'Bia Lima' });
    const done = await call('apiSocialSignup', {
      signupToken: first.signupToken, fullName: 'Bia Lima', username: 'bia_lima', phone: '71977776666', termsAccepted: true, privacyAccepted: true,
    });
    expect(done.success).toBe(true);
    expect(await one("SELECT provider FROM auth_identities WHERE subject = 'apple-sub-1'")).toEqual({ provider: 'apple' });
  });

  test('cadastro sem aceite dos termos ou com nome de usuário ocupado não perde o passo', async () => {
    await addProfile('ocupado@example.com', { username: 'ocupado' });
    const first = await login('google', { sub: 'g-novo-2', email: 'outra@gmail.com' });
    const base = { signupToken: first.signupToken, fullName: 'Outra Pessoa', phone: '71966665555', privacyAccepted: true };
    expect(await call('apiSocialSignup', { ...base, username: 'novo_nome', termsAccepted: false })).toMatchObject({ success: false, message: expect.stringMatching(/Termos/) });
    expect(await call('apiSocialSignup', { ...base, username: 'ocupado', termsAccepted: true })).toMatchObject({ success: false, message: expect.stringMatching(/em uso/) });
    expect(await call('apiSocialSignup', { ...base, username: 'novo_nome', termsAccepted: true })).toMatchObject({ success: true });
  });
});

describe('segurança da volta, do nonce e do ticket', () => {
  test('a volta repetida (mesmo state) não gera segundo ticket; o ticket também é de uso único', async () => {
    const id = await addProfile('replay@gmail.com');
    await db.query("INSERT INTO auth_identities (profile_id, provider, subject) VALUES ($1, 'google', 'g-replay')", [id]);
    const { frag, url } = await goAndBack('google', { sub: 'g-replay', email: 'replay@gmail.com' });
    const token = await signToken(google, { ...googleClaims({ sub: 'g-replay' }), nonce: url.searchParams.get('nonce') });
    expect(fragmentOf(await postCallback({ state: url.searchParams.get('state'), id_token: token })).get('login-rapido-erro')).toBe('expirado');
    const ticket = frag.get('login-rapido');
    expect((await call('apiSocialRedeem', { ticket, browserKey: KEY })).success).toBe(true);
    expect(await call('apiSocialRedeem', { ticket, browserKey: KEY })).toMatchObject({ success: false, message: expect.stringMatching(/neste navegador/) });
  });

  test('login CSRF: o ticket não serve em outro navegador (outra chave)', async () => {
    const id = await addProfile('atacante@gmail.com');
    await db.query("INSERT INTO auth_identities (profile_id, provider, subject) VALUES ($1, 'google', 'g-atacante')", [id]);
    const { frag } = await goAndBack('google', { sub: 'g-atacante', email: 'atacante@gmail.com' });
    const victim = await call('apiSocialRedeem', { ticket: frag.get('login-rapido'), browserKey: 'outra-chave-de-outro-navegador-0123456789' });
    expect(victim).toMatchObject({ success: false });
    expect((await one('SELECT count(*)::int AS n FROM sessions WHERE profile_id = $1', [id])).n).toBe(0);
  });

  test('token assinado por outra chave: volta com erro e não cria ticket nem sessão', async () => {
    const { frag } = await goAndBack('google', { sub: 'g-alvo', email: 'alvo@gmail.com' }, { signer: impostor });
    expect(frag.get('login-rapido-erro')).toBe('conta');
    expect(frag.get('login-rapido')).toBeNull();
    expect((await one("SELECT count(*)::int AS n FROM oauth_tickets WHERE subject = 'g-alvo'")).n).toBe(0);
  });

  test('token com o nonce de OUTRA tentativa não passa (nonce preso ao state)', async () => {
    const a = new URL((await call('apiSocialStart', { provider: 'google', browserKey: KEY })).authorizeUrl);
    const b = new URL((await call('apiSocialStart', { provider: 'google', browserKey: KEY })).authorizeUrl);
    const token = await signToken(google, { ...googleClaims({ sub: 'g-cruzado' }), nonce: a.searchParams.get('nonce') });
    expect(fragmentOf(await postCallback({ state: b.searchParams.get('state'), id_token: token })).get('login-rapido-erro')).toBe('conta');
  });

  test('token do Google entregue numa tentativa da Apple não passa', async () => {
    const a = new URL((await call('apiSocialStart', { provider: 'apple', browserKey: KEY })).authorizeUrl);
    const token = await signToken(google, { ...googleClaims({ sub: 'g-na-apple' }), nonce: a.searchParams.get('nonce') });
    expect(fragmentOf(await postCallback({ state: a.searchParams.get('state'), id_token: token })).get('login-rapido-erro')).toBe('conta');
  });

  test('pessoa cancelou no provedor, state desconhecido ou nenhum: volta ao site com o código certo', async () => {
    const a = new URL((await call('apiSocialStart', { provider: 'apple', browserKey: KEY })).authorizeUrl);
    expect(fragmentOf(await postCallback({ state: a.searchParams.get('state'), error: 'user_cancelled_authorize' })).get('login-rapido-erro')).toBe('cancelado');
    expect(fragmentOf(await postCallback({ state: 'desconhecido-0123456789abcdef', id_token: 'a.b.c' })).get('login-rapido-erro')).toBe('expirado');
    expect(fragmentOf(await postCallback({})).get('login-rapido-erro')).toBe('expirado');
  });

  test('a volta só redireciona para o endereço fixo do site, nunca para um endereço vindo da requisição', async () => {
    const res = await postCallback({ state: 'x'.repeat(40), redirect_uri: 'https://evil.example/', next: 'https://evil.example/' });
    expect(res.headers.get('Location').startsWith(SITE)).toBe(true);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
  });

  test('e-mail não verificado pelo provedor: não cria nem liga nada', async () => {
    const res = await login('google', { sub: 'g-sem-verif', email: 'semverif@gmail.com', email_verified: false });
    expect(res).toMatchObject({ success: false, message: expect.stringMatching(/e-mail confirmado/) });
    expect((await one("SELECT count(*)::int AS n FROM oauth_pending_signups WHERE email = 'semverif@gmail.com'")).n).toBe(0);
  });
});

describe('ligação com cadastro existente', () => {
  test('perfil já confirmado com o mesmo e-mail: liga a conta e entra no MESMO perfil', async () => {
    const id = await addProfile('membro@gmail.com');
    const res = await login('google', { sub: 'g-membro', email: 'membro@gmail.com' });
    expect(res).toMatchObject({ success: true, profile: { id, role: 'member' } });
    expect(await one("SELECT profile_id FROM auth_identities WHERE subject = 'g-membro'")).toEqual({ profile_id: id });
  });

  test('perfil com o e-mail ainda NÃO confirmado: recusa com orientação e não liga (ninguém toma a conta)', async () => {
    const id = await addProfile('pendente@gmail.com', { confirmed: false });
    expect(await login('google', { sub: 'g-pendente', email: 'pendente@gmail.com' })).toMatchObject({ success: false, message: expect.stringMatching(/aguardando confirmação/) });
    expect((await one('SELECT count(*)::int AS n FROM auth_identities WHERE profile_id = $1', [id])).n).toBe(0);
  });

  test('perfil que já tem OUTRA conta Google ligada: não troca em silêncio', async () => {
    const id = await addProfile('duas@gmail.com');
    await db.query("INSERT INTO auth_identities (profile_id, provider, subject) VALUES ($1, 'google', 'g-primeira')", [id]);
    expect(await login('google', { sub: 'g-segunda', email: 'duas@gmail.com' })).toMatchObject({ success: false, message: expect.stringMatching(/outra conta Google/) });
  });

  test('conta banida não entra (mensagem de banida, sem sessão)', async () => {
    const id = await addProfile('banida@gmail.com', { status: 'banned' });
    await db.query("INSERT INTO auth_identities (profile_id, provider, subject) VALUES ($1, 'google', 'g-banida')", [id]);
    expect(await login('google', { sub: 'g-banida', email: 'banida@gmail.com' })).toMatchObject({ success: false, message: expect.stringMatching(/banida/) });
    expect((await one('SELECT count(*)::int AS n FROM sessions WHERE profile_id = $1', [id])).n).toBe(0);
  });

  test('quem tem verificação em duas etapas recebe o desafio, não a sessão', async () => {
    const id = await addProfile('mfa@gmail.com', { role: 'admin' });
    await db.query("INSERT INTO mfa_credentials (profile_id, secret_enc, confirmed_at) VALUES ($1, 'cifrado-de-teste', now())", [id]);
    await db.query("INSERT INTO auth_identities (profile_id, provider, subject) VALUES ($1, 'google', 'g-mfa')", [id]);
    const res = await login('google', { sub: 'g-mfa', email: 'mfa@gmail.com' });
    expect(res).toMatchObject({ success: true, mfaRequired: true });
    expect(res.sessionToken).toBeUndefined();
    expect((await one('SELECT count(*)::int AS n FROM sessions WHERE profile_id = $1', [id])).n).toBe(0);
  });
});
