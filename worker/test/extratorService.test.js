/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Painel do extrator, X3 (extratorService.js; extrator/caixa.js; sql/061) com handlers reais e PGlite com todas as
 * migrações: só admin, chave cifrada (nunca volta em claro para o painel), fila com teto, token do Actions em tempo
 * constante, pedido preso volta para a fila, resultado e uso por chave somados.
 */
import { API_REGISTRY } from '../src/handlers.js';
import * as S from '../src/security.js';
import { cifrar, decifrar, caixaConfigurada } from '../src/extrator/caixa.js';
import { validarPedido, validarChave } from '../src/services/extratorService.js';
import { createMigratedDb, toSql } from './helpers/pgliteSql.js';
import { makeEnv } from './helpers/mockEnv.js';

const PEOPLE = {
  admin: { id: '11111111-1111-4111-8111-111111111111', role: 'admin' },
  membro: { id: '22222222-2222-4222-8222-222222222222', role: 'member' },
};
const SEGREDO = 'segredo-de-teste-das-chaves-do-extrator-0123456789';
const TOKEN = 'token-do-actions-do-extrator-0123456789-abcdef';
const CHAVE = 'gsk_' + 'a'.repeat(40) + 'WXYZ';

let db;
let sql;
const N8N = 'token-do-n8n-do-extrator-0123456789-abcdefgh';
const env = Object.assign(makeEnv(), { EXTRATOR_CHAVES_SEGREDO: SEGREDO, EXTRATOR_TOKEN: TOKEN, EXTRATOR_N8N_TOKEN: N8N });
const tokens = {};

beforeAll(async () => {
  db = await createMigratedDb();
  sql = toSql(db);
  for (const [name, p] of Object.entries(PEOPLE)) {
    await db.query(
      `INSERT INTO profiles (id, full_name, email, password_hash, phone, role, status, email_confirmed_at, username)
       VALUES ($1, $2, $3, 'x', '11999990000', $4, 'active', now(), $5)`,
      [p.id, 'Pessoa ' + name, name + '@example.com', p.role, name]
    );
    await db.query("INSERT INTO mfa_credentials (profile_id, secret_enc, confirmed_at) VALUES ($1, 'v1.a.b', now())", [p.id]);
    tokens[name] = await S.createSession(sql, env.SESSION_TOKEN_PEPPER, p.id, 'jest');
  }
}, 60000);
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.query('DELETE FROM extrator_chaves');
  await db.query('DELETE FROM extrator_pedidos');
  await db.query('DELETE FROM extrator_estado');
  await db.query('DELETE FROM rate_limit_buckets');
});

const call = (action, who, input, e = env) => API_REGISTRY[action](sql, e, [tokens[who], input]);
const actions = (action, input, token = TOKEN, e = env) => API_REGISTRY[action](sql, e, [token, input]);

describe('caixa (AES-GCM)', () => {
  test('cifra e decifra; outra linha (AAD) ou outro segredo não decifram; sem segredo próprio fica desligada', async () => {
    const c = await cifrar(env, CHAVE, 'linha-1');
    expect(c).toMatch(/^v1\.[\w-]+\.[\w-]+$/);
    expect(c).not.toContain(CHAVE.slice(-8));
    expect(await decifrar(env, c, 'linha-1')).toBe(CHAVE);
    await expect(decifrar(env, c, 'linha-2')).rejects.toThrow();
    await expect(decifrar({ EXTRATOR_CHAVES_SEGREDO: SEGREDO + 'x' }, c, 'linha-1')).rejects.toThrow();
    expect(caixaConfigurada({})).toBe(false);
    expect(caixaConfigurada({ EXTRATOR_CHAVES_SEGREDO: 'curto' })).toBe(false);
    expect(caixaConfigurada({ SESSION_TOKEN_PEPPER: 'x'.repeat(64) })).toBe(false); // sem reserva em outro segredo
  });
});

describe('validação', () => {
  test('chave: provedor conhecido, sem espaço, tamanho; pedido: coleção conhecida, só https, sem credencial na URL', () => {
    expect(validarChave({ provedor: 'GROQ', chave: CHAVE })).toEqual({ provedor: 'groq', chave: CHAVE });
    expect(() => validarChave({ provedor: 'outro', chave: CHAVE })).toThrow('Provedor');
    expect(() => validarChave({ provedor: 'groq', chave: 'curta' })).toThrow('formato');
    expect(() => validarChave({ provedor: 'groq', chave: CHAVE + ' x' })).toThrow('formato');
    expect(validarPedido({ colecao: 'normas', urls: 'https://www.gov.br/a, https://www.gov.br/a https://x.org/b', limite: '10' }))
      .toEqual({ colecao: 'normas', urls: ['https://www.gov.br/a', 'https://x.org/b'], limite: 10, agente: false });
    expect(validarPedido({ colecao: 'normas', agente: true }).agente).toBe(true);
    expect(validarPedido({ colecao: 'normas', agente: 'sim' }).agente).toBe(false);
    expect(() => validarPedido({ colecao: 'x' })).toThrow('Coleção');
    expect(() => validarPedido({ colecao: 'normas', urls: 'http://a.org' })).toThrow('https');
    expect(() => validarPedido({ colecao: 'normas', urls: 'https://u:p@a.org' })).toThrow('https');
    expect(() => validarPedido({ colecao: 'normas', limite: 9999 })).toThrow('Limite');
  });
});

describe('painel (admin)', () => {
  test('só admin; a chave entra cifrada e o painel só vê o final e o uso', async () => {
    expect((await call('apiAdminExtratorPainel', 'membro')).success).toBe(false);
    expect((await call('apiAdminExtratorAdicionarChave', 'membro', { provedor: 'groq', chave: CHAVE })).success).toBe(false);
    const r = await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'groq', chave: CHAVE });
    expect(r).toMatchObject({ success: true, provedor: 'groq', final: 'WXYZ' });
    const linha = (await db.query('SELECT cifra, final FROM extrator_chaves')).rows[0];
    expect(linha.cifra).not.toContain(CHAVE);
    expect(linha.final).toBe('WXYZ');
    const p = await call('apiAdminExtratorPainel', 'admin');
    expect(p).toMatchObject({ success: true, cadastroLigado: true, actionsLigado: true });
    expect(JSON.stringify(p)).not.toContain(CHAVE);
    expect(p.chaves).toEqual([expect.objectContaining({ provedor: 'groq', final: 'WXYZ', ativa: true, chamadas: 0 })]);
  });

  test('sem o segredo no Worker, o cadastro recusa com aviso claro', async () => {
    const semSegredo = Object.assign({}, env, { EXTRATOR_CHAVES_SEGREDO: '' });
    const r = await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'groq', chave: CHAVE }, semSegredo);
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/EXTRATOR_CHAVES_SEGREDO/);
    expect((await call('apiAdminExtratorPainel', 'admin', undefined, semSegredo)).cadastroLigado).toBe(false);
  });

  test('ligar, desligar e remover; id desconhecido recusa', async () => {
    const { id } = await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'gemini', chave: CHAVE });
    expect((await call('apiAdminExtratorAlterarChave', 'admin', { id, acao: 'desligar' })).success).toBe(true);
    expect((await call('apiAdminExtratorPainel', 'admin')).chaves[0].ativa).toBe(false);
    expect((await call('apiAdminExtratorAlterarChave', 'admin', { id, acao: 'remover' })).success).toBe(true);
    expect((await call('apiAdminExtratorAlterarChave', 'admin', { id, acao: 'remover' })).success).toBe(false);
    expect((await call('apiAdminExtratorAlterarChave', 'admin', { id: 'x', acao: 'ligar' })).success).toBe(false);
  });

  test('pedido entra na fila, cancela só o que está na fila e a fila tem teto', async () => {
    const { id } = await call('apiAdminExtratorPedir', 'admin', { colecao: 'literatura', urls: ['https://www.ebi.ac.uk/x'], limite: 5 });
    expect((await call('apiAdminExtratorPainel', 'admin')).pedidos[0]).toMatchObject({ id, colecao: 'literatura', status: 'na_fila', limite: 5 });
    expect((await call('apiAdminExtratorCancelar', 'admin', { id })).success).toBe(true);
    expect((await call('apiAdminExtratorCancelar', 'admin', { id })).success).toBe(false);
    for (let i = 0; i < 20; i++) await db.query("INSERT INTO extrator_pedidos (colecao) VALUES ('normas')");
    const cheio = await call('apiAdminExtratorPedir', 'admin', { colecao: 'normas' });
    expect(cheio.success).toBe(false);
    expect(cheio.message).toMatch(/fila está cheia/);
  });
});

describe('Actions (token próprio)', () => {
  test('token errado, curto ou ausente no Worker: recusa sem revelar nada', async () => {
    await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'groq', chave: CHAVE });
    for (const [tok, e] of [['errado', env], [TOKEN.slice(0, -1) + 'x', env], [TOKEN, Object.assign({}, env, { EXTRATOR_TOKEN: 'curto' })], ['', Object.assign({}, env, { EXTRATOR_TOKEN: '' })]]) {
      const r = await actions('apiExtratorFila', undefined, tok, e);
      expect(r.success).toBe(false);
      expect(JSON.stringify(r)).not.toContain(CHAVE);
    }
  });

  test('fila entrega pedidos (marcando rodando) e só as chaves ativas em claro; resultado e uso voltam ao painel', async () => {
    const a = await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'groq', chave: CHAVE });
    const b = await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'openrouter', chave: 'sk-or-' + 'b'.repeat(30) });
    await call('apiAdminExtratorAlterarChave', 'admin', { id: b.id, acao: 'desligar' });
    expect((await actions('apiExtratorPendentes')).pendentes).toBe(0);
    const { id } = await call('apiAdminExtratorPedir', 'admin', { colecao: 'normas' });
    expect((await actions('apiExtratorPendentes')).pendentes).toBe(1);
    expect((await actions('apiExtratorPendentes', undefined, 'errado')).success).toBe(false);
    const f = await actions('apiExtratorFila');
    expect(f.pedidos).toEqual([{ id, colecao: 'normas', urls: [], limite: 50, agente: false }]);
    expect(f.chaves).toEqual([{ id: a.id, provedor: 'groq', chave: CHAVE }]);
    expect((await actions('apiExtratorFila')).pedidos).toEqual([]); // já está rodando
    expect((await actions('apiExtratorResultado', { id, status: 'concluido', resultado: { ok: 3, erros: 1, mensagem: 'x'.repeat(900), lixo: 'y' } })).success).toBe(true);
    expect((await actions('apiExtratorResultado', { id, status: 'concluido' })).success).toBe(false); // não está mais rodando
    await actions('apiExtratorEstado', { modelos: { groq: ['llama-3.3-70b-versatile'], 'NÃO VALE': ['x'] }, uso: [{ id: a.id, chamadas: 4, tokens: 900, erros: 1 }, { id: 'x', chamadas: 9 }] });
    const p = await call('apiAdminExtratorPainel', 'admin');
    expect(p.pedidos[0]).toMatchObject({ status: 'concluido', resultado: { ok: 3, pulados: 0, bloqueados: 0, erros: 1 } });
    expect(p.pedidos[0].resultado.mensagem.length).toBe(300);
    expect(p.modelos).toEqual({ groq: ['llama-3.3-70b-versatile'] });
    expect(p.chaves.find((c) => c.id === a.id)).toMatchObject({ chamadas: 4, tokens: 900, erros: 1 });
  });

  test('pedido preso em "rodando" (Actions caiu) volta para a fila depois do teto', async () => {
    const { id } = await call('apiAdminExtratorPedir', 'admin', { colecao: 'substancias' });
    await actions('apiExtratorFila');
    await db.query("UPDATE extrator_pedidos SET iniciado_em = now() - interval '7 hours' WHERE id = $1", [id]);
    expect((await actions('apiExtratorFila')).pedidos.map((p) => p.id)).toEqual([id]);
  });
});

describe('X4: trechos das coletas na base da Guia', () => {
  const trecho = (id, extra = {}) => ({ id, secao: 'Paracetamol (ChEBI)', conteudo: 'Paracetamol é um analgésico e antipirético; fonte ChEBI, licença CC BY 4.0. ' + id, modulos: ['farmaco', 'lab'], url: 'https://www.ebi.ac.uk/chebi/CHEBI:46195', ...extra });
  beforeEach(async () => { await db.query("DELETE FROM kb_chunks WHERE source LIKE 'coleta/%'"); });

  test('só com token; pacote no formato coleção/fonte/balde; trecho sem módulo conhecido ou curto fica de fora', async () => {
    expect((await actions('apiExtratorIndexar', { pacote: 'substancias/chebi/0a', trechos: [] }, 'errado')).success).toBe(false);
    expect((await actions('apiExtratorIndexar', { pacote: 'substancias/chebi', trechos: [] })).success).toBe(false);
    const r = await actions('apiExtratorIndexar', { pacote: 'substancias/chebi/0a', trechos: [trecho('0a11aa22bb33cc44'), trecho('0a22', { modulos: ['nada'] }), trecho('0a33cc', { conteudo: 'curto' }), trecho('0a44dd55', { url: 'http://inseguro.org' })] });
    expect(r).toMatchObject({ success: true, recebidos: 4, aceitos: 2 });
    const linhas = (await db.query("SELECT source, modulos, url FROM kb_chunks WHERE source LIKE 'coleta/%' ORDER BY source")).rows;
    expect(linhas).toEqual([
      { source: 'coleta/substancias/chebi/0a/0a11aa22bb33cc44', modulos: ['farmaco', 'lab'], url: 'https://www.ebi.ac.uk/chebi/CHEBI:46195' },
      { source: 'coleta/substancias/chebi/0a/0a44dd55', modulos: ['farmaco', 'lab'], url: null },
    ]);
  });

  test('o balde substitui o anterior; a reindexação da plataforma não apaga trechos das coletas', async () => {
    await actions('apiExtratorIndexar', { pacote: 'substancias/chebi/0a', trechos: [trecho('0a11aa22bb33cc44'), trecho('0a55ee66ff77aa88')] });
    await actions('apiExtratorIndexar', { pacote: 'substancias/chebi/0b', trechos: [trecho('0b11aa22bb33cc44')] });
    const r = await actions('apiExtratorIndexar', { pacote: 'substancias/chebi/0a', trechos: [trecho('0a55ee66ff77aa88')] });
    expect(r.report.removed).toBe(1);
    const Rag = await import('../src/services/ragService.js');
    await Rag.reindex(sql, env, [{ source: 'faq', section: 'Teste', content: 'Documento de teste da plataforma.' }]);
    const fontes = (await db.query("SELECT source FROM kb_chunks WHERE source LIKE 'coleta/%' ORDER BY source")).rows.map((x) => x.source);
    expect(fontes).toEqual(['coleta/substancias/chebi/0a/0a55ee66ff77aa88', 'coleta/substancias/chebi/0b/0b11aa22bb33cc44']);
    await expect(Rag.reindex(sql, env, [{ source: 'coleta/x/y/00/1', section: 's', content: 'c' }])).rejects.toThrow();
  });

  test('a busca só vê o trecho da coleta no módulo dele e a citação leva ao endereço de origem', async () => {
    await actions('apiExtratorIndexar', { pacote: 'substancias/chebi/0a', trechos: [trecho('0a11aa22bb33cc44')] });
    const Rag = await import('../src/services/ragService.js');
    const semAi = Object.assign({}, env, { AI: undefined });
    const pergunta = 'paracetamol analgésico antipirético';
    const noModulo = await Rag.retrieve(sql, semAi, pergunta, { modulo: 'farmaco' });
    expect(noModulo.chunks.map((c) => c.source)).toContain('coleta/substancias/chebi/0a/0a11aa22bb33cc44');
    expect(noModulo.chunks.find((c) => c.source.startsWith('coleta/')).url).toBe('https://www.ebi.ac.uk/chebi/CHEBI:46195');
    for (const fora of [undefined, 'toxico', "x' OR 1=1 --"]) {
      const r = await Rag.retrieve(sql, semAi, pergunta, { modulo: fora });
      expect(r.chunks.some((c) => c.source.startsWith('coleta/'))).toBe(false);
    }
    const { withCitations } = await import('../src/assistant/citations.js');
    const out = withCitations({ reply: 'É um analgésico [1].', source: 'ai' }, noModulo.chunks.filter((c) => c.source.startsWith('coleta/')));
    expect(out.sources).toEqual([{ source: 'coleta/substancias/chebi/0a/0a11aa22bb33cc44', section: 'Paracetamol (ChEBI)', url: 'https://www.ebi.ac.uk/chebi/CHEBI:46195' }]);
  });
});

describe('X5: n8n (token próprio, só pedir e consultar)', () => {
  test('o token do n8n pede e consulta; não abre a fila nem as chaves; o do Actions não serve no n8n', async () => {
    await call('apiAdminExtratorAdicionarChave', 'admin', { provedor: 'groq', chave: CHAVE });
    const p = await actions('apiExtratorN8nPedir', { colecao: 'normas', urls: ['https://www.gov.br/saude/x'], limite: 3 }, N8N);
    expect(p).toMatchObject({ success: true, status: 'na_fila' });
    expect((await actions('apiExtratorN8nPedir', { colecao: 'normas' }, TOKEN)).success).toBe(false);
    expect((await actions('apiExtratorFila', undefined, N8N)).success).toBe(false);
    const s1 = await actions('apiExtratorN8nStatus', { id: p.id }, N8N);
    expect(s1).toMatchObject({ success: true, id: p.id, status: 'na_fila', terminou: false });
    expect(JSON.stringify(s1)).not.toContain(CHAVE);
    await actions('apiExtratorFila');
    await actions('apiExtratorResultado', { id: p.id, status: 'concluido', resultado: { ok: 2 } });
    expect(await actions('apiExtratorN8nStatus', { id: p.id }, N8N)).toMatchObject({ status: 'concluido', terminou: true, resultado: { ok: 2 } });
    expect((await actions('apiExtratorN8nStatus', { id: 999999 }, N8N)).success).toBe(false);
    const semN8n = Object.assign({}, env, { EXTRATOR_N8N_TOKEN: '' });
    expect((await actions('apiExtratorN8nPedir', { colecao: 'normas' }, '', semN8n)).success).toBe(false);
  });
});
