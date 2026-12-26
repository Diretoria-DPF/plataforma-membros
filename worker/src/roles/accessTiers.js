/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * accessTiers.js
 * Níveis de acesso do organograma (sql/063). Pura (sem I/O) e congelada. É o espelho, em JS, das funções
 * laift_access_tier e laift_can_view_profile do banco; o teste accessTiers.test.js compara os dois lados.
 *
 *   0 visitante    · conta não ativa (banida/inativa) também cai aqui
 *   1 membro
 *   2 diretoria    · cargo professor (professores e mentores da diretoria)
 *   3 gestão       · cargo gestor ou supervisor (supervisão do fluxo)
 *   4 administração· papel admin
 *
 * O nível vem só do papel base e dos cargos funcionais, que só o admin concede. O cargo da liga (league_position)
 * é organizacional e NÃO dá nível. Regra de visibilidade: cada um vê o próprio perfil; a partir da diretoria, vê
 * quem está abaixo do seu nível; nunca o mesmo nível nem acima. O admin vê todos.
 */

export const TIERS = Object.freeze({ VISITANTE: 0, MEMBRO: 1, DIRETORIA: 2, GESTAO: 3, ADMIN: 4 });

export const TIER_LABELS = Object.freeze({
  0: 'Visitante',
  1: 'Membro',
  2: 'Diretoria',
  3: 'Gestão e supervisão',
  4: 'Administração',
});

export const TIER_ROLES = Object.freeze({
  [TIERS.GESTAO]: Object.freeze(['gestor', 'supervisor']),
  [TIERS.DIRETORIA]: Object.freeze(['professor']),
});

/** Nível de uma pessoa a partir do papel base, do status e dos cargos funcionais. */
export function tierFor({ baseRole, status, functionalRoles } = {}) {
  if (status !== undefined && status !== 'active') return TIERS.VISITANTE;
  if (baseRole === 'admin') return TIERS.ADMIN;
  if (baseRole !== 'member') return TIERS.VISITANTE;
  const roles = Array.isArray(functionalRoles) ? functionalRoles : [];
  if (TIER_ROLES[TIERS.GESTAO].some((r) => roles.includes(r))) return TIERS.GESTAO;
  if (TIER_ROLES[TIERS.DIRETORIA].some((r) => roles.includes(r))) return TIERS.DIRETORIA;
  return TIERS.MEMBRO;
}

/** Quem vê quem (mesma regra de laift_can_view_profile). */
export function canViewTier(viewerTier, targetTier, sameProfile = false) {
  if (sameProfile) return true;
  if (viewerTier === TIERS.ADMIN) return true;
  return viewerTier >= TIERS.DIRETORIA && targetTier < viewerTier;
}

export function tierLabel(tier) {
  return TIER_LABELS[tier] || TIER_LABELS[0];
}
