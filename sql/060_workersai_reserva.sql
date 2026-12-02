-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- 060_workersai_reserva.sql — flag da reserva do Groq no Workers AI (docs/planos/IA-PROPRIA.md, decisão da Diretoria
-- de 02/12/2026: Workers AI como reserva para a Guia, tutor e preceptor, casos clínicos e triagem). Só vale com
-- use_orchestrator ligada (já está em produção). LIGADA ao nascer, por decisão da Diretoria; desligar a flag no
-- painel = rollback imediato, sem deploy. O teto de gasto fica no Worker (WORKERS_AI_FALLBACK, livro-caixa de neurons).
--
-- Aditiva e idempotente. Reversão: sql/down/060_workersai_reserva.sql.

SET lock_timeout = '5s';

INSERT INTO feature_flags (key, enabled, description) VALUES
  ('workersai_fallback', TRUE, 'Usa o Workers AI (Cloudflare) como reserva quando o Groq está fora ou sem orçamento')
ON CONFLICT (key) DO NOTHING;
