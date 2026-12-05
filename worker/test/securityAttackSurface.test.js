/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * securityAttackSurface.test.js — ataques de superfície (roteador) contra o Worker real (PGlite):
 *  - CORS: origem estranha não recebe Access-Control-Allow-Origin nem Credentials;
 *  - cabeçalhos de segurança presentes em toda resposta;
 *  - DoS por corpo gigante barrado antes do parse; JSON malformado vira 400 e não 500;
 *  - cookie de sessão (marcador) só vale para origem do mesmo site; origem estranha recebe "sessão inválida";
 *  - métodos não suportados; caminhos fora da API.
 */
import { jest } from '@jest/globals';
import { bootAttackTarget, seedUser, callWorker, callAction } from './helpers/attackHarness.js';

let T;
let user;

beforeAll(async () => {
  T = await bootAttackTarget({ SESSION_COOKIE_SITE: 'diretoria-dpf.github.io' });
  user = await seedUser(T.sql, { email: 'surf@example.com', role: 'member', username: 'surf' });
}, 60000);

afterAll(() => { jest.resetModules(); });

describe('CORS', () => {
  test('origem permitida recebe ACAO e Credentials', async () => {
    const res = await callWorker(T, { action: 'apiGetFeatureFlags', args: [] }, { origin: T.origin });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(T.origin);
    expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true');
  });
  test('origem estranha NÃO recebe ACAO nem Credentials', async () => {
    const res = await callWorker(T, { action: 'apiGetFeatureFlags', args: [] }, { origin: 'https://evil.example.com' });
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(res.headers.get('Access-Control-Allow-Credentials')).toBeNull();
  });
  test('preflight de origem estranha não libera a origem', async () => {
    const res = await callWorker(T, undefined, { method: 'OPTIONS', origin: 'https://evil.example.com' });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('cabeçalhos de segurança', () => {
  test('toda resposta traz nosniff, no-referrer e HSTS', async () => {
    const res = await callWorker(T, { action: 'apiGetFeatureFlags', args: [] });
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(res.headers.get('Strict-Transport-Security')).toMatch(/max-age=\d+/);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('DoS e entrada malformada', () => {
  test('corpo acima do teto é barrado com 413 antes do handler', async () => {
    const res = await callWorker(T, { action: 'apiLogin', args: ['x'.repeat(200 * 1024)] });
    expect(res.status).toBe(413);
  });
  test('Content-Length gigante é barrado sem ler o corpo', async () => {
    const res = await callWorker(T, { action: 'apiLogin', args: [] }, { headers: { 'Content-Length': String(100 * 1024 * 1024) } });
    expect(res.status).toBe(413);
  });
  test('JSON malformado vira 400, nunca 500', async () => {
    const request = new Request('https://api.example.com/', {
      method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: T.origin }, body: '{ not json',
    });
    const res = await T.worker.fetch(request, T.env, { waitUntil() {} });
    expect(res.status).toBe(400);
  });
  test('args não-array não derruba o handler', async () => {
    const r = await callAction(T, 'apiGetFeatureFlags', undefined);
    expect(r.status).not.toBe(500);
  });
});

describe('marcador de cookie de sessão', () => {
  test('origem do mesmo site + marcador sem cookie = sessão inválida (não vaza)', async () => {
    const r = await callAction(T, 'apiGetMyProfile', ['cookie'], { origin: T.origin });
    expect(r.body && r.body.success).not.toBe(true);
  });
  test('origem estranha usando o marcador recebe sessão inválida (401)', async () => {
    const r = await callAction(T, 'apiGetMyProfile', ['cookie'], { origin: 'https://evil.example.com' });
    expect(r.body && r.body.success).not.toBe(true);
    expect(r.status).toBe(401);
  });
});

describe('método e caminho', () => {
  test('GET na API (não /health) é 405', async () => {
    const res = await T.worker.fetch(new Request('https://api.example.com/', { method: 'GET', headers: { Origin: T.origin } }), T.env, { waitUntil() {} });
    expect(res.status).toBe(405);
  });
  test('POST em caminho desconhecido é 404', async () => {
    const res = await T.worker.fetch(new Request('https://api.example.com/admin/secret', {
      method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: T.origin }, body: JSON.stringify({ action: 'apiLogin', args: [] }),
    }), T.env, { waitUntil() {} });
    expect(res.status).toBe(404);
  });
  test('/health responde sem tocar o banco', async () => {
    const res = await T.worker.fetch(new Request('https://api.example.com/health', { method: 'GET' }), T.env, { waitUntil() {} });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
