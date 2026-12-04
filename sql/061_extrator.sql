-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- 061_extrator.sql — painel do extrator de dados (docs/PLANO_EXTRATOR.md, X3).
--
-- extrator_chaves: chaves de API dos provedores de IA cadastradas pela Diretoria no painel. A chave fica CIFRADA
--   (AES-256-GCM, Worker secret EXTRATOR_CHAVES_SEGREDO; formato "v1.<iv>.<cifra>", AAD = id da linha); o painel só
--   vê o provedor, os 4 últimos caracteres e o uso. Quem lê a chave em claro é só o Actions do extrator (token próprio).
-- extrator_pedidos: fila de coletas pedidas pelo painel; o Actions pega os da fila e devolve o status e o resumo.
-- extrator_estado: o que o Actions informa a cada execução (modelos gratuitos por provedor), uma linha por chave.
--
-- RLS forçado + laift_worker_all (laift_enable_rls, 031/032). Aditiva e idempotente. Requer 032.
-- Reversão: sql/down/061_extrator.sql.

SET lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS extrator_chaves (
  id            UUID        NOT NULL DEFAULT gen_random_uuid(),
  provedor      TEXT        NOT NULL,
  cifra         TEXT        NOT NULL,
  final         TEXT        NOT NULL,
  ativa         BOOLEAN     NOT NULL DEFAULT TRUE,
  criada_por    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  criada_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  chamadas      BIGINT      NOT NULL DEFAULT 0 CHECK (chamadas >= 0),
  tokens        BIGINT      NOT NULL DEFAULT 0 CHECK (tokens >= 0),
  erros         BIGINT      NOT NULL DEFAULT 0 CHECK (erros >= 0),
  ultimo_uso    TIMESTAMPTZ,
  CONSTRAINT extrator_chaves_pk PRIMARY KEY (id),
  CONSTRAINT extrator_chaves_provedor_chk CHECK (provedor ~ '^[a-z0-9-]{2,32}$'),
  CONSTRAINT extrator_chaves_cifra_chk CHECK (cifra LIKE 'v1.%' AND char_length(cifra) <= 2000),
  CONSTRAINT extrator_chaves_final_chk CHECK (char_length(final) BETWEEN 1 AND 4)
);
CREATE INDEX IF NOT EXISTS idx_extrator_chaves_provedor ON extrator_chaves (provedor) WHERE ativa;

CREATE TABLE IF NOT EXISTS extrator_pedidos (
  id            BIGSERIAL,
  colecao       TEXT        NOT NULL,
  urls          JSONB       NOT NULL DEFAULT '[]'::jsonb,
  limite        INT         NOT NULL DEFAULT 50,
  agente        BOOLEAN     NOT NULL DEFAULT FALSE,
  status        TEXT        NOT NULL DEFAULT 'na_fila',
  pedido_por    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  iniciado_em   TIMESTAMPTZ,
  concluido_em  TIMESTAMPTZ,
  resultado     JSONB,
  CONSTRAINT extrator_pedidos_pk PRIMARY KEY (id),
  CONSTRAINT extrator_pedidos_colecao_chk CHECK (colecao ~ '^[a-z0-9_-]{2,40}$'),
  CONSTRAINT extrator_pedidos_urls_chk CHECK (jsonb_typeof(urls) = 'array' AND jsonb_array_length(urls) <= 50),
  CONSTRAINT extrator_pedidos_limite_chk CHECK (limite BETWEEN 1 AND 500),
  CONSTRAINT extrator_pedidos_status_chk CHECK (status IN ('na_fila', 'rodando', 'concluido', 'falhou', 'cancelado'))
);
CREATE INDEX IF NOT EXISTS idx_extrator_pedidos_status ON extrator_pedidos (status, criado_em);

CREATE TABLE IF NOT EXISTS extrator_estado (
  chave         TEXT        NOT NULL,
  valor         JSONB       NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT extrator_estado_pk PRIMARY KEY (chave),
  CONSTRAINT extrator_estado_chave_chk CHECK (chave ~ '^[a-z0-9_-]{2,40}$'),
  CONSTRAINT extrator_estado_valor_chk CHECK (pg_column_size(valor) <= 65536)
);

SELECT laift_enable_rls('extrator_estado'::regclass);
SELECT laift_enable_rls('extrator_chaves'::regclass);
SELECT laift_enable_rls('extrator_pedidos'::regclass);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'laift_worker') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON extrator_chaves, extrator_pedidos, extrator_estado TO laift_worker;
    GRANT USAGE, SELECT ON SEQUENCE extrator_pedidos_id_seq TO laift_worker;
  END IF;
END
$$;

RESET lock_timeout;
