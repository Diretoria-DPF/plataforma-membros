/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Provedor OIDC de mentira para os testes do login rápido (sql/063): gera um par RSA de verdade (WebCrypto),
 * publica a chave pública num JWKS servido por um fetch falso e assina ID tokens RS256 como o Google e a Apple.
 * Nenhuma rede é usada; nenhuma chave real do Google/Apple aparece aqui.
 */
export const GOOGLE_CLIENT = 'teste-google.apps.googleusercontent.com';
export const APPLE_CLIENT = 'br.com.laift.teste.web';

const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

export async function makeKeyPair(kid) {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  );
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { kid, privateKey: pair.privateKey, jwk: { kty: 'RSA', n: jwk.n, e: jwk.e, kid, alg: 'RS256', use: 'sig' } };
}

export async function signToken(keyPair, claims, headerOverrides = {}) {
  const header = { alg: 'RS256', kid: keyPair.kid, typ: 'JWT', ...headerOverrides };
  const body = enc(header) + '.' + enc(claims);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(body));
  return body + '.' + Buffer.from(sig).toString('base64url');
}

/** fetch falso: serve o JWKS certo para cada provedor e conta as chamadas. */
export function jwksFetch(byUrl) {
  const calls = [];
  const fn = async (url) => {
    calls.push(url);
    const keys = byUrl[url];
    if (!keys) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => ({ keys }) };
  };
  fn.calls = calls;
  return fn;
}

export function googleClaims(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: 'https://accounts.google.com', aud: GOOGLE_CLIENT, sub: '1100000000000001', email: 'ana@gmail.com',
    email_verified: true, name: 'Ana Souza', iat: now, exp: now + 600, ...overrides,
  };
}

export function appleClaims(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: 'https://appleid.apple.com', aud: APPLE_CLIENT, sub: '000123.abcdef.0456', email: 'bia@privaterelay.appleid.com',
    email_verified: 'true', iat: now, exp: now + 600, ...overrides,
  };
}
