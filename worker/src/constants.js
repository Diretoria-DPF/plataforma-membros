/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
import { LIBRARY_RATE_LIMITS } from './library/limits.js';
/**
 * constants.js
 * Espelha exatamente src/Constants.gs (Apps Script). Os valores de enum
 * DEVEM corresponder aos ENUMs definidos em sql/001_schema.sql.
 */
export const ROLES = {
  VISITOR: 'visitor',
  MEMBER: 'member',
  ADMIN: 'admin',
};

export const ACCOUNT_STATUS = {
  ACTIVE: 'active',
  BANNED: 'banned',
};

export const EVENT_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  CLOSED: 'closed',
  COMPLETED: 'completed',
  ARCHIVED: 'archived',
};

export const PROPOSAL_STATUS = {
  SUBMITTED: 'submitted',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  VOTING_OPEN: 'voting_open',
  VOTING_CLOSED: 'voting_closed',
};

export const VOTE_CHOICE = {
  YES: 'yes',
  NO: 'no',
  COMPLEMENT: 'complement',
};

export const TASK_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  COMPLETED: 'completed',
  ARCHIVED: 'archived',
};

export const TOKEN_TYPE = {
  EMAIL_CONFIRMATION: 'email_confirmation',
  PASSWORD_RESET: 'password_reset',
};

export const THEME = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system',
};

export const CONNECTION_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
};

export const REPORT_CATEGORY = {
  HARASSMENT: 'harassment',
  SPAM: 'spam',
  IMPERSONATION: 'impersonation',
  INAPPROPRIATE_CONTENT: 'inappropriate_content',
  OTHER: 'other',
};

export const REPORT_STATUS = {
  OPEN: 'open',
  UNDER_REVIEW: 'under_review',
  RESOLVED: 'resolved',
  DISMISSED: 'dismissed',
};

// Cargo de liderança da liga — independente de ROLES (permissão de
// plataforma). Só 'diretor' exige uma DIRECTORATE vinculada (ver
// sql/008_league_org_chart.sql).
export const LEAGUE_POSITION = {
  COORDENACAO_GERAL: 'coordenacao_geral',
  PRESIDENTE: 'presidente',
  VICE_PRESIDENTE: 'vice_presidente',
  COORDENADOR: 'coordenador',
  DIRETOR: 'diretor',
};

export const DIRECTORATE = {
  MARKETING: 'marketing',
  CIENTIFICO: 'cientifico',
  ADMINISTRATIVO: 'administrativo',
  FINANCEIRO: 'financeiro',
};

export const LIMITS = {
  PASSWORD_MIN_LENGTH: 8,
  NAME_MIN: 3,
  NAME_MAX: 150,
  PHONE_MIN: 8,
  PHONE_MAX: 30,
  CITY_MAX: 120,
  EDUCATION_MAX: 120,
  TITLE_MIN: 3,
  TITLE_MAX: 150,
  DESCRIPTION_MIN: 5,
  DESCRIPTION_MAX: 5000,
  LOCATION_MAX: 255,
  TASK_DESCRIPTION_MIN: 3,
  COMPLEMENT_MIN: 3,
  COMPLEMENT_MAX: 700,
  FEEDBACK_MIN: 3,
  FEEDBACK_MAX: 2000,
  SESSION_TTL_MINUTES: 30,
  // Login rápido (sql/063): o nonce vive o bastante para a janela do Google/Apple; o passo de cadastro, um pouco mais.
  OAUTH_NONCE_TTL_MINUTES: 10,
  OAUTH_TICKET_TTL_MINUTES: 2,
  OAUTH_PENDING_SIGNUP_TTL_MINUTES: 30,
  SESSION_ABSOLUTE_MAX_HOURS: 12,
  SESSION_TOUCH_MIN_INTERVAL_MINUTES: 5,
  EMAIL_TOKEN_TTL_HOURS: 48,
  RESET_TOKEN_TTL_MINUTES: 60,
  ADMIN_LIST_PAGE_SIZE: 25,
  AUDIT_LIST_PAGE_SIZE: 50,
  AUDIT_COUNT_CAP: 10000,
  REPORT_DETAILS_MAX: 1000,
  REPORT_EVIDENCE_MAX: 4000,
  REPORT_LIST_PAGE_SIZE: 25,
  DECLINE_COOLDOWN_DAYS: 30,

  // ---- Mensageria E2EE (Fase 3d/3e — docs/PLANO_FASE3_MENSAGERIA.md,
  // seção "Requisito novo 1 e 2" acrescentada em 2026-09-25) ----
  // Texto puro só existe DECIFRADO no navegador — o servidor nunca vê o
  // corpo da mensagem. MESSAGE_MAX_LENGTH é o limite de caracteres do
  // texto claro, aplicado só no cliente antes de cifrar (documentado
  // aqui para existir uma única fonte da verdade do número, igual ao
  // resto do arquivo). MESSAGE_CIPHERTEXT_MAX é o limite que o SERVIDOR
  // de fato aplica (bytes base64url do resultado do AES-GCM, incluindo a
  // tag de 16 bytes) e também é o CHECK de sql/009_messaging.sql.
  MESSAGE_MAX_LENGTH: 2000,
  MESSAGE_CIPHERTEXT_MAX: 12000,
  MESSAGE_PAGE_SIZE: 30,
  KDF_MIN_ITERATIONS: 600000,
  MESSAGING_PUBLIC_KEY_MIN_LEN: 40,
  MESSAGING_PUBLIC_KEY_MAX_LEN: 200,
  MESSAGING_SALT_MIN_LEN: 16,
  MESSAGING_SALT_MAX_LEN: 64,

  // Silenciamento progressivo (Requisito novo 2): até MESSAGE_BURST_MAX
  // mensagens dentro de MESSAGE_BURST_WINDOW_SECONDS são permitidas; ao
  // ultrapassar, o remetente é silenciado por MESSAGE_MUTE_BASE_MINUTES,
  // e cada reincidência (voltar a estourar o limite depois de já ter
  // sido silenciado) multiplica a duração por MESSAGE_MUTE_MULTIPLIER —
  // ver a função apply_message_penalty em sql/009_messaging.sql, que é a
  // autoridade real (estado persistido no servidor, nunca no cliente).
  MESSAGE_BURST_MAX: 10,
  MESSAGE_BURST_WINDOW_SECONDS: 60,
  MESSAGE_MUTE_BASE_MINUTES: 30,
  MESSAGE_MUTE_MULTIPLIER: 3,
};

// Atualize sempre que docs/TERMOS_DE_USO.md ou
// docs/POLITICA_DE_PRIVACIDADE.md mudar de forma material — e replique em
// frontend/index.html (texto fixo, sem template de servidor).
export const LEGAL_VERSIONS = {
  TERMS: '2026-09-25',
  PRIVACY: '2026-10-08',
};

export const RATE_LIMITS = {
  // Processo seletivo (selectionService.js): por perfil. Começar é raro; salvar etapa acontece várias vezes; enviar, poucas.
  SELECTION_START: { MAX_ATTEMPTS: 6, WINDOW_SECONDS: 3600 },
  SELECTION_SAVE: { MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 },
  SELECTION_SUBMIT: { MAX_ATTEMPTS: 8, WINDOW_SECONDS: 3600 },
  SELECTION_APPEAL: { MAX_ATTEMPTS: 3, WINDOW_SECONDS: 86400 },
  SELECTION_TRIAGE: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 },
  // Direitos do titular (privacyService.js): exportar é raro; o pedido de exclusão é idempotente; a diretoria conclui em lote.
  PRIVACY_EXPORT: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 },
  PRIVACY_REQUEST: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 },
  PRIVACY_ADMIN: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 },
  SELECTION_DECIDE: { MAX_ATTEMPTS: 200, WINDOW_SECONDS: 3600 },
  LOGIN: { MAX_ATTEMPTS: 8, WINDOW_SECONDS: 900 },
  // Achado M2 da auditoria de 2026-09-25: LOGIN acima só limita por e-mail,
  // sem teto agregado nem por IP — alguém pode rotacionar e-mails contra
  // uma única origem sem nunca bater o limite por-conta. LOGIN_IP é por IP de
  // origem (CF-Connecting-IP), mais folgado que o por-e-mail porque um IP pode
  // ser compartilhado (NAT/wifi de campus) por vários membros reais.
  // LOGIN_GLOBAL é um LIMIAR de falhas de credencial na plataforma inteira, não
  // um teto que barra sozinho: acima dele valem os limites de LOGIN_HARDENED
  // (por e-mail e por IP) até a janela virar — assim um ataque distribuído não
  // tranca o login de quem está dentro dos próprios limites.
  LOGIN_GLOBAL: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 900 },
  LOGIN_IP: { MAX_ATTEMPTS: 15, WINDOW_SECONDS: 900 },
  LOGIN_HARDENED: { EMAIL_MAX_ATTEMPTS: 4, IP_MAX_ATTEMPTS: 6 },
  REGISTER: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 },
  // Cancelar a inscrição em um evento (por pessoa): quem se inscreve e cancela em loop não enche a tabela de
  // auditoria nem invalida o cache de eventos sem parar. 20/h cobre um engano e a correção com folga.
  EVENT_CANCEL: { MAX_ATTEMPTS: 20, WINDOW_SECONDS: 3600 },
  CONFIRM_EMAIL: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 900 },
  RESET_REQUEST: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 },
  RESET_CONFIRM: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 900 },
  REGISTER_GLOBAL: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 },
  RESET_REQUEST_GLOBAL: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 },
  // Uso normal é um punhado de pedidos de conexão no total, não por dia —
  // limite dimensionado para uma liga pequena (revisão de segurança da
  // Fase 3, achado #4), não para uma rede social genérica.
  CONNECTION_REQUEST: { MAX_ATTEMPTS: 8, WINDOW_SECONDS: 604800 },
  REPORT: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 86400 },
  // Envio de proposta (por pessoa): uso normal é uma ou poucas propostas; 10/h cobre correções de rascunho.
  PROPOSAL_SUBMIT: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 },
  // Publicação/rotação de chave de mensageria — não é o rate limit de
  // ENVIO de mensagem (esse é o silenciamento progressivo, ver LIMITS
  // acima e apply_message_penalty).
  KEY_PUBLISH: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 86400 },
  // Fase 2 — camadas por IP além das por conta e globais já existentes.
  // IP compartilhado (NAT de campus) é comum, então os tetos são folgados
  // para uso legítimo e curtos para força bruta.
  // 40/h: uma turma ou evento atrás do mesmo NAT se cadastra junta sem barrar;
  // um script, que faz centenas, é barrado (e o teto global continua valendo).
  REGISTER_IP: { MAX_ATTEMPTS: 40, WINDOW_SECONDS: 3600 },
  RESET_REQUEST_IP: { MAX_ATTEMPTS: 40, WINDOW_SECONDS: 3600 },
  // Login rápido com Google e Apple (socialAuthService.js, sql/063). Por IP, com a mesma folga do NAT de campus.
  SOCIAL_START_IP: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 900 },
  SOCIAL_LOGIN_IP: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 900 },
  // Verificação em duas etapas (mfaService.js).
  MFA_VERIFY: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 900 },
  MFA_VERIFY_IP: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 900 },
  MFA_ENROLL: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 },
  // Consultas ao cache semântico da IA (acerto não gasta cota, então tem teto próprio).
  AI_CACHE_LOOKUP: { MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 },
  // Guia (guia da plataforma). Resposta por regra não gasta IA, então o teto é
  // por hora e não por cota: 60 mensagens/h por pessoa logada; sem login, por
  // IP (NAT de campus é comum, então 30/h dá para uma turma conversar).
  ASSISTANT_CHAT: { MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 },
  ASSISTANT_CHAT_IP: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 },
  ASSISTANT_FEEDBACK: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 },
  ASSISTANT_REINDEX: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 },
  // Prévia de IA do visitante (Guia híbrida): 5 tentativas por dia por IP (chave = hash do IP + sal). No Neon, não no
  // KV: o KV gratuito só aceita 1.000 gravações por dia.
  LIA_VISITOR_AI_IP: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 86400 },
  // Gestão (confirmar cadastro, novos códigos, reautenticação): bucket separado
  // do MFA_VERIFY, para o login legítimo não ser travado por quem gerencia.
  MFA_MANAGE: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 900 },
  MFA_DISABLE: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 },
  MFA_ADMIN_RESET: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 },
};

export const GENERIC_ERROR_MESSAGE = 'Não foi possível concluir a operação. Tente novamente em instantes.';
export const GENERIC_AUTH_FAILURE_MESSAGE = 'E-mail ou senha inválidos, ou conta ainda não confirmada.';

// Fase 2 — Dados & Presença (docs/PLANO_FASES_2_3_4.md, Contratos 1 e 2).
// Acrescentado por Object.assign num bloco próprio, no fim do arquivo, para
// não reformatar os objetos acima (arquivo compartilhado com a Equipe 3).
Object.assign(LIMITS, {
  // Simulados: 0 ≤ acertos ≤ total ≤ LEARN_QUIZ_MAX_TOTAL (mesmo teto do
  // CHECK learning_attempts_score_coherence em sql/012_learning.sql).
  LEARN_QUIZ_MAX_TOTAL: 500,
  // Duração de uma atividade: 24 h é folga de sobra para um simulado
  // deixado aberto; acima disso é dado corrompido/forjado (mesmo CHECK no banco).
  LEARN_DURATION_MAX_SECONDS: 86400,
  LEARN_LIST_MAX_ITEMS: 20,       // topics
  // Reagentes: a bancada do laboratório envia até 30 espécies por formulação
  // (chaves internas como AcidoSalicilico_s) — integração Fase 2 × Fase 4.
  LEARN_REAGENTS_MAX_ITEMS: 30,
  LEARN_LIST_ITEM_MAX: 80,        // caracteres por tópico/reagente
  LEARN_PRODUCT_MAX: 120,
  LEARN_OBSERVATION_MAX: 500,
  LEARN_DETAILS_MAX_BYTES: 8192,  // details serializado (CHECK no banco)
  ATTENDANCE_SEARCH_MIN: 2,
  ATTENDANCE_SEARCH_MAX: 100,
  ATTENDANCE_SEARCH_LIMIT: 50,
  ATTENDANCE_LIST_LIMIT: 500,     // inscritos de um evento de uma vez (lista/CSV)
  ATTENDANCE_EVENTS_LIMIT: 50,
  ATTENDANCE_BADGES_MAX: 200,     // crachás por impressão em lote
});

Object.assign(RATE_LIMITS, {
  // Gravações de aprendizagem, por perfil. Um simulado leva minutos; 120/h
  // cobre quem faz vários seguidos e ainda barra um script inflando o
  // próprio desempenho ou a tabela.
  LEARN_SUBMIT: { MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 },
  LEARN_LAB: { MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 },
  // Check-in pelo terminal fiscal, por admin: uma portaria cheia faz um
  // check-in a cada poucos segundos — 900/h fica bem acima disso e ainda
  // limita um token de admin vazado usado para varrer assinaturas de QR.
  ATTENDANCE_CHECKIN: { MAX_ATTEMPTS: 900, WINDOW_SECONDS: 3600 },
});

export const LEARNING_MODULES = ['farmacologia', 'toxicologia', 'clinica', 'laboratorio', 'anatomia', 'laminas'];
export const LEARNING_QUIZ_MODULES = ['farmacologia', 'toxicologia', 'anatomia', 'laminas'];
export const ATTENDANCE_CHECKIN_METHODS = ['qr', 'manual', 'lista'];
// Status em que o terminal fiscal aceita check-in (o gatilho do banco
// aplica a mesma regra à inscrição criada na porta).
export const ATTENDANCE_OPEN_STATUSES = ['published', 'in_progress'];

// Fase 3 — IA na Worker (Groq) e clínica virtual (docs/PLANO_FASES_2_3_4.md,
// Contrato 2, e docs/FASE_3_IA_CLINICA.md). Todo número de custo/abuso da IA
// mora aqui, numa fonte só, para o responsável ajustar sem caçar no código.
export const AI_FEATURE = {
  CHAT: 'chat',
  EVALUATE: 'evaluate',
  GENERATE_CASE: 'generate_case',
  LAB_PRECEPTOR: 'lab_preceptor',
  ASSISTANT: 'assistant',
  HEALTH: 'health',
  // Agentes de IA (ADR 0007). O paciente virtual (agent_patient) ainda não tem cota: está em rascunho.
  AGENT_TUTOR: 'agent_tutor',
  AGENT_CURATOR: 'agent_curator',
  // Triagem do processo seletivo (resumo para a comissão; não passa por cota de pessoa: quem aciona é a comissão).
  SELECTION_TRIAGE: 'selection_triage',
};

// Cota diária POR PESSOA (janela de 24 h do rate_limit_buckets), por recurso
// e papel. Visitante tem cota menor (decisão do responsável: IA para todos os
// logados, com cota diária).
// Calibração atual (12/10/2026, medida em produção): 4 membros, 1 administrador
// e 3 visitantes; o MAIOR consumo de IA em um dia foi ~6,8 mil tokens, contra o
// orçamento de AI_DAILY_TOKEN_BUDGET (450 mil): ~1,5%. As cotas anteriores
// (chat 40, Guia 25...) foram dimensionadas para ~25 pessoas ativas e ficaram
// apertadas demais para o uso real. Decisão do dono: ser GENEROSO com os
// membros e deixar o orçamento global de tokens (AI_DAILY_TOKEN_BUDGET) e o
// disjuntor AI_GLOBAL_DAILY_MAX como freio de verdade. Se a comunidade crescer
// (uma troca de chat gasta ~1,2 mil tokens), reduza estes números ou aumente o
// orçamento; admin ~2x o membro. Visitante NÃO mudou (a Guia dele é a prévia
// própria, com limite por IP; aqui a cota da Guia de visitante é 0).
export const AI_QUOTAS = {
  chat: { visitor: 15, member: 100, admin: 200 },
  evaluate: { visitor: 5, member: 25, admin: 50 },
  generate_case: { visitor: 2, member: 10, admin: 20 },
  lab_preceptor: { visitor: 10, member: 80, admin: 160 },
  // Guia: só a pergunta SEM intenção conhecida chega à IA (o resto é regra, sem custo).
  // Cotas generosas (2026-10-20): quem tem login (inclusive candidato do processo seletivo, que é visitante) conversa à vontade;
  // quem NÃO tem login recebe só a base fixa. O disjuntor global de tokens continua sendo o freio de verdade.
  assistant: { visitor: 40, member: 200, admin: 400 },
  // Agentes (ADR 0007). O visitante não tem agente (a API recusa); o número só valeria se um dia tivesse.
  agent_tutor: { visitor: 5, member: 30, admin: 100 },
  agent_curator: { visitor: 0, member: 0, admin: 40 },
};
export const AI_QUOTA_WINDOW_SECONDS = 86400;

// Disjuntor global de custo: teto de chamadas à IA somando TODA a
// plataforma em 24 h. Protege o pool de chaves (e a conta) de um abuso
// distribuído entre muitas contas que ficaria abaixo de cada cota individual.
export const AI_GLOBAL_DAILY_MAX = 3000;

// Fatia dos visitantes no disjuntor global (SEC-05): o resto fica reservado a membros e administradores,
// para que contas novas e abertas não esgotem a IA da liga antes de quem é membro.
export const AI_VISITOR_SHARE_PCT = 30;
export const AI_VISITOR_DAILY_MAX = Math.floor((AI_GLOBAL_DAILY_MAX * AI_VISITOR_SHARE_PCT) / 100);

// Orçamento de TOKENS por dia (janela móvel de 24 h, só o Groq): ~75% do teto
// gratuito (~600 mil nos três modelos), deixando folga para picos e para a
// janela móvel do provedor. Passou disso, o orquestrador não chama o provedor
// (usa o cache, ou avisa que a IA volta amanhã). Ajustável sem deploy pela
// variável AI_DAILY_TOKEN_BUDGET.
export const AI_DAILY_TOKEN_BUDGET = 450000;
export const AI_BUDGET_REFRESH_MS = 30000; // reconsulta o uso a cada 30 s por instância

// Modelo da Guia do MEMBRO (feature 'assistant'; ai/modelTier.js). Por padrão a Guia usa o modelo rápido
// (GROQ_MODEL_FAST, gpt-oss-20b); com FOLGA ela sobe para o modelo inteligente (GROQ_MODEL_SMART, gpt-oss-120b),
// que responde melhor. "Folga" = as DUAS condições valem ao mesmo tempo:
//   - uso de tokens das últimas 24 h (todos os modelos) abaixo de SMART_BELOW_BUDGET_PCT % do orçamento
//     (AI_DAILY_TOKEN_BUDGET): o disjuntor do dia está longe;
//   - uso do próprio modelo inteligente nas últimas 24 h abaixo de SMART_MODEL_DAILY_TOKENS_MAX tokens
//     (o Groq gratuito dá ~200 mil/dia por modelo; 150 mil deixa ~25% de margem para o avaliador, o gerador
//     de casos e o preceptor do laboratório, que também usam o 120B).
// Falha ao medir = modelo rápido. Para voltar ao 20B sempre: SMART_BELOW_BUDGET_PCT: 0.
export const AI_MODEL_TIER = {
  SMART_BELOW_BUDGET_PCT: 50,
  SMART_MODEL_DAILY_TOKENS_MAX: 150000,
};

// Cache semântico (pg_trgm). Só pergunta genérica, sem dado pessoal.
// Perguntas CURTAS e conceituais: texto longo pode carregar dado pessoal ou
// instruções para a IA, e a resposta guardada é lida por outras pessoas.
export const AI_CACHE = {
  SIMILARITY: 0.85,        // acerto normal
  STALE_SIMILARITY: 0.8,   // aproximado, só quando o provedor está indisponível (mesmas guardas)
  LENGTH_RATIO_MIN: 0.75,  // pergunta parecida precisa ter tamanho parecido (cauda de instrução não passa)
  TTL_DAYS: 7,
  QUESTION_MIN: 8,
  QUESTION_MAX: 150,       // acima disso NÃO é cacheável (não é truncado)
  ANSWER_MAX: 8000,
  MAX_ROWS_PER_FEATURE: 2000,
};

// Alertas por e-mail aos administradores (cron diário, maintenance.js).
export const AI_ALERTS = {
  BUDGET_PCT: 70,           // tokens do dia acima de 70% do orçamento (SEC-05: avisa com folga antes do teto do Groq)
  HIT_RATE_MIN_PCT: 30,     // taxa de acerto do cache abaixo disto por 3 dias
  HIT_RATE_DAYS: 3,
  RATE_LIMITED_MAX_PCT: 5,  // mais de 5% das chamadas com 429
  MIN_CALLS: 20,            // amostra mínima para um alerta fazer sentido
};

// Teste de saúde das chaves (painel admin): cada execução faz uma chamada
// por chave ao Groq, então também tem limite, mesmo sendo só para admin.
export const AI_HEALTH_RATE_LIMIT = { MAX_ATTEMPTS: 20, WINDOW_SECONDS: 3600 };

export const AI_LIMITS = {
  QUESTION_MAX: 500,          // pergunta ao paciente / ao preceptor do laboratório
  HISTORY_MAX_TURNS: 8,       // turnos de histórico enviados ao modelo
  HISTORY_TURN_MAX: 500,      // caracteres por turno de histórico (o excesso é cortado)
  CONTEXT_MAX_BYTES: 4096,    // contexto do caso (paciente) / da bancada (laboratório)
  ANSWER_KEY_MAX_BYTES: 4096, // gabarito enviado pelo cliente (casos embutidos/gerados)
  ATTENDANCE_TEXT_MAX: 2000,  // diagnóstico e conduta do estudante
  ATTENDANCE_LIST_MAX: 30,    // exames solicitados / perguntas feitas
  TOPIC_MIN: 3,
  TOPIC_MAX: 200,             // tema pedido para gerar um caso
  CASE_ID_MAX: 80,
  SYNTH_TERM_MIN: 3,
  SYNTH_TERM_MAX: 60,
  LIBRARY_MAX: 100,           // casos devolvidos pela biblioteca
  PENDING_MAX: 50,            // casos na fila de moderação
  REPLY_MAX: 2000,            // fala do paciente / resposta do preceptor (o excesso é cortado)
};

// Onda 3.5 (A.2) — telemetria anônima do Atlas 3D (sql/014_atlas_telemetry.sql).
// Cada evento só pode levar as chaves listadas aqui, com o tipo indicado
// ('n' número, 's' texto curto, 'b' booleano); o resto é descartado.
export const ATLAS_TELEMETRY = {
  BATCH_MAX: 50,
  SESSION_ID_RE: /^[A-Za-z0-9_-]{8,40}$/,
  SID_RE: /^[A-Za-z0-9:_.-]{1,120}$/,
  TEXT_MAX: 120,
  RETENTION_DAYS: 90,
  EVENTS: {
    app_open: { mode: 's', viewport: 's', offline: 'b' },
    structure_view: { source: 's' },
    quiz_finish: { correct: 'n', total: 'n', system: 's' },
    search: { len: 'n', results: 'n' },
    error_js: { code: 's', message: 's' },
    session_end: { durationS: 'n', views: 'n' },
  },
  STATS_DAYS: [7, 30],
};

Object.assign(RATE_LIMITS, {
  // Um lote a cada 30 s por aba aberta, mais o envio ao fechar: 240/h por perfil.
  ATLAS_TELEMETRY: { MAX_ATTEMPTS: 240, WINDOW_SECONDS: 3600 },
  ATLAS_TELEMETRY_STATS: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 },
});

// ---- Guia: RAG, feedback e moderação (sql/020-022; ADR 0004 e 0005) ----
// Embedding via Workers AI. A dimensão está no SQL (vector(1024)): trocar de modelo exige nova migração.
export const EMBEDDING_MODEL = '@cf/baai/bge-m3';
export const EMBEDDING_DIM = 1024;
export const RAG = {
  TOP_K: 4,                 // trechos que entram no prompt
  CANDIDATES: 8,            // candidatos de cada busca (vetor e trigramas) antes de fundir
  // Calibrado no golden set (test/ragEval.test.js): o maior score de trigramas de uma pergunta
  // sem resposta na base é 0,317 ("quanto custa a mensalidade"); com 0,12 ela devolvia trechos.
  // Com 0,33 o negativo sai vazio e o recall@4 cai de 11/14 para 5/14 (busca só por trigramas).
  MIN_TRIGRAM_SCORE: 0.33,  // similaridade mínima de trigramas (piso por lista, antes da fusão)
  MIN_VECTOR_SCORE: 0.45,   // similaridade de cosseno mínima
  RRF_K: 60,                // constante da fusão por posição (Reciprocal Rank Fusion)
  EMBED_BATCH: 16,          // textos por chamada ao modelo na reindexação
  CONTEXT_CHARS: 900,       // máximo de caracteres de cada trecho no prompt
};

// ---- Guia híbrida (flag lia_hibrida_enabled, docs/lia/PLANO.md §"Desenho híbrido") ----
// RAG para recall + árvore de seções (assistant/tree.js) para decidir e ler + guarda de intenção +
// resposta extrativa para quem não usa IA. Nada daqui vale com a flag desligada.
export const TREE = {
  CANDIDATES: 8,            // candidatos do RAG que a árvore recebe (em vez dos 4 de RAG.TOP_K)
  MAX_SECTIONS: 4,          // seções que o modelo pode escolher (o mesmo teto de RAG.TOP_K)
  TIMEOUT_MS: 6000,         // a chamada de escolha é curta; passou disso, vale o resultado do RAG
  SUMMARY_MAX: 120,         // resumo de uma linha de cada seção
  OUTLINE_MAX_CHARS: 7000,  // teto do resumo da árvore enviado ao modelo (candidatas primeiro, com resumo)
  VISITOR_SNIPPET_MAX: 600, // resposta extrativa: trecho devolvido a quem não usa IA
};

// ---- Prévia de IA para visitante (flag lia_visitor_ai_enabled; docs/lia/PLANO.md) ----
// Só Workers AI (env.AI): NUNCA passa pelo Groq nem pelo orquestrador, para não tirar cota dos membros.
// Neurons: plano gratuito da Cloudflare dá 10.000/dia; o livro-caixa (services/neuronLedger.js) é aproximado.
// Ajuste SEM deploy de código: LIA_VISITOR_MODEL e LIA_VISITOR_NEURON_CAP são variáveis do Worker (painel da
// Cloudflare > Workers > Settings > Variables, ou wrangler.toml); valem a partir da próxima requisição.
export const LIA_VISITOR = {
  MODEL: '@cf/google/gemma-4-26b-a4b-it', // padrão; sobrescrito por env.LIA_VISITOR_MODEL
  NEURON_CAP: 3000,         // neurons/dia que a prévia pode gastar; sobrescrito por env.LIA_VISITOR_NEURON_CAP
  DAY_TOTAL_LIMIT: 8500,    // só há prévia com o total do dia abaixo disso (reserva para resumos e embeddings)
  CACHE_TTL_SECONDS: 604800, // resposta de IA a pergunta cacheável, compartilhada entre visitantes: 7 dias
  MAX_TOKENS: 300,
  TEMPERATURE: 0.2,
  TIMEOUT_MS: 12000,
  CONTEXT_CHUNKS: 3,        // melhores trechos do RRF (sem a etapa de árvore, para poupar neurons)
  // Deriva da cota de membro (AI_QUOTAS.assistant.member): o convite nunca diverge do número real.
  CTA_TEXT: 'Membros têm histórico, ' + AI_QUOTAS.assistant.member + ' perguntas por dia e respostas mais completas. Crie sua conta.',
  CTA_URL: '/#cadastro',
};

// ---- Workers AI como reserva do Groq (flag workersai_fallback; docs/planos/IA-PROPRIA.md) ----
// Entra no orquestrador quando o Groq está fora ou o orçamento de tokens do dia acabou, antes da NVIDIA, para todos
// os recursos (Guia, tutor, preceptor, casos, triagem). Teto PRÓPRIO de neurons por dia (escopo 'reserva' do
// livro-caixa) e só com o total do dia abaixo de DAY_TOTAL_LIMIT, para não tirar a prévia do visitante nem os
// embeddings da busca. Ajuste sem deploy: WORKERS_AI_FALLBACK_MODEL e WORKERS_AI_FALLBACK_NEURON_CAP.
export const WORKERS_AI_FALLBACK = {
  MODEL: '@cf/google/gemma-4-26b-a4b-it', // o mesmo da Lia do visitante, já validado em produção
  NEURON_CAP: 4000,
  DAY_TOTAL_LIMIT: 9500,
  TIMEOUT_MS: 30000,
};

// Neurons por milhão de tokens (developers.cloudflare.com/workers-ai/platform/pricing, 2026-10-11).
export const NEURON_RATES = {
  GEMMA_INPUT: 9091,
  GEMMA_OUTPUT: 27273,
  EMBEDDING_INPUT: 1075,    // bge-m3
};

export const FEEDBACK = {
  COMMENT_MAX: 500,
  RATINGS: ['up', 'down'],
  CATEGORIES: ['incorreta', 'incompleta', 'confusa', 'ofensiva', 'outra'],
  STATUSES: ['new', 'reviewed', 'dismissed'],
  PAGE_SIZE: 25,
  ANONYMIZE_AFTER_DAYS: 90,   // comentário: texto apagado (comment = NULL); sem hash
  PURGE_AFTER_DAYS: 365,      // registro removido
};

export const MODERATION = {
  MAX_LEVEL: 3,
  DECAY_DAYS: 30,             // -1 nível a cada 30 dias sem incidente
  SUSPENSION_HOURS: 24,
  REDEEM_RETRY_SECONDS: 3600, // nova tentativa de redenção após 1 h
  REDEEM_MIN_CHARS: 40,
  REDEEM_MAX_CHARS: 600,
  PAGE_SIZE: 25,
};

// Séries do Início (timeseriesService.js). 6m são 6 buckets mensais (mês corrente incluso).
// study_hours = soma de learning_attempts.duration_seconds em horas (2 casas).
export const TIMESERIES = {
  RANGES: {
    '30d': { granularity: 'day', count: 30 },
    '90d': { granularity: 'day', count: 90 },
    '6m': { granularity: 'month', count: 6 },
    '12m': { granularity: 'week', count: 52 },
  },
  DEFAULT_RANGE: '30d',
  METRICS: ['activity', 'events', 'learning', 'tasks', 'study_hours'],
  DEFAULT_METRIC: 'activity',
  CACHE_TTL_SECONDS: 300,
};

// ---- Guia: feedback (D2), painel de satisfação e reindexação da base (D1) ----
// Página e comentário usam FEEDBACK (acima). Aqui só o que o painel e a reindexação precisam.
export const FEEDBACK_STATS = {
  DAYS_DEFAULT: 30,   // janela padrão do painel de satisfação
  DAYS_MAX: 365,      // janela máxima aceita na consulta agregada
  LIST_MAX: 100,      // teto de itens por página na lista do admin
};

Object.assign(RATE_LIMITS, {
  // Reindexação reescreve kb_chunks e gasta embeddings: uma por minuto, na instância toda.
  // (ASSISTANT_REINDEX, de 5/h, continua valendo para o que já existia; não é usado aqui.)
  ASSISTANT_REINDEX_MINUTE: { MAX_ATTEMPTS: 1, WINDOW_SECONDS: 60 },
});

// ---- Guia: retenção de mensagens e incidentes (ADR 0005; limpeza em maintenance.js) ----
// Comentário e avaliação usam FEEDBACK (acima). Pelo CASCADE de sql/021, a avaliação sai junto
// com a resposta da Guia a que se refere (ASSISTANT_MESSAGES), antes dos 365 dias de FEEDBACK.
export const ASSISTANT_RETENTION = {
  MESSAGES_PURGE_AFTER_DAYS: 180,   // resposta registrada da Guia (assistant_messages)
  INCIDENTS_PURGE_AFTER_DAYS: 365,  // incidente de moderação, sem texto (assistant_incidents)
};

// ---- Séries do Início: rate limit por perfil (revisão de segurança, S2) ----
// Cada chamada conta, inclusive cache hit. Sem KV (staging) uma chamada faz 8
// consultas ao banco, e o plano gratuito do KV aceita 1.000 escritas por dia:
// um membro em loop esgotaria os dois. A chave é a sessão (profileId), nunca IP.
Object.assign(RATE_LIMITS, {
  TIMESERIES: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 },
  DASHBOARD_SERIES: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 },
});

// ---- Proxies de moléculas (Laboratório e Atlas): limite por perfil, só em falha de cache (F-008) ----
// Conta no Neon (enforceRateLimit), nunca em KV. Cache hit não gasta o limite; o visitante recém-criado
// tem a metade do membro, pois é quem mais serve de amplificador para PubChem, EBI e RCSB.
Object.assign(RATE_LIMITS, {
  MOLECULE_PROXY_MEMBER: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 600 },
  MOLECULE_PROXY_VISITOR: { MAX_ATTEMPTS: 20, WINDOW_SECONDS: 600 },
});

// ---- Guia: moderação sob concorrência e abuso (juiz LLM e redenção) ----
// Limites por perfil, via enforceRateLimit. Estourar o juiz não derruba o chat: segue só pelos termos.
Object.assign(RATE_LIMITS, {
  ASSISTANT_JUDGE: { MAX_ATTEMPTS: 20, WINDOW_SECONDS: 3600 },       // julgamentos de ofensa pelo LLM
  ASSISTANT_REDEEM_TRY: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 },  // pedidos de redenção (qualquer desfecho)
});
Object.assign(MODERATION, {
  REDEEM_ACCEPTED_MAX: 3,          // redenções ACEITAS por pessoa na janela abaixo (conta em audit_logs)
  REDEEM_ACCEPTED_WINDOW_DAYS: 30,
});

// ---- Guia: revisão final da moderação (lote do decaimento diário) ----
// O job diário (maintenance.js) processa no máximo este tanto de pessoas por execução, as de relógio
// mais antigo primeiro. O que sobrar fica para o dia seguinte.
Object.assign(MODERATION, {
  DECAY_BATCH_SIZE: 500,
});

// Biblioteca LAIFT: limites de taxa definidos em library/limits.js
Object.assign(RATE_LIMITS, LIBRARY_RATE_LIMITS);

// ---- Agentes de IA (ADR 0007; alfa). Tudo atrás das flags de sql/035 (nascem desligadas). ----
// Chamadas por hora e por pessoa, ANTES dos guardrails (recusa também gasta o teto: sondar recusas não sai de graça).
// Visitante não tem agente; o número existe só para a tabela ficar completa.
Object.assign(RATE_LIMITS, {
  AGENTS_INVOKE: { MAX_ATTEMPTS: 40, WINDOW_SECONDS: 3600, BY_ROLE: { visitor: 10, member: 40, admin: 120 } },
});

// Retenção do processo seletivo (LGPD: não guardar além da necessidade; limpeza em services/selectionRetentionService.js).
export const SELECTION_RETENTION = {
  RETAIN_MONTHS: 12,    // inscrição em estado final: depois disso, anonimiza (e apaga os eventos)
  DRAFT_IDLE_DAYS: 60,  // rascunho sem atividade vira 'expired'
  BATCH_SIZE: 200,      // linhas por tarefa e por execução do cron (cabe no limite de subrequests do Worker)
};

export const AGENTS = {
  API_VERSION: 'agents/v1-alpha',
  FLAG: 'agents_enabled',
  TRACE_RETENTION_DAYS: 90,   // agent_traces (sql/035; limpeza em maintenance.js)
  MODULE_MAX: 40,             // módulo e tema do contexto: texto curto saneado
  TOPIC_MAX: 120,
  SOURCES_MAX: 3,
  COLETA_MAX: 2,              // X4: trechos das coletas do módulo em uso, além dos artigos da Biblioteca
  TRECHO_MAX: 800,            // caracteres do trecho da coleta que vão ao prompt (como dado, não instrução)             // artigos publicados da Biblioteca, lista permitida de citações
  MEMORY_CONTEXT: false,      // reservado (a memória é controlada por MEMORY e por memory_enabled; ver memory/service.js)
};

// ---- Memória de estudo (ADR 0007; banco laift-memory; opt-in, apagável, só maiores de 18 anos) ----
// Limites por pessoa e janela, via enforceRateLimit. A versão da finalidade fica AQUI: mudou o texto do consentimento,
// aumente PURPOSE_VERSION e a leitura de todo mundo fecha até um novo aceite (e atualize o rascunho em docs/).
Object.assign(RATE_LIMITS, {
  MEMORY_READ: { MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 },
  MEMORY_WRITE: { MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 },
  MEMORY_CONSENT: { MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 },
  MEMORY_EXPORT: { MAX_ATTEMPTS: 5, WINDOW_SECONDS: 86400 },
  // Revogar e apagar (item/tudo) NÃO usam os limites acima: ninguém pode ficar impedido de apagar o próprio dado. Este teto
  // existe só contra abuso extremo (martelar o banco de memória).
  MEMORY_ERASE: { MAX_ATTEMPTS: 200, WINDOW_SECONDS: 3600 },
});

export const MEMORY = {
  FLAG: 'memory_enabled',
  PURPOSE_VERSION: 'memoria-2026-10-v1',
  MAX_ITEMS: 60,               // teto por pessoa (também no gatilho do banco)
  READ_LIMIT: 8,               // itens que o tutor recebe
  READ_TIMEOUT_MS: 1200,       // leitura no tutor: passou disto, segue SEM memória
  CACHE_TTL_MS: 5 * 60 * 1000, // cache dos itens por pessoa, na memória do isolate (o consentimento NUNCA é cacheado)
  CACHE_MAX_ENTRIES: 200,
  RETENTION_UNUSED_DAYS: 180,  // sem uso
  RETENTION_MAX_MONTHS: 12,    // teto absoluto desde a criação
  PURGE_DRAIN_BATCH: 10,       // pessoas por drenagem da fila no cron (1 transação em lote; pior caso ~2 por pessoa)
  PURGE_OPPORTUNISTIC_BATCH: 3,
  SWEEP_MAX_PROFILES: 150,     // consentimentos verificados por varredura (CPU do plano gratuito, ~40 µs por HMAC); acima disso a varredura é particionada por dia
  SWEEP_VERIFY_CHUNK: 100,     // pessoas por transação ao marcar `verified_at`
  SIGNAL_TOPICS_MAX: 5,        // temas por sinal
  KEY_MIN_LENGTH: 32,          // MEMORY_SUBJECT_KEY
};

// ---- Simulação clínica com pacientes variados (ADR 0009; flag clinical_sim_enabled, DESLIGADA) ----
// A simulação só liga com revisor clínico definido (docs/agentic-layer.md, seção 4). Cota e limite de taxa são os do
// chat e da avaliação clínicos: a simulação é parâmetro novo das actions existentes, não recurso novo.
export const SIM_VERSION = 'sim-v1';

export const SIM_LIMITS = {
  FLAG: 'clinical_sim_enabled',
  KNOWN_VERSIONS: [SIM_VERSION],
  SEED_MAX: 2147483647,        // semente inteira de 0 a 2^31-1 (cabe em operações de 32 bits)
  ELAPSED_SECONDS_MAX: 21600,  // 6 h de relógio do caso
  EVENTS_MAX: 30,              // eventos de estado enviados pelo cliente (ex.: exame solicitado)
  EVENT_RE: /^[a-z0-9][a-z0-9_:.-]{0,59}$/,
  PROFILE_MAX_BYTES: 4096,     // sim_profile (também CHECK da migração 037)
  STAGES_MAX: 6,
  STAGE_NOTE_MAX: 300,
  STAGE_ID_RE: /^[a-z][a-z0-9_]{1,30}$/,
  STAGE_AFTER_MIN_MAX: 240,
  COMPONENT_TEXT_MAX: 400,
  SIM_ID_LENGTH: 12,           // sha256(caseId|seed|version).slice(0, 12)
  CHECKLIST_KEYS: ['semDadoReal', 'gabaritoConferido', 'estagiosPlausiveis', 'linguagemRevisada'],
};

// Pesos da nota em modo simulação (total 100). O modelo só SUGERE cada componente; o servidor limita ao teto, soma e
// aplica os tetos por desfecho (clinicalService.js, OUTCOME_SCORE_CAP).
export const SIM_SCORE_WEIGHTS = Object.freeze({ hipotese: 30, conduta: 30, processo: 20, comunicacao: 20 });

export const SIM_MESSAGES = {
  unavailable: 'A simulação com pacientes variados não está disponível para o seu perfil.',
  adultsOnly: 'A simulação está disponível apenas para maiores de 18 anos.',
  invalidSeed: 'Semente da simulação inválida.',
  invalidVersion: 'Versão da simulação desconhecida. Atualize a página e tente de novo.',
  invalidInput: 'Parâmetros da simulação inválidos.',
  caseNotReady: 'Este caso ainda não foi liberado para simulação.',
  sourceNotAllowed: 'Casos gerados na sessão não podem ser usados na simulação.',
  reviewIncomplete: 'A revisão clínica está incompleta: confirme os 4 itens da lista de conferência.',
  reviewSameAuthor: 'Quem criou o caso não pode aprová-lo. Peça a outra pessoa com permissão de revisão.',
  reviewNoProfile: 'Este caso não tem perfil de simulação; a lista de conferência não se aplica.',
  // Fala do paciente quando o guardrail de saída troca a resposta: continua no personagem (nunca expõe regra nem aviso).
  patientFallback: 'Hum... não sei explicar direito. Pode me perguntar de outro jeito?',
};

// Cargos funcionais (rolesService.js, ADR 0010): conceder e retirar cargo, por admin. Cada escrita já exige
// reautenticação; o teto só barra um script (ou uma sessão de admin roubada) mudando cargos em massa.
export const ROLE_RATE_LIMITS = Object.freeze({
  ROLE_ADMIN_WRITE: Object.freeze({ MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 }),
});

// SEC-02 — reenvio da confirmação de e-mail e teto diário de e-mails transacionais (confirmationService.js).
// O plano gratuito da Brevo envia ~300 e-mails/dia; EMAIL_DAILY_MAX fica em ~80% disso (folga para avisos de
// eventos e alertas aos admins). Pode ser ajustado sem deploy de código pela variável EMAIL_DAILY_MAX do Worker.
// Cadastro, reenvio, aviso de tentativa de cadastro e redefinição de senha somam neste mesmo balde.
export const EMAIL_DAILY_MAX = 240;
// RESET_RESERVE_RATIO: fração do teto que só a redefinição de senha usa (cadastro e reenvio param antes).
export const EMAIL_QUOTA = Object.freeze({ BUCKET: 'EMAIL_DAILY', ID: 'global', WINDOW_SECONDS: 86400, RESET_RESERVE_RATIO: 0.2 });
export const RESEND_RATE_LIMITS = Object.freeze({
  // Intervalo mínimo entre dois reenvios para o mesmo e-mail (o front mostra a contagem).
  RESEND_COOLDOWN: Object.freeze({ MAX_ATTEMPTS: 1, WINDOW_SECONDS: 120 }),
  RESEND_EMAIL: Object.freeze({ MAX_ATTEMPTS: 5, WINDOW_SECONDS: 3600 }),
  // IP compartilhado (NAT de campus): folgado para uma turma, curto para um script.
  RESEND_IP: Object.freeze({ MAX_ATTEMPTS: 20, WINDOW_SECONDS: 3600 }),
  // Aviso "alguém tentou cadastrar seu e-mail" para conta já confirmada: no máximo 1 por dia por e-mail.
  REGISTER_NOTICE: Object.freeze({ MAX_ATTEMPTS: 1, WINDOW_SECONDS: 86400 }),
});

// Endurecimento (SEC-03/04/07). Teto do corpo da requisição (requestBody.js): o padrão cobre qualquer ação comum; só as ações
// que carregam imagem em base64 (limites reais em mediaService.js: avatar 2 MB, capa de evento 5 MB; base64 ~ +33%) têm teto maior.
export const HARDENING_BODY_LIMITS = Object.freeze({
  DEFAULT_BYTES: 64 * 1024,
  UPLOAD_BYTES: Object.freeze({
    apiRegister: 3 * 1024 * 1024,
    apiUpdateMyAvatar: 3 * 1024 * 1024,
    apiAdminUploadEventImage: 7 * 1024 * 1024,
    apiExtratorIndexar: 1024 * 1024, // X4: até 150 trechos de 3,5 mil caracteres por balde
  }),
});

// Limites de escrita por pessoa (enforceRateLimit, janela de 1 h): conservadores para uso humano normal.
export const HARDENING_RATE_LIMITS = Object.freeze({
  FEEDBACK_SUBMIT: Object.freeze({ MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 }),
  TASK_COMMENT: Object.freeze({ MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 }),
  AVATAR_UPDATE: Object.freeze({ MAX_ATTEMPTS: 10, WINDOW_SECONDS: 3600 }),
  PROPOSAL_RESULTS: Object.freeze({ MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 }),
});

// OPS-08 - coleta agregada de erros do navegador (clientErrorService.js; sql/045; docs/erros-frontend.md).
export const CLIENT_ERRORS = Object.freeze({
  BODY_MAX_BYTES: 4096,
  MESSAGE_MAX: 200,
  ROUTE_MAX: 80,
  MAX_ROWS: 2000,
  TOP_LIMIT: 20,
  STATS_DAYS: Object.freeze([1, 7, 30]),
  RETENTION_DAYS: 30,
  RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 20, WINDOW_SECONDS: 3600 }),
});

// Destaques da Liga (highlightsService.js; sql/048; docs/destaques.md): bloco "Na Liga" da tela Início.
export const HIGHLIGHTS = Object.freeze({
  FLAG: 'highlights_enabled',
  KINDS: Object.freeze(['aviso', 'evento', 'edital', 'blog', 'link']),
  VISIBLE_MAX: 8,       // teto de itens visíveis ao mesmo tempo
  TOTAL_MAX: 100,       // teto de linhas na tabela (ativas, ocultas e vencidas)
  TITLE_MAX: 120,
  SUBTITLE_MAX: 160,
  LINK_MAX: 200,
  // Domínios https aceitos no link (hostname exato, minúsculo). A lista vive só no Worker: o CHECK do SQL (048)
  // continua genérico (https, sem usuário/senha) para que ampliar a lista não exija migração.
  LINK_HOSTS: Object.freeze([
    'laift.com.br', 'www.laift.com.br', 'www.instagram.com', 'instagram.com', 'doi.org',
    'www.gov.br', 'www.planalto.gov.br', 'pubmed.ncbi.nlm.nih.gov',
  ]),
  FAR_FUTURE_YEARS: 5,  // data de saída além disto é recusada
  WRITE_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 }),
});

// Mentoria entre membros (mentoringService.js; sql/039; docs/mentoria.md): vínculo mentor-mentorado atrás da flag mentoring_enabled.
export const MENTORING = Object.freeze({
  FLAG: 'mentoring_enabled',
  LIST_MAX: 50,                 // mentores disponíveis por consulta
  OPEN_REQUESTS_MAX: 5,         // pedidos pendentes que a mesma pessoa mentorada mantém ao mesmo tempo
  ACTIVE_MENTORS_MAX: 3,        // mentores ativos por pessoa mentorada
  ACTIVE_MENTEES_MAX: 10,       // mentorados ativos por mentor
  PENDING_INBOX_MAX: 20,        // pedidos pendentes recebidos por mentor, para não virar fila de spam
  DECLINE_COOLDOWN_DAYS: 14,    // depois de recusa, o mesmo par só pode pedir de novo após este prazo
  WRITE_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 }),
  READ_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 }),
});

// Cursos, prova, certificado e requisito de evento (Onda 1 da Educação; sql/056–058; docs/cursos-operacao.md).
// Todas as flags nascem desligadas. A prova é sorteada e corrigida na Worker; o gabarito nunca sai em resposta.
export const COURSES = Object.freeze({
  FLAG: 'courses_enabled',
  CERT_FLAG: 'certificates_enabled',
  PREREQ_FLAG: 'event_prereq_enabled',
  LIST_MAX: 100,                  // cursos por listagem
  SUBMIT_GRACE_SECONDS: 60,       // folga de rede depois do prazo da tentativa
  CERT_PREFIX: 'LAIFT',
  CERT_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', // 32 símbolos, sem 0/O/1/I
  CERT_GROUP: 5,                  // LAIFT-XXXXX-XXXXX = 10 símbolos = 50 bits
  CERT_KEY_DOMAIN: 'laift-certificate-v1',
  REVOKE_REASON_MIN: 5,
  REVOKE_REASON_MAX: 500,
  EVENT_REQUIREMENTS_MAX: 10,
  READ_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 300, WINDOW_SECONDS: 3600 }),
  WRITE_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 120, WINDOW_SECONDS: 3600 }),
  EXAM_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 20, WINDOW_SECONDS: 3600 }),
  ADMIN_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 60, WINDOW_SECONDS: 3600 }),
  VERIFY_IP_RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 30, WINDOW_SECONDS: 600 }),
});

// Extrator de dados, X3 — painel (chaves cifradas, fila de coletas) e Actions com token próprio
// (extratorService.js; extrator/caixa.js; sql/061_extrator.sql; docs/PLANO_EXTRATOR.md).
// PROVEDORES e COLECOES espelham tools/extrator/provedores.json e tools/extrator/colecoes/*.json.
export const EXTRATOR = Object.freeze({
  PROVEDORES: Object.freeze(['groq', 'openrouter', 'gemini', 'workers-ai']),
  COLECOES: Object.freeze(['literatura', 'normas', 'substancias']),
  CHAVE_MIN: 16,
  CHAVE_MAX: 400,
  CHAVES_POR_PROVEDOR: 20,
  URL_MAX: 500,
  URLS_MAX: 50,
  LIMITE_PADRAO: 50,
  LIMITE_MAX: 500,
  FILA_MAX: 20,
  POR_EXECUCAO: 5,
  PEDIDOS_LISTA: 30,
  RODANDO_MAX_HORAS: 6,
  TOKEN_MIN: 32,
  RATE_LIMIT: Object.freeze({ MAX_ATTEMPTS: 30, WINDOW_SECONDS: 3600 }),
  // X4: trechos das coletas na base da Guia, por módulo da plataforma (ids de modulos/shared/catalogo.js).
  MODULOS: Object.freeze(['farmaco', 'toxico', 'lab', 'clinica', 'bulario', 'saude', 'anatomia', 'laminas', 'mapa']),
  TRECHOS_POR_PACOTE: 150, // por balde (coleção/fonte/xx): cabe no corpo e no teto de subrequisições do Worker
  TRECHO_MAX: 3500,
  SECAO_MAX: 200,
});
