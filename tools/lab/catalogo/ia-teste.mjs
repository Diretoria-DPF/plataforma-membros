#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * ia-teste.mjs — etapa E0 do catálogo do Laboratório (docs/PLANO_CATALOGO_LAB.md).
 *
 * Confere que a Action enxerga a chave do Groq (segredo GROQ_API_KEYS, o mesmo pool da Worker) e devolve
 * 1 resposta em JSON; registra os limites que o Groq informa nos cabeçalhos x-ratelimit-*. Depois tenta a
 * reserva (Workers AI, com CLOUDFLARE_API_TOKEN e CLOUDFLARE_ACCOUNT_ID), sem reprovar se ela falhar.
 * Nunca imprime chave, token nem id de conta: só o número de chaves e os 4 últimos caracteres da usada.
 *
 * Uso: GROQ_API_KEYS=... node tools/lab/catalogo/ia-teste.mjs   (saída: linhas ::notice:: e resumo em
 * $GITHUB_STEP_SUMMARY quando existir). Código de saída 1 só quando o Groq falha.
 */
import fs from 'node:fs';

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_MODELO_PADRAO = 'openai/gpt-oss-20b';
export const WORKERS_AI_MODELO_PADRAO = '@cf/meta/llama-3.1-8b-instruct';

/** Mesmas regras de worker/src/ai/providers/poolClient.js (parseKeys): vírgula, espaço ou `;`, sem repetidas. */
export function separarChaves(bruto) {
  const vistas = new Set();
  return String(bruto || '')
    .split(/[\s,;]+/)
    .map((k) => k.trim().replace(/^["']|["']$/g, ''))
    .filter((k) => k && !vistas.has(k) && vistas.add(k));
}

export function mascarar(chave) {
  const s = String(chave || '');
  return s.length >= 20 ? `…${s.slice(-4)}` : '…';
}

/** Lê os cabeçalhos de limite do Groq (nenhum é segredo). */
export function lerLimites(headers) {
  const nomes = ['limit-requests', 'remaining-requests', 'reset-requests', 'limit-tokens', 'remaining-tokens', 'reset-tokens'];
  const out = {};
  for (const n of nomes) {
    const v = headers.get(`x-ratelimit-${n}`);
    if (v != null) out[n] = v;
  }
  return out;
}

export const PROMPT_TESTE = [
  { role: 'system', content: 'Responda só com JSON válido no formato {"ok":true,"frase":"..."}. Português do Brasil.' },
  { role: 'user', content: 'Escreva uma frase curta, sem números, dizendo que o teste do catálogo do Laboratório funcionou.' },
];

/** Confere a resposta: JSON com ok:true e uma frase sem dígitos (a IA não escreve números no catálogo). */
export function validarResposta(texto) {
  let obj;
  try { obj = JSON.parse(String(texto || '').trim()); } catch { return { ok: false, motivo: 'resposta não é JSON' }; }
  if (!obj || obj.ok !== true || typeof obj.frase !== 'string' || !obj.frase.trim()) return { ok: false, motivo: 'JSON sem ok:true e frase' };
  if (/\d/.test(obj.frase)) return { ok: false, motivo: 'frase com número' };
  return { ok: true, frase: obj.frase.trim() };
}

async function testarGroq(chaves, modelo) {
  for (const chave of chaves) {
    const t0 = Date.now();
    const r = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: modelo, messages: PROMPT_TESTE, temperature: 0.1, max_tokens: 300, response_format: { type: 'json_object' } }),
    });
    const ms = Date.now() - t0;
    const limites = lerLimites(r.headers);
    if (!r.ok) {
      console.log(`::warning::Groq respondeu ${r.status} com a chave ${mascarar(chave)}; tentando a próxima.`);
      continue;
    }
    const j = await r.json();
    const v = validarResposta(j?.choices?.[0]?.message?.content);
    return { ok: v.ok, motivo: v.motivo, frase: v.frase, chave: mascarar(chave), ms, limites, uso: j?.usage || {} };
  }
  return { ok: false, motivo: 'nenhuma chave respondeu 200' };
}

async function testarWorkersAi(token, conta, modelo) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/${modelo}`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messages: PROMPT_TESTE, max_tokens: 200, temperature: 0.1 }),
  });
  if (!r.ok) return { ok: false, motivo: `HTTP ${r.status}` };
  const j = await r.json();
  const bruto = j?.result?.response;
  const texto = typeof bruto === 'string' ? bruto : JSON.stringify(bruto || '');
  const m = texto.match(/\{[\s\S]*\}/);
  const v = validarResposta(m ? m[0] : texto);
  return { ok: v.ok, motivo: v.motivo, frase: v.frase };
}

async function main() {
  const resumo = ['## Catálogo do Laboratório — teste de IA (E0)', ''];
  const chaves = separarChaves(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY);
  const modelo = process.env.GROQ_MODELO || GROQ_MODELO_PADRAO;
  let falhou = false;

  if (!chaves.length) {
    console.log('::error::GROQ_API_KEYS não chegou à Action (segredo ausente ou vazio).');
    resumo.push('- **Groq:** segredo `GROQ_API_KEYS` ausente.');
    falhou = true;
  } else {
    const g = await testarGroq(chaves, modelo);
    if (g.ok) {
      console.log(`::notice::Groq OK: ${chaves.length} chave(s) no pool; usada ${g.chave}; modelo ${modelo}; ${g.ms} ms; resposta: ${g.frase}`);
      console.log(`::notice::Groq limites: ${JSON.stringify(g.limites)}; uso: ${JSON.stringify(g.uso)}`);
      resumo.push(`- **Groq:** OK (${chaves.length} chave(s); modelo \`${modelo}\`; ${g.ms} ms).`, `- Resposta: ${g.frase}`, `- Limites: \`${JSON.stringify(g.limites)}\``);
    } else {
      console.log(`::error::Groq falhou: ${g.motivo}.`);
      resumo.push(`- **Groq:** falhou (${g.motivo}).`);
      falhou = true;
    }
  }

  const token = String(process.env.CLOUDFLARE_AI_TOKEN || process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const conta = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (token && conta) {
    try {
      const w = await testarWorkersAi(token, conta, process.env.WORKERS_AI_MODELO || WORKERS_AI_MODELO_PADRAO);
      const msg = w.ok ? `OK: ${w.frase}` : `indisponível (${w.motivo})`;
      console.log(`::${w.ok ? 'notice' : 'warning'}::Workers AI (reserva) ${msg}`);
      resumo.push(`- **Workers AI (reserva):** ${msg}`);
    } catch (e) {
      console.log(`::warning::Workers AI (reserva) erro de rede: ${e.message}`);
      resumo.push('- **Workers AI (reserva):** erro de rede.');
    }
  } else {
    console.log('::warning::Workers AI (reserva) não testado: falta CLOUDFLARE_API_TOKEN/CLOUDFLARE_AI_TOKEN ou CLOUDFLARE_ACCOUNT_ID.');
    resumo.push('- **Workers AI (reserva):** não testado (sem token ou conta).');
  }

  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo.join('\n') + '\n');
  process.exitCode = falhou ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
