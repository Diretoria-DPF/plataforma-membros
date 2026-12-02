/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * ai/providers/workersai.js
 * Workers AI (binding `AI` da Cloudflare) como RESERVA do Groq no orquestrador (flag `workersai_fallback`,
 * docs/planos/IA-PROPRIA.md). Sem chave nem assinatura nova: é a mesma conta da Cloudflare que já roda o Worker, a
 * prévia do visitante e a busca da Biblioteca.
 *
 * Proteção de custo: teto próprio de neurons por dia (escopo 'reserva' do livro-caixa, services/neuronLedger.js) e
 * só com o total do dia abaixo de WORKERS_AI_FALLBACK.DAY_TOTAL_LIMIT, para não tirar a prévia do visitante nem os
 * embeddings. Sem KV (o livro-caixa não sabe o gasto) a reserva não roda: na dúvida, não gasta.
 *
 * Recursos com saída JSON (casos, avaliação, triagem): pede só o objeto e recorta o JSON da resposta (o modelo às
 * vezes cerca com ```json). A validação de esquema continua nos services, como no Groq.
 *
 * Nada aqui lança para o orquestrador: qualquer falha, teto ou timeout devolve null e a fila segue (NVIDIA, cache
 * aproximado, erro padrão).
 */
import * as C from '../../constants.js';
import { FEATURE_CONFIG } from '../config.js';
import { recordNeurons, neuronsToday, neuronsForGemma } from '../../services/neuronLedger.js';

const SCOPE = 'reserva';
const CHARS_PER_TOKEN = 4;
const JSON_HINT = 'Responda somente com um objeto JSON válido, sem texto antes ou depois e sem cercas de código.';

function numberVar(env, name, fallback) {
  const raw = env && env[name];
  const n = typeof raw === 'string' || typeof raw === 'number' ? Number(String(raw).trim()) : NaN;
  return Number.isFinite(n) && n >= 0 && String(raw).trim() !== '' ? n : fallback;
}

export function modelOf(env) {
  const v = env && typeof env.WORKERS_AI_FALLBACK_MODEL === 'string' ? env.WORKERS_AI_FALLBACK_MODEL.trim() : '';
  return v || C.WORKERS_AI_FALLBACK.MODEL;
}

export const neuronCapOf = (env) => numberVar(env, 'WORKERS_AI_FALLBACK_NEURON_CAP', C.WORKERS_AI_FALLBACK.NEURON_CAP);

/** Binding do Workers AI e KV do livro-caixa presentes. */
export function configured(env) {
  return !!(env && env.AI && typeof env.AI.run === 'function' && env.HOT_CACHE);
}

/** Cabe no teto da reserva e no total do dia. Gasto desconhecido (KV falhou) = não cabe. */
export async function budgetAllows(env) {
  const [spent, total] = await Promise.all([neuronsToday(env, SCOPE), neuronsToday(env, null)]);
  if (spent === null || total === null) return false;
  return spent < neuronCapOf(env) && total < C.WORKERS_AI_FALLBACK.DAY_TOTAL_LIMIT;
}

export function replyText(out) {
  if (typeof out === 'string') return out;
  if (out && typeof out.response === 'string') return out.response;
  const content = out && out.choices && out.choices[0] && out.choices[0].message && out.choices[0].message.content;
  return typeof content === 'string' ? content : '';
}

/** Recorta o primeiro objeto JSON da resposta ("```json {...} ```" ou texto em volta). Sem objeto: o texto como veio. */
export function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}

function withJsonHint(messages) {
  const list = messages.slice();
  const i = list.findIndex((m) => m && m.role === 'system');
  if (i >= 0) list[i] = Object.assign({}, list[i], { content: String(list[i].content || '') + '\n\n' + JSON_HINT });
  else list.unshift({ role: 'system', content: JSON_HINT });
  return list;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Uma chamada de reserva. req: { feature, messages }. Devolve o mesmo formato do Groq
 * ({ content, model, provider, keyIndex, usage, latencyMs, finishReason }) ou null.
 */
export async function complete(env, req) {
  try {
    if (!configured(env) || !(await budgetAllows(env))) return null;
    const cfg = FEATURE_CONFIG[req.feature] || {};
    const messages = cfg.json ? withJsonHint(req.messages || []) : (req.messages || []);
    const model = modelOf(env);
    const input = {
      messages,
      max_tokens: cfg.maxTokens || 700,
      temperature: typeof cfg.temperature === 'number' ? cfg.temperature : 0.4,
      chat_template_kwargs: { enable_thinking: false },
    };
    const started = Date.now();
    const out = await withTimeout(Promise.resolve().then(() => env.AI.run(model, input)), C.WORKERS_AI_FALLBACK.TIMEOUT_MS);
    const raw = replyText(out).trim();
    const usage = out && out.usage && typeof out.usage === 'object' ? out.usage : {
      prompt_tokens: Math.ceil(JSON.stringify(messages).length / CHARS_PER_TOKEN),
      completion_tokens: Math.ceil(raw.length / CHARS_PER_TOKEN),
    };
    await recordNeurons(env, neuronsForGemma(usage), SCOPE);
    if (!raw) return null;
    const choice = out && out.choices && out.choices[0];
    return {
      content: cfg.json ? extractJson(raw) : raw,
      model, provider: 'workersai', keyIndex: null, usage,
      latencyMs: Date.now() - started,
      finishReason: (choice && choice.finish_reason) || 'stop',
    };
  } catch (err) {
    return null;
  }
}
