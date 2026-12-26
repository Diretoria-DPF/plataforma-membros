/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * capabilities.js
 * Cargos funcionais (tabela member_roles, sql/038; ADR 0010) e as capacidades que cada um libera.
 * O papel base (profiles.role: visitor, member, admin) não muda: o cargo se SOMA a ele. Pura (sem I/O) e congelada.
 *
 *   admin      todas as capacidades, inclusive as exclusivas de administração.
 *   member     a união das capacidades dos seus cargos (vários cargos acumulam).
 *   visitor    nada (um cargo gravado para um visitante é ignorado).
 *
 * Os serviços decidem por capacidade (ROL-03): S.requireCapability usa capabilityCheck abaixo. As capacidades dos
 * cargos privilegiados só valem com a verificação em duas etapas ativa (identity.mfaConfirmed), com ou sem a flag.
 */

const freezeList = (list) => Object.freeze(list.slice());

export const ROLE_CAPS = Object.freeze({
  gestor: freezeList(['events.manage', 'tasks.manage', 'attendance.manage', 'proposals.review', 'orgchart.edit', 'home.curate', 'team.view']),
  revisor_conteudo: freezeList(['content.review', 'sim.review']),
  moderador: freezeList(['reports.moderate', 'assistant.feedback.moderate']),
  curador: freezeList(['library.curate']),
  mentor: freezeList(['mentoring.offer']),
  secretaria: freezeList(['attendance.manage']),
  // Níveis de acesso (sql/063; accessTiers.js). professor = diretoria (professores e mentores da diretoria);
  // supervisor = gestão e supervisão do fluxo. team.view: ver quem está ABAIXO do próprio nível (laift_can_view_profile).
  professor: freezeList(['team.view']),
  supervisor: freezeList(['team.view', 'tasks.manage', 'proposals.review']),
});

/**
 * Texto de cada cargo para a tela de cargos (rótulo curto + o que libera, em linguagem de gente).
 * Para criar um cargo novo: uma entrada em ROLE_CAPS, uma aqui e, se ele mexer em dado de outras pessoas, o nome
 * em PRIVILEGED_ROLES. O CHECK do banco (sql/051) já reserva alguns nomes futuros; fora deles, vai uma migração.
 */
export const ROLE_CATALOG = Object.freeze({
  gestor: Object.freeze({ label: 'Gestor', description: 'Organiza eventos, tarefas, propostas, presença, organograma e a curadoria da Início.' }),
  revisor_conteudo: Object.freeze({ label: 'Revisor de conteúdo', description: 'Revisa conteúdo e simulados antes de irem ao ar.' }),
  moderador: Object.freeze({ label: 'Moderador', description: 'Trata denúncias e o retorno sobre as respostas da Guia.' }),
  curador: Object.freeze({ label: 'Curador', description: 'Cuida do acervo da Biblioteca.' }),
  mentor: Object.freeze({ label: 'Mentor', description: 'Oferece mentoria a outros membros.' }),
  secretaria: Object.freeze({ label: 'Secretaria', description: 'Controla a portaria: lê a presença nos eventos e emite crachás. Nada além disso.' }),
  professor: Object.freeze({ label: 'Diretoria: professor ou mentor', description: 'Nível diretoria. Acompanha os membros abaixo do seu nível. Para dar mentoria, some o cargo Mentor.' }),
  supervisor: Object.freeze({ label: 'Gestão: supervisor', description: 'Nível gestão. Supervisiona o fluxo de tarefas e propostas e acompanha quem está abaixo do seu nível.' }),
});

/** Nomes dos cargos (o CHECK de member_roles na 038 aceita exatamente estes). */
export const FUNCTIONAL_ROLES = freezeList(Object.keys(ROLE_CAPS));

/** Só o admin as tem; nenhum cargo as recebe. */
export const ADMIN_ONLY_CAPABILITIES = freezeList([
  'users.manage', 'flags', 'mfa.reset', 'audit.read', 'metrics.read', 'roles.grant', 'kb.reindex', 'certificates.revoke',
]);

export const CAPABILITIES = freezeList([
  ...new Set([...Object.values(ROLE_CAPS).flat(), ...ADMIN_ONLY_CAPABILITIES]),
]);

/** Cargos que dão poder sobre o conteúdo ou sobre outras pessoas: exigem verificação em duas etapas. */
export const PRIVILEGED_ROLES = freezeList(['gestor', 'revisor_conteudo', 'moderador', 'curador', 'secretaria', 'professor', 'supervisor']);

const BASE_ADMIN = 'admin';
const BASE_MEMBER = 'member';

/** Cargos conhecidos, sem repetição, na ordem de FUNCTIONAL_ROLES (lista nova e congelada). */
export function normalizeFunctionalRoles(list) {
  const given = Array.isArray(list) ? list : [];
  return freezeList(FUNCTIONAL_ROLES.filter((role) => given.includes(role)));
}

/** Capacidades efetivas da pessoa, na ordem de CAPABILITIES (lista nova e congelada). */
export function capabilitiesFor({ baseRole, functionalRoles } = {}) {
  if (baseRole === BASE_ADMIN) return CAPABILITIES;
  if (baseRole !== BASE_MEMBER) return freezeList([]);
  const granted = new Set(normalizeFunctionalRoles(functionalRoles).flatMap((role) => ROLE_CAPS[role]));
  return freezeList(CAPABILITIES.filter((cap) => granted.has(cap)));
}

/** Capacidades que vêm de um cargo privilegiado: só valem com o MFA ativo. */
export const PRIVILEGED_CAPABILITIES = freezeList([...new Set(PRIVILEGED_ROLES.flatMap((role) => ROLE_CAPS[role]))]);

/**
 * Decide uma capacidade (pura): 'ok', 'missing' (não tem) ou 'mfa' (tem pelo cargo, mas sem MFA ativo).
 * O admin passa em qualquer uma (o MFA dele segue a flag mfa_required, no portão de runWithSession).
 */
export function capabilityCheck(identity, capability) {
  if (identity && identity.role === BASE_ADMIN) return 'ok';
  if (!identity || identity.role !== BASE_MEMBER) return 'missing';
  const caps = identity && Array.isArray(identity.capabilities) ? identity.capabilities : [];
  if (!caps.includes(capability)) return 'missing';
  if (PRIVILEGED_CAPABILITIES.includes(capability) && identity.mfaConfirmed !== true) return 'mfa';
  return 'ok';
}

/** A pessoa precisa de verificação em duas etapas? Admin sempre; membro com ao menos um cargo privilegiado. */
export function requiresMfa({ baseRole, functionalRoles } = {}) {
  if (baseRole === BASE_ADMIN) return true;
  if (baseRole !== BASE_MEMBER) return false;
  return normalizeFunctionalRoles(functionalRoles).some((role) => PRIVILEGED_ROLES.includes(role));
}
