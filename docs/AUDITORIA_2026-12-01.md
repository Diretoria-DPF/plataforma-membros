# Auditoria do ambiente — 2026-12-01

Retrato do estado real (conferido nesta data, não copiado de documentos antigos), o que foi feito na sessão e as decisões
que dependem do dono. Complementa `docs/CONTINUIDADE.md` (fila) e `docs/AUDITORIA_GERAL_2026-10-14.md` (achados por ID).

## 1. Estado conferido
| Frente | Estado em 2026-12-01 | Como foi conferido |
|---|---|---|
| `main` | `191735c` (andamento de 29/11). Publicação do site e da API verde em 30/11 | histórico do git e Actions |
| Testes | Worker: 147 suítes, 4941 verdes (+3 novos nesta sessão). Front: 2547 testes, 2510 verdes, 37 pulados, 0 falhas. `validate:sql`: 55 migrações, 0 falha. Cabeçalhos de licença: ok | execução local |
| Banco de produção (Neon `jolly-snow-39561777`) | 55 migrações no ledger, até `058_requisitos_evento.sql`: **igual ao repositório**, nada pendente de aplicar | `schema_migrations` (só leitura) |
| Flags desligadas em produção | `certificates_enabled`, `lab_boletim_conta_enabled`, `mfa_required`, `nvidia_fallback`. Todas as demais (44 no total) ligadas | `feature_flags` (só leitura) |
| Backup diário | Verde todos os dias desde 18/11 (a falha de 17/11 foi isolada) | Actions |
| Segurança (gitleaks/Trivy/Semgrep) | Verde na `main` | Actions |
| Issues abertas | #262 (backup de 17/11) e #67 (gitleaks de 13/10): **as duas já não se aplicam**; podem ser fechadas | API do GitHub |
| PRs abertas | 6 do Dependabot: #257–#261 (Actions) e #263 (driver do Neon 0.10 → 1.2.1) | API do GitHub |
| Ramos remotos | 26; candidatos a limpeza: `chore/cache-v49…v53`, `claude/modulos-*`, `fix/*` já mesclados, `claude/upbeat-mccarthy-yv39ed` (232 atrás), `fix/atlas-stage1-data-selection` (686 atrás) | API do GitHub |
| Repositório central `dpf-labs` | **Não auditado**: a sessão não teve permissão de anexá-lo | — |

## 2. Achado crítico e correção feita nesta sessão
**O PR #263 (driver do Neon 1.2.1) derrubaria a produção se fosse mesclado como está.** O driver 1.x recusa a chamada
`sql(texto, params)` ("This function can now be called only as a tagged-template function"), e seis consultas usavam essa forma:
listagem de eventos (`eventService.js`), lista de usuários do admin (`adminService.js`), auditoria (`auditService.js`) e
denúncias (`moderationService.js`). Os testes não pegavam isso porque usam dublês e PGlite, não o driver real. Também
mudou: URL malformada deixou de lançar erro na criação do cliente (era a falha do `memoryHardening.test.js` no CI do #263).

Correção (compatível com 0.10 e 1.x; comportamento atual inalterado):
- `worker/src/dbQuery.js`: `queryText(sql, texto, params)` usa `sql.query` quando existe;
- os 6 pontos passaram a usar `queryText`;
- `createDb` valida a URL antes de chamar o driver (erro genérico, sem ecoar a URL);
- `worker/test/dbQuery.test.js`: cobre as duas formas e falha se alguém voltar a escrever `await sql(` com texto.

Depois que esta correção entrar na `main`, o Dependabot precisa refazer o #263 (comentar `@dependabot rebase` no PR) e o CI deve ficar verde.

## 3. Pontos que precisam de continuidade
**Agente (sem depender do dono):**
1. Mesclar esta correção e então o #263; revisar #257–#261 (saltos de versão maior das Actions: `github-script` 7→9, `upload-artifact` 4→7, `cache` 4→6, `setup-python` 5→7, `deploy-pages` 4→5).
2. Pendências de 29/11: desempenho dos módulos nativos (Bulário, Saúde, Lâminas, Mapa) na conta (`apiLearnGetMyStats`, `learning_attempts`) e o teste de tema instável em `e2e/fase2`.
3. Auditoria geral, itens abertos de código: SEC-10 (`App.getState()` expõe o token), OPS-06 (status HTTP real), OPS-08 (erros do front; a tabela 045 já existe), MOB-02, MOB-05, MOB-06, MOB-08, MOB-11, ENG-01/03/04/05/07, ROL-05, TEC-01, CON-01.
4. Limpeza de ramos antigos e fechamento das issues #262 e #67.

**Dono:**
1. Revisão do farmacêutico (gabarito PW dos 8 casos, plano de cuidado, Bulário) e docente (Lâminas e organelas): enquanto isso o conteúdo segue em rascunho.
2. Ligar `certificates_enabled`: antes, Política e Termos atualizados e `CERTIFICATE_SECRET` no Worker (`docs/cursos-operacao.md`).
3. `lab_boletim_conta_enabled`, `mfa_required` (MFA obrigatório para cargos), `nvidia_fallback` (termos da NVIDIA não confirmados, I6).
4. Operação: monitor externo do `/health` (OPS-01), treino de restauração (OPS-03), remetente de e-mail no domínio (OPS-04), consumo do Neon (OPS-02/09), HSTS longo.
5. Jurídico: LGPD-01 (exclusão self-service), LGPD-02 (menores), LGPD-03 (Política v2 e re-aceite), licenças NC do Atlas.

## 4. Inventário de flags (produção, 2026-12-01)
**Ligadas (40):** `admin_v2_enabled`, `agents_curator_enabled`, `agents_enabled`, `agents_tutor_enabled`,
`attendance_qr_rotating_only`, `chatbot_enabled`, `clinical_sim_enabled`, `courses_enabled`, `entrada_v2_enabled`,
`event_prereq_enabled`, `events_v2_enabled`, `feedback_enabled`, `highlights_enabled`, `home_v2_enabled`,
`lab_chem_proxy_enabled`, `learn_v2_enabled`, `lia_hibrida_enabled`, `lia_library_enabled`, `lia_visitor_ai_enabled`,
`library_ai_summary`, `library_enabled`, `library_member_suggest`, `library_v2_enabled`, `memory_enabled`,
`mentoring_enabled`, `mentoring_v2_enabled`, `messages_v2_enabled`, `moderation_enabled`, `profile_v2_enabled`,
`proposals_v2_enabled`, `rag_cache_enabled`, `rag_enabled`, `selection_ai_enabled`, `selection_enabled`,
`selection_v2_enabled`, `session_cookie_enabled`, `tasks_v2_enabled`, `team_v2_enabled`, `use_orchestrator`, `ux_v2_enabled`.

**Desligadas (4), com o que falta para ligar:**
| Flag | Código | Falta |
|---|---|---|
| `certificates_enabled` | pronto (emissão, verificação pública, export do titular) | **nenhum curso importado** (0 em `courses`); `CERTIFICATE_SECRET` no Worker; Política e Termos com certificados (página pública, consentimento, prazo); ordem em `docs/cursos-operacao.md` |
| `lab_boletim_conta_enabled` | **pronto nesta sessão** (Worker + laboratório + Perfil) | citar na Política o desempenho do Laboratório na conta; ligar e conferir em 2 aparelhos |
| `mfa_required` | pronto | decisão do dono (MFA obrigatório para cargos privilegiados) |
| `nvidia_fallback` | pronto | confirmar os termos do nível gratuito da NVIDIA (risco I6) |

**Citadas no código, sem linha no banco (ausente = desligada):**
| Flag | Estado |
|---|---|
| `research_enabled` | código pronto (`researchService.js`, pesquisa externa da Guia); falta a migração que cria a linha e a decisão de ligar |
| `rag_rerank_enabled` | código pronto (`rerankService.js`); falta linha no banco e calibração no staging |
| `selection_open` | abre/fecha a inscrição nativa do processo seletivo; hoje a inscrição é pelo Google Forms; só com vagas e datas definidas |
| `minors_enabled` | **a construir**: depende do controle de idade (LGPD-02) e de parecer jurídico; hoje bloqueia por padrão |

## 5. Entrevista
As perguntas que definem a próxima rodada foram enviadas no chat em 2026-12-01. As respostas devem ser registradas aqui.
