/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// labBoletimService contra Postgres real (PGlite, todas as migrações): flag desligada não lê nem grava; ligada, mescla
// por máximo (idempotente, nunca rebaixa) e cada pessoa só vê o próprio desempenho.
import { createMigratedDb, toSql } from './helpers/pgliteSql.js';
import * as LabBoletim from '../src/services/labBoletimService.js';
import { __resetFlagCacheForTests } from '../src/services/featureFlagService.js';

const ANA = '44444444-4444-4444-8444-444444444441';
const BIA = '44444444-4444-4444-8444-444444444442';
const ana = { profileId: ANA, role: 'member' };
const bia = { profileId: BIA, role: 'member' };

describe('labBoletimService', () => {
  let db;
  let sql;
  beforeAll(async () => {
    db = await createMigratedDb();
    sql = toSql(db);
    for (const [id, nome] of [[ANA, 'ana'], [BIA, 'bia']]) {
      await db.query(
        `INSERT INTO profiles (id, full_name, username, email, password_hash, phone, role)
         VALUES ($1, $2, $3, $4, 'x', '11999990000', 'member')`,
        [id, nome, nome, nome + '@exemplo.com']
      );
    }
  }, 60000);
  afterAll(async () => { await db.close(); });

  const ligar = async (on) => {
    await db.query("UPDATE feature_flags SET enabled = $1 WHERE key = 'lab_boletim_conta_enabled'", [on]);
    __resetFlagCacheForTests();
  };
  const linhas = async () => (await db.query('SELECT count(*)::int AS n FROM lab_boletim_competencia')).rows[0].n;

  test('desligada: responde enabled:false e não grava', async () => {
    await ligar(false);
    const r = await LabBoletim.sync(sql, ana, { competencias: [{ competencia: 'diluicao', acertos: 3 }] });
    expect(r).toEqual({ success: true, enabled: false, competencias: [] });
    expect(await LabBoletim.getMine(sql, ana)).toEqual({ success: true, enabled: false, competencias: [] });
    expect(await linhas()).toBe(0);
  });

  test('ligada: grava, reenviar não soma e valor menor não rebaixa', async () => {
    await ligar(true);
    const envio = { competencias: [{ competencia: 'diluicao', acertos: 5, erros: 2, sem_apoio: 1 }] };
    await LabBoletim.sync(sql, ana, envio);
    const r = await LabBoletim.sync(sql, ana, envio);
    expect(r.competencias).toEqual([{ competencia: 'diluicao', acertos: 5, erros: 2, dicas: 0, pulos: 0, fora_de_ordem: 0, sem_apoio: 1 }]);
    const r2 = await LabBoletim.sync(sql, ana, { competencias: [{ competencia: 'diluicao', acertos: 3, erros: 4, dicas: 1 }] });
    expect(r2.competencias[0]).toMatchObject({ acertos: 5, erros: 4, dicas: 1, sem_apoio: 1 });
  });

  test('cada pessoa só vê o próprio desempenho', async () => {
    await ligar(true);
    await LabBoletim.sync(sql, bia, { competencias: [{ competencia: 'pesagem', acertos: 1 }] });
    const a = await LabBoletim.getMine(sql, ana);
    const b = await LabBoletim.getMine(sql, bia);
    expect(a.competencias.map((c) => c.competencia)).toEqual(['diluicao']);
    expect(b.competencias.map((c) => c.competencia)).toEqual(['pesagem']);
  });

  test('apagar remove só a cópia da própria pessoa; desligada não apaga', async () => {
    await ligar(false);
    expect(await LabBoletim.clear(sql, ana)).toEqual({ success: true, enabled: false });
    expect(await linhas()).toBe(2);
    await ligar(true);
    expect(await LabBoletim.clear(sql, ana)).toEqual({ success: true, enabled: true });
    expect((await LabBoletim.getMine(sql, ana)).competencias).toEqual([]);
    expect((await LabBoletim.getMine(sql, bia)).competencias).toHaveLength(1);
  });

  test('validação: lista obrigatória, id no formato, limite de itens, sem_apoio ≤ acertos e contadores saneados', () => {
    expect(() => LabBoletim.normalizarEntrada({})).toThrow(/lista/);
    expect(() => LabBoletim.normalizarEntrada({ competencias: [{ competencia: 'X; DROP' }] })).toThrow(/inválida/);
    expect(() => LabBoletim.normalizarEntrada({ competencias: Array.from({ length: 31 }, (_, i) => ({ competencia: 'c' })) })).toThrow(/demais/);
    const [l] = LabBoletim.normalizarEntrada({ competencias: [{ competencia: 'calc', acertos: 2, sem_apoio: 9, erros: -3, dicas: 1.5, pulos: 999999 }] });
    expect(l).toEqual({ competencia: 'calc', acertos: 2, erros: 0, dicas: 0, pulos: 100000, fora_de_ordem: 0, sem_apoio: 2 });
  });
});
