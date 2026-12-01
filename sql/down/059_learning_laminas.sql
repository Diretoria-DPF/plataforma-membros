-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- Reversão da 059_learning_laminas.sql. Só à mão. Apaga ANTES as tentativas do Lâminas (senão o CHECK antigo não volta)
-- e a linha do ledger.

SET lock_timeout = '5s';

DELETE FROM learning_attempts WHERE module = 'laminas';
ALTER TABLE learning_attempts DROP CONSTRAINT IF EXISTS learning_attempts_module_domain;
ALTER TABLE learning_attempts ADD CONSTRAINT learning_attempts_module_domain CHECK (
  module IN ('farmacologia', 'toxicologia', 'clinica', 'laboratorio', 'anatomia')
);

DO $$
BEGIN
  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    DELETE FROM schema_migrations WHERE name = '059_learning_laminas.sql';
  END IF;
END
$$;
