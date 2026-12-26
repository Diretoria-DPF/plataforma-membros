/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * handlers.js
 * Equivalente exato de src/Main.gs (Apps Script): a ÚNICA superfície de
 * "funções chamáveis pelo cliente" — cada apiXxx aqui:
 *  1) nunca aceita userId/role/status vindos do cliente como prova de
 *     identidade — sempre resolve a sessão a partir do token opaco;
 *  2) delega a regra de negócio para o service correspondente;
 *  3) captura exceções esperadas (err.expected) e devolve a mensagem ao
 *     cliente; exceções inesperadas são logadas com correlationId e
 *     substituídas por mensagem genérica.
 *
 * API_REGISTRY é a mesma allowlist fechada de src/Main.gs — index.js só
 * invoca uma função se o nome (`action` do corpo da requisição) bater
 * EXATAMENTE com uma chave própria deste objeto (hasOwnProperty, nunca
 * resolução dinâmica contra o escopo global).
 */
import * as S from './security.js';
import * as Logging from './logging.js';
import { GENERIC_ERROR_MESSAGE, RATE_LIMITS, ROLES } from './constants.js';
import * as AuthService from './services/authService.js';
import * as ProfileService from './services/profileService.js';
import * as HomeService from './services/homeService.js';
import * as TimeseriesService from './services/timeseriesService.js';
import * as FeatureFlagService from './services/featureFlagService.js';
import * as MfaService from './services/mfaService.js';
import * as EventService from './services/eventService.js';
import * as ProposalService from './services/proposalService.js';
import * as TaskService from './services/taskService.js';
import * as AdminService from './services/adminService.js';
import * as AuditService from './services/auditService.js';
import * as MediaService from './services/mediaService.js';
import * as ConnectionService from './services/connectionService.js';
import * as ModerationService from './services/moderationService.js';
import * as OrgChartService from './services/orgChartService.js';
import * as MessagingKeyService from './services/messagingKeyService.js';
import * as MessageService from './services/messageService.js';
// Fase 2 — Dados & Presença (docs/PLANO_FASES_2_3_4.md, Contrato 2)
import * as LearningService from './services/learningService.js';
import * as EngagementService from './services/engagementService.js';
import * as LabBoletimService from './services/labBoletimService.js';
import * as AttendanceService from './services/attendanceService.js';
import * as AttendanceOverview from './services/attendanceOverviewService.js';
// Fase 3 — IA (Groq) e clínica virtual
import * as AiService from './services/aiService.js';
import * as ClinicalService from './services/clinicalService.js';
import * as ClinicalSimService from './services/clinicalSimService.js';
// Guia, guia da plataforma (orienta e navega; nunca altera dados)
import * as SelectionService from './services/selectionService.js';
import * as SelectionCommittee from './services/selectionCommitteeService.js';
import * as PrivacyService from './services/privacyService.js';
import * as AssistantService from './services/assistantService.js';
// Guia — feedback das respostas, painel de satisfação, fontes e reindexação (sql/021, sql/020)
import * as AssistantFeedbackService from './services/assistantFeedbackService.js';
import * as AssistantModeration from './assistant/moderationGate.js';
// PR 3.2 (Onda 3) — proxy RCSB/PubChem do modo Moléculas do Atlas 3D
import * as AtlasMoleculeService from './services/atlasMoleculeService.js';
import * as LabChemService from './services/labChemService.js';
import * as AtlasTelemetryService from './services/atlasTelemetryService.js';
// Biblioteca LAIFT (docs/cortex/CONTRATO-B1.md)
import * as LibraryService from './services/libraryService.js';
import * as LibraryCuration from './services/libraryCurationService.js';
import * as LibraryAdmin from './services/libraryAdminService.js';
import * as LibrarySummary from './services/librarySummaryService.js';
import * as LibraryWorkflow from './services/libraryWorkflowService.js';
import * as LibraryRemoval from './services/libraryRemovalService.js';
// Agentes de IA (ADR 0007; alfa, atrás de agents_enabled)
import * as AgentsService from './services/agentsService.js';
// Memória de estudo (ADR 0007; banco laift-memory, opt-in, apagável) e painéis dos agentes
import * as MemoryService from './memory/service.js';
import * as MemoryAdmin from './memory/admin.js';
import * as MemoryTutor from './memory/tutor.js';
// Cargos funcionais acumuláveis (ADR 0010; sql/038)
import * as RolesService from './services/rolesService.js';
// Analytics de produto mínimo (DAT-01; sql/040)
import * as UsageStatsService from './services/usageStatsService.js';
import * as ClientErrorService from './services/clientErrorService.js';
import * as ExtratorService from './services/extratorService.js';
// Destaques da Liga (bloco "Na Liga" da Início; sql/048; flag highlights_enabled)
import * as HighlightsService from './services/highlightsService.js';
// Mentoria entre membros (ROL-04; sql/039; flag mentoring_enabled)
import * as MentoringService from './services/mentoringService.js';
// Cursos, prova, certificado e requisito de evento (Onda 1 da Educação; sql/056–058; flags desligadas)
import * as CourseService from './services/courseService.js';
import * as AssessmentService from './services/assessmentService.js';
import * as CertificateService from './services/certificateService.js';
import * as EventPrereqService from './services/eventPrereqService.js';
// Login rápido com Google e Apple e níveis de acesso do organograma (sql/063; flags desligadas)
import * as SocialAuthService from './services/socialAuthService.js';
import * as AccessTierService from './services/accessTierService.js';
import { recordActivity } from './analytics/usage.js';
import { statusForError, tagStatus } from './httpStatus.js';

export async function run(sql, callback) {
  const correlationId = S.newCorrelationId();
  try {
    return await callback(correlationId);
  } catch (err) {
    if (err && err.expected) {
      // `payload` carrega sinais para a interface (ex.: mfaSetupRequired), nunca dados sensíveis.
      return tagStatus(Object.assign({ success: false, message: err.message }, err.payload || {}), statusForError(err));
    }
    await Logging.logError(sql, correlationId, (err && err.name) || 'UNEXPECTED_ERROR', String((err && err.message) || err), null);
    return tagStatus({ success: false, message: GENERIC_ERROR_MESSAGE + ' (ref: ' + correlationId + ')' }, 500);
  }
}

async function runWithSession(sql, env, sessionToken, callback, options) {
  return run(sql, async (correlationId) => {
    const identity = await S.requireSession(sql, env.SESSION_TOKEN_PEPPER, sessionToken);
    // Com `mfa_required` ligada, admin sem autenticador só chega às ações de
    // cadastro do MFA (allowMfaSetup); o resto é recusado com mfaSetupRequired.
    if (!(options && options.allowMfaSetup)) await MfaService.assertAdminMfaSatisfied(sql, identity);
    const result = await callback(identity, correlationId);
    // Atividade do dia (DAT-01): só de requisição que deu certo, em segundo plano e com cache no isolate; nunca falha nem atrasa.
    recordActivity(sql, identity, new Date(), env);
    return result;
  });
}

// Fase 2 — entrada dos endpoints dos módulos: só um objeto simples é
// aceito; null, string, número ou array viram {} e caem na validação do
// service (nunca um TypeError inesperado ao ler input.campo).
function asInput(input) {
  return input && typeof input === 'object' && !Array.isArray(input) ? input : {};
}

// Limitador dos proxies de moléculas: um balde por proxy, chave = perfil (Neon, sem KV); visitante tem teto menor.
// Estourou: erro padrão do Worker, com mensagem fixa e neutra.
export function moleculeProxyLimiter(sql, bucket, identity) {
  const limit = identity.role === ROLES.VISITOR ? RATE_LIMITS.MOLECULE_PROXY_VISITOR : RATE_LIMITS.MOLECULE_PROXY_MEMBER;
  return () => S.enforceRateLimit(sql, bucket, identity.profileId, limit.MAX_ATTEMPTS, limit.WINDOW_SECONDS);
}

export const API_REGISTRY = {
  // ---- Autenticação (público) ----
  apiRegister: (sql, env, [input]) => run(sql, (cid) => AuthService.register(sql, env, input || {}, cid)),
  apiConfirmEmail: (sql, env, [token]) => run(sql, (cid) => AuthService.confirmEmail(sql, env, token, cid)),
  apiLogin: (sql, env, [email, password]) => run(sql, (cid) => AuthService.login(sql, env, email, password, '', cid)),
  apiRequestPasswordReset: (sql, env, [email]) => run(sql, (cid) => AuthService.requestPasswordReset(sql, env, email, cid)),
  apiValidateResetToken: (sql, env, [token]) => run(sql, () => AuthService.validateResetToken(sql, env, token)),
  apiConfirmPasswordReset: (sql, env, [token, newPassword]) => run(sql, (cid) => AuthService.confirmPasswordReset(sql, env, token, newPassword, cid)),
  // SEC-02: reenvio do link de confirmação (resposta uniforme; ver confirmationService.js).
  apiResendConfirmation: (sql, env, [input]) => run(sql, (cid) => AuthService.resendConfirmation(sql, env, asInput(input).email, cid)),
  // Login rápido (Google e Apple por redirecionamento; sql/063, flag social_login_enabled). A volta do provedor chega em
  // POST /v1/oauth/callback (index.js); a tela troca o ticket por apiSocialRedeem, que tem a mesma saída do apiLogin.
  apiSocialConfig: (sql, env) => run(sql, () => SocialAuthService.config(sql, env)),
  apiSocialStart: (sql, env, [input]) => run(sql, () => SocialAuthService.start(sql, env, asInput(input))),
  apiSocialRedeem: (sql, env, [input]) => run(sql, (cid) => SocialAuthService.redeem(sql, env, asInput(input), '', cid)),
  apiSocialSignup: (sql, env, [input]) => run(sql, (cid) => SocialAuthService.signup(sql, env, asInput(input), '', cid)),

  // ---- Verificação em duas etapas ----
  apiLoginMfa: (sql, env, [mfaToken, code]) => run(sql, (cid) => MfaService.completeLogin(sql, env, mfaToken, code, '', cid)),
  // As ações abaixo valem também para admin que ainda não cadastrou o MFA (allowMfaSetup).
  apiMfaStatus: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MfaService.status(sql, identity), { allowMfaSetup: true }),
  apiMfaBeginEnrollment: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => MfaService.beginEnrollment(sql, env, identity, input || {}), { allowMfaSetup: true }),
  apiMfaConfirmEnrollment: (sql, env, [sessionToken, code]) => runWithSession(sql, env, sessionToken, (identity, cid) => MfaService.confirmEnrollment(sql, env, identity, code, cid), { allowMfaSetup: true }),
  apiMfaRegenerateRecoveryCodes: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MfaService.regenerateRecoveryCodes(sql, env, identity, input || {}, cid)),
  apiMfaDisable: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MfaService.disable(sql, env, identity, input || {}, cid)),
  apiAdminResetUserMfa: (sql, env, [sessionToken, targetProfileId, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MfaService.adminResetUserMfa(sql, env, identity, targetProfileId, input || {}, cid)),

  // ---- Níveis de acesso do organograma (sql/063, flag access_tiers_enabled) ----
  apiMyAccessTier: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AccessTierService.myAccessTier(sql, identity)),
  apiTeamBelow: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AccessTierService.teamBelow(sql, identity)),
  apiTeamMember: (sql, env, [sessionToken, targetProfileId]) => runWithSession(sql, env, sessionToken, (identity) => AccessTierService.teamMember(sql, identity, targetProfileId)),

  // ---- Sessão ----
  apiLogout: (sql, env, [sessionToken]) => run(sql, (cid) => AuthService.logout(sql, env, sessionToken, cid)),
  apiTouchSession: (sql, env, [sessionToken]) => run(sql, async () => {
    await S.touchSession(sql, env.SESSION_TOKEN_PEPPER, sessionToken);
    return { success: true };
  }),

  // ---- Perfil (requer sessão) ----
  apiGetMyProfile: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ProfileService.getMyProfile(sql, identity), { allowMfaSetup: true }),
  apiUpdateMyProfile: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProfileService.updateMyProfile(sql, identity, input || {}, cid)),
  apiUpdateMyPreferences: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProfileService.updateMyPreferences(sql, identity, input || {}, cid)),
  apiSubmitFeedback: (sql, env, [sessionToken, message]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProfileService.submitFeedback(sql, identity, message, cid)),
  apiUpdateMyAvatar: (sql, env, [sessionToken, avatarBase64, avatarMimeType]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProfileService.updateMyAvatarFromBase64(sql, env, identity, avatarBase64, avatarMimeType, cid)),
  apiGetMyMetrics: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ProfileService.getMyMetrics(sql, identity)),
  // Série temporal da própria atividade (gráficos do Início): { range?, metric? }.
  // O rate limit (UPSERT no Neon) só roda em cache miss: o hit no KV devolve sem tocar o banco.
  apiGetMyTimeseries: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => TimeseriesService.getMyTimeseries(
    sql, env, identity, input,
    () => S.enforceRateLimit(sql, 'TIMESERIES', identity.profileId, RATE_LIMITS.TIMESERIES.MAX_ATTEMPTS, RATE_LIMITS.TIMESERIES.WINDOW_SECONDS)
  )),
  // Todas as séries do Início numa chamada (falha isolada por série: null); ver timeseriesService.js.
  apiGetMyDashboardSeries: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => TimeseriesService.getMyDashboardSeries(
    sql, env, identity, input, cid,
    () => S.enforceRateLimit(sql, 'DASHBOARD_SERIES', identity.profileId, RATE_LIMITS.DASHBOARD_SERIES.MAX_ATTEMPTS, RATE_LIMITS.DASHBOARD_SERIES.WINDOW_SECONDS)
  )),
  // Início: eventos, tarefas, votações, aprendizado e caixa de entrada em UMA requisição.
  apiGetHomeSummary: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => HomeService.getHomeSummary(sql, env, identity)),

  // ---- Feature flags (identidade opcional: visitante anônimo só vê flags a 100%) ----
  apiGetFeatureFlags: (sql, env, [sessionToken]) => run(sql, async () => {
    const identity = sessionToken ? await S.resolveSession(sql, env.SESSION_TOKEN_PEPPER, sessionToken) : null;
    return { success: true, flags: await FeatureFlagService.getPublicFlagsFor(sql, identity) };
  }),
  // Sessão OPCIONAL (como apiListEvents): quem não está logado conversa só com a base fixa.
  apiAssistantChat: (sql, env, [sessionToken, input]) => run(sql, async (cid) => {
    const identity = sessionToken ? await S.resolveSession(sql, env.SESSION_TOKEN_PEPPER, sessionToken) : null;
    return AssistantService.chat(sql, env, identity, input || {}, cid);
  }),
  // Processo seletivo contínuo (docs/planos/PROCESSO-SELETIVO.md): a visão pública aceita sessão opcional; o resto exige sessão.
  apiSelectionOverview: (sql, env, [sessionToken]) => run(sql, async () => SelectionService.overview(sql, sessionToken ? await S.resolveSession(sql, env.SESSION_TOKEN_PEPPER, sessionToken) : null)),
  apiSelectionStart: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionService.start(sql, identity, cid)),
  apiSelectionGetMine: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => SelectionService.getMine(sql, identity)),
  apiSelectionSaveStep: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionService.saveStep(sql, identity, asInput(input), cid)),
  apiSelectionSubmit: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionService.submit(sql, identity, asInput(input), cid)),
  apiSelectionWithdraw: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionService.withdraw(sql, identity, cid)),
  apiSelectionRequestReview: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionService.requestReview(sql, identity, asInput(input), cid)),
  apiSelectionCommitteeOverview: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => SelectionCommittee.overview(sql, identity, asInput(input))),
  apiSelectionCommitteeGet: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => SelectionCommittee.getApplication(sql, identity, asInput(input))),
  apiSelectionCommitteeTriage: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionCommittee.triage(sql, env, identity, asInput(input), cid)),
  apiSelectionCommitteeDecide: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionCommittee.decide(sql, env, identity, asInput(input), cid)),
  apiSelectionCommitteeSettings: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => SelectionCommittee.saveSettings(sql, identity, asInput(input), cid)),
  // Direitos do titular (LGPD): exportar os próprios dados e pedir a exclusão da conta; a diretoria conclui.
  apiPrivacyExportMyData: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => PrivacyService.exportMyData(sql, identity, cid)),
  apiPrivacyRequestDeletion: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => PrivacyService.requestDeletion(sql, identity, asInput(input), cid)),
  apiPrivacyGetDeletionStatus: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => PrivacyService.getDeletionStatus(sql, identity)),
  apiPrivacyCancelDeletion: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => PrivacyService.cancelDeletion(sql, identity, cid)),
  apiAdminListDeletionRequests: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => PrivacyService.listDeletionRequests(sql, identity, asInput(input))),
  apiAdminCompleteDeletion: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => PrivacyService.completeDeletion(sql, identity, asInput(input), cid, { env, stepUp: () => MfaService.requireStepUp(sql, env, identity, asInput(input)) })),
  // Guia — feedback do membro: polegar e comentário só na PRÓPRIA resposta (flag feedback_enabled).
  apiAssistantFeedback: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AssistantFeedbackService.submitFeedback(sql, identity, asInput(input), cid)),
  apiAdminListAssistantFeedback: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AssistantFeedbackService.listFeedback(sql, identity, asInput(input))),
  apiAdminUpdateAssistantFeedback: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AssistantFeedbackService.updateFeedback(sql, identity, asInput(input), cid)),
  apiAdminAssistantStats: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AssistantFeedbackService.feedbackStats(sql, identity, asInput(input))),
  // Fontes do acervo para as citações (sem conteúdo). Exige sessão e portão de MFA como as demais
  // actions: mfaGate.test.js só isenta de sessão obrigatória as actions listadas em OPTIONAL_SESSION.
  apiAssistantSources: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, () => AssistantFeedbackService.listKbSources(sql)),
  apiAdminReindexKb: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => AssistantFeedbackService.reindexKb(sql, env, identity, cid)),
  // Moderação da Guia (ADR 0004): redenção e estado exigem sessão (portão de MFA incluso); visitante não é moderado.
  apiAssistantRedeem: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ModerationService.redeemAssistant(sql, env, identity, asInput(input), cid)),
  apiAssistantModerationState: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AssistantModeration.assistantModerationState(sql, identity)),
  apiAdminListFeatureFlags: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => FeatureFlagService.adminList(sql, identity)),
  apiAdminSetFeatureFlag: (sql, env, [sessionToken, key, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => FeatureFlagService.adminSet(sql, identity, key, input || {}, cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, input || {}) })),

  // ---- Eventos ----
  apiListEvents: (sql, env, [sessionToken]) => run(sql, async () => {
    const identity = sessionToken ? await S.resolveSession(sql, env.SESSION_TOKEN_PEPPER, sessionToken) : null;
    return EventService.listEvents(sql, env, identity);
  }),
  // Destaques da Liga: leitura exige sessão (a Início é do membro); a gestão exige a capacidade home.curate (admin ou gestor).
  apiListHighlights: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => HighlightsService.listHighlights(sql, identity)),
  apiAdminListHighlights: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => HighlightsService.adminList(sql, identity)),
  apiAdminSaveHighlight: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => HighlightsService.save(sql, identity, asInput(input), cid)),
  apiAdminSetHighlightActive: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => HighlightsService.setActive(sql, identity, asInput(input), cid)),
  apiAdminReorderHighlights: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => HighlightsService.reorder(sql, identity, asInput(input), cid)),
  apiAdminDeleteHighlight: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => HighlightsService.remove(sql, identity, asInput(input), cid)),
  // Mentoria (ROL-04): sessão de membro ou admin; cada ação confere o vínculo no banco (mentoringService.js).
  apiMentoringOverview: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MentoringService.overview(sql, identity)),
  apiMentoringListMentors: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MentoringService.listMentors(sql, identity)),
  apiMentoringSetAvailability: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MentoringService.setAvailability(sql, identity, asInput(input), cid)),
  apiMentoringRequest: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MentoringService.request(sql, identity, asInput(input), cid)),
  apiMentoringRespond: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MentoringService.respond(sql, identity, asInput(input), cid)),
  apiMentoringEnd: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MentoringService.end(sql, identity, asInput(input), cid)),
  apiMentoringSetShare: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MentoringService.setShareProgress(sql, identity, asInput(input), cid)),
  apiMentoringGetMenteeProgress: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => MentoringService.getMenteeProgress(sql, identity, asInput(input))),
  // Com event_prereq_enabled, confere os cursos exigidos ANTES da inscrição (lista do que falta em missingCourses).
  apiRegisterForEvent: (sql, env, [sessionToken, eventId]) => runWithSession(sql, env, sessionToken, async (identity, cid) => {
    await EventPrereqService.enforceForRegistration(sql, identity, eventId);
    return EventService.registerForEvent(sql, env, identity, eventId, cid);
  }),
  apiCancelEventRegistration: (sql, env, [sessionToken, eventId]) => runWithSession(sql, env, sessionToken, (identity, cid) => EventService.cancelEventRegistration(sql, env, identity, eventId, cid)),
  apiListRecentCompletedEvents: (sql) => run(sql, () => EventService.listRecentCompletedEvents(sql)),

  // ---- Propostas e votação ----
  apiSubmitProposal: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProposalService.submitProposal(sql, identity, input || {}, cid)),
  apiListMyProposals: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ProposalService.listMyProposals(sql, identity)),
  apiListOpenProposalsForVoting: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ProposalService.listOpenForVoting(sql, identity)),
  apiCastVote: (sql, env, [sessionToken, proposalId, choice, complementText]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProposalService.castVote(sql, identity, proposalId, choice, complementText, cid)),
  apiGetProposalResults: (sql, env, [sessionToken, proposalId]) => runWithSession(sql, env, sessionToken, (identity) => ProposalService.getProposalResults(sql, identity, proposalId)),

  // ---- Tarefas ----
  apiListTasks: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => TaskService.listTasks(sql, identity)),
  apiSignupForTask: (sql, env, [sessionToken, taskId]) => runWithSession(sql, env, sessionToken, (identity, cid) => TaskService.signupForTask(sql, identity, taskId, cid)),
  apiMarkTaskComplete: (sql, env, [sessionToken, taskId]) => runWithSession(sql, env, sessionToken, (identity, cid) => TaskService.markTaskComplete(sql, identity, taskId, cid)),
  apiListTaskComments: (sql, env, [sessionToken, taskId]) => runWithSession(sql, env, sessionToken, (identity) => TaskService.listTaskComments(sql, identity, taskId)),
  apiSubmitTaskComment: (sql, env, [sessionToken, taskId, message]) => runWithSession(sql, env, sessionToken, (identity, cid) => TaskService.submitTaskComment(sql, identity, taskId, message, cid)),

  // ---- Administração ----
  apiAdminDashboard: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AdminService.dashboard(sql, identity)),
  // OPS-08: erros do navegador, agregados e sem PII (publica; nunca falha para o cliente).
  apiLogClientError: (sql, env, [input]) => run(sql, () => ClientErrorService.logClientError(sql, env, asInput(input))),
  // Extrator de dados, X3 (docs/PLANO_EXTRATOR.md): painel do admin e as três ações do Actions (token próprio, sem sessão).
  apiAdminExtratorPainel: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ExtratorService.painel(sql, env, identity)),
  apiAdminExtratorAdicionarChave: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ExtratorService.adicionarChave(sql, env, identity, asInput(input))),
  apiAdminExtratorAlterarChave: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ExtratorService.alterarChave(sql, identity, asInput(input))),
  apiAdminExtratorPedir: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ExtratorService.pedirColeta(sql, identity, asInput(input))),
  apiAdminExtratorCancelar: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ExtratorService.cancelarPedido(sql, identity, asInput(input))),
  apiExtratorPendentes: (sql, env, [token]) => run(sql, () => ExtratorService.pendentes(sql, env, token)),
  apiExtratorFila: (sql, env, [token]) => run(sql, () => ExtratorService.fila(sql, env, token)),
  apiExtratorResultado: (sql, env, [token, input]) => run(sql, () => ExtratorService.resultado(sql, env, token, asInput(input))),
  apiExtratorEstado: (sql, env, [token, input]) => run(sql, () => ExtratorService.estado(sql, env, token, asInput(input))),
  apiExtratorIndexar: (sql, env, [token, input]) => run(sql, () => ExtratorService.indexar(sql, env, token, asInput(input))),
  apiExtratorN8nPedir: (sql, env, [token, input]) => run(sql, () => ExtratorService.n8nPedir(sql, env, token, asInput(input))),
  apiExtratorN8nStatus: (sql, env, [token, input]) => run(sql, () => ExtratorService.n8nStatus(sql, env, token, asInput(input))),
  apiAdminClientErrors: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ClientErrorService.adminList(sql, identity, asInput(input))),
  apiAdminUsageStats: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => UsageStatsService.usageStats(sql, identity)),
  apiAdminListUsers: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AdminService.listUsers(sql, identity, input || {})),
  apiAdminChangeUserRole: (sql, env, [sessionToken, targetProfileId, newRole, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AdminService.changeUserRole(sql, identity, targetProfileId, newRole, cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, input || {}) })),
  apiAdminBanUser: (sql, env, [sessionToken, targetProfileId, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AdminService.banUser(sql, identity, targetProfileId, cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, input || {}) })),
  apiAdminUnbanUser: (sql, env, [sessionToken, targetProfileId, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AdminService.unbanUser(sql, identity, targetProfileId, cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, input || {}) })),
  // Cargos funcionais: { profileId, role, password, code? }. Conceder e retirar exigem reautenticação.
  apiAdminListRoles: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => RolesService.listRoles(sql, identity, asInput(input))),
  apiAdminGrantRole: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => RolesService.grantRole(sql, identity, asInput(input), cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, asInput(input)) })),
  apiAdminRevokeRole: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => RolesService.revokeRole(sql, identity, asInput(input), cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, asInput(input)) })),
  apiAdminListFeedback: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AdminService.listFeedback(sql, identity, input || {})),
  apiAdminCreateEvent: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => EventService.createEvent(sql, env, identity, input || {}, cid)),
  apiAdminUpdateEventStatus: (sql, env, [sessionToken, eventId, newStatus]) => runWithSession(sql, env, sessionToken, (identity, cid) => EventService.updateEventStatus(sql, env, identity, eventId, newStatus, cid)),
  apiAdminListAllEvents: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => EventService.listAllEventsAdmin(sql, identity)),
  apiAdminListProposalsForReview: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ProposalService.listForReview(sql, identity)),
  apiAdminTransitionProposal: (sql, env, [sessionToken, proposalId, newStatus, extra]) => runWithSession(sql, env, sessionToken, (identity, cid) => ProposalService.transitionProposal(sql, identity, proposalId, newStatus, extra || {}, cid)),
  apiAdminCreateTask: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => TaskService.createTask(sql, identity, input || {}, cid)),
  apiAdminUpdateTaskStatus: (sql, env, [sessionToken, taskId, newStatus]) => runWithSession(sql, env, sessionToken, (identity, cid) => TaskService.updateTaskStatus(sql, identity, taskId, newStatus, cid)),
  apiAdminListAllTasks: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => TaskService.listAllTasksAdmin(sql, identity)),
  apiAdminListAuditLogs: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AuditService.listAuditLogs(sql, identity, input || {})),
  apiAdminListErrorLogs: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AuditService.listErrorLogs(sql, identity, input || {})),
  apiAdminUploadEventImage: (sql, env, [sessionToken, eventId, imageBase64, imageMimeType]) => runWithSession(sql, env, sessionToken, (identity, cid) => MediaService.uploadEventImage(sql, env, identity, eventId, imageBase64, imageMimeType, cid)),

  // ---- Perfil de outro membro / fluxograma ----
  apiGetMemberProfile: (sql, env, [sessionToken, username]) => runWithSession(sql, env, sessionToken, (identity) => ProfileService.getMemberProfile(sql, identity, username)),
  apiGetOrgChart: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => OrgChartService.getOrgChart(sql, env, identity)),
  apiAdminSetLeaguePosition: (sql, env, [sessionToken, targetProfileId, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => OrgChartService.setMemberPosition(sql, env, identity, targetProfileId, input || {}, cid)),

  // ---- Conexões entre membros ----
  apiSendConnectionRequest: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ConnectionService.sendConnectionRequest(sql, env, identity, input || {}, cid)),
  apiListIncomingConnectionRequests: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ConnectionService.listIncomingRequests(sql, identity)),
  apiRespondConnectionRequest: (sql, env, [sessionToken, connectionId, decision]) => runWithSession(sql, env, sessionToken, (identity, cid) => ConnectionService.respondToRequest(sql, env, identity, connectionId, decision, cid)),
  apiListMyConnections: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ConnectionService.listMyConnections(sql, identity)),
  apiRemoveConnection: (sql, env, [sessionToken, connectionId]) => runWithSession(sql, env, sessionToken, (identity, cid) => ConnectionService.removeConnection(sql, identity, connectionId, cid)),
  apiBlockProfile: (sql, env, [sessionToken, targetProfileId]) => runWithSession(sql, env, sessionToken, (identity, cid) => ConnectionService.blockProfile(sql, identity, targetProfileId, cid)),
  apiUnblockProfile: (sql, env, [sessionToken, targetProfileId]) => runWithSession(sql, env, sessionToken, (identity, cid) => ConnectionService.unblockProfile(sql, identity, targetProfileId, cid)),
  apiListMyBlocks: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ConnectionService.listMyBlocks(sql, identity)),

  // ---- Denúncias (moderação) ----
  apiReportProfile: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ModerationService.submitReport(sql, identity, input || {}, cid)),
  apiAdminListReports: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ModerationService.listReports(sql, identity, input || {})),
  apiAdminResolveReport: (sql, env, [sessionToken, reportId, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ModerationService.resolveReport(sql, identity, reportId, input || {}, cid)),
  apiAdminAssistantModeration: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AssistantModeration.adminAssistantModeration(sql, identity, asInput(input))),

  // ---- Mensageria E2EE — chaves (Fase 3d) ----
  apiGetMyMessagingKey: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MessagingKeyService.getMyMessagingKey(sql, identity)),
  apiPublishMessagingKey: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MessagingKeyService.publishMessagingKey(sql, identity, input || {}, cid)),
  apiGetPeerMessagingKeys: (sql, env, [sessionToken, peerProfileId]) => runWithSession(sql, env, sessionToken, (identity) => MessagingKeyService.getPeerMessagingKeys(sql, identity, peerProfileId)),

  // ---- Mensageria E2EE — conversas e mensagens (Fase 3e) ----
  apiOpenConversation: (sql, env, [sessionToken, peerProfileId]) => runWithSession(sql, env, sessionToken, (identity, cid) => MessageService.openConversation(sql, identity, peerProfileId, cid)),
  apiListConversations: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MessageService.listConversations(sql, identity)),
  apiListMessages: (sql, env, [sessionToken, conversationId, input]) => runWithSession(sql, env, sessionToken, (identity) => MessageService.listMessages(sql, identity, conversationId, input || {})),
  apiSendMessage: (sql, env, [sessionToken, conversationId, payload]) => runWithSession(sql, env, sessionToken, (identity, cid) => MessageService.sendMessage(sql, env, identity, conversationId, payload || {}, cid)),
  apiMarkConversationRead: (sql, env, [sessionToken, conversationId, lastReadMessageId]) => runWithSession(sql, env, sessionToken, (identity) => MessageService.markConversationRead(sql, env, identity, conversationId, lastReadMessageId)),
  apiMessagingSync: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MessageService.syncMessaging(sql, env, identity)),
  apiClearConversation: (sql, env, [sessionToken, conversationId]) => runWithSession(sql, env, sessionToken, (identity, cid) => MessageService.clearConversation(sql, env, identity, conversationId, cid)),
  apiHideMessageForMe: (sql, env, [sessionToken, conversationId, messageId]) => runWithSession(sql, env, sessionToken, (identity, cid) => MessageService.hideMessageForMe(sql, identity, conversationId, messageId, cid)),
  apiDeleteMessage: (sql, env, [sessionToken, conversationId, messageId]) => runWithSession(sql, env, sessionToken, (identity, cid) => MessageService.deleteMessage(sql, identity, conversationId, messageId, cid)),

  // Fase 2 — Dados & Presença: aprendizagem e presença (docs/PLANO_FASES_2_3_4.md,
  // Contrato 2). Usadas pelos módulos via ponte (App.callLearningApi), que só
  // aceita os prefixos apiLearn*/apiAdminAttendance*; entrada = UM objeto.
  // input que não seja objeto vira {} (o service então recusa com mensagem clara).
  apiLearnGetMyStats: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LearningService.getMyStats(sql, identity)),
  apiLearnGetWeakTopics: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LearningService.getWeakTopics(sql, identity)),
  // Resultado do simulado também alimenta a memória de estudo (sinal determinístico, em segundo plano; sem banco de memória, nada).
  apiLearnSubmitQuizAttempt: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, async (identity, cid) => {
    const result = await LearningService.submitQuizAttempt(sql, identity, asInput(input), cid);
    if (!result.duplicate) await MemoryTutor.scheduleQuizSignal(sql, env, identity, asInput(input));
    return result;
  }),
  // Retorno pessoal (ENG-01/02/03, docs/engajamento.md): sequência, meta diária e última atividade; nada é público.
  apiLearnGetEngagement: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => EngagementService.getEngagement(sql, identity)),
  apiLearnSetDailyGoal: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => EngagementService.setDailyGoal(sql, identity, asInput(input))),
  // Desempenho do Laboratório na conta (migração 055, flag lab_boletim_conta_enabled): só a própria pessoa; mescla por máximo.
  apiLearnLabBoletimGet: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LabBoletimService.getMine(sql, identity)),
  apiLearnLabBoletimSync: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LabBoletimService.sync(sql, identity, asInput(input))),
  apiLearnLabBoletimClear: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LabBoletimService.clear(sql, identity)),
  apiLearnRecordLabFormulation: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LearningService.recordLabFormulation(sql, identity, asInput(input), cid)),
  apiLearnGetMyAttendanceQr: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AttendanceService.getMyAttendanceQr(env, identity, asInput(input))),
  apiAdminAttendanceListEvents: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AttendanceService.listEvents(sql, identity)),
  apiAdminAttendanceCheckIn: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AttendanceService.checkIn(sql, env, identity, asInput(input), cid)),
  apiAdminAttendanceSearch: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AttendanceService.search(sql, identity, asInput(input))),
  apiAdminAttendanceExportCsv: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AttendanceService.exportCsv(sql, identity, asInput(input), cid)),
  apiAdminAttendanceOverview: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AttendanceOverview.overview(sql, identity, asInput(input), cid)),
  apiAdminAttendanceSheet: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AttendanceOverview.sheet(sql, identity, asInput(input), cid)),
  apiAdminAttendanceBadges: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AttendanceService.badges(sql, env, identity, asInput(input), cid)),
  // Fase 3 — IA na Worker e clínica virtual (docs/FASE_3_IA_CLINICA.md).
  // Chamados pelos módulos via ponte LaiftApi (Contrato 3): entrada é UM
  // objeto, e os prefixos seguem a allowlist da ponte
  // (/^api(Learn|AdminAttendance|AdminAi|AdminLearn)[A-Z]/). Cota diária
  // por pessoa e papel em cada chamada que custa tokens (aiService.withQuota).
  apiLearnClinicalChat: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ClinicalService.chat(sql, env, identity, input || {})),
  apiLearnClinicalEvaluate: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ClinicalService.evaluate(sql, env, identity, input || {}, cid)),
  apiLearnClinicalGenerateCase: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ClinicalService.generateCase(sql, env, identity, input || {}, cid)),
  apiLearnClinicalLibrary: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => ClinicalService.library(sql, env, identity, input || {})),
  apiLearnClinicalEpidemiology: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, () => ClinicalService.epidemiology(sql, env)),
  apiLearnLabPreceptor: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AiService.askLabPreceptor(sql, env, identity, input || {})),
  apiLearnGetMyAiQuota: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, async (identity) => ClinicalSimService.withSimulationHint(sql, identity, await AiService.getMyQuota(sql, env, identity))),
  apiAdminAiHealth: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AiService.adminHealth(sql, env, identity)),
  apiAdminAiMetrics: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AiService.adminMetrics(sql, env, identity, asInput(input))),
  apiAdminLearnListPendingCases: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => ClinicalService.listPendingCases(sql, identity)),
  // Atlas 3D — moléculas pelo proxy (sem chamada direta do navegador).
  // Telemetria do Atlas desligada no servidor (F-029): resposta fixa, sem sessão, sem banco e sem limite de taxa.
  // A ação continua registrada (mesmos argumentos) para o cliente antigo não receber "ação desconhecida"; os valores são ignorados.
  // eslint-disable-next-line no-unused-vars
  apiLearnAtlasTelemetry: (sql, env, [sessionToken, input]) => AtlasTelemetryService.recordDisabled(),
  apiAdminLearnAtlasTelemetry: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AtlasTelemetryService.adminStats(sql, identity, asInput(input))),
  // Limite por perfil (Neon, nunca KV) só em falha de cache; visitante tem teto menor que membro (F-008).
  apiLearnAtlasPdb: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AtlasMoleculeService.getPdb(asInput(input), { enforceLimit: moleculeProxyLimiter(sql, 'ATLAS_MOLECULE', identity) })),
  apiLearnAtlasPubchem: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => AtlasMoleculeService.getPubchem(asInput(input), { enforceLimit: moleculeProxyLimiter(sql, 'ATLAS_MOLECULE', identity) })),
  // Laboratório: PubChem, ChEMBL e ChEBI pelo proxy (atrás da flag lab_chem_proxy_enabled).
  apiLearnLabChem: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LabChemService.lookup(sql, identity, asInput(input), { enforceLimit: moleculeProxyLimiter(sql, 'LAB_CHEM', identity) })),
  apiAdminLearnReviewCase: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => ClinicalService.reviewCase(sql, env, identity, input || {}, cid)),
  // ---- Biblioteca LAIFT (docs/cortex/CONTRATO-B1.md §4). O catálogo público não tem sessão: só o build o consome. ----
  apiLearnLibraryPublicCatalog: (sql, env) => run(sql, () => LibraryService.publicCatalog(sql, env)),
  apiLearnLibrarySearch: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryService.search(sql, identity, asInput(input))),
  apiLearnLibraryGetArticle: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryService.getArticle(sql, identity, asInput(input))),
  apiLearnLibrarySetFavorite: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryService.setFavorite(sql, identity, asInput(input))),
  apiLearnLibraryListFavorites: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryService.listFavorites(sql, identity, asInput(input))),
  apiLearnLibraryListCollections: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LibraryService.listCollections(sql, identity)),
  apiLearnLibraryGetCollection: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryService.getCollection(sql, identity, asInput(input))),
  apiLearnLibrarySuggest: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryService.suggest(sql, env, identity, asInput(input), cid)),
  apiAdminLearnLibraryImport: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryCuration.importArticle(sql, env, identity, asInput(input), cid)),
  apiAdminLearnLibraryListQueue: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryCuration.listQueue(sql, identity, asInput(input))),
  apiAdminLearnLibraryGetArticle: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryCuration.getAdminArticle(sql, identity, asInput(input))),
  apiAdminLearnLibraryUpdateArticle: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryCuration.updateArticle(sql, identity, asInput(input), cid)),
  apiAdminLearnLibrarySetStatus: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryCuration.setStatus(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryPublishMany: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryWorkflow.publishMany(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryChangeStatus: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryWorkflow.changeStatus(sql, identity, asInput(input), cid)),
  apiAdminLearnLibrarySetAreas: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryWorkflow.setAreas(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryRequestRemoval: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryRemoval.requestRemoval(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryListRemovalRequests: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryRemoval.listRemovalRequests(sql, identity, asInput(input))),
  apiAdminLearnLibraryDecideRemoval: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryRemoval.decideRemoval(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryClinicalReview: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryCuration.clinicalReview(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryGenerateSummary: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibrarySummary.generateSummary(sql, env, identity, asInput(input), cid)),
  apiAdminLearnLibraryReviewSummary: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibrarySummary.reviewSummary(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryListSuggestions: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => LibraryAdmin.listSuggestions(sql, identity, asInput(input))),
  apiAdminLearnLibraryDecideSuggestion: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryAdmin.decideSuggestion(sql, env, identity, asInput(input), cid)),
  apiAdminLearnLibraryListCollections: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LibraryAdmin.listCollections(sql, identity)),
  apiAdminLearnLibrarySaveCollection: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryAdmin.saveCollection(sql, identity, asInput(input), cid)),
  apiAdminLearnLibrarySaveTopic: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryAdmin.saveTopic(sql, identity, asInput(input), cid)),
  apiAdminLearnLibraryListStaff: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => LibraryAdmin.listStaff(sql, identity)),
  apiAdminLearnLibrarySetStaff: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => LibraryAdmin.setStaff(sql, identity, asInput(input), cid)),
  // ---- Cursos (Onda 1; docs/cursos-operacao.md). Prefixo apiLearn/apiAdminLearn: alcançáveis pela ponte dos módulos. ----
  apiLearnCourseList: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => CourseService.listCourses(sql, identity)),
  apiLearnCourseGet: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => CourseService.getCourse(sql, identity, asInput(input))),
  apiLearnCourseLesson: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => CourseService.getLesson(sql, identity, asInput(input))),
  apiLearnCourseMarkLesson: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => CourseService.markLesson(sql, identity, asInput(input))),
  apiLearnCourseExamStart: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AssessmentService.startExam(sql, identity, asInput(input), cid)),
  apiLearnCourseExamSubmit: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AssessmentService.submitExam(sql, identity, asInput(input), cid)),
  apiLearnCertificateIssue: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => CertificateService.issue(sql, env, identity, asInput(input), cid)),
  apiLearnCertificateListMine: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => CertificateService.listMine(sql, identity)),
  apiLearnEventPrereqStatus: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => EventPrereqService.myStatus(sql, identity, asInput(input))),
  apiAdminLearnCourseList: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => CourseService.adminListCourses(sql, identity)),
  apiAdminLearnCourseSetStatus: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => CourseService.adminSetStatus(sql, identity, asInput(input), cid)),
  // Revogar exige o 2º fator na própria ação (reautenticação), além de ser exclusivo do admin.
  apiAdminLearnCertificateRevoke: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, async (identity, cid) => {
    await MfaService.requireStepUp(sql, env, identity, asInput(input));
    return CertificateService.revoke(sql, identity, asInput(input), cid);
  }),
  apiAdminLearnEventSetRequirements: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => EventPrereqService.setRequirements(sql, identity, asInput(input), cid)),
  apiAdminLearnEventWaive: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => EventPrereqService.waive(sql, identity, asInput(input), cid)),
  // Verificação pública do certificado (sem sessão; limite por IP; resposta mínima).
  apiCertificateVerify: (sql, env, [input]) => run(sql, () => CertificateService.verify(sql, env, asInput(input))),

  // ---- Agentes de IA (alfa, agents/v1-alpha). Rodam no shell (App.call), fora da ponte dos módulos. Sessão obrigatória; o traceId é o correlationId. ----
  apiAgentsList: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => AgentsService.list(sql, env, identity)),
  apiAgentsInvoke: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => AgentsService.invoke(sql, env, identity, asInput(input), cid)),

  // ---- Memória de estudo (alfa). Rodam no shell (App.call). Sessão obrigatória; atrás de memory_enabled, só maiores de 18 anos. ----
  apiMemoryGet: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryService.getState(sql, env, identity, cid)),
  apiMemorySetConsent: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryService.setConsent(sql, env, identity, asInput(input), cid)),
  apiMemoryDeleteItem: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryService.deleteItem(sql, env, identity, asInput(input), cid)),
  apiMemoryDeleteAll: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryService.deleteAll(sql, env, identity, cid)),
  apiMemorySetPreference: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryService.setPreference(sql, env, identity, asInput(input), cid)),
  apiMemoryExport: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryService.exportData(sql, env, identity, cid)),
  // Admin: só agregados (o admin NÃO lê a memória de ninguém); apagar a memória de uma pessoa exige senha (e 2º fator).
  apiAdminMemoryStats: (sql, env, [sessionToken]) => runWithSession(sql, env, sessionToken, (identity) => MemoryAdmin.memoryStats(sql, env, identity)),
  apiAdminPurgeMemberMemory: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity, cid) => MemoryAdmin.purgeMemberMemory(sql, env, identity, asInput(input), cid, { stepUp: () => MfaService.requireStepUp(sql, env, identity, asInput(input)) })),
  apiAdminAgentsStats: (sql, env, [sessionToken, input]) => runWithSession(sql, env, sessionToken, (identity) => MemoryAdmin.agentsStats(sql, identity, asInput(input))),
};
