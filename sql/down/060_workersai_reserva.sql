-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- Reversão da 060_workersai_reserva.sql. Só à mão; verificada por `npm run validate:sql`. Remove a flag da reserva.

DELETE FROM feature_flags WHERE key = 'workersai_fallback';

DO $$
BEGIN
  IF to_regclass('public.schema_migrations') IS NOT NULL THEN
    DELETE FROM schema_migrations WHERE name = '060_workersai_reserva.sql';
  END IF;
END $$;
