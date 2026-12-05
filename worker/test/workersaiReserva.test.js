/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Workers AI como reserva do Groq (flag workersai_fallback; docs/planos/IA-PROPRIA.md): entra antes da NVIDIA, só
// com a flag ligada, o binding presente e o teto de neurons livre; recorta o JSON nos recursos de JSON; qualquer
// falha vira "sem reserva" e a fila segue.
import { jest } from '@jest/globals';
import { complete } from '../src/ai/orchestrator.js';
import * as W from '../src/ai/providers/workersai.js';
import { __resetPoolStateForTests } from '../src/ai/groqClient.js';
import { __resetMetricsForTests } from '../src/ai/metrics.js';
import { __resetFlagCacheForTests } from '../src/services/featureFlagService.js';
import { __resetNeuronLedgerForTests, neuronsToday } from '../src/services/neuronLedger.js';
import { routedSql, callsMatching, groqReply, httpError } from './helpers/aiTestUtils.js';
import { makeEnv } from './helpers/mockEnv.js';

const MEMBER = { profileId: '22222222-2222-4222-8222-222222222222', role: 'member' };
const REQ = { feature: 'assistant', messages: [{ role: 'system', content: 'Você é a Guia.' }, { role: 'user', content: 'pergunta' }], profileId: MEMBER.profileId };
const flag = (key, enabled) => ({ key, enabled, rollout_pct: 100, conditions: {} });
const ON = [flag('use_orchestrator', true), flag('workersai_fallback', true)];

function world(flags = ON) {
  return routedSql([
    ['FROM feature_flags', flags],
    ['FROM ai_usage_log', [{ tokens: 0 }]],
    ['FROM ai_semantic_cache', []],
  ]);
}

function kv(stored) {
  return { get: jest.fn().mockResolvedValue(stored ? JSON.stringify(stored) : null), put: jest.fn().mockResolvedValue(undefined), delete: jest.fn() };
}

function env(over) {
  const run = jest.fn(async () => ({ response: 'Resposta do Workers AI', usage: { prompt_tokens: 2000, completion_tokens: 300 } }));
  return makeEnv(Object.assign({ GROQ_API_KEYS: 'groq-key-1', AI: { run }, HOT_CACHE: kv(null) }, over || {}));
}

const groqDown = () => httpError(503);

beforeEach(() => {
  __resetPoolStateForTests(0);
  __resetMetricsForTests();
  __resetFlagCacheForTests();
  __resetNeuronLedgerForTests();
  global.fetch = jest.fn(async (url) => (String(url).includes('groq') ? groqDown() : groqReply('NVIDIA')));
});

test('Groq fora e flag ligada: o Workers AI responde e entra nas métricas como workersai', async () => {
  const sql = world();
  const e = env();
  const out = await complete(sql, e, MEMBER, REQ);
  expect(out).toMatchObject({ content: 'Resposta do Workers AI', provider: 'workersai' });
  expect(e.AI.run).toHaveBeenCalledTimes(1);
  expect(e.AI.run.mock.calls[0][0]).toBe('@cf/google/gemma-4-26b-a4b-it');
  expect(callsMatching(sql, 'INSERT INTO ai_metrics_daily')[0]).toContain('workersai');
});

test('Groq no ar: o Workers AI não é chamado', async () => {
  global.fetch = jest.fn(async () => groqReply('Resposta do Groq'));
  const e = env();
  const out = await complete(world(), e, MEMBER, REQ);
  expect(out.content).toBe('Resposta do Groq');
  expect(e.AI.run).not.toHaveBeenCalled();
});

test('flag workersai_fallback desligada: não chama o Workers AI', async () => {
  const e = env();
  await expect(complete(world([flag('use_orchestrator', true)]), e, MEMBER, REQ)).rejects.toMatchObject({ aiUnavailable: true });
  expect(e.AI.run).not.toHaveBeenCalled();
});

test('sem o binding AI: ignora a reserva', async () => {
  const e = env({ AI: undefined });
  await expect(complete(world(), e, MEMBER, REQ)).rejects.toMatchObject({ aiUnavailable: true });
});

test('teto da reserva atingido ou total do dia alto: não gasta neurons', async () => {
  const cheio = env({ HOT_CACHE: kv({ total: 5000, visitor: 0, reserva: 4000 }) });
  await expect(complete(world(), cheio, MEMBER, REQ)).rejects.toMatchObject({ aiUnavailable: true });
  expect(cheio.AI.run).not.toHaveBeenCalled();
  __resetNeuronLedgerForTests();
  const dia = env({ HOT_CACHE: kv({ total: 9600, visitor: 3000, reserva: 0 }) });
  await expect(complete(world(), dia, MEMBER, REQ)).rejects.toMatchObject({ aiUnavailable: true });
  expect(dia.AI.run).not.toHaveBeenCalled();
});

test('o teto vem de WORKERS_AI_FALLBACK_NEURON_CAP e o modelo de WORKERS_AI_FALLBACK_MODEL', async () => {
  expect(W.neuronCapOf({ WORKERS_AI_FALLBACK_NEURON_CAP: '1200' })).toBe(1200);
  expect(W.neuronCapOf({})).toBe(4000);
  expect(W.modelOf({ WORKERS_AI_FALLBACK_MODEL: '@cf/outro/modelo' })).toBe('@cf/outro/modelo');
});

test('registra os neurons no escopo reserva', async () => {
  const store = new Map();
  const e = env({ HOT_CACHE: { get: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)), put: jest.fn(async (k, v) => { store.set(k, v); }), delete: jest.fn() } });
  await complete(world(), e, MEMBER, REQ);
  expect(await neuronsToday(e, 'reserva')).toBeGreaterThan(0);
  expect(await neuronsToday(e, 'visitor')).toBe(0);
});

test('recursos de JSON: pede só o objeto e recorta o JSON cercado por texto', async () => {
  const run = jest.fn(async () => ({ response: 'Aqui está:\n```json\n{"ok": true, "n": 2}\n```' }));
  const e = env({ AI: { run } });
  const out = await complete(world(), e, MEMBER, { feature: 'selection_triage', messages: [{ role: 'user', content: 'x' }], profileId: MEMBER.profileId });
  expect(JSON.parse(out.content)).toEqual({ ok: true, n: 2 });
  expect(run.mock.calls[0][1].messages[0]).toMatchObject({ role: 'system' });
  expect(run.mock.calls[0][1].messages[0].content).toMatch(/JSON válido/);
});

test('Workers AI falha ou demora: segue para a NVIDIA quando ligada', async () => {
  const e = env({ AI: { run: jest.fn(async () => { throw new Error('3040: capacity'); }) }, NVIDIA_API_KEY: 'nv', NVIDIA_MODEL_FAST: 'v/fast', NVIDIA_MODEL_SMART: 'v/smart' });
  const out = await complete(world([...ON, flag('nvidia_fallback', true)]), e, MEMBER, REQ);
  expect(out).toMatchObject({ provider: 'nvidia' });
});

test('resposta vazia do Workers AI não conta como resposta', async () => {
  const e = env({ AI: { run: jest.fn(async () => ({ response: '   ' })) } });
  await expect(complete(world(), e, MEMBER, REQ)).rejects.toMatchObject({ aiUnavailable: true });
});
