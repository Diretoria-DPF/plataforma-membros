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
**Feito nesta sessão (PR [#265](https://github.com/Diretoria-DPF/plataforma-membros/pull/265)):**
1. Compatibilidade com o driver do Neon 1.x (seção 2).
2. Desempenho do Laboratório na conta, atrás de `lab_boletim_conta_enabled` (Worker `apiLearnLabBoletimGet/Sync/Clear`, laboratório e cartão do Perfil). Mescla por máximo; "Apagar" apaga aparelho e conta.
3. Pendências de 29/11: o quiz do **Lâminas** passa a contar em `byModule.laminas` (migração **059**, aplicar antes do Worker). Bulário, Saúde e Mapa são de consulta, sem nota: não há o que contar. E2E de tema da `fase2` estabilizado.
4. MOB-08: atalhos do app instalado (Aprender, Eventos, Mensagens, Biblioteca) com `#tela=<nome>`; e2e `atalhos` no CI.
5. Issues #262 e #67 fechadas.

**Conferido e já resolvido no código (o quadro da auditoria geral estava desatualizado):** SEC-10 (`getState()` sem token), OPS-06 (`httpStatus.js`), OPS-08 (`client-errors.js` + `apiLogClientError`), ROL-05 (RLS forçado nas 82 tabelas de produção), MOB-02 (fila offline do quiz), ENG-01 ("Continuar de onde parou"), ENG-03 (quiz diário), ENG-07 (novidades).

**Segunda rodada (01/12, decisões da entrevista):**
6. Migração 059 aplicada em produção (backup `backup-pre-059-2026-12-01`).
7. CON-01: "Reportar erro" também na ficha do Bulário e na devolutiva do Lâminas (capturas aprovadas).
8. Bulário sem os avisos "Rascunho: revisar com farmacêutico" no texto público (decisão do dono). Lâminas e Saúde: mesma decisão aplicada (o status interno dos dados segue "rascunho").
9. MOB-11: Atlas em lista quando falta WebGL 2 ou o 3D é por software (flag `listaSem3D`, ligada); e2e `atlas-sem-3d` com axe; suíte do Atlas (634 verificações) verde. Capturas aprovadas pelo dono em 01/12.
10. Minuta jurídica: `docs/juridico/MINUTA_CERTIFICADOS_E_LABORATORIO.md` (inclui o achado da seção 6 da Política desatualizada).

O #265 foi mesclado em 01/12 (`97960c3`, com cache v57); site e API publicados com sucesso.

**Terceira rodada (01/12, depois da mescla):**
11. Contraste de `#molDensity` no tema claro corrigido (e2e `lab-experiencia` verde).
12. MOB-05: a splash, a Liga e o blog usam `laift-marca-336.png` (44 KB, em paleta, gerada por `tools/pwa/generate-icons.mjs --so-marcas`) no lugar do PNG de 285 KB; cache do SW do blog v2; `Cache-Control` de 1 dia para `/icons/*` e a marca.
13. Driver do Neon 1.2.1 no próprio ramo (substitui o #263: o comando `@dependabot rebase` desta sessão chega ao GitHub alterado pelo filtro de segurança e o bot o ignora). Fechar o #263 depois da mescla.
14. MOB-06 conferido no navegador: **0** textos abaixo de 12 px e **0** alvos abaixo de 44 px no Laboratório (375 e 1280 px). Já estava resolvido.
15. TEC-01: todas as bibliotecas saíram do CDN, menos o RDKit, que **fica no jsDelivr por decisão registrada** (`THIRD_PARTY_LICENSES.md`: o `.wasm` de 7,3 MB engordaria o histórico). A lacuna de SRI do `.wasm` tem um caminho sem esse custo (caminho 2 de `docs/LAB_ESTUDIO_WASM_SRI.md`: conferir o hash no cliente), a decidir.
16. PRs de Actions #257–#261 revisados: compatíveis (o `github-script` 9 só quebra `require('@actions/github')`/`getOctokit` declarado, que os workflows não usam; `setup-python` 7 tirou `pip-install`, não usado; os demais só passam a Node 24). Prontos para mesclar.

**Ainda abertos:** nenhum de engenharia. *(03/12: SRI do `.wasm` do RDKit resolvido pelo caminho 2, conferindo o hash no cliente; ver `docs/LAB_ESTUDIO_WASM_SRI.md`.)* *(Atualizado em 03/12: `onboarding` e `visual-qa` voltaram a passar — o onboarding media o botão no meio da animação de entrada e a linha de base de geometria era anterior às mudanças da Início; o `onboarding` entrou no CI. OPS-01: monitor de produção a cada 30 min em `.github/workflows/monitor.yml`, que abre e fecha sozinho a issue "Monitor: produção fora do ar"; um serviço externo continua recomendado.)*

**Ramos para apagar** (o proxy da sessão não permite; o dono apaga): 12 com PR mesclado (`chore/cache-v49…v53`, `feat/blog-novembro-azul`, `feat/memoria-acordeao`, `feat/t2-jornada-memoria`, `fix/aprender-blocos`, `fix/cursos-e2e-estavel`, `fix/desktop-lateral-sobreposicao`, `fix/limpeza-visual`) e 2 sem commit fora da `main` (`claude/modulos-nativos`, `claude/modulos-treino`). **Também podem ser apagados (analisados em 01/12, nada a aproveitar):** `claude/upbeat-mccarthy-yv39ed` (adiciona e depois remove o portfólio, que foi para o `dpf-labs`), `fix/demo-sem-persistencia` (o mesmo conteúdo já está na `main`: `demo-storage.js`, seus testes e o e2e `demo`) e `fix/atlas-stage1-data-selection` (a `main` já sincroniza a seleção com o estado em `engine/selection.js`, linhas 102–118).

**Dono:**
1. Revisão do farmacêutico (gabarito PW dos 8 casos, plano de cuidado, Bulário) e docente (Lâminas e organelas): enquanto isso o conteúdo segue em rascunho.
2. Ligar `certificates_enabled`: antes, Política e Termos atualizados e `CERTIFICATE_SECRET` no Worker (`docs/cursos-operacao.md`).
3. ~~Aplicar a migração 059~~ **feito em 01/12** (backup `backup-pre-059-2026-12-01` no Neon; ledger com 56). Depois de mesclar, ligar `lab_boletim_conta_enabled` (citar na Política). `mfa_required` (MFA obrigatório para cargos), `nvidia_fallback` (termos da NVIDIA não confirmados, I6).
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
