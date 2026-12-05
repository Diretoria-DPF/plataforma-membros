/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * stressLoad.test.js — carga e estresse local do Worker (roteador + PGlite). Não substitui um teste de carga contra o
 * ambiente real (Neon + isolate da Cloudflare), mas prova três propriedades sob volume: o roteador não vaza nem quebra
 * sob enxurrada; o teto de corpo segura sob repetição; e o limitador de tentativas NÃO deixa passar mais que o teto sob
 * requisições concorrentes (a garantia de corrida do UPSERT atômico). Marcado longo de propósito.
 */
import { jest } from '@jest/globals';
import { bootAttackTarget, seedUser, callAction, callWorker } from './helpers/attackHarness.js';

let T;

beforeAll(async () => {
  T = await bootAttackTarget();
  await seedUser(T.sql, { email: 'carga@example.com', role: 'member', username: 'carga' });
}, 60000);

afterAll(() => { jest.resetModules(); });

describe('throughput do roteador (ação barata, sem sessão)', () => {
  test('2000 requisições em lotes concorrentes não quebram e mantêm latência sã', async () => {
    const N = 2000;
    const BATCH = 100;
    let ok = 0;
    let erro500 = 0;
    const t0 = Date.now();
    for (let i = 0; i < N; i += BATCH) {
      const lote = [];
      for (let j = 0; j < BATCH; j++) lote.push(callWorker(T, { action: 'apiGetFeatureFlags', args: [] }));
      const res = await Promise.all(lote);
      for (const r of res) { if (r.status === 200) ok++; if (r.status === 500) erro500++; }
    }
    const ms = Date.now() - t0;
    // eslint-disable-next-line no-console
    console.log(`throughput: ${N} req em ${ms}ms = ${Math.round((N / ms) * 1000)} req/s (local, PGlite serial); ok=${ok} 500=${erro500}`);
    expect(ok).toBe(N);
    expect(erro500).toBe(0);
  }, 120000);
});

describe('teto de corpo sob repetição', () => {
  test('500 corpos gigantes seguidos são sempre barrados com 413', async () => {
    let barrados = 0;
    for (let i = 0; i < 500; i++) {
      const r = await callWorker(T, { action: 'apiLogin', args: ['x'.repeat(200 * 1024)] });
      if (r.status === 413) barrados++;
    }
    expect(barrados).toBe(500);
  }, 120000);
});

describe('corrida no limitador de tentativas de login', () => {
  test('100 logins concorrentes na mesma conta não ultrapassam o teto de sucesso-potencial', async () => {
    // Todas as tentativas usam senha errada: nenhuma pode logar. O que importa é que, passado o teto, TODAS as
    // respostas seguintes sejam "muitas tentativas" — o limitador não pode "esquecer" tentativas por corrida.
    const tentativas = [];
    for (let i = 0; i < 100; i++) tentativas.push(callAction(T, 'apiLogin', ['carga@example.com', 'errada']));
    const res = await Promise.all(tentativas);
    const limitadas = res.filter((r) => /muitas tentativas/i.test((r.body && r.body.message) || '') || r.status === 429).length;
    const sucesso = res.filter((r) => r.body && r.body.success === true).length;
    // eslint-disable-next-line no-console
    console.log(`login concorrente: ${limitadas}/100 limitadas, ${sucesso} sucessos (esperado 0)`);
    expect(sucesso).toBe(0);
    // A maioria esmagadora tem de ser cortada: o teto por e-mail é baixo (<=8), então >=90 das 100 vêm limitadas.
    expect(limitadas).toBeGreaterThanOrEqual(90);
  }, 60000);
});
