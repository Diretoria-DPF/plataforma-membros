-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- Reversão da 062_kb_coletas.sql. Não é aplicada no deploy: só à mão, em caso de rollback,
-- e verificada por `npm run validate:sql`.
-- ATENÇÃO: apaga os trechos das coletas da base da Guia (a documentação da plataforma fica).
-- Tira a migração do ledger (schema_migrations), para o runner poder reaplicá-la.

SET lock_timeout = '5s';
DELETE FROM kb_chunks WHERE source LIKE 'coleta/%';
DROP INDEX IF EXISTS idx_kb_chunks_modulos;
ALTER TABLE kb_chunks DROP CONSTRAINT IF EXISTS kb_chunks_modulos_chk;
ALTER TABLE kb_chunks DROP CONSTRAINT IF EXISTS kb_chunks_url_chk;
ALTER TABLE kb_chunks DROP COLUMN IF EXISTS url;
ALTER TABLE kb_chunks DROP COLUMN IF EXISTS modulos;
RESET lock_timeout;

DO $$
BEGIN
  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    DELETE FROM schema_migrations WHERE name = '062_kb_coletas.sql';
  END IF;
END $$;
