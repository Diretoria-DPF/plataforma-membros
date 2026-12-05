# Andamento do Plano v5 — onde paramos

**Atualizado em 2026-10-08.** Para retomar: leia as seções "Atualização de 2026-10-08" e "Atualização de 2026-10-08 (rodada 2)" (logo antes de "Pull requests"), depois `docs/AMBIENTES.md` (runbook de ativação) e `docs/riscos-residuais.md`. O plano completo, com DoD e rollback por fase, está em `C:\Users\Administrador\.claude\plans\c-users-administrador-desktop-an-lise-c-merry-reddy.md`.

## Atualização de 2026-12-01: auditoria do ambiente e compatibilidade com o driver do Neon 1.x
- Estado conferido (testes, banco, flags, CI, PRs e ramos) e pontos de continuidade em `docs/AUDITORIA_2026-12-01.md`.
- **O PR #263 (Neon 1.2.1) quebraria 6 consultas em produção**; corrigido com `worker/src/dbQuery.js` (`queryText`), compatível
  com as duas versões. Depois de mesclar, pedir `@dependabot rebase` no #263.
- No mesmo PR (#265): desempenho do Laboratório na conta (flag `lab_boletim_conta_enabled`), quiz do Lâminas no desempenho
  (migração 059 **já aplicada** em produção em 01/12, com backup `backup-pre-059-2026-12-01`), atalhos do app instalado (MOB-08) e e2e de tema estável.
- Ainda no #265: "Reportar erro" no Bulário e no Lâminas, Bulário sem avisos de rascunho, Atlas em lista sem 3D (MOB-11,
  flag `listaSem3D`) e a minuta jurídica de certificados e desempenho do Laboratório. Detalhes em `docs/AUDITORIA_2026-12-01.md`.

## Atualização de 2026-11-29: módulos nativos e Farmacoterapia (PW) na Clínica
- **O que entrou:**
  - **Clínica Virtual:** aba "Farmacoterapia (PW)" com a tabela PW (Cipolle/Strand/Morley) e o plano de cuidado por caixas de
    seleção, com devolutiva. Arquivos: `modulos/clinica/clinic-farmacoterapia*.js`. O gabarito está no campo
    `farmacoterapia` dos 8 casos de `patients.js`, em **rascunho** (`revisado_por: null`), e a PW não muda a nota do
    preceptor.
  - **Quatro módulos nativos** com pasta própria: `modulos/bulario/`, `saude/`, `laminas/` e `mapa/`, sobre a base comum
    `modulos/shared/laift-modulo.{css,js}`.
  - **Catálogo** com 9 módulos, mais arte e cor em `home-v3.js` e `learn-v2.js`, contexto em `assistant-hints.js` e blocos
    em `_headers`.
  - **Testes:** `scripts/clinic-farmacoterapia.test.mjs`, `scripts/modulos-nativos.test.mjs` e `e2e/modulos-nativos.e2e.js`.
- **Origem:** a lógica foi portada do repositório `dpf-saude-treino` (TypeScript) para JS no padrão da plataforma. Não há
  cópia do app aqui; uma versão anterior com cópia (`modulos/treino/`) foi removida por decisão do dono.
- **Ponto de retorno:** ramo `backup/antes-modulos-29-11`.
- **Pendências:**
  - revisão do farmacêutico (gabarito PW, plano de cuidado, bulário) e docente (lâminas e organelas);
  - desempenho dos módulos novos na conta (`apiLearnGetMyStats`, `learning_attempts`);
  - textos só em PT;
  - teste de tema em `e2e/fase2` instável.
- **Continuidade entre todas as frentes:** `Diretoria-DPF/dpf-labs` → `docs/central/CENTRAL.md` e `COMO-CONTINUAR.md`.

## Em uma frase
A UX v2 (fases A a E), a Guia viva, o RAG, o feedback e a moderação foram **mesclados na `main` pela #38 em 2026-10-08 (10:38 UTC)**, atrás de feature flags, e o Worker e o site foram publicados. **O banco de produção ainda precisa do runbook de `docs/AMBIENTES.md`** (backup Neon, migrações 020–022 e 024, reindexação e, por último, a 023). Até lá os recursos novos ficam inertes: a migração 023 só liga as flags da renovação quando for aplicada, e ela não religa o que um admin já desligou.

**Pós-fusão (2026-10-08):** a #38 foi mesclada com dois checks vermelhos, e a `main` ficou com o workflow "Segurança" falhando. Os dois foram corrigidos na PR `fix/ci-pos-fusao`: cabeçalho de copyright em 3 testes novos (`lia-anim`, `nav-a11y`, `ux-v2`) e `sharp` 0.35.4 → 0.35.5 no lock de `tools/atlas-pipeline` (GHSA-wq5f-xc86-pv6w). **Pendência do dono:** o workflow "Backup do banco" falha todo dia desde 2026-10-05 porque faltam os secrets `BACKUP_DATABASE_URL`, `BACKUP_AGE_PUBLIC_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` e `R2_BACKUP_BUCKET` (`docs/BACKUP_RESTORE.md`).

**Guia híbrida (2026-10-12, branch `feat/lia-hibrida`, tudo desligado):** guarda de intenção, árvore de seções (PageIndex), resposta extrativa e prévia de IA para visitante (Workers AI + Turnstile), atrás de `lia_hibrida_enabled` e `lia_visitor_ai_enabled` (migração 033); ordem de ativação em `docs/lia/PLANO.md` §7.

## Atualização de 2026-10-05 — por que o laift.com.br não refletia a F2/F3
- **A #27 foi mesclada** (02:32 UTC). A **API** de produção foi republicada na hora (`deploy-worker.yml` dispara em push na `main`).
- **O site não subiu**: `deploy-frontend-cloudflare.yml` só rodava à mão. Isto está corrigido na branch `feat/v5-ativacao` (PR para a `main`): o workflow passa a publicar sozinho no push em `main` (produção) e `staging` (homologação), com testes unitários + e2e `csp smoke` antes e `tools/ci/smoke.mjs` depois. `deploy-staging.yml` também publica no push de `staging`. Fluxo completo, rollback e passos únicos: **`docs/AMBIENTES.md`**.
- **Novo:** `tools/db/migrate.mjs` (runner com `schema_migrations`, `--dry-run`, `--baseline-through`) e `tools/ci/smoke.mjs`, ambos com testes (18 + 13).
- **Os bancos ainda não têm as migrações 016–018** (produção `plataforma-membros` e staging `laift-staging` estão na 015). Por isso flags, MFA e orquestrador seguem desligados. Rode o `--baseline-through 015` e depois o runner (`docs/AMBIENTES.md`).
- **Google Ads:** o commit `847ecc2` (script do AdSense no `index.html`) quebrava o e2e `csp` e barraria a publicação do site. Por decisão do usuário (2026-10-06) o script **saiu do `index.html`** por enquanto; para recolocar, o texto está no `847ecc2`, mas antes é preciso liberar `pagead2.googlesyndication.com` (e os demais domínios do AdSense) no CSP da página e ter aviso de consentimento + Privacidade atualizados.
- **Fora deste lote (próximos passos):** chave do OpenRouter (`gh secret set` pelo script), `MFA_ENCRYPTION_KEY`, ligar `use_orchestrator`, guia "Guia", atalho de promoção, RAG híbrido.

## Atualização de 2026-10-07 — Guia, crachá virtual e orquestrador (branch `feat/v5-lia-cracha`)
- **Guia** (guia da plataforma; orienta e leva às telas, **nunca altera dados**): `worker/src/assistant/{targets,kb}.js`, `services/assistantService.js`, action `apiAssistantChat` (sessão opcional), flag `chatbot_enabled`, migração **019**. Intenção por regra primeiro (sem IA); eventos com dado vivo só do que a própria pessoa já vê; IA só para quem está logado, tem cota (`assistant`: membro 25, admin 100, visitante 0; valores atuais em `AI_QUOTAS`) e fez pergunta sem intenção; botões só da lista branca por papel; texto da IA nunca vira botão. Front: `frontend/assistant.js`.
- **Crachá virtual**: `frontend/credential.js` (cartão com papel, "membro desde", QR assinado, ampliar QR, salvar imagem PNG). Abre pelo hub, por qualquer `[data-open-credential]` e pela Guia.
- **Orquestrador**: o código está pronto desde a #27; falta ligar. Ver o passo a passo em `docs/AMBIENTES.md` ("Ligar e desligar recursos") e o script `tools/ci/gerar-segredo-mfa.ps1`.
- **Revisões** (`code-reviewer` + `security-reviewer`) feitas e corrigidas: cache compartilhado só para membro, injeção também no histórico, sessão expirada com a Guia aberta, contraste do cartão no tema escuro, QR ampliado a 375 px, corrida no envio, colisões de palavra-chave. Riscos aceitos: O13–O16 em `docs/riscos-residuais.md`.
- **Números**: Worker 997 testes, 19 migrações válidas, front 115 unitários (+2 falhas só no Windows por fim de linha), e2e `assistant credential csp smoke fase2 mfa home` verdes.
- **Ativação feita em 2026-10-07**:
  - **Staging** (`laift-staging`): migrações 016–019 + ledger `schema_migrations` (19 linhas), `MFA_ENCRYPTION_KEY` própria, flags `use_orchestrator` e `chatbot_enabled` ligadas; API e site publicados a partir da branch `feat/v5-lia-cracha` (deploy manual); Guia respondendo em `staging.laift.com.br`.
  - **Produção** (`plataforma-membro`): branch de backup `backup-pre-016-019-2026-10-07` no Neon, migrações 016–019 + ledger, `MFA_ENCRYPTION_KEY` própria cadastrada e **`use_orchestrator` ligada** (registrada em `audit_logs`). 6 perfis intactos, 0 erros depois. `chatbot_enabled` **segue desligada em produção** até as PRs #35 e #36 serem mescladas e o site/API novos publicados.
  - Cópias das chaves do MFA em `Desktop\segredo-mfa-staging.txt` e `segredo-mfa-producao.txt`: guardar no cofre e apagar.
- **Depois de mesclar #35 e #36** (nessa ordem, a #36 reapontada para a `main`): conferir o site em `laift.com.br` e ligar a Guia com `UPDATE feature_flags SET enabled = TRUE WHERE key = 'chatbot_enabled'` (ver `docs/AMBIENTES.md`).
- **Pendências**: o Environment `staging` do GitHub só aceita as branches `feat/*`, `fix/*` e `main` (a branch `staging` foi recusada: adicionar `staging` à regra para o deploy por push funcionar); o Trivy acusava `sharp` HIGH em `tools/atlas-pipeline` (GHSA-wq5f-xc86-pv6w), corrigido para a 0.35.5 na PR `fix/ci-pos-fusao` (2026-10-08); apagar a branch de backup do Neon depois de alguns dias.

## Atualização de 2026-10-13 — Atlas 3D: cliques, fáscias, Separar peças

PR #68 (`chore/atlas-auditoria`). Causa raiz de "o clique só sinaliza em metade do corpo" corrigida (peças espelhadas em batch próprio), camada Fáscias com clique que prefere a estrutura sob a fáscia, vista Separar peças e relatório de varredura (`docs/atlas-qa/varredura-2026-10-13.md`). **Licenças dos modelos (NC e desconhecidas): só registradas, nada aplicado** — ver [`docs/ATLAS_LICENCAS_PENDENTES.md`](ATLAS_LICENCAS_PENDENTES.md) e o checklist "antes de cobrar". Detalhes no `CHANGELOG.md`.

## Atualização de 2026-10-08 — UX v2, Guia viva, RAG, feedback e moderação (branch `feat/v5-ux-fundacao`)

**Entrega única.** Um PR só, a partir de `feat/v5-ux-fundacao` (100 commits acima da `main`), aberto como **#38** e mesclado na `main` em 2026-10-08. Tudo está atrás de feature flags. A ativação é do dono, pelo runbook de `docs/AMBIENTES.md`, seção "Ativação da UX v2, Guia viva, RAG, feedback e moderação".

### O que entrou
- **Fase A, fundação visual** (`ux_v2_enabled`): tokens de cor, movimento e vidro v5 (`frontend/modulos/shared/laift-tokens.css`, `frontend/ux-glass.css`, com teste de contraste WCAG); visual sem borda de cartão sob `:root[data-flag-ux-v2-enabled]`; hover só com ponteiro fino.
- **Fase B, Início editorial e séries** (`frontend/home-editorial.css`, `frontend/dashboardAdapter.js`): layout sem cards; séries temporais em `worker/src/services/timeseriesService.js`, entregues numa chamada (`apiGetMyDashboardSeries`) e limitadas por perfil. Uma série com falha vem como `null`. Gráficos em SVG, sem biblioteca (`frontend/modulos/shared/charts.js`).
- **Fase C, Guia viva** (`chatbot_enabled`): personagem SVG em `frontend/modulos/shared/lia/` (`lia.svg`; núcleo em `lia.js`; animações WAAPI em `lia-anim.js`; estados em `lia-states.js`; humor e variações de fala em `lia-mood.js`). Micro-card de feedback em `frontend/assistant-feedback.js`. A moderação aparece na conversa como resposta da própria Guia.
- **Fase D, RAG, feedback, moderação e retenção**:
  - RAG híbrido: trigramas e vetor (`@cf/baai/bge-m3` no pgvector), fundidos por RRF com piso por lista, atrás de `rag_enabled` (`worker/src/services/ragService.js`; migração 020). As fontes aparecem como texto, sem link.
  - Feedback por resposta (polegar, categoria e comentário de até 500 caracteres) e painel "Satisfação da Guia" em `frontend/admin-ai.js` (migração 021; `feedback_enabled`).
  - Moderação com 4 níveis (0 a 3); juiz por LLM só quando há termo ofensivo; redenção com reivindicação atômica e intervalo de 1 h; decaimento de 1 nível a cada 30 dias (`worker/src/services/moderationService.js`, `worker/src/assistant/moderationGate.js`; migração 022; `moderation_enabled`).
  - Retenção da Guia (ADR 0005) em tarefas isoladas da faxina diária (`worker/src/maintenance.js`).
- **Fase E, polimento e QA visual**: esqueleto e estado de erro com nova tentativa nas listas; navegação inferior (8 abas em 375 px na época; reduzida a 4 itens na PR #48, ver `docs/CONTINUIDADE.md` §2); `frontend/scripts/e2e/visual-qa.e2e.js` (claro e escuro, 375×812 e 1280×800).
- **Banco**: 020 (RAG, `kb_chunks`), 021 (feedback e mensagens), 022 (moderação), 023 (flags da renovação) e 024 (índices de `rate_limit_buckets`, `event_registrations`, `task_signups` e `learning_attempts`).

### Módulos novos (conferidos com `git diff --diff-filter=A main...HEAD`)
- **Front** (`frontend/`): `assistant-moderation.js`, `assistant-feedback.js` (+ `.css`), `assistant-hints.js` (+ `.css`), `assistant-mood-glue.js`, `dashboardAdapter.js`, `home-editorial.css`, `ux-glass.css`, `ux-v2.js`, `splash.js`, `splash.css`; `modulos/shared/charts.js`, `charts-core.js`, `charts.css`; `modulos/shared/lia/` com `lia.js`, `lia-art.js`, `lia-states.js`, `lia-anim.js`, `lia-mood.js`, `lia.css`, `lia.svg`, e as ferramentas da arte (`lab.html`, `lab.js`, `lab.css`, `preview.html`, `preview.js`, `build-lab.mjs`, `build-lia-art.mjs`, `README.md`). Testes novos em `frontend/scripts/` e o e2e `visual-qa.e2e.js`.
- **Worker** (`worker/src/`): `services/ragService.js`, `services/assistantFeedbackService.js`, `services/timeseriesService.js`, `assistant/moderationGate.js`, `assistant/moderationRules.js`, `assistant/docs.js`. Actions novas no `API_REGISTRY`: `apiGetMyTimeseries`, `apiGetMyDashboardSeries`, `apiAssistantFeedback`, `apiAdminListAssistantFeedback`, `apiAdminUpdateAssistantFeedback`, `apiAdminAssistantStats`, `apiAssistantSources`, `apiAdminReindexKb`, `apiAssistantRedeem`, `apiAssistantModerationState`, `apiAdminAssistantModeration`.
- **Banco:** `sql/020` a `sql/024`, com reversões em `sql/down/`.
- **Decisões:** `docs/adr/0001` a `0005` (o ADR 0003 é a arte da Guia).

### Números
- **Worker:** 48 suítes (48 arquivos `*.test.js` em `worker/test`); 117 actions no `API_REGISTRY` (`worker/src/handlers.js`, linhas 88 a 271); **1424 testes verdes** (execução final de 2026-10-08, `cd worker && npm test`, serial; contagem estática: 827+ blocos `test(`/`it(` e chamadas `.each(`).
- **Migrações:** 001 a 024 (24 arquivos em `sql/`; reversões em `sql/down/` de 015 a 024). `npm run validate:sql` não foi rodado nesta revisão.
- **Front:** **650 testes unitários, 648 verdes** (execução final de 2026-10-08), e2e `csp smoke home assistant credential visual-qa` verdes (visual-qa: 222 verificações). Duas falhas, só no Windows, nos testes de `_headers` em `seo.test.mjs` (15 blocos) e `staging.test.mjs` (6 blocos): o checkout traz `frontend/_headers` com CRLF, e no índice do git o arquivo está com LF (`git ls-files --eol`). Contagem estática: 489 blocos `test()`/`it()` em 22 arquivos `frontend/scripts/*.test.mjs`.
  - Atualização de 13/10/2026 (auditoria do Atlas): essas falhas de CRLF no Windows (`_headers`, `entrada.test.mjs`, `review-status`) são só de ambiente e passam no CI (Linux). O `.gitattributes` com `* text=auto eol=lf` as elimina em checkouts novos. Os e2e do Atlas também passam no CI ([run 38439462457](https://github.com/Diretoria-DPF/plataforma-membros/actions/runs/38439462457)); as falhas locais no Windows são lentidão de WebGL em software.
- **E2E** (número do dono): `csp`, `smoke`, `home`, `assistant`, `credential` e `visual-qa` verdes. Os cenários existem em `frontend/scripts/e2e/`.

### Decisões do dono
- Um PR único.
- As cinco flags da renovação nascem **ligadas**, mas a 023 **nunca religa o que um admin desligou**: `ux_v2_enabled` e `chatbot_enabled` só são ligadas se `updated_by` for NULL e não houver `SET_FEATURE_FLAG` para a chave em `audit_logs`. As outras três só entram se estiverem ausentes. Regra completa em `sql/023_flags_v2.sql`.
- Arte da Guia aprovada em 2026-10-08 (ADR 0003): cabeça:corpo ≈ 1:3,1, mecha lateral no lugar dos óculos, traço único de 2,2, cantos de 8 px, paleta da marca.

### O que você precisa fazer
Runbook completo: `docs/AMBIENTES.md`, seção **"Ativação da UX v2, Guia viva, RAG, feedback e moderação"** (pré-requisitos na seção 1, passos 2.1 a 2.4, validação na seção 4, rollback na seção 5). Checklist curto, na ordem:
1. ~~Mesclar o PR~~ **Feito:** a #38 entrou direto na `main` em 2026-10-08 10:38 UTC (sem passar pela `staging`).
2. ~~Deploy do Worker e do site~~ **Feito:** os workflows de publicação da `main` passaram em 2026-10-08. Conferir `apiGetFeatureFlags` (seção 2.1).
3. Backup no Neon: branch `backup-pre-020-024-AAAA-MM-DD` (seção 1). O runbook o põe entre os pré-requisitos, antes da mescla; aqui ele vem antes da migração, que é o ponto que importa. Não migre sem ele.
4. Migrar 020, 021, 022 e 024, com `--dir` sem a 023 (seção 2.2). Se alguma migração de 016 a 022 foi aplicada à mão, faça antes o baseline (seção 3).
5. Reindexar o acervo: `apiAdminReindexKb`, conferindo `embeddingAvailable: true` (seção 2.3).
6. Aplicar a 023, por último (seção 2.4): snapshot das flags, dry-run e depois a migração.
7. Smoke test: `tools/ci/smoke.mjs` (seção 4).
8. Testar com conta de teste: Guia, feedback, moderação e Início (seção 4).
9. Ligar e conferir as flags (`apiAdminListFeatureFlags`); desligar pela API o que tiver de ficar desligado (`apiAdminSetFeatureFlag`, seções 2.4 e 5.1).
10. Segredos antigos: guardar no cofre e apagar `Desktop\segredo-mfa-staging.txt` e `Desktop\segredo-mfa-producao.txt` (citados em 2026-10-07), e `Desktop\segredos-openrouter.json`, se ainda existir.

### Pendências conhecidas
- **Re-aceite da Política não existe.** `LEGAL_VERSIONS.PRIVACY` (2026-10-08) só é gravado no cadastro (`worker/src/services/authService.js`). Quem já tem conta não tem registro dessa versão.
- **Exclusão de conta é manual.** Não há ação de exclusão no `API_REGISTRY`.
- **Limiar vetorial sem calibração.** `MIN_VECTOR_SCORE` (0,45, em `worker/src/constants.js`) só pode ser calibrado no staging, com o modelo real. O PGlite não executa a busca vetorial (`worker/test/ragEval.test.js`). Ver O36 em `docs/riscos-residuais.md`: a 023 liga `rag_enabled` sem passo de calibração.
- **PGlite não valida pgvector nem HNSW.** A sintaxe do índice `hnsw` de `sql/020_rag.sql` só é conferida no Neon (`worker/scripts/pgvector-shim.mjs`).
- **Reindexação depende dos bindings `[ai]`** (produção) e `[env.staging.ai]` (staging), ambos presentes em `worker/wrangler.toml`. Sem eles, `embeddingAvailable` vem `false` e a busca fica só com trigramas.
- **Folhas decorativas podem cobrir texto.** `frontend/styles.css` (linhas 72 a 104, `.leaf-field` e `.leaf`) ficam atrás do conteúdo e podem cobrir texto em alguns pontos. Conferir no QA visual.
- **Cache semântico não usa os trechos do RAG.** Respostas com fontes não entram no cache (O27, resolvido). O cache guarda só respostas genéricas, sem fontes, com validade de 7 dias.
- **Hash da pergunta é reversível por dicionário** para quem lê o banco: `assistant_messages.question_hash` é o SHA-256 de `profile_id:pergunta normalizada`, e o `profile_id` fica na mesma linha. Nenhuma API devolve esse hash.
- **Política × auditoria.** A Política (seção 7) diz que incidentes saem em 365 dias, mas `assistant_incident` é gravado em `audit_logs` (`worker/src/services/moderationService.js`), que guarda 730 dias.
- **Tela de moderação do admin.** Criada em `frontend/admin-moderation.js` (O28, resolvido): agregados e, por pessoa, nível, suspensão, última detecção e última redenção, sem nome.
- **Chart.js.** Saiu do painel de administração: o gráfico é `LaiftCharts.groupedBars` (`charts.js`), e `index.html` tem `script-src 'self'` (O31, mitigado). Restam as bibliotecas de jsDelivr das páginas de módulo (quiz, laboratório, studio e fiscal), com SRI e versão fixa: exceção registrada como O31b em `docs/TIME_CONTRATO.md`.
- **Blocos locais de movimento reduzido.** Além do bloco único de `frontend/modulos/shared/laift-tokens.css`, outros 15 arquivos CSS ainda têm `prefers-reduced-motion` (por exemplo `frontend/ux.css` e `frontend/modulos/anatomia-3d/css/atlas.css`). Isso fica fora da regra "um único bloco" do ADR 0002.
- **Desligar por SQL não grava auditoria.** Um `UPDATE` de `feature_flags` não grava `updated_by` nem auditoria, mas o gatilho `trg_feature_flags_updated_at` (criado na 023) marca `updated_at`, e a 023 só liga `ux_v2_enabled` e `chatbot_enabled` em linha intocada. Limite (O30): um `UPDATE` feito antes de a 023 existir no banco não deixa marca. Antes da primeira 023 em produção, confira `apiAdminListFeatureFlags` e, para decisões que devem durar, use `apiAdminSetFeatureFlag`.
- **Documentação:** `docs/DEPLOYMENT.md` (seção 1) foi corrigida na passada final de 2026-10-08: migrações 001 a 024, e a 023 não religa o que um admin desligou.
- **Staging aplica tudo antes da API.** Se `STAGING_DATABASE_URL` existir, o push em `staging` roda o runner inteiro, incluindo a 023, antes de publicar a API (`.github/workflows/deploy-staging.yml`).
- **Riscos novos** registrados em `docs/riscos-residuais.md` (O17 a O43; O28 e O31 corrigidos na passada final e na rodada 2). Itens adiados com gatilho, em `docs/backlog-futuro.md`, seção "Guia e RAG".

## Atualização de 2026-10-08 (rodada 2, fechamento da Onda 1)

**O que entrou em `feat/v5-fechamento`.**
- **Moderação da Guia:** a suspensão é relida do banco quando a leitura do estado falha. Sem banco e sem memória, a Guia pausa para todos (falha segura). Detalhes no ADR 0004, seção "Portão do chat" (O17 mitigado).
- **RAG:** reindexação sem embeddings grava `ASSISTANT_RAG_REINDEX_DEGRADED` em `error_logs` (O20 mitigado). Resposta com fontes nunca entra no cache (O27 resolvido).
- **Admin:** seção "Moderação da Guia" com agregados e, por pessoa, nível, suspensão, última detecção e última redenção, sem nome (`frontend/admin-moderation.js`, O28 resolvido).
- **Front:** Chart.js saiu do painel de administração (O31 mitigado). As páginas de módulo ainda usam jsDelivr com SRI (O31b).
- **Acessibilidade:** `.lia-close` com área de toque de 44 px (O35 resolvido). O checkbox do e-mail fica como está (O34 aceito).
- **Guia viva:** ondas 2 a 4 aceitas em 2026-10-08 (ADR 0003). `lia-props.js` carrega `lia-props-art.js` sob demanda (uma vez, com cache; se falhar, a Guia segue na base). Cenas em `frontend/modulos/shared/lia/lia-scenes.js`. O dono aprovou as 7 cenas e escolheu o rosto mais leve, variante A.
- **Hero da Guia:** só aparece com `ux_v2_enabled` e `chatbot_enabled` ligadas (O39).
- **Login:** o hero saiu do fluxo (`frontend/ux.css`, linhas 539 a 540). O CLS ficou em 0 nas medições do QA, exceto um deslocamento inicial de 0,11 marcado `hadRecentInput` em cerca de 2 de 14 cargas frias (O43). O `axe-gate` espera as animações finitas (`frontend/scripts/e2e/axe-gate.js`).
- **Guia (cobertura e voz):** intenções para propostas, equipe, mensagens, feedback, redenção, limite de IA e 10 telas de admin. Intenções de admin só respondem a admin (sem papel, só uso geral). Golden set de RAG: recall@4 de 5 em 14 (0,357) para 13 em 24 (0,542), sem falsos positivos; piso do teste, 0,472 (`worker/test/ragEval.test.js`). A digitação dura até 2,5 s e o leitor de tela recebe o texto completo (`frontend/assistant-typing.js`). Lacunas da cobertura: tutorial (`onboarding.js`), atalhos de teclado e PWA.
- **API (aditiva):** `profile.id` (id do próprio perfil) vem em `apiLogin`, `apiLoginMfa` e `apiGetMyProfile` e fica em `state.profile.id`, para o onboarding abrir em produção. O cache de sessão guarda só token e validade.
- **Lighthouse mobile** (build local, antes do ajuste do hero, sem alteração de código): Performance 81, Acessibilidade 100, Boas práticas 96, SEO 100, CLS 0,113 na tela de entrada. Relatório em `docs/LIGHTHOUSE_2026-10-08.md`. Nova rodada: pendência do dono.
- **Decisões novas:** ADR 0006 (animação sem biblioteca, `docs/adr/0006-animacao-sem-biblioteca.md`) e minutas da F4 em `docs/F4_DECISOES_JURIDICAS.md`, que dependem de revisão do advogado.

**Atalhos de teclado.** A ajuda passou de `?` para `Ctrl/Cmd+/` (WCAG 2.1.4). `frontend/keyboard-shortcuts.js` (`HELP_COMBO`, linha 17) ignora tecla segurada (`evt.repeat`), e `register()` recusa combinação já registrada. Ctrl/Cmd+K segue abrindo a Guia e cancelando o atalho padrão do navegador. O teste com NVDA, JAWS e VoiceOver é do dono.

**Segurança.** `window.App.getState()` (`frontend/app.js`, linha 2500) devolve o `sessionToken`, e qualquer script da mesma origem pode lê-lo (O37). Aceito nesta rodada por ser mudança grande, com o item registrado em `docs/backlog-futuro.md` (seção "Segurança e produto").

**Pendências do dono (rodada 2).**
- Mesclar a #39 e a PR-2 (`feat/v5-fechamento`).
- Backup do banco: cadastrar os 6 secrets (`docs/BACKUP_RESTORE.md`).
- Runbook de produção: migrações 020 a 022 e 024, reindexar, e só depois a 023 (`docs/AMBIENTES.md`).
- Confirmar a leitura do critério de stagger do ADR 0006 (O40).
- `noindex` em `/`: decidido não aplicar (O38).
- Testes com NVDA, JAWS e VoiceOver.
- Nova rodada de Lighthouse (O43).
- Decidir se a F4 segue já ou depois da mescla.
- Fonte única dos desenhos da Guia no preview (ADR 0003).
- Revisão jurídica da Política seção 6 e do Código de Conduta (J5 e J6), antes da F4.

**Fora desta PR:** a branch `feat/v5-f4-acervo` (local) tem o rascunho da migração 025 (`sql/025_shared_assets.sql`) e testes em andamento. `feat/v5-f4-arte` tem `search-icons.js` e `.css`. A próxima migração livre continua 025.

**Números (rodada 2, 2026-10-08).** Worker: 48 suítes, 1506 testes verdes, 117 actions no `API_REGISTRY` e 24 migrações (`validate:sql` ok; a PR-2 não cria migração). Front: 899 testes, 897 verdes e 2 falhas só no Windows (`_headers`, CRLF). E2E `csp smoke home assistant credential visual-qa lowend admin-moderation confirm-a11y onboarding lia-estados`: 319 ✔ e 0 ✘. `visual-qa` com 1 aviso conhecido (`pref-email-notif`, 13×44 px, dentro de uma linha de 44 px). Linha de base anterior: 1424 e 650. Time da rodada: 6 agentes Haiku 5.5. Os testes foram executados pelo coordenador; esta passada conferiu contagens de arquivos e de actions, sem reexecutar a suíte.

## Atualização de 2026-10-08 (rodada 3: operação e Liga)

**Entregue na R1 (2026-10-08).**
- Backup: `docs/BACKUP_RESTORE.md` corrigido. O job agendado falha sem os secrets; o documento ganhou o "Roteiro dos 6 secrets".
- Staging: `docs/AMBIENTES.md:113` (secrets do staging). O staging respondeu HTTP 200 em 2026-10-08 (conferido pela sessão principal).
- Segurança: `docs/SECURITY.md` atualizado. O site está no Worker `laift-web`; o clickjacking está mitigado por `frame-ancestors 'self'` em `frontend/_headers:40`, confirmado em produção.
- Lighthouse da produção (`https://laift.com.br`, Lighthouse 13.5.0, 3 rodadas por perfil): mobile com mediana Perf 94, A11y 100, BP 100, SEO 100, FCP/LCP 1,2 s, TBT 124 ms, CLS 0,000; desktop 100/100/100/100, CLS 0,000 (`docs/LIGHTHOUSE_2026-10-08b.md`).
- Liga: 9 referências levantadas em `docs/liga/REFERENCIAS_LIGAS.md`.
- Script `tools/ci/registrar-segredos-backup.ps1` cadastra os 6 secrets do backup. Hoje os 6 estão em falta (conferido com `-SomenteVerificar`).

**Pendências do dono (rodada 3).**
- Cadastrar os 6 secrets no terminal (o dono digita os valores) e autorizar a 1ª execução do backup. O job falha todos os dias desde 05/10 até lá.
- Migrações de produção: 020 a 022 e 024; depois a reindexação; depois a 023, com o "pode executar" do dono.
- Teste com leitores de tela.
- Escolha A/B da prévia da Liga (`docs/liga/previa/*`).

**Liga.** Etapa 1 em andamento na `feat/liga-identidade`. Vagas, datas e pesos: a definir pela diretoria.

## Pull requests
| PR | Branch | O que traz | Estado |
|---|---|---|---|
| #16 | `feat/v5-fundacao` | F0: staging, retenção de logs, provedores de IA (Groq/NVIDIA), CI, docs | **Mesclada** |
| #25 | `feat/v5-ux-base` | F1 parcial: base visual, PWA, painel Início | **Mesclada na `main`** |
| #26 | `feat/v5-seguranca` | F2 + F3 + pipeline de segurança + backup | Mesclada **na branch `feat/v5-ux-base`, não na `main`** (a #25 já tinha entrado, a base empilhada ficou para trás). Não vale mais |
| **#27** | `feat/v5-seguranca` | Os mesmos F2 + F3, mais as correções finais, direto para a `main` | **Mesclada na `main` em 2026-10-05** |
| **#35** | `feat/v5-ativacao` | Deploy automático do site, runner de migrações e smoke test | **Mesclada na `main`** |
| **#36** | `feat/v5-lia-cracha` | Guia (guia da plataforma), crachá virtual e flag `chatbot_enabled` | **Mesclada na `main`** |
| **#38** | `feat/v5-ux-fundacao` | UX v2, Guia viva, RAG, feedback e moderação (128 arquivos) | **Mesclada na `main` em 2026-10-08 10:38 UTC** (merge `21dce33`); Worker e site publicados; banco de produção aguarda o runbook |
| — | `fix/ci-pos-fusao` | Cabeçalho de copyright em 3 testes e `sharp` 0.35.5 (CI verde na `main`) | Aberta para a `main` |

Lição: com PRs empilhadas, depois de mesclar a de baixo, **reaponte a de cima para a `main`** antes de mesclar (ou mescle a de cima primeiro).

## O que está pronto
- **F2 Segurança:** feature flags (`sql/016`), MFA TOTP com códigos de recuperação e reautenticação no reset (`sql/017`), limites por IP no cadastro e na redefinição, magic bytes nas imagens, `benchContext` só texto, alias `POST /v1/` + `worker/openapi.yaml` (`npm run openapi`), papel somente leitura (`sql/ops/readonly_role.sql`), backup diário cifrado age→R2 (`.github/workflows/backup.yml`, `docs/BACKUP_RESTORE.md`).
- **F3 IA:** orquestrador (`worker/src/ai/orchestrator.js`) atrás da flag `use_orchestrator`: orçamento de 450 mil tokens/24 h, cache semântico `pg_trgm` com guardas de sentido (negação, número, tamanho), NVIDIA como reserva por flag, métricas (`sql/018`), alertas diários por e-mail, painel "Orçamento de tokens e consumo", cotas recalibradas, corpus de injeção de prompt.
- **Pipeline de segurança** (`.github/workflows/security.yml`): segunda e quinta 03:00 UTC; gitleaks 8.30.1, Trivy, Semgrep (relatório), Strix (quick no PR, standard agendado, deep manual), Issue automática (`security` + `bug`).
- **Números (na entrega F2/F3, 2026-10-05):** Worker 856 testes; `worker/src/ai` com ≥ 95% de cobertura; 18 migrações validadas (inclui reversões e o papel somente leitura); e2e `mfa`, `ai-metrics`, `fase3`, `home`, `smoke`, `csp` verdes.

## O que ficou adiado (não bloqueia a mescla — o orquestrador nasce desligado)
1. **Contabilidade fina das métricas:** uma linha por provedor tentado; `rate_limited` por requisição com 429 (hoje conta por tentativa de chave).
2. **Orçamento por modelo:** o Groq limita ~200 mil tokens/dia **por modelo**; hoje o orçamento é agregado (450 mil), então o modelo "rápido" pode receber 429 antes de o agregado estourar. Somar `ai_usage_log` por `model` e bloquear por modelo (~150 mil).
3. **Aviso `degraded` no front** (`frontend/modulos/laboratorio/js/lab-preceptor.js`): hoje a resposta aproximada aparece como "recuperada do acervo". Mostrar "resposta aproximada, a IA está indisponível".
4. **Polimentos do painel de métricas:** dia como DD/MM; ignorar resposta atrasada ao alternar 7/30 dias; e2e sem `check(true)` vazio.
5. **Reserva do orçamento por papel** (risco O10) e **orçamento da NVIDIA** (O11): só se o gatilho de `docs/riscos-residuais.md` disparar.
6. **F1 restante** (conferido no código em 2026-10-08; na rodada 2 já entraram onboarding, hero, `openConfirm` com o e2e `confirm-a11y`, atalhos `Ctrl/Cmd+/` e a medição Lighthouse local): credencial virtual (`credential.js`), Equipe em árvore (`renderOrgChartTree`, `app.js`) e PWA **já existem**. Feitos na rodada 2: onboarding, hero no login (a cabeça da Guia, sem `laift-orb.js`), `openConfirm`, atalhos e a medição Lighthouse local. O `axe-gate` reprova violações serious e critical. Não conferido nesta rodada: `h1` único por tela. NVDA, JAWS e VoiceOver são do dono. **Sem `noindex` em `/`:** login e app são o mesmo `index.html`, e `noindex` tiraria o site do Google.

## Passos que só você pode fazer
1. **Chave do OpenRouter** (a chave nunca passa pelo chat): `powershell -ExecutionPolicy Bypass -File tools\ci\registrar-segredo-openrouter.ps1 -Arquivo "$env:USERPROFILE\Desktop\segredos-openrouter.json"`, depois apague o arquivo. Defina um **limite de gasto baixo** na chave no painel do OpenRouter (risco O9). Sem a chave o Strix é pulado com aviso. Modelo padrão: Nemotron 3 Super gratuito; o `z-ai/glm-5.3:free` do roteiro **não existe** — para o GLM pago: `gh variable set STRIX_LLM --body "openrouter/z-ai/glm-5.3"`.
2. **Banco (Neon), staging primeiro:** aplicar `sql/016_feature_flags.sql`, `017_mfa.sql`, `018_ai_orchestrator.sql`, nessa ordem. O código novo funciona antes disso (tabela ausente = recurso desligado). **Feito em 2026-10-07** em staging e produção (migrações 016 a 019).
3. **Segredo do MFA:** `cd worker && npx wrangler secret put MFA_ENCRYPTION_KEY` (valor: `openssl rand -hex 32`), **antes** de qualquer pessoa ativar o MFA. Guarde em cofre: trocar invalida o MFA de todos.
4. **Backup:** seguir `docs/BACKUP_RESTORE.md` (chave age — privada fora do computador —, papel de leitura total no Neon com URL direta, bucket R2 privado + token, 6 secrets), rodar o workflow uma vez e treinar a restauração em branch vazia.
5. **Ligar com cuidado:** `use_orchestrator` primeiro só para administradores em staging (`apiAdminSetFeatureFlag`, ver `docs/DEPLOYMENT.md` §12); `mfa_required` só depois de **dois** administradores cadastrarem o autenticador. (`use_orchestrator` já foi ligada em produção em 2026-10-07, ver acima.)
6. **Pendências antigas:** "Always Use HTTPS" na Cloudflare, Search Console/Bing, decisão sobre privar o repositório (o Pages `github.io` deixa de funcionar), teste do PWA no celular (`https://staging.laift.com.br`), Brevo (domínio e remetente).

## Como retomar o trabalho
```bash
git switch main && git pull
cd worker && npm ci && npm test && npm run validate:sql      # 48 suítes, 24 migrações e 1424 testes (execução final de 2026-10-08)
cd ../frontend && npm ci && node scripts/build.js && node scripts/e2e/run.js csp smoke home assistant credential visual-qa
```
Próximo passo técnico depois das mesclas: terminar a **F1** (itens acima) e seguir para a **F4** (acervo, bibliografia, mentores, casos clínicos, busca global). A Guia já entrou (ver 2026-10-08). A próxima migração livre é a **025** (`docs/TIME_CONTRATO.md`).

## Observações de trabalho
- Cada fase termina com `code-reviewer` + `security-reviewer`; as duas rodadas da F2 e da F3 já foram feitas e corrigidas (ver histórico dos commits `fix(seguranca)` e `fix(ia)`).
- O `GateGuard` do ambiente nega a primeira edição/criação de cada arquivo; declare os fatos e repita a mesma chamada.
- Chaves nunca no chat; o `.gitleaks.toml`/`.gitleaksignore` guardam as exceções já triadas (todas falsos positivos documentados).
