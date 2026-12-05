# Continuidade: estado, intenção e próximos passos (2026-10-17)

Arquivo-mestre para retomar o trabalho em **qualquer chat novo**, sem depender de memória de conversa. Atualize a seção 2 e a fila
(seção 4) ao fim de cada sessão.

## ★ Estado em 04/12/2026 (tarde): catálogo no ar; pendências e extrator X2–X5 na branch `feat/pendencias-plataforma`

**Para retomar:** leia esta seção, `docs/CHANGELOG.md` ("[Não publicado]") e `docs/PLANO_EXTRATOR.md` §5.1.
- **Catálogo do Laboratório (#286) mesclado e publicado** (5.299 fichas; 3D em 4.170). Textos da IA: 11 de 5.299 — a cota
  do Groq é a mesma da Guia em produção; o lote agora usa no máximo 60 mil tokens por modelo do Groq por execução e passa
  a usar o **Gemini** quando existir o segredo `GEMINI_API_KEYS`. Rodar mais textos: mudar `pedido` em
  `tools/lab/catalogo/execucao.json` numa branch (etapas `["textos"]`). A Diretoria ainda revisa a planilha (E5).
- **Branch `feat/pendencias-plataforma` (PR grande, ainda não aberta; esperando o dono aprovar as capturas):**
  emblema animado nas esperas (abertura, módulo abrindo, Guia), tela de falha no SW do blog, HSTS de 1 ano, auditoria em
  dia (OPS-06/OPS-08 já estavam corrigidos), extrator X1–X5 (núcleo, R2/Drive, painel admin, Guia/Tutor por módulo,
  agente navegador e n8n), modo só textos do catálogo e o Gemini no lote. Capturas: `docs/emblema/capturas/` e
  `docs/extrator/capturas/`. Migrações novas: 061 (extrator) e 062 (kb_chunks por módulo).
- **Segredos que o dono cria para ligar o que já está pronto** (valores longos e aleatórios; nunca em chat):
  Worker: `EXTRATOR_CHAVES_SEGREDO`, `EXTRATOR_TOKEN`, `EXTRATOR_N8N_TOKEN`. GitHub: `EXTRATOR_TOKEN`, `GEMINI_API_KEYS`,
  `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`,
  `GOOGLE_DRIVE_REFRESH_TOKEN` (roteiros em `tools/extrator/README.md`). n8n: `.env` de `tools/extrator/n8n/env.exemplo`.
- **Observar:** e2e `reacoes` (passou em todas as execuções desta sessão; se falhar de novo, investigar o clique no cartão
  da síntese do AAS em 375 px).

## ★ Sessão de 03–04/12/2026: catálogo do Laboratório e extrator

**Ordem combinada com o dono em 04/12 (rodada de perguntas):**
1. **Catálogo do Laboratório** (`docs/PLANO_CATALOGO_LAB.md`) e **extrator** (`docs/PLANO_EXTRATOR.md`, etapa X1) **em paralelo**:
   o pipeline do catálogo roda na Action (`catalogo-lab.yml`) enquanto o núcleo do extrator é feito na branch `feat/extrator-x1`.
2. **Catálogo vai ao ar já**, com os textos da IA ocultos até a Diretoria aprovar a planilha (E5).
3. **Uma PR grande** com E0–E7 (branch `feat/catalogo-lab-e1`); a PR #284 (só a E0) foi fechada sem mesclar.
   A mescla é do dono (o classificador do assistente bloqueia a mescla).
4. Depois do catálogo e do X1: **pendências da plataforma** (emblema animado nas telas de carregamento, tela de falha no SW do
   blog, e2e `reacoes`, auditoria Fase 1: HSTS, OPS-06, OPS-08); depois extrator X2–X5.

## ★ Última sessão: 03/12/2026 (fechada no limite semanal; continua em outro chat)

**Para retomar:** leia esta seção, depois `docs/CHANGELOG.md` ("[Não publicado]", 03/12) e `docs/AUDITORIA_2026-12-01.md`.
`main` em `f31a7ce` (#281); **nenhuma PR aberta**; deploys verdes.

**Feito nesta sessão (tudo mesclado e no ar):**
- **Telas de erro com a identidade da LAIFT** (#278, #279, #280): 404 e tela de falha (servidor fora, 5xx, sem internet)
  sem caixas, com o **emblema animado da naja** (cálice que se forma, folhas caindo, naja escura com anéis dourados subindo
  pela haste e pingando o veneno na taça, moléculas ao fundo, aura dourada) e o selo nítido (`laift-marca-200.webp`).
  O service worker serve a tela de falha sem rede (PRECACHE `'erro'`, URL limpa; 5xx nunca vai para o cache).
- **SRI do `.wasm` do RDKit** (`studio-loader.js`, `LAIFT_RDKIT_OPCOES`): `.wasm` adulterado é recusado; e2e `rdkit` no CI.
- **Páginas de erro do Cloudflare** geradas no build (`/cf-erro-500`, `/cf-erro-1000`, autossuficientes) e o workflow
  `cloudflare-paginas-erro.yml` (só sob demanda, #281).
- Monitor OPS-01 e onboarding no CI (#277).

**Pendente / próximos passos:**
1. **Usar o emblema animado nas telas de carregamento da plataforma** (pedido do dono em 03/12): splash/abertura do app,
   carregamento de módulos pesados (Atlas, Laboratório/Estúdio) e espera da Guia. Reaproveitar o SVG de `frontend/erro.html`
   (`.emb`) e o CSS de `frontend/erro.css` (seção "Emblema animado"); respeitar `prefers-reduced-motion` e o orçamento do shell
   (`perf-budget.test.mjs`). O dono quer **melhorar o emblema futuramente** (mais detalhe); a naja ficou **sem capuz** por decisão dele.
2. **Cloudflare 5xx/1xxx personalizadas exigem plano Pro** (a API respondeu 1219 no plano Free). Se a zona mudar de plano:
   Actions → "Cloudflare - páginas de erro da LAIFT" → Run workflow. Um token com a permissão de Páginas personalizadas está
   salvo no ambiente da nuvem (host `api.cloudflare.com`); revogar se não for usar.
3. Tarefa sugerida (não feita): tela de falha também no SW do blog e um `GET /erro` no teste de fumaça do deploy.
4. Teste e2e `reacoes` (375 px) falhou uma vez no CI e passou na nova execução e 3/3 localmente: observar; se repetir, investigar
   o clique no cartão da síntese do AAS em celular.
5. **Catálogo ampliado do Laboratório (5.000+ substâncias com 3D):** plano aprovado em `docs/PLANO_CATALOGO_LAB.md`
   (3 rodadas de perguntas respondidas). Começar pela etapa E0.

## 0. Como retomar (copie e cole no chat novo)
> Leia `docs/CONTINUIDADE.md` e continue pela fila da seção 4, na ordem. Opus 5.5 orquestra (escreve contrato e fichas, revisa) e
> Haiku 5.5 executam; você dispara, integra, roda as suítes e comita. Não abra PR visual sem eu aprovar as capturas.

**Auditoria geral em curso (desde 2026-10-14; estado real em 2026-10-17 na seção 2 abaixo):** estado, fila e achados em `docs/AUDITORIA_GERAL_2026-10-14.md`. Leia a seção "Estado" e a "Fila" dele antes de começar qualquer trabalho de segurança, mobile, engajamento ou SEO.

## 1. Como o dono quer que se trabalhe (regras fixas)
- **Equipe:** 1 orquestrador **Opus 5.5** (lê o repositório, escreve `CONTRATO.md` e `fichas/`, revisa) + vários **Haiku 5.5** (uma ficha
  cada, ≤ 3 arquivos, aceite = comando, relatório ≤ 12 linhas), em ondas por segmento (pico ≤ 8 ao mesmo tempo). A sessão principal
  dispara, integra os arquivos quentes (`index.html`, `app.js`, `scripts/build.js`, `sw.js`), roda build/e2e, comita e abre a PR.
- **O dono só revisa e mescla.** Nada de auto-merge. PR sem linhas de atribuição nos commits.
- **Portão visual:** capturas (375 e 1280 px, claro e escuro) aprovadas pelo dono **antes** de abrir PR de interface.
- **Testes sempre (pedido do dono em 01/12/2026: "nada sobe quebrado").** Antes de cada push: `npm run build`, os unitários
  completos (`node --test frontend/scripts/*.test.mjs frontend/scripts/atlas/*.test.mjs`) e os e2e da área mexida (e os de
  `csp`, `sem-sobreposicao` e `lab-mobile` quando a mudança é de interface). Na publicação, o **portão de testes** dos deploys
  roda tudo de novo no commit que vai para o ar (ver `docs/DEPLOYMENT.md`, "Portão de testes"); falhou, não publica. Depois de
  publicar, o teste de fumaça confere a produção. `frontend/scripts/portao-deploy.test.mjs` falha se o portão for removido.
- **Sem invenção:** vagas, datas, notas, pesos e nomes de pessoa ficam "a divulgar". Texto de saúde só com fonte aberta verificada.
  Detalhe de segurança (ex.: validade do QR de presença) não vai em texto público.
- **Interface:** tudo como concluído (nada de "em revisão", "planejado", "proposta", "pendente").
- **Banco:** a base é pequena e há backup, então o dono não quer confirmar cada passo; mesmo assim, o classificador do assistente
  **bloqueia escrita em flag de produção** e tabela fora do combinado. Quando bloquear, não contorne: peça ao dono o comando (abaixo).
- **Segredos nunca no chat nem em arquivo.** Chaves entram como segredo do Worker (`wrangler secret put`).
- **Economia de tokens:** não ler arquivo grande inteiro; fichas curtas; relatórios curtos.

## 2. Estado em 2026-10-17
| Item | Estado |
|---|---|
| `main` | `6ee7c74` (PR #79). Deploys do Worker e do site passam; `/health` responde `{"ok":true}`; `laift.com.br`, `/biblioteca` e a API em ~0,3 s. Só as PRs de dependências #58 e #59 estão abertas |
| Biblioteca LAIFT (Córtex) | **No ar e completa no código** (PRs #50–#57, #60–#61, #78, #79). 155 artigos: 137 publicados, 3 aprovados, 15 em triagem. Curadoria em abas (Para revisar, No ar, Pedidos de remoção, Editar artigos); só o admin remove ou muda o estado; curador e mentor pedem remoção. Os 56 DOIs de inglês do lote 1 **não serão importados** (decisão do dono). Detalhe: `docs/cortex/CONTINUIDADE-BIBLIOTECA.md` |
| Guia | v2 com busca no acervo (RAG), guia da plataforma e guia da Biblioteca. Flags ligadas: `chatbot`, `rag`, `rag_cache`, `lia_hibrida`, `lia_library`, `lia_visitor_ai`. Depois de cada mudança no guia o admin toca em **Reindexar base da Guia** |
| Cargos funcionais | **Feitos** (#73, #77; ADR 0010): gestor, revisor de conteúdo, moderador, curador e mentor, acumuláveis, com MFA nos privilegiados |
| Auditoria geral (`docs/AUDITORIA_GERAL_2026-10-14.md`) | Fase 0 quase fechada; Fase 1 em andamento. Corrigidos: SEC-01 (#72), SEC-09 (#71), SEC-02 (#76), SEC-03/04/07 (#74), OPS-01 (#70), DAT-01 (#75), ROL-01/02/03 (#73, #77) |
| Banco (Neon `jolly-snow-39561777`, banco `plataforma_membros`) | Migrações até `040` aplicadas (`039` não existe). A senha do papel dono foi rotacionada em 2026-10-17 |
| Flags em produção | Ligadas: `ux_v2_enabled`, `chatbot`, `rag`, `rag_cache`, `feedback`, `moderation`, `library_enabled`, `library_ai_summary`, `library_member_suggest`, `lia_*` acima. **Desligadas:** `research_enabled`, `rag_rerank`, `mfa_required`, `nvidia_fallback`, `clinical_sim_enabled` |
| Backup | Diário, verde (09:35 de 17/10). **Restauração completa ainda não treinada** (OPS-03) |
| E-mail | Remetente ainda é Gmail (OPS-04 pendente) |
| Repositório | **Privado desde 2026-10-17.** Site e API seguem normais (a produção roda no Cloudflare). O GitHub Pages saiu do ar e `deploy-frontend.yml` é só manual. Atenção ao limite de minutos do GitHub Actions no plano gratuito (2.000 min/mês em repositório privado) |
| Processo seletivo contínuo | **Plano aprovado em 2026-10-19:** `docs/planos/PROCESSO-SELETIVO.md` (inscrição sempre aberta, teste interativo, triagem por IA sem eliminar, Guia guia, painel da comissão). Entrega em 4 fatias atrás de flags `selection_*`. **Fatia 1 (jornada do candidato + Guia + datas) feita na branch `feat/processo-seletivo-fatia1`**; para ligar: aplicar a migração 042 e então `selection_enabled`. Fatia 2 (painel da comissão, triagem por IA, prova sem objetivas, migração 043) na branch `feat/processo-seletivo-fatia2`; para ligar: aplicar 042 e 043 e então `selection_enabled` (e `selection_ai_enabled`). **Retenção de 12 meses** já roda no cron diário (`maintenance.js`: anonimiza inscrições finais antigas, expira rascunhos de 60 dias, apaga eventos; sem migração). Hoje a inscrição ainda é pelo Google Forms |
| Direitos do titular (LGPD) | Backend pronto: `privacyService.js` + migração 044 (aplicar antes de usar), 6 ações `apiPrivacy*` / `apiAdmin*DeletionRequest(s)`. Exportação dos próprios dados (sem segredos nem notas da comissão) e pedido de exclusão com prazo de 180 dias; a diretoria conclui por `apiAdminCompleteDeletion` (apaga o perfil, recusa a si mesma e o último admin). Falta o front (aba Privacidade no perfil + fila no painel admin) |
| Jev (TypeSafe AI) | Só registrado: `docs/lia/JEV.md` |
| Splash "Bem-vindo" do app | Não feita (`feat/splash-bem-vindo`) |

## 3. Identidade da Liga (o que o dono pediu)
Documentos: `docs/identidade/PLANO.md` (diagnóstico, decisões, riscos, itens para o dono), `CONTRATO.md` (regras técnicas e textos),
`fichas/ORDEM.md` (ondas e regras) e uma ficha por tarefa. Resumo do pedido:
- `/liga` vira a identidade digital: hero com nome, lema "✨ Nada se cria, nada se perde, tudo se transforma 📚", "🧬 conteúdo científico • projetos • capacitações" e botão "Processo seletivo" (abre as instruções; lá "Participar do processo seletivo" abre o formulário).
- Quem somos em cards verticais; Áreas de interesse gerais; Como funciona (compromissos e benefícios); FAQ (Como se inscrever; Quem pode participar?; Quando são as inscrições?; Quantas vagas há?; Como acompanho o resultado?); Edital novo, vinculado, aberto por clique; Contato.
- Instituição: UNINASSAU, Rua dos Maçons, 364, Salvador-Bahia, 41810-205, Brasil; site uninassau.edu.br; prédio grande em SVG; mapa só por clique (OpenStreetMap), "abrir no app de mapas".
- Tela inicial: cartões sem a cabeça da Guia, com botões grandes "Conheça a LAIFT" e "Acessar blog"; aviso "nova publicação" com miniatura e laço rosa discreto, lendo `blog/index.json`.
- Botão **Voltar** no canto superior esquerdo em todo módulo e página. Favicon e ícones nas páginas públicas. Blog instalável (PWA).
- Pendências do dono (PLANO §4): texto do edital, áreas, frase incompleta do botão, benefícios, idade/menores, dados da diretoria, mapa na Política, nome do app do blog.

## 4. Fila (fazer nesta ordem)
1. **Auditoria, Fase 1** (ver Fila e Log em `docs/AUDITORIA_GERAL_2026-10-14.md`): feitos SEC-06, SEO-01 (#82) e MOB-01 (#81); SEC-05 e SEC-08 mesclados (#83); o cookie de sessão está **LIGADO em produção desde 2026-10-17** (ADR 0011). Falta: conferir logout e iPhone/Safari; subir o HSTS (30 dias, 1 ano) depois de uma semana sem incidente; OPS-06 (status HTTP real nos erros) e OPS-08 (erros do front).
2. **Verificação dos módulos** (pedido do dono, depois do item 1): percorrer Aprender (farmaco, toxico, clínica, lab, anatomia/Atlas), Eventos, Propostas, Tarefas, Mensagens, Equipe, Perfil, crachá, Biblioteca e Guia, em celular e desktop, corrigindo o que falhar.
3. **Dono** (roteiro passo a passo enviado no chat de 2026-10-17): monitor externo no `/health` (OPS-01); planilha de consumo e horas do Neon (OPS-02/09); treino de restauração (OPS-03); remetente de e-mail no domínio e plano do Brevo (OPS-04); segundo admin de emergência; **Reindexar base da Guia**; revisar os 18 artigos que faltam publicar; Android real; Google Forms (6 áreas antigas e "Campus Pituba").
4. **Biblioteca**: nomear a Diretoria Científica no texto público; critério de inclusão; importar mais artigos em português quando o dono pedir.
5. **ux-progresso**: Lote A (barra de progresso de leitura nos posts) e Lote W; splash "Bem-vindo".
6. **Jev (TypeSafe AI)**: checklist de `docs/lia/JEV.md` §5, só pesquisa e staging.
7. **Docs e limpeza**: `docs/TIME_CONTRATO.md` (numeração das migrações); worktrees e branches antigas (`git worktree remove`); fechar as PRs #58 e #59.
8. **Jurídico** (go/no-go de abertura ampla e monetização): LGPD-01/02/03, menores, parecer sobre licenças NC, revisão da Política.
9. Backlog maior: `docs/backlog-futuro.md`, `docs/riscos-residuais.md`, inscrição nativa, `selection_open` só com vagas e datas.

## 5. Mapa de documentos
| Assunto | Onde |
|---|---|
| Blog, estilo, wireframe, campanhas | `docs/blog/` (`WIREFRAME.md`, `CAMPANHAS.md`, `fichas/`, `campanhas/outubro-rosa/`) |
| Guia: plano, revisão, fichas, bases, seleção | `docs/lia/` (`PLANO.md`, `REVISAO.md`, `JEV.md`, `pesquisa/BASES.md`, `pesquisa/SELECAO.md`) |
| Identidade da Liga | `docs/identidade/` |
| Liga e edital (fontes) | `docs/liga/` (`IDENTIDADE_VISUAL.md`, `fontes/edital-original-2026.txt`) |
| Ambientes, deploy, flags, backup | `docs/AMBIENTES.md`, `docs/DEPLOYMENT.md`, `docs/FEATURE_FLAGS.md`, `docs/BACKUP_RESTORE.md` |
| Política e termos | `docs/POLITICA_DE_PRIVACIDADE.md`, `docs/TERMOS_DE_USO.md` |
| Contrato do time | `docs/TIME_CONTRATO.md` |

## 6. Armadilhas conhecidas
- **GateGuard** (hook): na primeira criação/edição de um arquivo, pede fatos (quem usa, API afetada, esquema, instrução literal do usuário). Escreva 2 linhas e **repita a mesma chamada**.
- **Classificador do assistente** bloqueia: escrita em `feature_flags` de produção e tabelas fora do combinado. Peça o comando ao dono.
- **Neon MCP:** `list_projects` precisa de `org_id`; `run_sql` aceita 1 comando; `run_sql_transaction` recebe um comando por item. O conector já "invalidou" uma vez: se falhar, o dono reconecta.
- **Migrações:** ledger `schema_migrations(name, hash, applied_at)`, hash sha256 do arquivo com CRLF normalizado. Sempre backup (branch Neon) antes; ligar flag só depois de reindexar.
- **Front:** CSP sem inline (`script-src 'self'; style-src 'self'`); sem `innerHTML`; alvos de 44 px; `prefers-reduced-motion`; cabeçalho de copyright em `.js/.css/.mjs/.sql` (`node tools/license/apply-headers.mjs --check`).
- **`main` local pode estar atrasado:** sempre `git fetch` e ramificar de `origin/main`.
- **Worktrees pesam** (`.claude/worktrees/`); limpar com `git worktree remove` quando a PR for mesclada.
- O checkout principal tinha mudanças da Guia não comitadas em arquivos quentes: trabalhe a identidade num worktree separado e espere conflito pequeno ao mesclar.

## 7. Comandos úteis
```bash
cd frontend && node scripts/build.js && node --test scripts/*.test.mjs
cd frontend && node scripts/e2e/run.js csp assistant entrada blog campanha liga
cd worker && npm test -- -i
node tools/license/apply-headers.mjs --check
gh pr list --state open
```
