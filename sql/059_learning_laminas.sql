-- Plataforma de Membros LAIFT
-- © 2026 Daniel Pires Francisco. Todos os direitos reservados.
-- Licença proprietária: ver LICENSE na raiz do repositório.
-- 059_learning_laminas.sql — o quiz de identificação do módulo nativo "Lâminas e célula" passa a contar no desempenho
-- da conta (pendência de 29/11). Só amplia o domínio de learning_attempts.module com 'laminas'; as atividades continuam
-- quiz_estudo/quiz_prova e as regras de nota não mudam. Bulário, Saúde e Mapa são de consulta, sem nota: não entram.
--
-- Aditiva e idempotente. APLICAR ANTES de publicar o Worker que aceita 'laminas' (sem ela, o envio do Lâminas é
-- recusado pelo CHECK e a rodada fica só na tela; nada mais muda). Reversão: sql/down/059_learning_laminas.sql.

SET lock_timeout = '5s';

ALTER TABLE learning_attempts DROP CONSTRAINT IF EXISTS learning_attempts_module_domain;
ALTER TABLE learning_attempts ADD CONSTRAINT learning_attempts_module_domain CHECK (
  module IN ('farmacologia', 'toxicologia', 'clinica', 'laboratorio', 'anatomia', 'laminas')
);
