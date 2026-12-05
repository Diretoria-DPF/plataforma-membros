-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- 062_kb_coletas.sql — trechos das coletas do extrator na base da Guia (docs/PLANO_EXTRATOR.md, X4).
--
-- kb_chunks.modulos: módulos da plataforma em que o trecho vale (ex.: {lab,farmaco}). NULL = documentação da
--   plataforma (vale em toda parte). A Guia busca os trechos sem módulo e os do módulo em uso.
-- kb_chunks.url: endereço de origem do trecho (a citação da Guia leva até ele). Só https.
-- Trechos das coletas usam source 'coleta/<coleção>/<fonte>' e só entram com licença aberta (o extrator filtra; o
-- Worker confere o formato). A reindexação da documentação da plataforma não toca nesses trechos.
--
-- Aditiva e idempotente. Reversão: sql/down/062_kb_coletas.sql.

SET lock_timeout = '5s';

ALTER TABLE kb_chunks ADD COLUMN IF NOT EXISTS modulos TEXT[];
ALTER TABLE kb_chunks ADD COLUMN IF NOT EXISTS url TEXT;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kb_chunks_url_chk') THEN
    ALTER TABLE kb_chunks ADD CONSTRAINT kb_chunks_url_chk CHECK (url IS NULL OR (url LIKE 'https://%' AND char_length(url) <= 500));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kb_chunks_modulos_chk') THEN
    ALTER TABLE kb_chunks ADD CONSTRAINT kb_chunks_modulos_chk CHECK (modulos IS NULL OR (cardinality(modulos) BETWEEN 1 AND 12));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_kb_chunks_modulos ON kb_chunks USING gin (modulos);

RESET lock_timeout;
