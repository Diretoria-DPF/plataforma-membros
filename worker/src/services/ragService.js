/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * ragService.js
 * Base de conhecimento da Guia (sql/020): embedding por Workers AI
 * (@cf/baai/bge-m3, 1024 dimensões) e busca HÍBRIDA, vetor (pgvector, cosseno)
 * + trigramas (pg_trgm), fundida por posição (Reciprocal Rank Fusion).
 *
 * Degradação por construção: se o embedding falhar (binding ausente, modelo
 * fora do ar, vetor de tamanho errado ou consulta vetorial com erro), a busca
 * segue só com trigramas e o resultado traz `embeddingError`. Se a própria
 * consulta de trigramas falhar (ex.: tabela ausente), `retrieve` lança e o
 * assistantService cai para o próximo degrau (LLM sem recuperação).
 *
 * Nada aqui recebe dado de pessoa: a consulta é só o texto da pergunta e o
 * conteúdo da base é fixo (assistant/docs.js).
 */
import * as C from '../constants.js';
import { buildDocuments } from '../assistant/docs.js';
import { rerank } from './rerankService.js';

const EMBED_TIMEOUT_MS = 6000;
const QUERY_MAX = 300;

/** pgvector aceita o literal textual '[0.1,0.2,...]'. */
export function toVectorLiteral(values) {
  return '[' + values.join(',') + ']';
}

function validateVector(vec) {
  if (!Array.isArray(vec) || vec.length !== C.EMBEDDING_DIM || !vec.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error('embedding inválido (esperado ' + C.EMBEDDING_DIM + ' números)');
  }
  return vec;
}

/**
 * Embeddings via Workers AI. Lança em qualquer falha; quem chama decide a degradação. NÃO registra neurons no
 * livro-caixa: custa ~0,03 neuron por consulta e o KV gratuito só aceita 1.000 gravações por dia.
 */
export async function embedTexts(env, texts) {
  if (!env || !env.AI || typeof env.AI.run !== 'function') throw new Error('binding Workers AI ausente');
  let timer;
  const timeout = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('embedding: tempo esgotado')), EMBED_TIMEOUT_MS); });
  try {
    const out = await Promise.race([env.AI.run(C.EMBEDDING_MODEL, { text: texts }), timeout]);
    const data = out && out.data;
    if (!Array.isArray(data) || data.length !== texts.length) throw new Error('embedding: resposta inesperada do modelo');
    return data.map(validateVector);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Piso por lista, aplicado ANTES da fusão e sobre o score BRUTO da própria lista
 * (cosseno do vetor ou similaridade de trigramas). A fusão por posição ignora o
 * score: sem o piso, um trigrama de 0,13 empataria com um vetor de 0,9 na mesma posição.
 */
export function aboveFloor(rows, floor) {
  return rows.filter((row) => Number(row.score) >= floor);
}

/** Fusão por posição: cada lista contribui 1/(k + posição). Devolve os melhores, já ordenados; sem nada, []. */
export function fuse(lists, limit) {
  const merged = new Map();
  lists.forEach((rows) => {
    rows.forEach((row, index) => {
      const entry = merged.get(row.id) || { row, score: 0 };
      entry.score += 1 / (C.RAG.RRF_K + index + 1);
      merged.set(row.id, entry);
    });
  });
  return Array.from(merged.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ row, score }) => Object.assign({ id: row.id, source: row.source, section: row.section, content: row.content, score }, row.url ? { url: row.url } : {}));
}

/**
 * Palavras que não dizem o assunto e atrapalham a busca por trigramas: quantificadores de pergunta ("e quanto custa?"
 * casava com o trecho de limites clínicos por causa de "quanto") e fala de conversa ("valeu", "entendi"), mais artigos e preposições. A lista é
 * curta DE PROPÓSITO: "que", "é", "como" ficam, porque são parte do sentido da pergunta.
 * O vetor (semântico) fica com a pergunta inteira. Sem sobrar palavra de assunto, usa a pergunta original.
 * (retrieve usa isto como FILTRO, não como consulta: ver lá.)
 */
const FILLER = new Set(['a', 'o', 'as', 'os', 'um', 'uma', 'de', 'da', 'do', 'das', 'dos', 'e', 'quanto', 'quanta', 'quantos', 'quantas', 'valeu', 'obrigado', 'obrigada', 'entendi', 'ok', 'oi', 'ola', 'olá', 'mas']);

export function stripFiller(query) {
  const original = String(query || '');
  const kept = original.toLowerCase().split(/[^a-zà-ú0-9]+/).filter((w) => w && !FILLER.has(w));
  return kept.length ? kept.join(' ') : original;
}

/**
 * Módulo em uso (X4): trechos da documentação (modulos NULL) valem sempre; os das coletas, só no módulo deles.
 * Sem módulo (Início, painéis), modulo = '' e nenhum trecho de coleta casa.
 */
export function moduloDaBusca(valor) {
  const m = String(valor || '').toLowerCase();
  return /^[a-z0-9-]{2,24}$/.test(m) ? m : '';
}

async function trigramRows(sql, query, modulo = '') {
  return sql`
    SELECT id, source, section, content, url,
           GREATEST(similarity(lower(content), ${query}), word_similarity(${query}, lower(content))) AS score
    FROM kb_chunks
    WHERE (modulos IS NULL OR ${modulo} = ANY(modulos))
      AND GREATEST(similarity(lower(content), ${query}), word_similarity(${query}, lower(content))) >= ${C.RAG.MIN_TRIGRAM_SCORE}
    ORDER BY score DESC, char_length(content) ASC -- empate: o trecho mais curto (mais focado) vem antes
    LIMIT ${C.RAG.CANDIDATES}`;
}

async function vectorRows(sql, literal, modulo = '') {
  return sql`
    SELECT id, source, section, content, url, 1 - (embedding <=> ${literal}::vector) AS score
    FROM kb_chunks
    WHERE embedding IS NOT NULL AND (modulos IS NULL OR ${modulo} = ANY(modulos))
      AND 1 - (embedding <=> ${literal}::vector) >= ${C.RAG.MIN_VECTOR_SCORE}
    ORDER BY embedding <=> ${literal}::vector
    LIMIT ${C.RAG.CANDIDATES}`;
}

/**
 * Busca híbrida. Devolve { chunks, mode: 'hybrid'|'trigram', embeddingError }.
 * Com opts.rerank === true (L09, flag rag_rerank_enabled), funde até CANDIDATES, reordena com
 * rerankService e acrescenta reranked e answerable. Com opts.limit (Guia híbrida), devolve até `limit` trechos
 * em vez de TOP_K (sem rerank). Sem opts, o retorno é o de sempre.
 * Lança só se a busca por trigramas (a base de qualquer modo) falhar.
 */
export async function retrieve(sql, env, question, opts = {}) {
  const query = String(question || '').toLowerCase().slice(0, QUERY_MAX);
  const modulo = moduloDaBusca(opts.modulo);
  let vectorList = null;
  let embeddingError = null;
  try {
    const [vec] = await embedTexts(env, [query]);
    vectorList = aboveFloor(await vectorRows(sql, toVectorLiteral(vec), modulo), C.RAG.MIN_VECTOR_SCORE);
  } catch (err) {
    embeddingError = String((err && err.message) || err).slice(0, 200);
  }
  // O trecho precisa passar pelo piso com a pergunta inteira (o ranking é este) E sem as palavras de enchimento:
  // um trecho que só casa por causa de "quanto" ou "valeu" não responde nada.
  let trigramList = aboveFloor(await trigramRows(sql, query, modulo), C.RAG.MIN_TRIGRAM_SCORE);
  const subject = stripFiller(query);
  if (subject !== query) {
    const onSubject = new Set(aboveFloor(await trigramRows(sql, subject, modulo), C.RAG.MIN_TRIGRAM_SCORE).map((row) => row.id));
    trigramList = trigramList.filter((row) => onSubject.has(row.id));
  }
  const lists = vectorList ? [vectorList, trigramList] : [trigramList];
  const mode = vectorList ? 'hybrid' : 'trigram';
  if (opts.rerank !== true) return { chunks: fuse(lists, opts.limit || C.RAG.TOP_K), mode, embeddingError };
  const picked = await rerank(env, query, fuse(lists, C.RAG.CANDIDATES), opts);
  return { chunks: picked.chunks, mode, embeddingError, reranked: picked.provider !== null, answerable: picked.answerable };
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Hash do trecho na reindexação: sha256(modelo + "\n" + conteúdo). O MODELO entra na conta,
 * então trocar o modelo de embedding reindexa tudo, mesmo com a mesma dimensão (vetores de
 * outro espaço não podem ficar misturados com os novos).
 */
export async function reindexHash(content, model = C.EMBEDDING_MODEL) {
  return sha256Hex(model + '\n' + content);
}

async function embedInBatches(env, texts) {
  const out = [];
  for (let i = 0; i < texts.length; i += C.RAG.EMBED_BATCH) {
    out.push(...(await embedTexts(env, texts.slice(i, i + C.RAG.EMBED_BATCH))));
  }
  return out;
}

/**
 * Reindexação idempotente: ingere os documentos da base (kb.js, destinos e markdown embutido).
 * - trecho igual (hash) e já com embedding (ou sem embedding disponível): não toca;
 * - novo/alterado: grava e tenta embedding; se o embedding falhar, grava com NULL (busca por trigramas funciona);
 * - trecho que saiu da base: removido.
 * Devolve { total, upserted, unchanged, removed, embedded, embeddingAvailable, embeddingError }.
 */
export const PREFIXO_COLETA = 'coleta/';

export async function reindex(sql, env, documents, opts = {}) {
  const docs = documents || buildDocuments();
  // Escopo: a documentação da plataforma (padrão) nunca toca nos trechos das coletas; um pacote de coleta
  // (opts.prefixo = 'coleta/<coleção>/<fonte>/') só toca nos próprios trechos.
  const prefixo = opts.prefixo ? String(opts.prefixo) : null;
  if (prefixo && (!prefixo.startsWith(PREFIXO_COLETA) || docs.some((d) => !String(d.source).startsWith(prefixo)))) {
    throw new Error('reindex: trecho fora do prefixo do pacote');
  }
  if (!prefixo && docs.some((d) => String(d.source).startsWith(PREFIXO_COLETA))) throw new Error('reindex: trecho de coleta na documentação');
  const existing = prefixo
    ? await sql`SELECT id, source, section, content_hash, (embedding IS NOT NULL) AS has_embedding FROM kb_chunks WHERE starts_with(source, ${prefixo})`
    : await sql`SELECT id, source, section, content_hash, (embedding IS NOT NULL) AS has_embedding FROM kb_chunks WHERE NOT starts_with(source, ${PREFIXO_COLETA})`;
  const byKey = new Map(existing.map((r) => [r.source + '|' + r.section, r]));

  // O hash cobre também módulos e endereço: mudar só a etiqueta regrava o trecho.
  const extra = (d) => (d.modulos || d.url ? '\n' + JSON.stringify([d.modulos || null, d.url || null]) : '');
  const hashed = await Promise.all(docs.map(async (d) => Object.assign({}, d, { hash: await reindexHash(d.content + extra(d)) })));
  const pending = hashed.filter((d) => {
    const row = byKey.get(d.source + '|' + d.section);
    return !row || row.content_hash !== d.hash || !row.has_embedding;
  });

  let vectors = null;
  let embeddingError = null;
  if (pending.length) {
    try {
      vectors = await embedInBatches(env, pending.map((d) => d.content));
    } catch (err) {
      embeddingError = String((err && err.message) || err).slice(0, 200);
    }
  }

  let embedded = 0;
  let written = 0;
  for (let i = 0; i < pending.length; i += 1) {
    const d = pending[i];
    const literal = vectors ? toVectorLiteral(vectors[i]) : null;
    if (literal) embedded += 1;
    const prior = byKey.get(d.source + '|' + d.section);
    // Sem embedding novo, não apaga o que já existia para o MESMO conteúdo.
    const keepOld = !literal && prior && prior.content_hash === d.hash;
    if (keepOld) continue;
    written += 1;
    await sql`
      INSERT INTO kb_chunks (source, section, content, content_hash, embedding, modulos, url, updated_at)
      VALUES (${d.source}, ${d.section}, ${d.content}, ${d.hash}, ${literal}, ${d.modulos || null}, ${d.url || null}, now())
      ON CONFLICT (source, section) DO UPDATE
        SET content = EXCLUDED.content, content_hash = EXCLUDED.content_hash,
            embedding = EXCLUDED.embedding, modulos = EXCLUDED.modulos, url = EXCLUDED.url, updated_at = now()`;
  }

  const wanted = new Set(docs.map((d) => d.source + '|' + d.section));
  const staleIds = existing.filter((r) => !wanted.has(r.source + '|' + r.section)).map((r) => r.id);
  for (const id of staleIds) await sql`DELETE FROM kb_chunks WHERE id = ${id}::uuid`;

  return {
    total: docs.length,
    upserted: written,
    unchanged: docs.length - written,
    removed: staleIds.length,
    embedded,
    embeddingAvailable: !!vectors || !pending.length,
    embeddingError,
  };
}

/** Fontes da base, para a tela de citações: [{ source, sections: [...], updatedAt }]. */
export async function listSources(sql) {
  const rows = await sql`SELECT source, section, updated_at FROM kb_chunks ORDER BY source, section`;
  const bySource = new Map();
  rows.forEach((r) => {
    const entry = bySource.get(r.source) || { source: r.source, sections: [], updatedAt: r.updated_at };
    entry.sections.push(r.section);
    if (r.updated_at > entry.updatedAt) entry.updatedAt = r.updated_at;
    bySource.set(r.source, entry);
  });
  return Array.from(bySource.values());
}
