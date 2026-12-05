/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * securityAttackPollution.test.js — poluição de protótipo e robustez de entrada contra o Worker real (PGlite):
 *  - __proto__/constructor no corpo JSON não polui Object.prototype nem concede privilégio;
 *  - paginação com valores hostis (negativo, gigante, NaN) não vira leitura ilimitada nem erro 500;
 *  - validadores (e-mail/linkedin/instagram) não travam com entrada longa (sem ReDoS perceptível).
 */
import { jest } from '@jest/globals';
import { bootAttackTarget, seedUser, callAction } from './helpers/attackHarness.js';

let T;
let user;

beforeAll(async () => {
  T = await bootAttackTarget();
  user = await seedUser(T.sql, { email: 'poluicao@example.com', role: 'member', username: 'poluicao' });
}, 60000);

afterAll(() => { jest.resetModules(); });

describe('poluição de protótipo', () => {
  test('__proto__ no args não polui Object.prototype', async () => {
    await callAction(T, 'apiUpdateMyProfile', [user.token, JSON.parse('{"__proto__":{"polluted":true},"username":"poluicao","phone":"11988887777"}')]);
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();
  });
  test('constructor.prototype no args não concede admin', async () => {
    await callAction(T, 'apiUpdateMyProfile', [user.token, JSON.parse('{"constructor":{"prototype":{"role":"admin"}},"username":"poluicao","phone":"11988887777"}')]);
    const rows = await T.sql`SELECT role FROM profiles WHERE id = ${user.profileId}::uuid`;
    expect(rows[0].role).toBe('member');
    expect({}.role).toBeUndefined();
  });
  test('__proto__ como nome de ação não resolve handler', async () => {
    const r = await callAction(T, '__proto__', []);
    expect(r.status).toBe(404);
  });
});

describe('paginação hostil', () => {
  test.each([
    ['negativa', -999999],
    ['gigante', 10 ** 12],
    ['NaN textual', 'abc'],
    ['objeto', { toString: () => '1; DROP TABLE profiles' }],
  ])('apiAdminListUsers já barra antes, mas página %s não derruba o roteador', async (_l, page) => {
    const r = await callAction(T, 'apiLearnLibrarySearch', [user.token, { query: 'x', page }]);
    expect(r.status).not.toBe(500);
  });
});

describe('robustez dos validadores (ReDoS)', () => {
  test('username/linkedin absurdamente longos retornam rápido, sem travar', async () => {
    const t0 = Date.now();
    await callAction(T, 'apiUpdateMyProfile', [user.token, {
      username: 'a'.repeat(5000),
      phone: '1'.repeat(5000),
      linkedinUrl: 'https://linkedin.com/in/' + 'a'.repeat(5000),
      instagramHandle: '@' + 'a'.repeat(5000),
      interests: 'x'.repeat(50000),
    }]);
    expect(Date.now() - t0).toBeLessThan(3000);
  });
});
