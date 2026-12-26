/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * accessTiers.test.js — níveis de acesso do organograma (sql/063; roles/accessTiers.js; accessTierService.js).
 * PGlite com TODAS as migrações e sessões de verdade (requireSession). Prova, nível por nível, que cada pessoa vê o
 * próprio perfil e, da diretoria para cima, só quem está ABAIXO; nunca o mesmo nível nem acima; que o cargo da liga
 * não sobe o nível; que a regra do banco e a do Worker são a mesma; e que a flag desligada barra tudo.
 */
import { createMigratedDb, toSql } from './helpers/pgliteSql.js';
import { makeEnv } from './helpers/mockEnv.js';
import { API_REGISTRY } from '../src/handlers.js';
import * as S from '../src/security.js';
import { __resetFlagCacheForTests } from '../src/services/featureFlagService.js';
import { TIERS, tierFor, canViewTier } from '../src/roles/accessTiers.js';
import { FUNCTIONAL_ROLES } from '../src/roles/capabilities.js';

let db;
let sql;
const env = makeEnv();
const P = {}; // nome -> { id, token }
const one = async (text, params = []) => (await db.query(text, params)).rows[0];
const call = (action, ...args) => API_REGISTRY[action](sql, env, args);

const PEOPLE = [
  // nome, papel base, cargos, MFA, extra
  ['admin', 'admin', [], true],
  ['gestor', 'member', ['gestor'], true],
  ['supervisor', 'member', ['supervisor'], true],
  ['professor', 'member', ['professor'], true],
  ['professor2', 'member', ['professor', 'mentor'], true],
  ['profsemmfa', 'member', ['professor'], false],
  ['mentor', 'member', ['mentor'], false],
  ['membro', 'member', [], false],
  ['membro2', 'member', ['curador'], true],
  ['presidente', 'member', [], false, { league_position: 'presidente' }],
  ['visitante', 'visitor', [], false],
  ['gestorbanido', 'member', ['gestor'], true, { status: 'banned' }],
];

async function addPerson([name, role, roles, mfa, extra = {}]) {
  const row = await one(
    `INSERT INTO profiles (full_name, email, password_hash, phone, role, status, email_confirmed_at, username, league_position)
     VALUES ($1, $2, 'hash-de-teste', '71999990000', $3, $4, now(), $5, $6) RETURNING id`,
    ['Pessoa ' + name, name + '@example.com', role, extra.status || 'active', name, extra.league_position || null]
  );
  for (const r of roles) await db.query('INSERT INTO member_roles (profile_id, role) VALUES ($1, $2)', [row.id, r]);
  if (mfa) await db.query("INSERT INTO mfa_credentials (profile_id, secret_enc, confirmed_at) VALUES ($1, 'cifrado', now())", [row.id]);
  const token = await S.createSession(sql, env.SESSION_TOKEN_PEPPER, row.id, 'teste');
  P[name] = { id: row.id, token };
}

const setFlag = async (on) => {
  await db.query("UPDATE feature_flags SET enabled = $1 WHERE key = 'access_tiers_enabled'", [on]);
  __resetFlagCacheForTests();
};
const namesIn = (res) => res.people.map((p) => Object.keys(P).find((n) => P[n].id === p.id)).sort();

beforeAll(async () => {
  db = await createMigratedDb();
  sql = toSql(db);
  for (const person of PEOPLE) await addPerson(person);
  await setFlag(true);
}, 60000);
afterAll(async () => { await db.close(); });

describe('nível de cada pessoa (banco = Worker)', () => {
  const EXPECTED_TIER = {
    admin: 4, gestor: 3, supervisor: 3, professor: 2, professor2: 2, profsemmfa: 2,
    mentor: 1, membro: 1, membro2: 1, presidente: 1, visitante: 0, gestorbanido: 0,
  };
  test.each(Object.entries(EXPECTED_TIER))('%s tem nível %i no banco', async (name, tier) => {
    expect((await one('SELECT laift_access_tier($1) AS t', [P[name].id])).t).toBe(tier);
  });

  test('o cargo da liga (presidente) NÃO sobe o nível: só cargos que o admin concede', async () => {
    expect((await one('SELECT laift_access_tier($1) AS t', [P.presidente.id])).t).toBe(TIERS.MEMBRO);
  });

  test('tierFor (JS) dá o mesmo nível do banco para todas as combinações de papel, status e cargo', async () => {
    const id = (await one(
      `INSERT INTO profiles (full_name, email, password_hash, phone, role, status, email_confirmed_at, username)
       VALUES ('Pessoa Matriz', 'matriz@example.com', 'h', '71999990000', 'member', 'active', now(), 'matriz') RETURNING id`
    )).id;
    for (const baseRole of ['visitor', 'member', 'admin']) {
      for (const status of ['active', 'banned']) {
        for (const role of [null, ...FUNCTIONAL_ROLES]) {
          await db.query('DELETE FROM member_roles WHERE profile_id = $1', [id]);
          await db.query("UPDATE profiles SET role = 'member', status = 'active' WHERE id = $1", [id]);
          if (role) await db.query('INSERT INTO member_roles (profile_id, role) VALUES ($1, $2)', [id, role]);
          await db.query('UPDATE profiles SET role = $2, status = $3 WHERE id = $1', [id, baseRole, status]);
          const dbTier = (await one('SELECT laift_access_tier($1) AS t', [id])).t;
          expect([baseRole, status, role, tierFor({ baseRole, status, functionalRoles: role ? [role] : [] })]).toEqual([baseRole, status, role, dbTier]);
        }
      }
    }
    await db.query('DELETE FROM profiles WHERE id = $1', [id]);
  });

  test('laift_can_view_profile = canViewTier para todos os pares de pessoas', async () => {
    const names = Object.keys(P);
    const tiers = {};
    for (const n of names) tiers[n] = (await one('SELECT laift_access_tier($1) AS t', [P[n].id])).t;
    for (const a of names) {
      for (const b of names) {
        const dbSays = (await one('SELECT laift_can_view_profile($1, $2) AS ok', [P[a].id, P[b].id])).ok;
        expect([a, b, dbSays]).toEqual([a, b, canViewTier(tiers[a], tiers[b], a === b)]);
      }
    }
  });

  test('ninguém vê quem está no mesmo nível ou acima (exceto o admin, que vê todos)', async () => {
    const above = [['professor', 'professor2'], ['professor', 'gestor'], ['supervisor', 'gestor'], ['gestor', 'admin'], ['membro', 'professor'], ['membro', 'membro2']];
    for (const [a, b] of above) expect((await one('SELECT laift_can_view_profile($1, $2) AS ok', [P[a].id, P[b].id])).ok).toBe(false);
    expect((await one('SELECT laift_can_view_profile($1, $2) AS ok', [P.admin.id, P.gestor.id])).ok).toBe(true);
    expect((await one('SELECT laift_can_view_profile($1, NULL) AS ok', [P.admin.id])).ok).toBe(false);
  });

  test('cargos novos: o banco aceita professor e supervisor; visitante não recebe cargo', async () => {
    await expect(db.query("INSERT INTO member_roles (profile_id, role) VALUES ($1, 'supervisor')", [P.visitante.id])).rejects.toThrow(/member_roles:/);
    await expect(db.query("INSERT INTO member_roles (profile_id, role) VALUES ($1, 'diretor_supremo')", [P.membro.id])).rejects.toThrow(/member_roles_role_chk/);
  });
});

describe('API: quem vê quem', () => {
  test('professor (diretoria) vê só membros e visitantes; nenhum colega de diretoria, gestão ou admin', async () => {
    const res = await call('apiTeamBelow', P.professor.token);
    expect(res).toMatchObject({ success: true, tier: 2, tierLabel: 'Diretoria' });
    expect(namesIn(res)).toEqual(['matriz', 'membro', 'membro2', 'mentor', 'presidente', 'visitante'].filter((n) => P[n]).sort());
    expect(namesIn(res)).not.toEqual(expect.arrayContaining(['professor2']));
  });

  test('supervisor (gestão) vê diretoria e abaixo; não vê o gestor nem o admin', async () => {
    const names = namesIn(await call('apiTeamBelow', P.supervisor.token));
    expect(names).toEqual(expect.arrayContaining(['professor', 'professor2', 'profsemmfa', 'membro', 'visitante']));
    expect(names).not.toEqual(expect.arrayContaining(['gestor']));
    expect(names).not.toContain('admin');
    expect(names).not.toContain('supervisor');
  });

  test('admin vê todos os ativos (a conta banida fica fora da lista)', async () => {
    const names = namesIn(await call('apiTeamBelow', P.admin.token));
    expect(names).toEqual(expect.arrayContaining(['gestor', 'supervisor', 'professor', 'membro', 'visitante']));
    expect(names).not.toContain('gestorbanido');
  });

  test('a lista nunca traz e-mail nem telefone', async () => {
    const res = await call('apiTeamBelow', P.gestor.token);
    expect(JSON.stringify(res)).not.toMatch(/@example\.com|71999990000/);
    expect(Object.keys(res.people[0]).sort()).toEqual(['avatarUrl', 'directorate', 'fullName', 'id', 'leaguePosition', 'roles', 'tier', 'tierLabel', 'username']);
  });

  test('membro comum e mentor não têm acesso à lista; visitante também não', async () => {
    for (const n of ['membro', 'mentor', 'visitante', 'presidente']) {
      expect(await call('apiTeamBelow', P[n].token)).toMatchObject({ success: false, message: 'Acesso não autorizado para este recurso.' });
    }
  });

  test('professor sem verificação em duas etapas é barrado até ativar', async () => {
    expect(await call('apiTeamBelow', P.profsemmfa.token)).toMatchObject({ success: false, code: 'role_mfa_required' });
  });

  test('conta banida: a sessão nem chega ao serviço', async () => {
    expect(await call('apiTeamBelow', P.gestorbanido.token)).toMatchObject({ success: false, message: expect.stringMatching(/banida/) });
  });

  test('apiTeamMember: abaixo, sim; mesmo nível ou acima, a mesma recusa de "não existe"', async () => {
    expect(await call('apiTeamMember', P.professor.token, P.membro.id)).toMatchObject({ success: true, person: { id: P.membro.id, tier: 1 } });
    const denied = { success: false, message: 'Acesso não autorizado para este recurso.' };
    expect(await call('apiTeamMember', P.professor.token, P.professor2.id)).toMatchObject(denied);
    expect(await call('apiTeamMember', P.professor.token, P.gestor.id)).toMatchObject(denied);
    expect(await call('apiTeamMember', P.supervisor.token, P.admin.id)).toMatchObject(denied);
    expect(await call('apiTeamMember', P.professor.token, '00000000-0000-4000-8000-000000000000')).toMatchObject(denied);
    expect(await call('apiTeamMember', P.professor.token, 'nao-e-uuid')).toMatchObject({ success: false, message: 'Pessoa inválida.' });
  });

  test('apiTeamMember: qualquer pessoa vê o próprio resumo; um membro não vê o de ninguém', async () => {
    expect(await call('apiTeamMember', P.membro.token, P.membro.id)).toMatchObject({ success: true, person: { id: P.membro.id } });
    expect(await call('apiTeamMember', P.membro.token, P.visitante.id)).toMatchObject({ success: false });
  });

  test('apiMyAccessTier diz o próprio nível e se acompanha uma equipe', async () => {
    expect(await call('apiMyAccessTier', P.gestor.token)).toEqual({ success: true, tier: 3, tierLabel: 'Gestão e supervisão', canViewTeam: true });
    expect(await call('apiMyAccessTier', P.profsemmfa.token)).toMatchObject({ tier: 2, canViewTeam: false });
    expect(await call('apiMyAccessTier', P.membro.token)).toMatchObject({ tier: 1, canViewTeam: false });
  });

  test('flag access_tiers_enabled desligada: tudo recusado', async () => {
    await setFlag(false);
    expect(await call('apiTeamBelow', P.admin.token)).toMatchObject({ success: false });
    expect(await call('apiMyAccessTier', P.membro.token)).toMatchObject({ success: false });
    expect(await call('apiTeamMember', P.membro.token, P.membro.id)).toMatchObject({ success: false });
    await setFlag(true);
  });
});
