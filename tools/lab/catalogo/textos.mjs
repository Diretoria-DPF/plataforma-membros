#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * textos.mjs — etapa E3 do catálogo do Laboratório: a IA escreve SÓ os textos em português (resumo didático,
 * farmacologia, segurança, papel em formulação e, quando não há DCB nem rótulo PT, o nome em português pela IUPAC).
 *
 * Regras (docs/PLANO_CATALOGO_LAB.md §2):
 *  - o prompt leva só os fatos já coletados (com fonte); a resposta é JSON com esquema fixo, temperatura baixa;
 *  - nenhum número no texto que não esteja nos fatos (validado; resposta reprovada é refeita uma vez e, se falhar
 *    de novo, a ficha fica sem texto e vai para o relatório);
 *  - todo texto sai com `ia: true` e `status: 'em_revisao'`; só aparece na plataforma depois da revisão (E5).
 *
 * Entrada: pacotes da E4 (frontend/modulos/laboratorio/catalogo/p/*.json) ou --fichas=<fichas.jsonl>.
 * Saída: tools/lab/catalogo/textos/ia.jsonl (uma linha por InChIKey; retomável: refaz só o que mudou de fatos).
 * Provedores: Groq (pool GROQ_API_KEYS, rodízio entre chaves, respeita 429/Retry-After); reserva Workers AI
 * (CLOUDFLARE_AI_TOKEN + CLOUDFLARE_ACCOUNT_ID). Nunca imprime chave.
 *
 * Uso: node tools/lab/catalogo/textos.mjs [--minutos=300] [--limite=N] [--fichas=caminho]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { separarChaves, mascarar } from './ia-teste.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');
export const ARQ_TEXTOS = path.join(AQUI, 'textos', 'ia.jsonl');
export const DIR_PACOTES = path.join(RAIZ, 'frontend', 'modulos', 'laboratorio', 'catalogo', 'p');
export const VERSAO_PROMPT = 'e3-v1';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
export const MODELOS_GROQ = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile'];
// Gemini (endpoint compatível com OpenAI): cota gratuita própria, separada da do Groq; é o provedor principal do lote.
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
export const MODELOS_GEMINI = ['gemini-2.5-flash', 'gemini-2.0-flash'];
// NVIDIA NIM (build.nvidia.com), compatível com OpenAI: chaves da plataforma (NVIDIA_API_KEYS ou NVIDIA_API_KEY). Os
// modelos vêm de NVIDIA_MODEL_SMART/NVIDIA_MODEL_FAST quando definidos; senão, esta lista (modelo que não existir na
// conta responde 404 e sai do rodízio).
const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const MODELOS_NVIDIA = ['meta/llama-3.3-70b-instruct', 'meta/llama-3.1-70b-instruct', 'mistralai/mixtral-8x22b-instruct-v0.1'];
// A cota do Groq é por organização e é a mesma da Guia em produção (docs/AI_KEYS.md: 200 mil tokens/dia por modelo).
// O lote do catálogo usa no máximo este tanto por modelo em cada execução; o resto fica para a Guia.
export const TETO_GROQ_TOKENS_PADRAO = 60000;
const WORKERS_AI_MODELO = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const corta = (t, n) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t);
const textos = (l, n = 2, c = 400) => (Array.isArray(l) ? l.slice(0, n).map((x) => corta(x.texto, c)) : undefined);

/** Fatos enviados à IA: só o que veio de fonte aberta, sem identificadores longos. */
export function fatosDaFicha(f) {
  const o = {
    nome_pt: f.nome?.pt || null,
    nome_en: f.nome?.en || null,
    iupac: f.nome?.iupac || null,
    sinonimos: (f.nome?.sinonimos || []).slice(0, 5),
    familias: f.familias,
    tipo: f.tipo, // 'polimero' | 'mistura' (sem estrutura única); ausente nas moléculas, que mantêm o hash
    formula: f.estrutura?.formula || null,
    massa_molar_g_mol: f.calculadas?.massa_molar?.v ?? null,
    atc: f.farmacologia?.atc?.v,
    classes: [...(f.farmacologia?.classes_mesh || []), ...(textos(f.farmacologia?.classes_fda, 4, 120) || [])],
    mecanismo: textos(f.farmacologia?.mecanismo, 2, 500),
    descricao: textos(f.experimentais?.descricao, 1, 300),
    usos: (f.usos?.v || []).map((u) => u.pt || u.en).slice(0, 8),
    ghs: f.seguranca?.ghs ? { pictogramas: f.seguranca.ghs.pictogramas, palavra: f.seguranca.ghs.palavra, frases_h: f.seguranca.ghs.frases_h } : null,
    toxicidade: textos(f.toxicologia?.resumo, 1, 500),
    antidoto: textos(f.toxicologia?.antidoto, 1, 500),
    formulacao: f.formulacao?.faixa ? { papel: f.formulacao.papel, vias: [...new Set(f.formulacao.faixa.v.map((x) => x.via))].slice(0, 6) } : null,
  };
  return JSON.parse(JSON.stringify(o)); // tira undefined
}

export function hashFatos(fatos) {
  return crypto.createHash('sha256').update(VERSAO_PROMPT + JSON.stringify(fatos)).digest('hex').slice(0, 16);
}

export const SISTEMA = `Você escreve fichas didáticas de substâncias químicas para estudantes de Farmácia, em português do Brasil.
Use SOMENTE os fatos do JSON do usuário. Não invente propriedades, doses, valores, indicações, marcas nem datas.
NÃO escreva nenhum número, exceto os que aparecem literalmente nos fatos (e nomes químicos copiados dos fatos).
Sem rota de síntese, preparo, quantidade ou condição de obtenção. Tom neutro e didático, frases curtas.
Responda só com JSON válido, neste formato:
{"nome_pt": string|null, "resumo": string, "farmacologia": string|null, "seguranca": string|null, "formulacao": string|null}
- nome_pt: só quando os fatos não trazem nome_pt: traduza o nome IUPAC/inglês para a nomenclatura química em português; senão null.
- resumo: 2 ou 3 frases: o que é a substância, a que classe pertence e para que é usada (pelos fatos).
- farmacologia: 1 ou 2 frases sobre classe e mecanismo, só se os fatos trazem mecanismo, classes ou ATC; senão null.
- seguranca: 1 ou 2 frases sobre riscos e cuidados, só se há GHS, toxicidade ou antídoto nos fatos; senão null.
- formulacao: 1 frase sobre o papel em formulações e as vias de uso, só se os fatos trazem formulacao; senão null.
- Se os fatos trazem tipo "polimero" ou "mistura", diga que é um polímero (ou uma mistura) sem estrutura única e não descreva uma molécula.`;

/** Números de um texto, com vírgula decimal normalizada para ponto ("151,16" → "151.16"). */
const numeros = (t) => String(t || '').replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?/g) || [];

/** Todo número do texto precisa ser, exato, um número que aparece nos fatos (o "6" não vale por estar em "151.16"). */
export function numerosForaDosFatos(texto, fatos) {
  const base = new Set(numeros(JSON.stringify(fatos)).map((n) => String(Number(n))));
  return [...new Set(numeros(texto).filter((n) => !base.has(String(Number(n)))))];
}

/** Valida a resposta do modelo; devolve {ok, texto} ou {ok:false, motivo}. */
export function validarTexto(bruto, fatos) {
  let j;
  try {
    const m = String(bruto || '').match(/\{[\s\S]*\}/);
    j = JSON.parse(m ? m[0] : bruto);
  } catch {
    return { ok: false, motivo: 'JSON inválido' };
  }
  if (!j || typeof j.resumo !== 'string' || j.resumo.trim().length < 40) return { ok: false, motivo: 'resumo ausente ou curto' };
  const campos = ['nome_pt', 'resumo', 'farmacologia', 'seguranca', 'formulacao'];
  const out = {};
  for (const c of campos) {
    const v = j[c];
    out[c] = typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, c === 'nome_pt' ? 160 : 900) : null;
  }
  if (fatos.nome_pt) out.nome_pt = null;
  const fora = numerosForaDosFatos(campos.map((c) => out[c] || '').join(' '), fatos);
  if (fora.length) return { ok: false, motivo: `números fora dos fatos: ${fora.slice(0, 5).join(', ')}` };
  if (/\b(sintetiz|síntese de|rota sintética|como preparar|passo a passo)\b/i.test(out.resumo + (out.seguranca || ''))) {
    return { ok: false, motivo: 'menciona síntese ou preparo' };
  }
  return { ok: true, texto: out };
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pool de chaves do Groq com rodízio e pausa por chave (Retry-After). */
export class PoolGroq {
  /** opts: url (padrão Groq), nome (rótulo no log), tetoTokens (por modelo, nesta execução; padrão sem teto). */
  constructor(chaves, modelos = MODELOS_GROQ, opts = {}) {
    this.chaves = chaves.map((k) => ({ k, livreEm: 0, modelosEsgotados: new Set() }));
    this.modelos = modelos;
    this.i = 0;
    this.pausaMinMs = 5000; // pausa mínima após 429 sem Retry-After útil
    this.url = opts.url || GROQ_URL;
    this.nome = opts.nome || 'groq';
    this.tetoTokens = opts.tetoTokens || Infinity;
    this.json = opts.json !== false; // response_format json_object (a NVIDIA nem sempre aceita: lá o JSON vem pela instrução)
    this.tokensPorModelo = {};
  }
  /** Modelo que passou do teto desta execução sai de todas as chaves (a cota é da organização, não da chave). */
  contarTokens(modelo, tokens) {
    this.tokensPorModelo[modelo] = (this.tokensPorModelo[modelo] || 0) + tokens;
    if (this.tokensPorModelo[modelo] >= this.tetoTokens) this.chaves.forEach((c) => c.modelosEsgotados.add(modelo));
  }
  vazio() {
    return this.chaves.every((c) => this.modelos.every((m) => c.modelosEsgotados.has(m)));
  }
  /**
   * Uma resposta do próximo par chave/modelo livre. Pausa por minuto (429 curto) só espera; devolve null apenas quando
   * todas as chaves esgotaram os modelos no dia (`vazio()`) ou o prazo `ate` acabou.
   */
  async chamar(mensagens, ate = Infinity) {
    while (!this.vazio() && Date.now() < ate) {
      const ativas = this.chaves.filter((x) => this.modelos.some((m) => !x.modelosEsgotados.has(m)));
      const agora = Date.now();
      const livres = ativas.filter((x) => x.livreEm <= agora);
      if (!livres.length) {
        const espera = Math.min(...ativas.map((x) => x.livreEm)) - agora;
        await esperar(Math.min(Math.max(espera, 50), 60000, Math.max(0, ate - agora)));
        continue;
      }
      const c = livres[this.i++ % livres.length];
      const modelo = this.modelos.find((m) => !c.modelosEsgotados.has(m));
      const r = await fetch(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${c.k}`, 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ model: modelo, messages: mensagens, temperature: 0.2, max_tokens: 900 }, this.json ? { response_format: { type: 'json_object' } } : {})),
        signal: AbortSignal.timeout(90000),
      }).catch((e) => ({ ok: false, status: 0, erro: e }));
      if (r.ok) {
        const j = await r.json();
        const tokens = j?.usage?.total_tokens || 0;
        this.contarTokens(modelo, tokens);
        return { conteudo: j?.choices?.[0]?.message?.content || '', modelo, chave: mascarar(c.k), tokens };
      }
      const ra = Number(r.headers?.get?.('retry-after')) || 0;
      if (r.status === 429) {
        // Limite diário (retry-after longo) esgota o modelo nesta chave; o por minuto só pausa a chave.
        if (ra > 600) c.modelosEsgotados.add(modelo);
        c.livreEm = Date.now() + Math.max(ra * 1000, this.pausaMinMs);
      } else if (r.status === 401 || r.status === 403) {
        this.modelos.forEach((m) => c.modelosEsgotados.add(m));
        console.log(`::warning::chave ${mascarar(c.k)} recusada (${r.status}); fora do pool nesta execução.`);
      } else if (r.status === 404 || r.status === 400) {
        c.modelosEsgotados.add(modelo);
      } else {
        c.livreEm = Date.now() + 10000;
      }
    }
    return null;
  }
}

async function workersAi(mensagens) {
  const token = String(process.env.CLOUDFLARE_AI_TOKEN || '').trim();
  const conta = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!token || !conta) return null;
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/${WORKERS_AI_MODELO}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messages: mensagens, temperature: 0.2, max_tokens: 900 }),
    signal: AbortSignal.timeout(90000),
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = await r.json();
  const b = j?.result?.response;
  return { conteudo: typeof b === 'string' ? b : JSON.stringify(b || ''), modelo: WORKERS_AI_MODELO, chave: 'workers-ai', tokens: 0 };
}

export function lerFichas({ fichas } = {}) {
  if (fichas) return fs.readFileSync(fichas, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const out = [];
  for (const a of fs.readdirSync(DIR_PACOTES).filter((x) => /^\d+\.json$/.test(x)).sort()) {
    out.push(...JSON.parse(fs.readFileSync(path.join(DIR_PACOTES, a), 'utf8')).fichas);
  }
  return out;
}

export function lerTextos(arq = ARQ_TEXTOS) {
  const m = new Map();
  if (!fs.existsSync(arq)) return m;
  for (const l of fs.readFileSync(arq, 'utf8').split('\n')) if (l.trim()) { const j = JSON.parse(l); m.set(j.id, j); }
  return m;
}

export function gravarTextos(mapa, arq = ARQ_TEXTOS) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  const linhas = [...mapa.values()].sort((a, b) => a.id.localeCompare(b.id)).map((j) => JSON.stringify(j));
  fs.writeFileSync(arq, linhas.join('\n') + '\n');
}

async function main() {
  const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=').slice(1).join('=');
  const ate = Date.now() + (Number(arg('minutos')) || 300) * 60000;
  const limite = Number(arg('limite')) || Infinity;
  const fichas = lerFichas({ fichas: arg('fichas') || undefined }).sort((a, b) => a.prioridade - b.prioridade);
  const feitos = lerTextos();
  // Ordem: Gemini (cota própria) → Groq com teto (a Guia usa a mesma cota) → Workers AI (reserva).
  const pools = [
    new PoolGroq(separarChaves(process.env.GEMINI_API_KEYS), MODELOS_GEMINI, { url: GEMINI_URL, nome: 'gemini' }),
    new PoolGroq(separarChaves(process.env.NVIDIA_API_KEYS || process.env.NVIDIA_API_KEY),
      [process.env.NVIDIA_MODEL_SMART, process.env.NVIDIA_MODEL_FAST].filter(Boolean).concat(MODELOS_NVIDIA).filter((m, i, a) => a.indexOf(m) === i),
      { url: NVIDIA_URL, nome: 'nvidia', json: false }),
    new PoolGroq(separarChaves(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY), MODELOS_GROQ, {
      tetoTokens: Number(arg('teto-groq') || process.env.CATALOGO_TETO_GROQ) || TETO_GROQ_TOKENS_PADRAO,
    }),
  ].filter((p) => p.chaves.length);
  const pool = {
    chaves: pools.flatMap((p) => p.chaves),
    vazio: () => pools.every((p) => p.vazio()),
    chamar: async (m, limite) => { for (const p of pools) { if (p.vazio()) continue; const r = await p.chamar(m, limite); if (r) return r; } return null; },
  };
  if (!pool.chaves.length && !process.env.CLOUDFLARE_AI_TOKEN) throw new Error('Sem GEMINI_API_KEYS, NVIDIA_API_KEY(S), GROQ_API_KEYS nem CLOUDFLARE_AI_TOKEN.');
  const pendentes = fichas.filter((f) => feitos.get(f.id)?.hash !== hashFatos(fatosDaFicha(f))).slice(0, limite);
  console.log(`fichas: ${fichas.length}; já com texto atual: ${fichas.length - pendentes.length}; a gerar: ${pendentes.length}; chaves: ${pools.map((p) => `${p.nome} ${p.chaves.length}`).join(', ') || 'nenhuma'}`);
  let ok = 0;
  let falhas = 0;
  let tokens = 0;
  const reprovadas = [];
  for (const f of pendentes) {
    if (Date.now() > ate) { console.log('tempo esgotado: o restante fica para a próxima execução'); break; }
    const fatos = fatosDaFicha(f);
    let msgs = [{ role: 'system', content: SISTEMA }, { role: 'user', content: JSON.stringify(fatos) }];
    let resultado = null;
    let motivo = '';
    for (let t = 0; t < 2 && !resultado; t++) {
      const r = (pool.vazio() ? null : await pool.chamar(msgs, ate)) || (await workersAi(msgs));
      if (!r) { motivo = 'provedores esgotados'; break; }
      tokens += r.tokens;
      const v = validarTexto(r.conteudo, fatos);
      if (v.ok) resultado = { ...v.texto, modelo: r.modelo };
      else {
        motivo = v.motivo;
        msgs = [...msgs, { role: 'assistant', content: r.conteudo }, { role: 'user', content: `Resposta reprovada: ${v.motivo}. Refaça seguindo as regras.` }];
      }
    }
    if (motivo === 'provedores esgotados' && !resultado) { console.log(pool.vazio() ? 'provedores esgotados (limite diário ou teto do Groq, que guarda a cota da Guia): parando' : 'tempo esgotado: o restante fica para a próxima execução'); break; }
    if (resultado) {
      const { modelo, ...texto } = resultado;
      feitos.set(f.id, { id: f.id, hash: hashFatos(fatos), ia: true, status: 'em_revisao', modelo, prompt: VERSAO_PROMPT, gerado_em: new Date().toISOString().slice(0, 10), ...texto });
      ok++;
    } else {
      falhas++;
      reprovadas.push(`${f.id} ${f.nome?.en || ''}: ${motivo}`);
    }
    if ((ok + falhas) % 50 === 0) {
      gravarTextos(feitos);
      console.log(`  ${ok + falhas}/${pendentes.length} (ok ${ok}, reprovadas ${falhas}, tokens ${tokens})`);
    }
  }
  gravarTextos(feitos);
  const total = fichas.filter((f) => feitos.get(f.id)?.hash === hashFatos(fatosDaFicha(f))).length;
  pools.forEach((p) => console.log(`${p.nome}: tokens por modelo nesta execução ${JSON.stringify(p.tokensPorModelo)}`));
  const resumo = `textos gerados: ${ok}; reprovados: ${falhas}; tokens: ${tokens}; fichas com texto atual: ${total}/${fichas.length}`;
  console.log(resumo);
  if (reprovadas.length) console.log('reprovados:\n' + reprovadas.slice(0, 50).join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Catálogo: textos por IA (E3)\n\n${resumo}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
