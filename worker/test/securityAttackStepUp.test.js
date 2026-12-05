/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * securityAttackStepUp.test.js — reautenticação (step-up) nas ações administrativas sensíveis contra o Worker real.
 * Uma sessão de admin ROUBADA não basta para trocar papéis ou banir: a ação exige a senha de novo (e o 2º fator, se
 * houver). Confirma que sem senha / com senha errada a ação é barrada e nada muda; com a senha certa, funciona.
 */
import { jest } from '@jest/globals';
import { bootAttackTarget, seedUser, callAction } from './helpers/attackHarness.js';

let T;
let admin;
let victim;
const PASS = 'Senha-Forte-123';

beforeAll(async () => {
  T = await bootAttackTarget();
  admin = await seedUser(T.sql, { email: 'chefe@example.com', role: 'admin', username: 'chefe', password: PASS });
  victim = await seedUser(T.sql, { email: 'alvo@example.com', role: 'member', username: 'alvo' });
}, 60000);

afterAll(() => { jest.resetModules(); });

describe('step-up em apiAdminChangeUserRole', () => {
  test('admin sem senha no input não troca o papel', async () => {
    const r = await callAction(T, 'apiAdminChangeUserRole', [admin.token, victim.profileId, 'admin', {}]);
    expect(r.body && r.body.success).not.toBe(true);
    const rows = await T.sql`SELECT role FROM profiles WHERE id = ${victim.profileId}::uuid`;
    expect(rows[0].role).toBe('member');
  });

  test('admin com senha ERRADA não troca o papel', async () => {
    const r = await callAction(T, 'apiAdminChangeUserRole', [admin.token, victim.profileId, 'admin', { password: 'errada' }]);
    expect(r.body && r.body.success).not.toBe(true);
    const rows = await T.sql`SELECT role FROM profiles WHERE id = ${victim.profileId}::uuid`;
    expect(rows[0].role).toBe('member');
  });

  test('admin com a senha CERTA (sem 2º fator ativo) consegue — prova que o gate é a senha, não a sessão', async () => {
    const r = await callAction(T, 'apiAdminChangeUserRole', [admin.token, victim.profileId, 'admin', { password: PASS }]);
    expect(r.body && r.body.success).toBe(true);
    const rows = await T.sql`SELECT role FROM profiles WHERE id = ${victim.profileId}::uuid`;
    expect(rows[0].role).toBe('admin');
    // devolve o alvo ao papel de membro para não interferir noutros testes do arquivo
    await T.sql`UPDATE profiles SET role = 'member'::user_role WHERE id = ${victim.profileId}::uuid`;
  });
});

describe('step-up em apiAdminBanUser', () => {
  test('banir sem senha é barrado e a conta segue ativa', async () => {
    const r = await callAction(T, 'apiAdminBanUser', [admin.token, victim.profileId, { reason: 'teste' }]);
    expect(r.body && r.body.success).not.toBe(true);
    const rows = await T.sql`SELECT status FROM profiles WHERE id = ${victim.profileId}::uuid`;
    expect(rows[0].status).toBe('active');
  });
});
