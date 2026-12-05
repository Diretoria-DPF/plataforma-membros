/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Migração 059 + Worker: o quiz do módulo nativo "Lâminas e célula" conta no desempenho da conta (byModule.laminas),
// com a mesma idempotência dos simulados; módulos de consulta (bulário, saúde, mapa) seguem recusados.
import { createMigratedDb, toSql } from './helpers/pgliteSql.js';
import * as Learning from '../src/services/learningService.js';

const ID = '55555555-5555-4555-8555-555555555555';
const eu = { profileId: ID, role: 'member' };
const CHAVE = '0b6f3c1e-8a2d-4c7b-9e10-1f2a3b4c5d6e';

describe('059 — Lâminas no desempenho', () => {
  let db;
  let sql;
  beforeAll(async () => {
    db = await createMigratedDb();
    sql = toSql(db);
    await db.query(
      `INSERT INTO profiles (id, full_name, username, email, password_hash, phone, role)
       VALUES ($1, 'Lia Teste', 'liateste', 'lia@exemplo.com', 'x', '11999990000', 'member')`,
      [ID]
    );
  }, 60000);
  afterAll(async () => { await db.close(); });

  test('rodada do Lâminas grava uma vez e aparece em byModule.laminas', async () => {
    const envio = { module: 'laminas', mode: 'estudo', correct: 4, total: 6, topics: ['Fígado', 'Rim'], idempotencyKey: CHAVE };
    const r1 = await Learning.submitQuizAttempt(sql, eu, envio, 'cid');
    expect(r1.success).toBe(true);
    expect(await Learning.submitQuizAttempt(sql, eu, envio, 'cid')).toEqual({ success: true, duplicate: true });
    const { stats } = await Learning.getMyStats(sql, eu);
    expect(stats.byModule.laminas).toEqual({ attempts: 1, accuracyPct: 67 });
  });

  test('módulos de consulta continuam fora', async () => {
    for (const module of ['bulario', 'saude', 'mapa']) {
      await expect(Learning.submitQuizAttempt(sql, eu, { module, mode: 'estudo', correct: 1, total: 1 }, 'cid')).rejects.toThrow(/Módulo inválido/);
    }
  });

  test('o CHECK do banco aceita laminas e recusa módulo desconhecido', async () => {
    await expect(db.query(
      "INSERT INTO learning_attempts (profile_id, module, activity, score, max_score) VALUES ($1, 'mapa', 'quiz_estudo', 1, 1)", [ID]
    )).rejects.toThrow(/learning_attempts_module_domain/);
  });
});
