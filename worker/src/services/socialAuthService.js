/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * socialAuthService.js
 * Login rápido com Google e Apple (sql/063; flag social_login_enabled, desligada por padrão).
 *
 * Fluxo por redirecionamento, sem script de terceiros no site e sem segredo guardado:
 *   1) apiSocialStart({provider, browserKey})
 *        o Worker cria nonce e state de uso único (só os hashes ficam no banco, 10 min, junto do hash da chave que
 *        o navegador sorteou e guardou na própria aba) e devolve o endereço de autorização do provedor.
 *   2) O provedor devolve o ID token por form_post a POST /v1/oauth/callback (callback abaixo): o Worker confere o
 *        token (oidc.js: assinatura, emissor, público, validade e o nonce DESTE state), consome o nonce e guarda o
 *        resultado num ticket de uso único (2 min). A pessoa volta ao site com o ticket no fragmento (#login-rapido=…).
 *   3) apiSocialRedeem({ticket, browserKey})  só o navegador que começou (mesma chave) troca o ticket:
 *        - conta já ligada (provedor + sub) → mesma saída do login por senha (MFA, banida, sessão);
 *        - sem ligação, e-mail confirmado pelo provedor e perfil com esse e-mail já confirmado → liga e entra;
 *        - perfil com esse e-mail ainda não confirmado → recusa com orientação (nunca toma a conta de ninguém);
 *        - sem perfil → devolve signupRequired + um token de cadastro (só o hash fica no banco, 30 min).
 *   4) apiSocialSignup({signupToken, fullName, username, phone, termsAccepted, privacyAccepted})
 *        cria o perfil como VISITANTE (igual ao cadastro por e-mail: virar membro continua sendo decisão do
 *        admin), com o e-mail já confirmado pelo provedor, os aceites registrados e a conta ligada.
 * A conta criada assim não tem senha utilizável (hash de um valor aleatório descartado); quem quiser senha usa
 * "Esqueci minha senha". O client ID é público; nenhum segredo do provedor é usado ou guardado.
 */
import * as C from '../constants.js';
import * as S from '../security.js';
import * as E from '../errors.js';
import * as Logging from '../logging.js';
import { bump, METRICS } from '../analytics/usage.js';
import * as MfaService from './mfaService.js';
import { isEnabled } from './featureFlagService.js';
import { PROVIDERS, audiencesFor, verifyIdToken } from '../auth/oidc.js';

export const SOCIAL_FLAG = 'social_login_enabled';
const BCRYPT_COST = 10;
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;
const NONCE_RE = /^[A-Za-z0-9_-]{16,200}$/;

const MSG_OFF = 'O login com Google e Apple ainda não está disponível.';
const MSG_FAILED = 'Não foi possível confirmar a sua conta. Tente de novo.';
const MSG_NO_EMAIL = 'A conta escolhida não informou um e-mail confirmado. Use outra conta ou crie o cadastro com e-mail.';
const MSG_PENDING_EMAIL = 'Já existe um cadastro com este e-mail aguardando confirmação. Confirme pelo link enviado ou use "Esqueci minha senha"; depois disso, o login rápido funciona.';
const MSG_SIGNUP_EXPIRED = 'Este passo expirou. Entre de novo com Google ou Apple.';
const MSG_TICKET = 'Este acesso expirou ou não começou neste navegador. Toque de novo em Google ou Apple.';
const MSG_BANNED = 'Sua conta foi banida. Se você acredita que isso é um engano, entre em contato com a administração.';

const AUTHORIZE = {
  google: { url: 'https://accounts.google.com/o/oauth2/v2/auth', responseType: 'id_token', scope: 'openid email profile', extra: { prompt: 'select_account' } },
  apple: { url: 'https://appleid.apple.com/auth/authorize', responseType: 'code id_token', scope: 'name email', extra: {} },
};
const ERROR_CODES = Object.freeze(['cancelado', 'expirado', 'conta', 'indisponivel', 'limite']);

function httpsUrl(value) {
  try {
    const u = new URL(String(value || ''));
    return u.protocol === 'https:' ? u : null;
  } catch (err) {
    return null;
  }
}

// A Apple exige o programa pago de desenvolvedor: por decisão do Daniel (26/12), fica DESLIGADA até ele ligar de
// propósito (APPLE_LOGIN_ENABLED = "true"), mesmo que alguém configure o APPLE_SERVICE_ID. O código fica pronto.
function providerSwitchedOn(env, p) {
  return p !== 'apple' || String((env && env.APPLE_LOGIN_ENABLED) || '').trim().toLowerCase() === 'true';
}

function configuredProviders(env) {
  if (!httpsUrl(env && env.OAUTH_CALLBACK_URL) || !httpsUrl(env && env.APP_BASE_URL)) return [];
  return Object.keys(PROVIDERS).filter((p) => providerSwitchedOn(env, p) && audiencesFor(env, p).length > 0);
}

async function assertEnabled(sql) {
  if (!(await isEnabled(sql, SOCIAL_FLAG, null))) throw E.ForbiddenError(MSG_OFF);
}

function assertProvider(env, provider) {
  const p = S.normalizeText(provider).toLowerCase();
  if (!PROVIDERS[p] || !configuredProviders(env).includes(p)) throw E.ValidationError('Forma de login indisponível.');
  return p;
}

/** O que a tela de entrada precisa saber: quais botões mostrar. Nada de client ID, endereço ou segredo. */
export async function config(sql, env) {
  if (!(await isEnabled(sql, SOCIAL_FLAG, null))) return { success: true, enabled: false, providers: [] };
  const providers = configuredProviders(env).map((p) => ({ provider: p, label: PROVIDERS[p].label }));
  return { success: true, enabled: providers.length > 0, providers };
}

/** Passo 1: nonce e state de uso único, presos à chave deste navegador; devolve o endereço do provedor. */
export async function start(sql, env, input) {
  await assertEnabled(sql);
  const data = input && typeof input === 'object' ? input : {};
  const p = assertProvider(env, data.provider);
  const browserKey = S.normalizeText(data.browserKey);
  if (!NONCE_RE.test(browserKey) || browserKey.length < 32) throw E.ValidationError('Não foi possível começar. Recarregue a página.');
  const L = C.RATE_LIMITS.SOCIAL_START_IP;
  await S.enforceRateLimit(sql, 'SOCIAL_START_IP', env.clientIp || 'unknown', L.MAX_ATTEMPTS, L.WINDOW_SECONDS);

  const nonce = S.generateRawToken();
  const state = S.generateRawToken();
  const pepper = env.SESSION_TOKEN_PEPPER;
  const [nonceHash, stateHash, keyHash] = await Promise.all([S.hashToken(nonce, pepper), S.hashToken(state, pepper), S.hashToken(browserKey, pepper)]);
  await sql`
    INSERT INTO oauth_nonces (nonce_hash, state_hash, browser_key_hash, provider, expires_at)
    VALUES (${nonceHash}, ${stateHash}, ${keyHash}, ${p}, now() + (${C.LIMITS.OAUTH_NONCE_TTL_MINUTES} || ' minutes')::interval)
  `;

  const cfg = AUTHORIZE[p];
  const url = new URL(cfg.url);
  const params = {
    client_id: audiencesFor(env, p)[0],
    redirect_uri: httpsUrl(env.OAUTH_CALLBACK_URL).toString(),
    response_type: cfg.responseType,
    response_mode: 'form_post',
    scope: cfg.scope,
    state,
    nonce,
    ...cfg.extra,
  };
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return { success: true, provider: p, authorizeUrl: url.toString() };
}

/** Para onde a pessoa volta: sempre o endereço fixo do site (nunca um endereço vindo da requisição). */
function backTo(env, fragment) {
  const base = httpsUrl(env.APP_BASE_URL);
  if (!base) return null;
  base.hash = fragment;
  return base.toString();
}

function nameFromAppleUser(raw) {
  try {
    const u = typeof raw === 'string' && raw.length <= 2000 ? JSON.parse(raw) : null;
    const n = u && u.name;
    if (!n) return '';
    return [n.firstName, n.lastName].filter((x) => typeof x === 'string' && x.trim()).join(' ').trim().slice(0, 150);
  } catch (err) {
    return '';
  }
}

/**
 * Passo 2: o provedor devolve aqui (form_post). Sempre responde com um endereço de volta ao site: o ticket quando
 * deu certo, um código curto de erro quando não (sem detalhe técnico na URL).
 */
export async function callback(sql, env, form, correlationId) {
  const fail = (code) => ({ location: backTo(env, 'login-rapido-erro=' + (ERROR_CODES.includes(code) ? code : 'conta')) });
  const f = form && typeof form === 'object' ? form : {};
  try {
    if (!(await isEnabled(sql, SOCIAL_FLAG, null))) return fail('indisponivel');
    const state = S.normalizeText(f.state);
    if (!NONCE_RE.test(state)) return fail('expirado');
    const L = C.RATE_LIMITS.SOCIAL_LOGIN_IP;
    await S.enforceRateLimit(sql, 'SOCIAL_LOGIN_IP', env.clientIp || 'unknown', L.MAX_ATTEMPTS, L.WINDOW_SECONDS);

    const pepper = env.SESSION_TOKEN_PEPPER;
    const stateHash = await S.hashToken(state, pepper);
    const rows = await sql`
      SELECT nonce_hash, browser_key_hash, provider FROM oauth_nonces
      WHERE state_hash = ${stateHash} AND used_at IS NULL AND expires_at > now() LIMIT 1
    `;
    if (!rows.length) return fail('expirado');
    const row = rows[0];
    const consume = () => sql`
      UPDATE oauth_nonces SET used_at = now() WHERE nonce_hash = ${row.nonce_hash} AND used_at IS NULL RETURNING provider
    `;

    if (!configuredProviders(env).includes(row.provider)) {
      await consume(); // provedor desligado depois que a tentativa começou
      return fail('indisponivel');
    }

    if (f.error || !f.id_token) {
      await consume();
      const cancelled = f.error === 'access_denied' || f.error === 'user_cancelled_authorize';
      return fail(cancelled ? 'cancelado' : 'conta');
    }

    let claims;
    try {
      claims = await verifyIdToken(row.provider, String(f.id_token), {
        env,
        fetchImpl: env.fetchImpl || fetch,
        checkNonce: async (n) => (await S.hashToken(n, pepper)) === row.nonce_hash,
      });
    } catch (err) {
      await consume();
      await Logging.logAudit(sql, correlationId, null, 'LOGIN', 'profile', null, 'failure', { method: row.provider, reason: (err && err.reason) || 'verify' });
      return fail('conta');
    }

    if (!(await consume()).length) return fail('expirado'); // corrida: a mesma volta chegou duas vezes

    const ticket = S.generateRawToken();
    const ticketHash = await S.hashToken(ticket, pepper);
    const name = claims.name || (row.provider === 'apple' ? nameFromAppleUser(f.user) : '') || null;
    await sql`
      INSERT INTO oauth_tickets (ticket_hash, browser_key_hash, provider, subject, email, email_verified, suggested_name, expires_at)
      VALUES (${ticketHash}, ${row.browser_key_hash}, ${row.provider}, ${claims.subject}, ${claims.email}, ${claims.emailVerified},
              ${name}, now() + (${C.LIMITS.OAUTH_TICKET_TTL_MINUTES} || ' minutes')::interval)
    `;
    return { location: backTo(env, 'login-rapido=' + ticket) };
  } catch (err) {
    if (err && err.name === 'RateLimitError') return fail('limite');
    await Logging.logError(sql, correlationId, 'SOCIAL_CALLBACK_FAILED', String((err && err.message) || err), null);
    return fail('conta');
  }
}

/** Mesma saída do login por senha: banida, MFA pendente ou sessão. */
async function issueLogin(sql, env, row, provider, userAgent, correlationId) {
  if (row.status === C.ACCOUNT_STATUS.BANNED) {
    await Logging.logAudit(sql, correlationId, row.id, 'LOGIN', 'profile', row.id, 'failure', { reason: 'banned', method: provider });
    throw E.AuthError(MSG_BANNED);
  }
  if (row.status !== C.ACCOUNT_STATUS.ACTIVE || !row.email_confirmed_at) {
    await Logging.logAudit(sql, correlationId, row.id, 'LOGIN', 'profile', row.id, 'failure', { method: provider });
    throw E.AuthError(MSG_FAILED);
  }

  const mfaToken = await MfaService.startLoginChallenge(sql, env, row.id);
  if (mfaToken) {
    await Logging.logAudit(sql, correlationId, row.id, 'LOGIN', 'profile', row.id, 'success', { step: 'social_ok_mfa_pending', method: provider });
    return { success: true, mfaRequired: true, mfaToken, message: 'Informe o código do aplicativo autenticador.' };
  }

  const sessionToken = await S.createSession(sql, env.SESSION_TOKEN_PEPPER, row.id, userAgent || '');
  await Logging.logAudit(sql, correlationId, row.id, 'LOGIN', 'profile', row.id, 'success', { method: provider });
  const result = {
    success: true,
    message: 'Login realizado com sucesso.',
    sessionToken,
    profile: { id: row.id, fullName: row.full_name, role: row.role },
  };
  if (await MfaService.loginNeedsMfaSetup(sql, { profileId: row.id, role: row.role })) result.mfaSetupRequired = true;
  return result;
}

/** Passo 3: o navegador que começou troca o ticket pela entrada, ligação ou cadastro curto. */
export async function redeem(sql, env, input, userAgent, correlationId) {
  await assertEnabled(sql);
  const data = input && typeof input === 'object' ? input : {};
  const ticket = S.normalizeText(data.ticket);
  const browserKey = S.normalizeText(data.browserKey);
  const L = C.RATE_LIMITS.SOCIAL_LOGIN_IP;
  await S.enforceRateLimit(sql, 'SOCIAL_LOGIN_IP', env.clientIp || 'unknown', L.MAX_ATTEMPTS, L.WINDOW_SECONDS);
  if (!NONCE_RE.test(ticket) || !NONCE_RE.test(browserKey)) throw E.AuthError(MSG_TICKET);

  const pepper = env.SESSION_TOKEN_PEPPER;
  const [ticketHash, keyHash] = await Promise.all([S.hashToken(ticket, pepper), S.hashToken(browserKey, pepper)]);
  const rows = await sql`
    UPDATE oauth_tickets SET used_at = now()
    WHERE ticket_hash = ${ticketHash} AND browser_key_hash = ${keyHash} AND used_at IS NULL AND expires_at > now()
    RETURNING provider, subject, email, email_verified, suggested_name
  `;
  if (!rows.length) {
    await Logging.logAudit(sql, correlationId, null, 'LOGIN', 'profile', null, 'failure', { reason: 'ticket' });
    throw E.AuthError(MSG_TICKET);
  }
  const t = rows[0];
  const provider = t.provider;
  if (!configuredProviders(env).includes(provider)) throw E.ForbiddenError('Forma de login indisponível.');
  const claims = { subject: t.subject, email: t.email, emailVerified: t.email_verified === true, name: t.suggested_name };

  const linked = await sql`
    UPDATE auth_identities i SET last_login_at = now()
    FROM profiles p
    WHERE i.provider = ${provider} AND i.subject = ${claims.subject} AND p.id = i.profile_id
    RETURNING p.id, p.role, p.status, p.full_name, p.email_confirmed_at
  `;
  if (linked.length) return issueLogin(sql, env, linked[0], provider, userAgent, correlationId);

  if (!claims.email || !claims.emailVerified || !S.isValidEmail(claims.email)) throw E.AuthError(MSG_NO_EMAIL);

  const existing = await sql`
    SELECT id, role, status, full_name, email_confirmed_at FROM profiles WHERE email = ${claims.email} LIMIT 1
  `;
  if (existing.length) {
    const row = existing[0];
    if (!row.email_confirmed_at) throw E.AuthError(MSG_PENDING_EMAIL);
    // O provedor confirmou o mesmo e-mail de um perfil já confirmado: liga a conta (uma por provedor por perfil).
    const link = await sql`
      INSERT INTO auth_identities (profile_id, provider, subject, email_at_link, last_login_at)
      VALUES (${row.id}::uuid, ${provider}, ${claims.subject}, ${claims.email}, now())
      ON CONFLICT DO NOTHING
      RETURNING id
    `;
    if (!link.length) {
      // O perfil já tem OUTRA conta deste provedor ligada: não troca em silêncio.
      await Logging.logAudit(sql, correlationId, row.id, 'SOCIAL_LINK', 'profile', row.id, 'failure', { method: provider, reason: 'other_account_linked' });
      throw E.ConflictError('Este cadastro já está ligado a outra conta ' + PROVIDERS[provider].label + '. Entre com ela ou com e-mail e senha.');
    }
    await Logging.logAudit(sql, correlationId, row.id, 'SOCIAL_LINK', 'profile', row.id, 'success', { method: provider });
    return issueLogin(sql, env, row, provider, userAgent, correlationId);
  }

  const rawSignup = S.generateRawToken();
  const signupHash = await S.hashToken(rawSignup, env.SESSION_TOKEN_PEPPER);
  await sql`
    INSERT INTO oauth_pending_signups (token_hash, provider, subject, email, expires_at)
    VALUES (${signupHash}, ${provider}, ${claims.subject}, ${claims.email}, now() + (${C.LIMITS.OAUTH_PENDING_SIGNUP_TTL_MINUTES} || ' minutes')::interval)
  `;
  await Logging.logAudit(sql, correlationId, null, 'SOCIAL_SIGNUP_START', 'profile', null, 'success', { method: provider });
  return {
    success: true,
    signupRequired: true,
    signupToken: rawSignup,
    email: claims.email,
    suggestedName: claims.name || '',
    message: 'Falta pouco: escolha um nome de usuário e informe o seu telefone.',
  };
}

function assertValidSignup(input) {
  const fullName = S.normalizeText(input.fullName);
  const username = S.normalizeText(input.username).toLowerCase();
  const phone = S.normalizeText(input.phone);
  if (!S.isLengthValid(fullName, C.LIMITS.NAME_MIN, C.LIMITS.NAME_MAX)) throw E.ValidationError('Informe um nome completo válido.');
  if (!USERNAME_RE.test(username)) throw E.ValidationError('Nome de usuário deve ter de 3 a 30 caracteres (letras, números, "_" ou ".").');
  if (!S.isLengthValid(phone, C.LIMITS.PHONE_MIN, C.LIMITS.PHONE_MAX)) throw E.ValidationError('Informe um telefone válido.');
  if (input.termsAccepted !== true) throw E.ValidationError('É necessário aceitar os Termos de Uso.');
  if (input.privacyAccepted !== true) throw E.ValidationError('É necessário aceitar a Política de Privacidade.');
  return { fullName, username, phone };
}

/** Passo 3: conclui o cadastro de quem entrou pela primeira vez com Google ou Apple. */
export async function signup(sql, env, input, userAgent, correlationId) {
  await assertEnabled(sql);
  const raw = input && typeof input === 'object' ? input : {};
  const data = assertValidSignup(raw);
  const token = S.normalizeText(raw.signupToken);
  if (!token) throw E.ValidationError(MSG_SIGNUP_EXPIRED);
  const L = C.RATE_LIMITS.REGISTER_IP;
  await S.enforceRateLimit(sql, 'REGISTER_IP', env.clientIp || 'unknown', L.MAX_ATTEMPTS, L.WINDOW_SECONDS);

  // Nome de usuário antes de consumir o token: quem escolheu um nome ocupado tenta outro sem perder o passo.
  const taken = await sql`SELECT 1 FROM profiles WHERE username = ${data.username} LIMIT 1`;
  if (taken.length) throw E.ConflictError('Este nome de usuário já está em uso.');

  const tokenHash = await S.hashToken(token, env.SESSION_TOKEN_PEPPER);
  const unusablePassword = S.generateRawToken() + S.generateRawToken();
  const rows = await sql`
    WITH consumed AS (
      UPDATE oauth_pending_signups SET used_at = now()
      WHERE token_hash = ${tokenHash} AND used_at IS NULL AND expires_at > now()
      RETURNING provider, subject, email
    ),
    new_profile AS (
      INSERT INTO profiles (full_name, username, email, password_hash, phone, role, status, email_confirmed_at)
      SELECT ${data.fullName}, ${data.username}, c.email, crypt(${unusablePassword}, gen_salt('bf', ${BCRYPT_COST})), ${data.phone},
             ${C.ROLES.VISITOR}::user_role, ${C.ACCOUNT_STATUS.ACTIVE}::account_status, now()
      FROM consumed c
      WHERE NOT EXISTS (SELECT 1 FROM profiles WHERE email = c.email)
        AND NOT EXISTS (SELECT 1 FROM auth_identities i WHERE i.provider = c.provider AND i.subject = c.subject)
      RETURNING id, full_name, role, status, email_confirmed_at
    ),
    identity AS (
      INSERT INTO auth_identities (profile_id, provider, subject, email_at_link, last_login_at)
      SELECT n.id, c.provider, c.subject, c.email, now() FROM new_profile n, consumed c
    ),
    consent_terms AS (
      INSERT INTO consents (profile_id, document_type, document_version)
      SELECT id, 'terms'::consent_document_type, ${C.LEGAL_VERSIONS.TERMS} FROM new_profile
    ),
    consent_privacy AS (
      INSERT INTO consents (profile_id, document_type, document_version)
      SELECT id, 'privacy'::consent_document_type, ${C.LEGAL_VERSIONS.PRIVACY} FROM new_profile
    ),
    prefs AS (
      INSERT INTO preferences (profile_id) SELECT id FROM new_profile
    )
    SELECT (SELECT provider FROM consumed) AS provider,
           n.id, n.full_name, n.role, n.status, n.email_confirmed_at
    FROM (SELECT 1) one LEFT JOIN new_profile n ON TRUE
  `;
  const row = rows[0] || {};
  if (!row.provider) throw E.ValidationError(MSG_SIGNUP_EXPIRED);
  if (!row.id) {
    // Corrida: o e-mail ganhou um cadastro (ou a conta foi ligada) entre os passos 2 e 3. Entrar de novo resolve.
    throw E.ConflictError('Este e-mail já tem cadastro. Entre de novo com ' + PROVIDERS[row.provider].label + ' para acessar.');
  }

  await Logging.logAudit(sql, correlationId, row.id, 'REGISTER', 'profile', row.id, 'success', { method: row.provider });
  await bump(sql, METRICS.SIGNUP, env);
  const sessionToken = await S.createSession(sql, env.SESSION_TOKEN_PEPPER, row.id, userAgent || '');
  return {
    success: true,
    message: 'Cadastro concluído. Boas-vindas à LAIFT!',
    sessionToken,
    profile: { id: row.id, fullName: row.full_name, role: row.role },
  };
}
