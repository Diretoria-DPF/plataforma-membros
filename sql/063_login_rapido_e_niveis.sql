-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- 063_login_rapido_e_niveis.sql — login rápido (Google e Apple) e níveis de acesso do organograma.
--
-- 1) Login rápido: a pessoa toca em "Continuar com Google/Apple", vai à página do provedor e volta. Sem script de
--    terceiros no site e sem segredo guardado: o provedor devolve o ID token por form_post ao Worker
--    (POST /v1/oauth/callback), que confere assinatura, emissor, público, validade e nonce, e só então gera um
--    ticket de uso único (2 min) que a tela troca pela sessão (apiSocialRedeem).
--      oauth_nonces          uma linha por tentativa: hash do nonce, hash do state e hash da chave do navegador que
--                            começou (barra o "login CSRF": um ticket roubado não serve em outro navegador). 10 min.
--      oauth_tickets         o resultado conferido do provedor, à espera da tela que começou. 2 min, uso único.
--      oauth_pending_signups primeira entrada sem cadastro: um passo curto (nome de usuário, telefone e aceite dos
--                            termos) conclui o cadastro. Guardado só o hash do token; vive 30 minutos.
--      auth_identities       (provedor, sub) → perfil. Um sub do Google/Apple aponta para um único perfil.
--    O cadastro próprio por e-mail e senha (apiRegister) continua igual.
--
-- 2) Níveis de acesso (organograma). O papel base (visitor/member/admin) não muda; o nível é DERIVADO dos cargos
--    funcionais, que só o admin concede (rolesService, com reautenticação e auditoria):
--      0 visitante · 1 membro · 2 diretoria (cargo professor: professores e mentores da diretoria)
--      3 gestão e supervisão (cargos gestor ou supervisor) · 4 administração (papel admin)
--    O cargo da liga (league_position, 008) continua só organizacional: ele NÃO dá nível, para que quem edita o
--    organograma não consiga subir o nível de ninguém. laift_can_view_profile(quem_vê, alvo) é a regra única:
--    cada um vê o próprio perfil; a partir da diretoria, vê quem está ABAIXO do seu nível; nunca o mesmo nível
--    ou acima (o admin vê todos). Conta banida ou inativa vale nível 0 e não vê ninguém além de si.
--
-- 3) Duas flags, DESLIGADAS: social_login_enabled e access_tiers_enabled. Nada muda no site até o admin ligar.
--
-- RLS forçado + laift_app/laift_worker (031/032). Aditiva e idempotente. Requer 008, 016/023, 031, 032, 038, 051.
-- Reversão: sql/down/063_login_rapido_e_niveis.sql.

SET lock_timeout = '5s';

-- ---------------------------------------------------------------------------
-- 1) Login rápido
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS oauth_nonces (
  nonce_hash        TEXT PRIMARY KEY,
  state_hash        TEXT NOT NULL,
  browser_key_hash  TEXT NOT NULL,
  provider          TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL,
  used_at           TIMESTAMPTZ,
  CONSTRAINT oauth_nonces_provider_chk CHECK (provider IN ('google', 'apple')),
  CONSTRAINT oauth_nonces_state_uq UNIQUE (state_hash)
);
CREATE INDEX IF NOT EXISTS idx_oauth_nonces_expires ON oauth_nonces (expires_at);

CREATE TABLE IF NOT EXISTS oauth_tickets (
  ticket_hash       TEXT PRIMARY KEY,
  browser_key_hash  TEXT NOT NULL,
  provider          TEXT NOT NULL,
  subject           TEXT NOT NULL,
  email             VARCHAR(255),
  email_verified    BOOLEAN NOT NULL DEFAULT FALSE,
  suggested_name    VARCHAR(150),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL,
  used_at           TIMESTAMPTZ,
  CONSTRAINT oauth_tickets_provider_chk CHECK (provider IN ('google', 'apple')),
  CONSTRAINT oauth_tickets_subject_len CHECK (char_length(subject) BETWEEN 1 AND 255)
);
CREATE INDEX IF NOT EXISTS idx_oauth_tickets_expires ON oauth_tickets (expires_at);

CREATE TABLE IF NOT EXISTS oauth_pending_signups (
  token_hash      TEXT PRIMARY KEY,
  provider        TEXT NOT NULL,
  subject         TEXT NOT NULL,
  email           VARCHAR(255) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ NOT NULL,
  used_at         TIMESTAMPTZ,
  CONSTRAINT oauth_pending_provider_chk CHECK (provider IN ('google', 'apple')),
  CONSTRAINT oauth_pending_subject_len CHECK (char_length(subject) BETWEEN 1 AND 255),
  CONSTRAINT oauth_pending_email_lower CHECK (email = lower(email))
);
CREATE INDEX IF NOT EXISTS idx_oauth_pending_expires ON oauth_pending_signups (expires_at);

CREATE TABLE IF NOT EXISTS auth_identities (
  id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider       TEXT NOT NULL,
  subject        TEXT NOT NULL,
  email_at_link  VARCHAR(255),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at  TIMESTAMPTZ,
  CONSTRAINT auth_identities_provider_chk CHECK (provider IN ('google', 'apple')),
  CONSTRAINT auth_identities_subject_len CHECK (char_length(subject) BETWEEN 1 AND 255),
  CONSTRAINT auth_identities_provider_subject_uq UNIQUE (provider, subject),
  -- Um perfil tem no máximo uma conta de cada provedor ligada.
  CONSTRAINT auth_identities_profile_provider_uq UNIQUE (profile_id, provider)
);

SELECT laift_enable_rls('oauth_nonces'::regclass);
SELECT laift_enable_rls('oauth_tickets'::regclass);
SELECT laift_enable_rls('oauth_pending_signups'::regclass);
SELECT laift_enable_rls('auth_identities'::regclass);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'laift_worker') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON oauth_nonces, oauth_tickets, oauth_pending_signups, auth_identities TO laift_worker;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 2) Níveis de acesso: cargos novos (professor, supervisor) e a regra de visibilidade
-- ---------------------------------------------------------------------------
ALTER TABLE member_roles DROP CONSTRAINT IF EXISTS member_roles_role_chk;
ALTER TABLE member_roles ADD CONSTRAINT member_roles_role_chk CHECK (role IN (
  'gestor', 'revisor_conteudo', 'moderador', 'curador', 'mentor',
  'secretaria', 'coordenador_eventos', 'coordenador_tarefas', 'relator_propostas', 'comunicacao',
  'professor', 'supervisor'
));

-- Nível de acesso de um perfil (0..4). Mesma regra de worker/src/roles/accessTiers.js (o teste compara os dois).
CREATE OR REPLACE FUNCTION laift_access_tier(target UUID) RETURNS SMALLINT
LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN p.status <> 'active'::account_status THEN 0
      WHEN p.role = 'admin'::user_role THEN 4
      WHEN p.role <> 'member'::user_role THEN 0
      WHEN EXISTS (SELECT 1 FROM member_roles mr WHERE mr.profile_id = p.id AND mr.role IN ('gestor', 'supervisor')) THEN 3
      WHEN EXISTS (SELECT 1 FROM member_roles mr WHERE mr.profile_id = p.id AND mr.role = 'professor') THEN 2
      ELSE 1
    END
    FROM profiles p WHERE p.id = target
  ), 0)::smallint
$$;
REVOKE ALL ON FUNCTION laift_access_tier(UUID) FROM PUBLIC;

-- Quem vê o perfil de quem. Sempre o próprio; admin vê todos; da diretoria (2) para cima, só quem está abaixo.
CREATE OR REPLACE FUNCTION laift_can_view_profile(viewer UUID, target UUID) RETURNS BOOLEAN
LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN viewer IS NULL OR target IS NULL THEN FALSE
    WHEN viewer = target THEN TRUE
    ELSE (
      SELECT v.tier = 4 OR (v.tier >= 2 AND laift_access_tier(target) < v.tier)
      FROM (SELECT laift_access_tier(viewer) AS tier) v
    )
  END
$$;
REVOKE ALL ON FUNCTION laift_can_view_profile(UUID, UUID) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'laift_worker') THEN
    GRANT EXECUTE ON FUNCTION laift_access_tier(UUID), laift_can_view_profile(UUID, UUID) TO laift_worker;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'laift_app') THEN
    GRANT EXECUTE ON FUNCTION laift_access_tier(UUID), laift_can_view_profile(UUID, UUID) TO laift_app;
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- 3) Flags (desligadas; nunca desfaz uma decisão do admin)
-- ---------------------------------------------------------------------------
INSERT INTO feature_flags (key, enabled, description) VALUES
  ('social_login_enabled', FALSE, 'Login rápido com Google e Apple na tela de entrada'),
  ('access_tiers_enabled', FALSE, 'Níveis de acesso do organograma: diretoria e gestão veem só quem está abaixo')
ON CONFLICT (key) DO NOTHING;

RESET lock_timeout;
