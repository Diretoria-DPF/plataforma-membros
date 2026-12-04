/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * extratorService.js — painel do extrator de dados (docs/PLANO_EXTRATOR.md, X3; sql/061_extrator.sql).
 *
 * Painel (sessão de admin):
 *  - chaves de API por provedor: cadastrar (cifrada; extrator/caixa.js), ligar/desligar, remover. O painel só vê o
 *    provedor, os 4 últimos caracteres e o uso; a chave em claro nunca volta para o navegador;
 *  - fila de coletas: pedir (coleção + URLs opcionais + limite), cancelar o que ainda está na fila, ver status e resumo;
 *  - modelos gratuitos por provedor e uso por chave, como o Actions informou na última execução.
 *
 * Actions do extrator (token próprio EXTRATOR_TOKEN, ≥ 32 caracteres, comparado em tempo constante; sem ele, desligado):
 *  - fila: entrega os pedidos na fila (e os marca "rodando") e as chaves ATIVAS em claro, para o rodízio;
 *  - resultado: grava status e resumo de um pedido;
 *  - estado: grava os modelos gratuitos e soma o uso de cada chave.
 */
import * as S from '../security.js';
import { ROLES, EXTRATOR } from '../constants.js';
import { ValidationError, NotFoundError, AuthError } from '../errors.js';
import { caixaConfigurada, cifrar, decifrar } from '../extrator/caixa.js';
import * as Rag from './ragService.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function igualEmTempoConstante(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Token do Actions (ou outro, por nome): sem o segredo configurado (ou curto), tudo recusa. */
export function conferirToken(env, token, nome = 'EXTRATOR_TOKEN') {
  const certo = String((env && env[nome]) || '');
  if (certo.length < EXTRATOR.TOKEN_MIN || !igualEmTempoConstante(certo, String(token || ''))) {
    throw new AuthError('Token do extrator inválido.');
  }
}

function texto(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function validarChave(input) {
  const provedor = texto(input && input.provedor, 40).toLowerCase();
  const chave = typeof (input && input.chave) === 'string' ? input.chave.trim() : '';
  if (!EXTRATOR.PROVEDORES.includes(provedor)) throw new ValidationError('Provedor desconhecido.');
  if (chave.length < EXTRATOR.CHAVE_MIN || chave.length > EXTRATOR.CHAVE_MAX || /\s/.test(chave)) {
    throw new ValidationError('Chave em formato inválido.');
  }
  return { provedor, chave };
}

export function validarPedido(input) {
  const colecao = texto(input && input.colecao, 40).toLowerCase();
  if (!EXTRATOR.COLECOES.includes(colecao)) throw new ValidationError('Coleção desconhecida.');
  const bruto = Array.isArray(input && input.urls) ? input.urls : String((input && input.urls) || '').split(/[\s,]+/);
  const urls = [];
  for (const u of bruto) {
    const s = texto(u, EXTRATOR.URL_MAX + 1);
    if (!s) continue;
    let url;
    try { url = new URL(s); } catch (e) { throw new ValidationError('Endereço inválido: use https://…'); }
    if (url.protocol !== 'https:' || s.length > EXTRATOR.URL_MAX || url.username || url.password) throw new ValidationError('Endereço inválido: use https://…');
    if (!urls.includes(url.href)) urls.push(url.href);
  }
  if (urls.length > EXTRATOR.URLS_MAX) throw new ValidationError(`No máximo ${EXTRATOR.URLS_MAX} endereços por pedido.`);
  const limite = Math.floor(Number(input && input.limite) || EXTRATOR.LIMITE_PADRAO);
  if (!(limite >= 1 && limite <= EXTRATOR.LIMITE_MAX)) throw new ValidationError(`Limite entre 1 e ${EXTRATOR.LIMITE_MAX} páginas.`);
  return { colecao, urls, limite, agente: input && input.agente === true };
}

// ---------------------------------------------------------------------------------------------------------------------
// Painel (admin)

export async function painel(sql, env, identity) {
  S.requireRole(identity, [ROLES.ADMIN]);
  const chaves = await sql`
    SELECT id, provedor, final, ativa, criada_em, chamadas, tokens, erros, ultimo_uso
    FROM extrator_chaves ORDER BY provedor, criada_em`;
  const pedidos = await sql`
    SELECT id, colecao, urls, limite, agente, status, criado_em, iniciado_em, concluido_em, resultado
    FROM extrator_pedidos ORDER BY id DESC LIMIT ${EXTRATOR.PEDIDOS_LISTA}`;
  const estado = await sql`SELECT valor, atualizado_em FROM extrator_estado WHERE chave = 'modelos'`;
  return {
    success: true,
    cadastroLigado: caixaConfigurada(env),
    actionsLigado: String((env && env.EXTRATOR_TOKEN) || '').length >= EXTRATOR.TOKEN_MIN,
    provedores: EXTRATOR.PROVEDORES,
    colecoes: EXTRATOR.COLECOES,
    chaves: chaves.map((c) => ({
      id: c.id, provedor: c.provedor, final: c.final, ativa: c.ativa, criadaEm: c.criada_em,
      chamadas: Number(c.chamadas), tokens: Number(c.tokens), erros: Number(c.erros), ultimoUso: c.ultimo_uso,
    })),
    pedidos: pedidos.map((p) => ({
      id: Number(p.id), colecao: p.colecao, urls: p.urls || [], limite: p.limite, agente: p.agente === true, status: p.status,
      criadoEm: p.criado_em, iniciadoEm: p.iniciado_em, concluidoEm: p.concluido_em, resultado: p.resultado || null,
    })),
    modelos: estado[0] ? estado[0].valor : null,
    modelosEm: estado[0] ? estado[0].atualizado_em : null,
  };
}

export async function adicionarChave(sql, env, identity, input) {
  S.requireRole(identity, [ROLES.ADMIN]);
  if (!caixaConfigurada(env)) throw new ValidationError('Cadastro de chaves desligado: falta o segredo EXTRATOR_CHAVES_SEGREDO no Worker.');
  await S.enforceRateLimit(sql, 'EXTRATOR_CHAVE', identity.profileId, EXTRATOR.RATE_LIMIT.MAX_ATTEMPTS, EXTRATOR.RATE_LIMIT.WINDOW_SECONDS);
  const { provedor, chave } = validarChave(input);
  const ativas = await sql`SELECT count(*)::int AS n FROM extrator_chaves WHERE provedor = ${provedor}`;
  if (ativas[0].n >= EXTRATOR.CHAVES_POR_PROVEDOR) throw new ValidationError(`No máximo ${EXTRATOR.CHAVES_POR_PROVEDOR} chaves por provedor.`);
  const id = crypto.randomUUID();
  const cifra = await cifrar(env, chave, id);
  await sql`
    INSERT INTO extrator_chaves (id, provedor, cifra, final, criada_por)
    VALUES (${id}, ${provedor}, ${cifra}, ${chave.slice(-4)}, ${identity.profileId})`;
  return { success: true, id, provedor, final: chave.slice(-4) };
}

export async function alterarChave(sql, identity, input) {
  S.requireRole(identity, [ROLES.ADMIN]);
  const id = texto(input && input.id, 40).toLowerCase();
  if (!UUID_RE.test(id)) throw new ValidationError('Chave inválida.');
  const acao = texto(input && input.acao, 12);
  let linhas;
  if (acao === 'remover') linhas = await sql`DELETE FROM extrator_chaves WHERE id = ${id} RETURNING id`;
  else if (acao === 'ligar' || acao === 'desligar') linhas = await sql`UPDATE extrator_chaves SET ativa = ${acao === 'ligar'} WHERE id = ${id} RETURNING id`;
  else throw new ValidationError('Ação inválida.');
  if (!linhas.length) throw new NotFoundError('Chave não encontrada.');
  return { success: true };
}

export async function pedirColeta(sql, identity, input) {
  S.requireRole(identity, [ROLES.ADMIN]);
  await S.enforceRateLimit(sql, 'EXTRATOR_PEDIDO', identity.profileId, EXTRATOR.RATE_LIMIT.MAX_ATTEMPTS, EXTRATOR.RATE_LIMIT.WINDOW_SECONDS);
  const { colecao, urls, limite, agente } = validarPedido(input);
  const naFila = await sql`SELECT count(*)::int AS n FROM extrator_pedidos WHERE status = 'na_fila'`;
  if (naFila[0].n >= EXTRATOR.FILA_MAX) throw new ValidationError('A fila está cheia; espere a próxima execução.');
  const r = await sql`
    INSERT INTO extrator_pedidos (colecao, urls, limite, agente, pedido_por)
    VALUES (${colecao}, ${JSON.stringify(urls)}::jsonb, ${limite}, ${agente}, ${identity.profileId}) RETURNING id`;
  return { success: true, id: Number(r[0].id) };
}

export async function cancelarPedido(sql, identity, input) {
  S.requireRole(identity, [ROLES.ADMIN]);
  const id = Math.floor(Number(input && input.id));
  if (!(id > 0)) throw new ValidationError('Pedido inválido.');
  const r = await sql`UPDATE extrator_pedidos SET status = 'cancelado', concluido_em = now() WHERE id = ${id} AND status = 'na_fila' RETURNING id`;
  if (!r.length) throw new ValidationError('Só dá para cancelar pedido que ainda está na fila.');
  return { success: true };
}

// ---------------------------------------------------------------------------------------------------------------------
// Actions do extrator (token)

/** Só a contagem (o Actions decide se instala as dependências); não muda nada. Conta também pedido preso há horas. */
export async function pendentes(sql, env, token) {
  conferirToken(env, token);
  const r = await sql`
    SELECT count(*)::int AS n FROM extrator_pedidos
    WHERE status = 'na_fila' OR (status = 'rodando' AND iniciado_em < now() - make_interval(hours => ${EXTRATOR.RODANDO_MAX_HORAS}))`;
  return { success: true, pendentes: r[0].n };
}

export async function fila(sql, env, token) {
  conferirToken(env, token);
  // Pedido "rodando" há mais que o teto (Actions caiu no meio) volta para a fila.
  await sql`UPDATE extrator_pedidos SET status = 'na_fila', iniciado_em = NULL
            WHERE status = 'rodando' AND iniciado_em < now() - make_interval(hours => ${EXTRATOR.RODANDO_MAX_HORAS})`;
  const pedidos = await sql`
    UPDATE extrator_pedidos SET status = 'rodando', iniciado_em = now()
    WHERE id IN (SELECT id FROM extrator_pedidos WHERE status = 'na_fila' ORDER BY id LIMIT ${EXTRATOR.POR_EXECUCAO})
    RETURNING id, colecao, urls, limite, agente`;
  const linhas = caixaConfigurada(env) ? await sql`SELECT id, provedor, cifra FROM extrator_chaves WHERE ativa ORDER BY criada_em` : [];
  const chaves = [];
  for (const l of linhas) {
    try { chaves.push({ id: l.id, provedor: l.provedor, chave: await decifrar(env, l.cifra, l.id) }); } catch (e) { /* cifra com outro segredo: fica de fora */ }
  }
  return {
    success: true,
    pedidos: pedidos.sort((a, b) => Number(a.id) - Number(b.id)).map((p) => ({ id: Number(p.id), colecao: p.colecao, urls: p.urls || [], limite: p.limite, agente: p.agente === true })),
    chaves,
  };
}

function resumoSeguro(resultado) {
  const r = resultado && typeof resultado === 'object' && !Array.isArray(resultado) ? resultado : {};
  const n = (v) => Math.max(0, Math.min(1e9, Math.floor(Number(v) || 0)));
  return { ok: n(r.ok), pulados: n(r.pulados), bloqueados: n(r.bloqueados), erros: n(r.erros), mensagem: texto(r.mensagem, 300) };
}

export async function resultado(sql, env, token, input) {
  conferirToken(env, token);
  const id = Math.floor(Number(input && input.id));
  const status = texto(input && input.status, 12);
  if (!(id > 0) || !['concluido', 'falhou'].includes(status)) throw new ValidationError('Resultado inválido.');
  const r = await sql`
    UPDATE extrator_pedidos SET status = ${status}, concluido_em = now(), resultado = ${JSON.stringify(resumoSeguro(input.resultado))}::jsonb
    WHERE id = ${id} AND status = 'rodando' RETURNING id`;
  if (!r.length) throw new NotFoundError('Pedido não está rodando.');
  return { success: true };
}

export async function estado(sql, env, token, input) {
  conferirToken(env, token);
  const modelos = {};
  const bruto = input && input.modelos && typeof input.modelos === 'object' ? input.modelos : {};
  for (const prov of Object.keys(bruto).slice(0, 20)) {
    if (!/^[a-z0-9-]{2,32}$/.test(prov) || !Array.isArray(bruto[prov])) continue;
    modelos[prov] = bruto[prov].filter((m) => typeof m === 'string').map((m) => m.slice(0, 120)).slice(0, 200);
  }
  await sql`
    INSERT INTO extrator_estado (chave, valor) VALUES ('modelos', ${JSON.stringify(modelos)}::jsonb)
    ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, atualizado_em = now()`;
  const uso = Array.isArray(input && input.uso) ? input.uso.slice(0, 200) : [];
  for (const u of uso) {
    const id = texto(u && u.id, 40).toLowerCase();
    if (!UUID_RE.test(id)) continue;
    const n = (v) => Math.max(0, Math.min(1e9, Math.floor(Number(v) || 0)));
    await sql`
      UPDATE extrator_chaves SET chamadas = chamadas + ${n(u.chamadas)}, tokens = tokens + ${n(u.tokens)}, erros = erros + ${n(u.erros)},
        ultimo_uso = CASE WHEN ${n(u.chamadas)} > 0 THEN now() ELSE ultimo_uso END
      WHERE id = ${id}`;
  }
  return { success: true };
}

/**
 * X4: um pacote de coleta (coleção + fonte) vira trechos da base da Guia, marcados com os módulos em que valem e o
 * endereço de origem. O extrator só manda o que tem licença aberta (e texto da IA só aprovado); aqui o formato é
 * conferido e o pacote substitui o anterior inteiro (trecho que saiu do pacote sai da base).
 */
export async function indexar(sql, env, token, input) {
  conferirToken(env, token);
  const pacote = texto(input && input.pacote, 80).toLowerCase();
  // Balde = 2 hex do id do item: cada chamada substitui um balde inteiro, pequeno o bastante para o Worker.
  if (!/^[a-z0-9_-]{2,40}\/[a-z0-9_-]{2,30}\/[0-9a-f]{2}$/.test(pacote)) throw new ValidationError('Pacote inválido (coleção/fonte/balde).');
  const bruto = Array.isArray(input && input.trechos) ? input.trechos : null;
  if (!bruto || bruto.length > EXTRATOR.TRECHOS_POR_PACOTE) throw new ValidationError('Trechos inválidos.');
  const prefixo = Rag.PREFIXO_COLETA + pacote + '/';
  const vistos = new Set();
  const docs = [];
  for (const t of bruto) {
    const secao = texto(t && t.secao, EXTRATOR.SECAO_MAX);
    const conteudo = texto(t && t.conteudo, EXTRATOR.TRECHO_MAX);
    const id = texto(t && t.id, 40).toLowerCase();
    const modulos = (Array.isArray(t && t.modulos) ? t.modulos : []).map((m) => String(m).toLowerCase()).filter((m) => EXTRATOR.MODULOS.includes(m));
    let url = null;
    try { url = t && t.url ? new URL(String(t.url)).href : null; } catch (e) { url = null; }
    if (!secao || conteudo.length < 40 || !/^[a-z0-9]{6,40}$/.test(id) || !modulos.length) continue;
    if (url && (!url.startsWith('https://') || url.length > 500)) url = null;
    if (vistos.has(id)) continue;
    vistos.add(id);
    docs.push({ source: (prefixo + id).slice(0, 100), section: secao, content: conteudo, modulos: Array.from(new Set(modulos)), url });
  }
  const report = await Rag.reindex(sql, env, docs, { prefixo });
  return { success: true, pacote, recebidos: bruto.length, aceitos: docs.length, report };
}

// ---------------------------------------------------------------------------------------------------------------------
// n8n (X5): token próprio EXTRATOR_N8N_TOKEN, mais restrito que o do Actions — só pede coleta e consulta o status; nunca
// vê chave de IA nem a fila inteira.

export async function n8nPedir(sql, env, token, input) {
  conferirToken(env, token, 'EXTRATOR_N8N_TOKEN');
  await S.enforceRateLimit(sql, 'EXTRATOR_N8N', 'n8n', EXTRATOR.RATE_LIMIT.MAX_ATTEMPTS, EXTRATOR.RATE_LIMIT.WINDOW_SECONDS);
  const { colecao, urls, limite, agente } = validarPedido(input);
  const naFila = await sql`SELECT count(*)::int AS n FROM extrator_pedidos WHERE status = 'na_fila'`;
  if (naFila[0].n >= EXTRATOR.FILA_MAX) throw new ValidationError('A fila está cheia; espere a próxima execução.');
  const r = await sql`
    INSERT INTO extrator_pedidos (colecao, urls, limite, agente) VALUES (${colecao}, ${JSON.stringify(urls)}::jsonb, ${limite}, ${agente}) RETURNING id`;
  return { success: true, id: Number(r[0].id), status: 'na_fila' };
}

export async function n8nStatus(sql, env, token, input) {
  conferirToken(env, token, 'EXTRATOR_N8N_TOKEN');
  const id = Math.floor(Number(input && input.id));
  if (!(id > 0)) throw new ValidationError('Pedido inválido.');
  const r = await sql`SELECT id, colecao, status, criado_em, iniciado_em, concluido_em, resultado FROM extrator_pedidos WHERE id = ${id}`;
  if (!r.length) throw new NotFoundError('Pedido não encontrado.');
  const p = r[0];
  return {
    success: true, id: Number(p.id), colecao: p.colecao, status: p.status, criadoEm: p.criado_em, iniciadoEm: p.iniciado_em,
    concluidoEm: p.concluido_em, resultado: p.resultado || null, terminou: ['concluido', 'falhou', 'cancelado'].includes(p.status),
  };
}
