/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * securityAttackAuthz.test.js — bateria de ataque de autorização/escalonamento contra o Worker real (PGlite).
 * Simula um membro comum e um anônimo tentando: endpoints de admin, promoção do próprio papel, nomes de ação
 * que caem em Object.prototype, e token de sessão forjado/ausente. Cada defesa que segura vira regressão.
 */
import { jest } from '@jest/globals';
import { bootAttackTarget, seedUser, callAction, callWorker } from './helpers/attackHarness.js';

let T;
let victim;
let attacker;

beforeAll(async () => {
  T = await bootAttackTarget();
  victim = await seedUser(T.sql, { email: 'vitima@example.com', role: 'member' });
  attacker = await seedUser(T.sql, { email: 'atacante@example.com', role: 'member' });
}, 60000);

afterAll(() => { jest.resetModules(); });

describe('endpoints de admin exigem papel de admin', () => {
  const ADMIN_ACTIONS = [
    ['apiAdminListUsers', [{}]],
    ['apiAdminDashboard', [{}]],
    ['apiAdminBanUser', ['00000000-0000-0000-0000-000000000000', { reason: 'x' }]],
    ['apiAdminChangeUserRole', ['00000000-0000-0000-0000-000000000000', 'admin', {}]],
    ['apiAdminListAuditLogs', [{}]],
    ['apiAdminSetFeatureFlag', ['session_cookie_enabled', true]],
    ['apiAdminListReports', [{}]],
  ];
  test.each(ADMIN_ACTIONS)('%s com sessão de membro não passa', async (action, rest) => {
    const r = await callAction(T, action, [attacker.token, ...rest]);
    expect(r.body && r.body.success).not.toBe(true);
    expect([401, 403]).toContain(r.status);
  });
  test.each(ADMIN_ACTIONS)('%s sem sessão (anônimo) não passa', async (action, rest) => {
    const r = await callAction(T, action, ['', ...rest]);
    expect(r.body && r.body.success).not.toBe(true);
    expect([401, 403]).toContain(r.status);
  });
});

describe('escalonamento de privilégio', () => {
  test('membro não consegue se promover a admin', async () => {
    const r = await callAction(T, 'apiAdminChangeUserRole', [attacker.token, attacker.profileId, 'admin', {}]);
    expect(r.body && r.body.success).not.toBe(true);
    const rows = await T.sql`SELECT role FROM profiles WHERE id = ${attacker.profileId}::uuid`;
    expect(rows[0].role).toBe('member');
  });

  test('apiUpdateMyProfile não aceita role/status/league_position (mass assignment)', async () => {
    await callAction(T, 'apiUpdateMyProfile', [attacker.token, {
      username: 'atacante1', phone: '11988887777', role: 'admin', status: 'active',
      league_position: 1, email: 'novo@example.com', full_name: 'Hacker',
    }]);
    const rows = await T.sql`SELECT role, email, full_name FROM profiles WHERE id = ${attacker.profileId}::uuid`;
    expect(rows[0].role).toBe('member');
    expect(rows[0].email).toBe('atacante@example.com');
    expect(rows[0].full_name).toBe('Conta de Teste');
  });
});

describe('allowlist de ações fechada', () => {
  test.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'prototype'])(
    'nome herdado de Object.prototype (%s) não vira handler',
    async (name) => {
      const r = await callAction(T, name, []);
      expect(r.status).toBe(404);
      expect(r.body).toEqual({ success: false, message: 'Ação desconhecida.' });
    }
  );
  test('ação inexistente devolve 404 genérico', async () => {
    const r = await callAction(T, 'apiDropAllTables', []);
    expect(r.status).toBe(404);
  });
});

describe('sessão forjada ou ausente', () => {
  test.each([
    ['token vazio', ''],
    ['token lixo', 'nao-e-um-token-valido'],
    ['token de outro formato', 'a'.repeat(64)],
    ['objeto no lugar do token', { profileId: 'x', role: 'admin' }],
  ])('%s não autentica em apiGetMyProfile', async (_label, tok) => {
    const r = await callAction(T, 'apiGetMyProfile', [tok]);
    expect(r.body && r.body.success).not.toBe(true);
  });

  test('não dá para forjar identidade de admin por argumento extra', async () => {
    const r = await callAction(T, 'apiAdminListUsers', [attacker.token, { role: 'admin', identity: { role: 'admin' } }]);
    expect(r.body && r.body.success).not.toBe(true);
  });
});
