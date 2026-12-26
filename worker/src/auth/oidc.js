/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * oidc.js
 * Conferência do ID token do Google e da Apple (login rápido, sql/063). Sem biblioteca: WebCrypto do Worker.
 *
 * O token só vale se TUDO bater: algoritmo RS256 (nunca "none" nem HMAC), chave (kid) publicada pelo próprio
 * provedor (JWKS buscado por HTTPS no endereço fixo abaixo, nunca num endereço vindo do token), assinatura,
 * emissor, público (o client ID configurado no Worker), validade (exp/iat, com folga de 60 s) e o nonce de uso
 * único que o Worker emitiu para esta tentativa (comparado aqui; consumido no banco pelo serviço).
 * Nenhum segredo é necessário: o client ID é público; a chave pública vem do provedor.
 */

const CLOCK_SKEW_SECONDS = 60;
const MAX_TOKEN_LENGTH = 8192;
const JWKS_TTL_MS = 60 * 60 * 1000;
const JWKS_MIN_REFETCH_MS = 60 * 1000;

export const PROVIDERS = Object.freeze({
  google: Object.freeze({
    label: 'Google',
    jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: Object.freeze(['https://accounts.google.com', 'accounts.google.com']),
    audienceEnv: 'GOOGLE_CLIENT_ID',
  }),
  apple: Object.freeze({
    label: 'Apple',
    jwksUrl: 'https://appleid.apple.com/auth/keys',
    issuers: Object.freeze(['https://appleid.apple.com']),
    audienceEnv: 'APPLE_SERVICE_ID',
  }),
});

export class OidcError extends Error {
  constructor(reason) {
    super('ID token recusado: ' + reason);
    this.name = 'OidcError';
    this.reason = reason;
  }
}

const jwksCache = new Map(); // provider -> { keys, fetchedAt }

export function __resetJwksCacheForTests() {
  jwksCache.clear();
}

function base64UrlToBytes(part) {
  if (typeof part !== 'string' || !/^[A-Za-z0-9_-]*$/.test(part)) throw new OidcError('codificação inválida');
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJsonPart(part) {
  try {
    const json = JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));
    if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('não é objeto');
    return json;
  } catch (err) {
    if (err instanceof OidcError) throw err;
    throw new OidcError('conteúdo ilegível');
  }
}

/** Audiências configuradas: aceita várias separadas por vírgula (ex.: web e app). */
export function audiencesFor(env, provider) {
  const cfg = PROVIDERS[provider];
  if (!cfg || !env) return [];
  return String(env[cfg.audienceEnv] || '').split(',').map((s) => s.trim()).filter(Boolean);
}

async function fetchJwks(provider, fetchImpl) {
  const cfg = PROVIDERS[provider];
  const res = await fetchImpl(cfg.jwksUrl, { headers: { Accept: 'application/json' } });
  if (!res || !res.ok) throw new OidcError('chaves do provedor indisponíveis');
  const body = await res.json();
  const keys = body && Array.isArray(body.keys) ? body.keys : [];
  jwksCache.set(provider, { keys, fetchedAt: Date.now() });
  return keys;
}

async function findKey(provider, kid, fetchImpl) {
  const cached = jwksCache.get(provider);
  const fresh = cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS;
  let keys = fresh ? cached.keys : await fetchJwks(provider, fetchImpl);
  let key = keys.find((k) => k && k.kid === kid);
  // Rotação de chave: busca de novo uma vez, sem martelar o provedor.
  if (!key && fresh && Date.now() - cached.fetchedAt >= JWKS_MIN_REFETCH_MS) {
    keys = await fetchJwks(provider, fetchImpl);
    key = keys.find((k) => k && k.kid === kid);
  }
  if (!key || key.kty !== 'RSA' || typeof key.n !== 'string' || typeof key.e !== 'string') {
    throw new OidcError('chave desconhecida');
  }
  return key;
}

/**
 * Confere o ID token e devolve as declarações que importam.
 * @returns {{ provider, subject, email, emailVerified, name, nonce }}
 */
export async function verifyIdToken(provider, idToken, { env, expectedNonce, checkNonce, now = Date.now(), fetchImpl = fetch } = {}) {
  const cfg = PROVIDERS[provider];
  if (!cfg) throw new OidcError('provedor desconhecido');
  const audiences = audiencesFor(env, provider);
  if (!audiences.length) throw new OidcError('provedor não configurado');
  if (typeof idToken !== 'string' || !idToken || idToken.length > MAX_TOKEN_LENGTH) throw new OidcError('token ausente ou grande demais');

  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[2]) throw new OidcError('formato inválido');
  const header = decodeJsonPart(parts[0]);
  const claims = decodeJsonPart(parts[1]);

  if (header.alg !== 'RS256') throw new OidcError('algoritmo não aceito');
  if (typeof header.kid !== 'string' || !header.kid) throw new OidcError('sem kid');

  const jwk = await findKey(provider, header.kid, fetchImpl);
  const key = await crypto.subtle.importKey(
    'jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
  );
  const signed = new TextEncoder().encode(parts[0] + '.' + parts[1]);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64UrlToBytes(parts[2]), signed);
  if (!ok) throw new OidcError('assinatura inválida');

  if (!cfg.issuers.includes(claims.iss)) throw new OidcError('emissor inválido');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.some((a) => audiences.includes(a))) throw new OidcError('público inválido');
  const nowSec = Math.floor(now / 1000);
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < nowSec) throw new OidcError('expirado');
  if (typeof claims.iat === 'number' && claims.iat - CLOCK_SKEW_SECONDS > nowSec) throw new OidcError('emitido no futuro');
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) throw new OidcError('sem sub');
  // O nonce: comparado direto (expectedNonce) ou por uma função do chamador (checkNonce: o banco só guarda o hash).
  if (typeof claims.nonce !== 'string' || !claims.nonce) throw new OidcError('nonce inválido');
  const nonceOk = typeof checkNonce === 'function'
    ? (await checkNonce(claims.nonce)) === true
    : typeof expectedNonce === 'string' && expectedNonce !== '' && claims.nonce === expectedNonce;
  if (!nonceOk) throw new OidcError('nonce inválido');

  const email = typeof claims.email === 'string' && claims.email.length <= 255 ? claims.email.trim().toLowerCase() : null;
  // Google manda booleano; a Apple, às vezes, a string "true".
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  const name = typeof claims.name === 'string' ? claims.name.trim().slice(0, 150) : null;

  return { provider, subject: claims.sub, email, emailVerified, name, nonce: claims.nonce };
}
