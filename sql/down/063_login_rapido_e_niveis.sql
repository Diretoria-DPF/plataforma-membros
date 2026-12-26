-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- Reverte 063: apaga as tabelas do login rápido (as contas criadas por ele continuam; quem não tem senha entra
-- por "Esqueci minha senha"), as funções de nível, os cargos professor/supervisor e as duas flags.

SET lock_timeout = '5s';

DROP FUNCTION IF EXISTS laift_can_view_profile(UUID, UUID);
DROP FUNCTION IF EXISTS laift_access_tier(UUID);

DELETE FROM member_roles WHERE role IN ('professor', 'supervisor');
ALTER TABLE member_roles DROP CONSTRAINT IF EXISTS member_roles_role_chk;
ALTER TABLE member_roles ADD CONSTRAINT member_roles_role_chk CHECK (role IN (
  'gestor', 'revisor_conteudo', 'moderador', 'curador', 'mentor',
  'secretaria', 'coordenador_eventos', 'coordenador_tarefas', 'relator_propostas', 'comunicacao'
));

DROP TABLE IF EXISTS auth_identities;
DROP TABLE IF EXISTS oauth_pending_signups;
DROP TABLE IF EXISTS oauth_tickets;
DROP TABLE IF EXISTS oauth_nonces;

DELETE FROM feature_flags WHERE key IN ('social_login_enabled', 'access_tiers_enabled');

RESET lock_timeout;

DO $$
BEGIN
  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    DELETE FROM schema_migrations WHERE name = '063_login_rapido_e_niveis.sql';
  END IF;
END $$;
