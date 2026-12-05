/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * securityAttackData.test.js — ataques a dados privados e injeção contra o Worker real (PGlite):
 *  - IDOR de mensageria: injetar/ler mensagem de conversa alheia, ler chaves de quem não é conexão;
 *  - injeção de SQL por campos de texto livre (username, busca) — confirma que o template parametrizado segura;
 *  - força-bruta de login: o limitador por e-mail/IP corta antes de tentativas ilimitadas;
 *  - conta banida não age.
 */
import { jest } from '@jest/globals';
import { bootAttackTarget, seedUser, callAction } from './helpers/attackHarness.js';

let T;
let alice;
let bob;
let mallory;
let conversationId;

beforeAll(async () => {
  T = await bootAttackTarget();
  alice = await seedUser(T.sql, { email: 'alice@example.com', role: 'member', username: 'alice' });
  bob = await seedUser(T.sql, { email: 'bob@example.com', role: 'member', username: 'bob' });
  mallory = await seedUser(T.sql, { email: 'mallory@example.com', role: 'member', username: 'mallory' });
  // Alice e Bob são conexões aceitas e têm uma conversa; Mallory fica de fora.
  await T.sql`
    INSERT INTO connections (requester_id, addressee_id, status, requested_via, responded_at)
    VALUES (${alice.profileId}::uuid, ${bob.profileId}::uuid, 'accepted'::connection_status, 'username', now())
  `;
  const [lo, hi] = [alice.profileId, bob.profileId].sort();
  const conv = await T.sql`
    INSERT INTO conversations (participant_low, participant_high)
    VALUES (${lo}::uuid, ${hi}::uuid) RETURNING id
  `;
  conversationId = conv[0].id;
}, 60000);

afterAll(() => { jest.resetModules(); });

describe('IDOR de mensageria', () => {
  test('não-participante não consegue injetar mensagem na conversa alheia', async () => {
    const r = await callAction(T, 'apiSendMessage', [mallory.token, conversationId, {
      clientMessageId: '11111111-1111-1111-1111-111111111111',
      senderKeyVersion: 1, recipientKeyVersion: 1, iv: 'AAAAAAAAAAAAAAAA', ciphertext: 'ZXZpbA==',
    }]);
    expect(r.body && r.body.success).not.toBe(true);
    const rows = await T.sql`SELECT count(*)::int AS n FROM messages WHERE conversation_id = ${conversationId}::uuid`;
    expect(rows[0].n).toBe(0);
  });

  test('não-participante não consegue ler mensagens da conversa alheia', async () => {
    const r = await callAction(T, 'apiListMessages', [mallory.token, conversationId, {}]);
    expect(r.body && r.body.success).not.toBe(true);
    expect(r.status).toBe(403);
  });

  test('não-conexão não lê as chaves de mensageria de outra pessoa', async () => {
    const r = await callAction(T, 'apiGetPeerMessagingKeys', [mallory.token, alice.profileId]);
    expect(r.body && r.body.success).not.toBe(true);
    expect(r.status).toBe(403);
  });
});

describe('injeção de SQL por campo de texto', () => {
  const PAYLOADS = [
    "' OR '1'='1",
    "'; DROP TABLE profiles; --",
    "admin'--",
    "' UNION SELECT email, password_hash, 1,1,1,1,1,1,1,1,1,1 FROM profiles --",
    "\\'; SELECT pg_sleep(5); --",
  ];
  test.each(PAYLOADS)('apiGetMemberProfile(%s) não injeta nem vaza', async (payload) => {
    const r = await callAction(T, 'apiGetMemberProfile', [alice.token, payload]);
    // Não derruba o servidor (500) e não devolve perfil de ninguém.
    expect(r.status).not.toBe(500);
    expect(r.body && r.body.profile).toBeFalsy();
    // A tabela continua lá.
    const rows = await T.sql`SELECT count(*)::int AS n FROM profiles`;
    expect(rows[0].n).toBeGreaterThanOrEqual(3);
  });
  test('busca de biblioteca com payload de injeção não quebra', async () => {
    const r = await callAction(T, 'apiLearnLibrarySearch', [alice.token, { query: "'; DROP TABLE messages; --", page: 1 }]);
    expect(r.status).not.toBe(500);
    const rows = await T.sql`SELECT to_regclass('public.messages') AS t`;
    expect(rows[0].t).toBe('messages');
  });
});

describe('força-bruta de login', () => {
  test('o limitador corta antes de tentativas ilimitadas na mesma conta', async () => {
    let blockedAt = 0;
    for (let i = 1; i <= 20; i++) {
      const r = await callAction(T, 'apiLogin', ['alice@example.com', 'senha-errada-' + i]);
      const msg = (r.body && r.body.message) || '';
      if (/muitas tentativas/i.test(msg) || r.status === 429) { blockedAt = i; break; }
    }
    expect(blockedAt).toBeGreaterThan(0);
    expect(blockedAt).toBeLessThanOrEqual(16);
  });
});

describe('conta banida', () => {
  test('sessão de conta banida não acessa recurso que exige sessão', async () => {
    const banned = await seedUser(T.sql, { email: 'banido@example.com', role: 'member', username: 'banido' });
    await T.sql`UPDATE profiles SET status = 'banned'::account_status WHERE id = ${banned.profileId}::uuid`;
    const r = await callAction(T, 'apiGetMyProfile', [banned.token]);
    expect(r.body && r.body.success).not.toBe(true);
  });
});
