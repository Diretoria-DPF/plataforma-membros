/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * attackHarness.js — sobe o Worker inteiro (roteador + handlers + auth + SQL) contra um Postgres de verdade (PGlite, em
 * memória, com todas as migrações) e expõe utilidades para disparar requisições maliciosas pelo mesmo caminho do
 * navegador. Usado pela suíte de segurança (test/securityAttack*.test.js). Nada aqui conversa com produção.
 */
import { jest } from '@jest/globals';
import { createMigratedDb } from './pgliteSql.js';
import { makeEnv } from './mockEnv.js';

const PEPPER = 'attack-harness-pepper';

/** Adaptador `sql` do Worker sobre o PGlite: aceita template-tag E sql.query(texto, params) (dbQuery.js). */
export function pgliteAdapter(db) {
  const sql = async function sql(strings, ...values) {
    const text = strings.reduce((acc, part, i) => acc + part + (i < values.length ? '$' + (i + 1) : ''), '');
    const res = await db.query(text, values);
    return res.rows;
  };
  sql.query = async (text, params = []) => (await db.query(text, params)).rows;
  return sql;
}

/** Sobe o Worker com o banco real. Devolve { worker, env, sql, db, origin }. */
export async function bootAttackTarget(overrides = {}) {
  const db = await createMigratedDb();
  const sql = pgliteAdapter(db);
  // jest resolve o caminho do mock a partir do ARQUIVO DE TESTE que roda (em test/), não deste helper;
  // por isso '../src/db.js'. Os import() dinâmicos abaixo resolvem a partir deste arquivo (test/helpers/).
  jest.unstable_mockModule('../src/db.js', () => ({
    createDb: jest.fn(() => sql),
    createMemoryDb: jest.fn(() => null),
  }));
  const { default: worker } = await import('../../src/index.js');
  const origin = 'https://diretoria-dpf.github.io';
  const env = makeEnv(Object.assign({ SESSION_TOKEN_PEPPER: PEPPER, ALLOWED_ORIGINS: origin }, overrides));
  return { worker, env, sql, db, origin };
}

/** Cria um perfil confirmado e uma sessão válida; devolve { profileId, token }. */
export async function seedUser(sql, { email, role = 'member', status = 'active', fullName = 'Conta de Teste', username, password }) {
  const confirmedAt = status === 'active' ? new Date().toISOString() : null;
  const user = username || ('u' + Math.random().toString(36).slice(2, 10));
  // Senha opcional: hash real via pgcrypto (bcrypt), para exercitar o step-up que confere a senha com crypt().
  const hash = password
    ? (await sql`SELECT crypt(${password}, gen_salt('bf')) AS h`)[0].h
    : 'x';
  const rows = await sql`
    INSERT INTO profiles (full_name, email, username, password_hash, phone, role, status, email_confirmed_at)
    VALUES (${fullName}, ${email}, ${user}, ${hash}, '11999999999', ${role}::user_role, ${status}::account_status,
            ${confirmedAt}::timestamptz)
    RETURNING id
  `;
  const profileId = rows[0].id;
  const security = await import('../../src/security.js');
  const token = await security.createSession(sql, PEPPER, profileId, 'attack-harness');
  return { profileId, token };
}

/** Dispara uma requisição pelo roteador. origin padrão = origem permitida; passe null para simular origem estranha. */
export function callWorker(target, body, { origin = target.origin, method = 'POST', headers = {}, realStatus = false } = {}) {
  const h = Object.assign({ 'Content-Type': 'text/plain;charset=utf-8' }, headers);
  if (origin) h.Origin = origin;
  if (realStatus) h['X-Laift-Status'] = '1';
  const request = new Request('https://api.example.com/', {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return target.worker.fetch(request, target.env, { waitUntil() {} });
}

/** Chama uma ação e devolve o JSON já parseado + o status HTTP real (pedindo X-Laift-Status). */
export async function callAction(target, action, args, opts = {}) {
  const res = await callWorker(target, { action, args }, Object.assign({ realStatus: true }, opts));
  let json = null;
  try { json = await res.json(); } catch (e) { /* corpo não-JSON */ }
  return { status: res.status, body: json, headers: res.headers };
}
