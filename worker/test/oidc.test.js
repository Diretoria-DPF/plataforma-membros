/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * oidc.test.js — conferência do ID token do Google e da Apple (worker/src/auth/oidc.js, sql/063).
 * Prova que só passa token assinado pela chave publicada do provedor, com emissor, público, validade e nonce certos.
 */
import { verifyIdToken, __resetJwksCacheForTests, audiencesFor, PROVIDERS } from '../src/auth/oidc.js';
import { GOOGLE_CLIENT, APPLE_CLIENT, makeKeyPair, signToken, jwksFetch, googleClaims, appleClaims } from './helpers/oidcTestKeys.js';

const NONCE = 'nonce-de-teste-0123456789abcdef';
const env = { GOOGLE_CLIENT_ID: GOOGLE_CLIENT, APPLE_SERVICE_ID: APPLE_CLIENT };
let google;
let apple;
let impostor;
let fetchImpl;

beforeAll(async () => {
  google = await makeKeyPair('g-1');
  apple = await makeKeyPair('a-1');
  impostor = await makeKeyPair('g-1'); // mesmo kid, chave de outra pessoa
});

beforeEach(() => {
  __resetJwksCacheForTests();
  fetchImpl = jwksFetch({ [PROVIDERS.google.jwksUrl]: [google.jwk], [PROVIDERS.apple.jwksUrl]: [apple.jwk] });
});

const verify = (provider, token, extra = {}) => verifyIdToken(provider, token, { env, expectedNonce: NONCE, fetchImpl, ...extra });

describe('oidc — tokens válidos', () => {
  test('Google: devolve sub, e-mail em minúsculas, verificado e nome', async () => {
    const token = await signToken(google, googleClaims({ nonce: NONCE, email: 'Ana@Gmail.com' }));
    await expect(verify('google', token)).resolves.toEqual({
      provider: 'google', subject: '1100000000000001', email: 'ana@gmail.com', emailVerified: true, name: 'Ana Souza', nonce: NONCE,
    });
  });

  test('Apple: email_verified como string "true" vale; sem nome', async () => {
    const token = await signToken(apple, appleClaims({ nonce: NONCE }));
    const out = await verify('apple', token);
    expect(out).toMatchObject({ provider: 'apple', subject: '000123.abcdef.0456', emailVerified: true, name: null });
  });

  test('aud em lista e várias audiências configuradas (web e app)', async () => {
    const token = await signToken(google, googleClaims({ nonce: NONCE, aud: ['outro', 'app-android'] }));
    await expect(verify('google', token, { env: { GOOGLE_CLIENT_ID: GOOGLE_CLIENT + ', app-android' } })).resolves.toMatchObject({ subject: '1100000000000001' });
    expect(audiencesFor({ GOOGLE_CLIENT_ID: ' a , b ,' }, 'google')).toEqual(['a', 'b']);
  });

  test('JWKS fica em cache: duas conferências, uma busca', async () => {
    const t = await signToken(google, googleClaims({ nonce: NONCE }));
    await verify('google', t);
    await verify('google', t);
    expect(fetchImpl.calls).toEqual([PROVIDERS.google.jwksUrl]);
  });
});

describe('oidc — recusas', () => {
  const cases = [
    ['assinado por outra chave com o mesmo kid', async () => signToken(impostor, googleClaims({ nonce: NONCE })), 'assinatura inválida'],
    ['kid desconhecido', async () => signToken(google, googleClaims({ nonce: NONCE }), { kid: 'nao-existe' }), 'chave desconhecida'],
    ['alg none', async () => (await signToken(google, googleClaims({ nonce: NONCE }), { alg: 'none' })), 'algoritmo não aceito'],
    ['alg HS256', async () => (await signToken(google, googleClaims({ nonce: NONCE }), { alg: 'HS256' })), 'algoritmo não aceito'],
    ['emissor errado', async () => signToken(google, googleClaims({ nonce: NONCE, iss: 'https://evil.example' })), 'emissor inválido'],
    ['público de outro app', async () => signToken(google, googleClaims({ nonce: NONCE, aud: 'outro-app' })), 'público inválido'],
    ['expirado', async () => signToken(google, googleClaims({ nonce: NONCE, exp: Math.floor(Date.now() / 1000) - 120 })), 'expirado'],
    ['emitido no futuro', async () => signToken(google, googleClaims({ nonce: NONCE, iat: Math.floor(Date.now() / 1000) + 3600 })), 'emitido no futuro'],
    ['nonce diferente (replay de outra tentativa)', async () => signToken(google, googleClaims({ nonce: 'outro-nonce-0123456789' })), 'nonce inválido'],
    ['sem nonce', async () => signToken(google, googleClaims()), 'nonce inválido'],
    ['sem sub', async () => signToken(google, googleClaims({ nonce: NONCE, sub: '' })), 'sem sub'],
  ];
  test.each(cases)('%s', async (_label, make, reason) => {
    await expect(verify('google', await make())).rejects.toMatchObject({ name: 'OidcError', reason });
  });

  test('token do Google apresentado como Apple é recusado (chave e emissor de outro provedor)', async () => {
    const token = await signToken(google, googleClaims({ nonce: NONCE }));
    await expect(verify('apple', token)).rejects.toMatchObject({ name: 'OidcError' });
  });

  test('assinatura adulterada (payload trocado depois de assinar)', async () => {
    const token = await signToken(google, googleClaims({ nonce: NONCE }));
    const [h, , s] = token.split('.');
    const forged = h + '.' + Buffer.from(JSON.stringify(googleClaims({ nonce: NONCE, sub: 'admin' }))).toString('base64url') + '.' + s;
    await expect(verify('google', forged)).rejects.toMatchObject({ reason: 'assinatura inválida' });
  });

  test('provedor sem client ID configurado, desconhecido, token malformado ou grande demais', async () => {
    const token = await signToken(google, googleClaims({ nonce: NONCE }));
    await expect(verify('google', token, { env: {} })).rejects.toMatchObject({ reason: 'provedor não configurado' });
    await expect(verify('facebook', token)).rejects.toMatchObject({ reason: 'provedor desconhecido' });
    await expect(verify('google', 'a.b')).rejects.toMatchObject({ reason: 'formato inválido' });
    await expect(verify('google', 'x'.repeat(9000))).rejects.toMatchObject({ reason: 'token ausente ou grande demais' });
    await expect(verify('google', '***.***.***')).rejects.toMatchObject({ name: 'OidcError' });
  });

  test('chaves do provedor fora do ar: recusa (nunca aceita sem conferir)', async () => {
    const token = await signToken(google, googleClaims({ nonce: NONCE }));
    const down = async () => ({ ok: false, json: async () => ({}) });
    await expect(verify('google', token, { fetchImpl: down })).rejects.toMatchObject({ reason: 'chaves do provedor indisponíveis' });
  });
});
