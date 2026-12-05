/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * extrator/caixa.js
 * Cifra as chaves de API do extrator em repouso (AES-256-GCM), no mesmo desenho de mfa/secretBox.js: chave derivada
 * por HKDF-SHA256 do secret do Worker EXTRATOR_CHAVES_SEGREDO (mínimo 32 caracteres; SEM reserva em outro segredo:
 * sem ele o cadastro de chaves fica desligado) e AAD = id da linha (cifra copiada para outra linha não decifra).
 * Formato: "v1.<iv base64url>.<texto cifrado base64url>".
 */
const VERSAO = 'v1';
const HKDF_INFO = 'laift-extrator-chaves-v1';
export const MIN_SEGREDO = 32;

function paraB64Url(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function deB64Url(texto) {
  const p = texto.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (texto.length % 4)) % 4);
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
}

/** O cadastro de chaves só liga com o segredo próprio configurado. */
export function caixaConfigurada(env) {
  return String((env && env.EXTRATOR_CHAVES_SEGREDO) || '').trim().length >= MIN_SEGREDO;
}

async function derivar(env) {
  if (!caixaConfigurada(env)) throw new Error('EXTRATOR_CHAVES_SEGREDO ausente ou curto demais.');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(env.EXTRATOR_CHAVES_SEGREDO).trim()), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode(HKDF_INFO) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function cifrar(env, texto, idLinha) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(String(idLinha)) }, await derivar(env), new TextEncoder().encode(texto));
  return [VERSAO, paraB64Url(iv), paraB64Url(new Uint8Array(c))].join('.');
}

export async function decifrar(env, guardado, idLinha) {
  const p = String(guardado || '').split('.');
  if (p.length !== 3 || p[0] !== VERSAO) throw new Error('Chave do extrator em formato desconhecido.');
  const t = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64Url(p[1]), additionalData: new TextEncoder().encode(String(idLinha)) }, await derivar(env), deB64Url(p[2]));
  return new TextDecoder().decode(t);
}
