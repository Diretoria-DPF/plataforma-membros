/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * accessTierService.js
 * Níveis de acesso do organograma (sql/063; roles/accessTiers.js; flag access_tiers_enabled, desligada).
 *
 *   apiMyAccessTier   o próprio nível e se a pessoa acompanha uma equipe (qualquer pessoa logada).
 *   apiTeamBelow      quem está ABAIXO do nível de quem pede (capacidade team.view, com MFA, ou admin).
 *   apiTeamMember     o resumo de UMA pessoa, só se laift_can_view_profile deixar.
 *
 * O filtro é feito no Postgres (laift_can_view_profile) e conferido de novo aqui: mesmo um erro na consulta não
 * devolve alguém do mesmo nível ou acima. Só dados de equipe (nome, usuário, foto, cargos, diretoria); e-mail e
 * telefone nunca saem por aqui.
 */
import * as S from '../security.js';
import * as E from '../errors.js';
import { isEnabled } from './featureFlagService.js';
import { ROLE_CATALOG, normalizeFunctionalRoles } from '../roles/capabilities.js';
import { TIERS, tierFor, tierLabel, canViewTier } from '../roles/accessTiers.js';

export const TIERS_FLAG = 'access_tiers_enabled';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIST = 500;

async function assertEnabled(sql, identity) {
  if (!(await isEnabled(sql, TIERS_FLAG, identity))) throw E.ForbiddenError('Os níveis de acesso ainda não estão disponíveis.');
}

function myTier(identity) {
  return tierFor({ baseRole: identity.role, status: identity.status, functionalRoles: identity.functionalRoles });
}

function summary(row) {
  const roles = normalizeFunctionalRoles(row.functional_roles);
  const tier = Number(row.tier);
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username || '',
    avatarUrl: row.avatar_url || null,
    tier,
    tierLabel: tierLabel(tier),
    roles: roles.map((r) => ({ role: r, label: ROLE_CATALOG[r].label })),
    leaguePosition: row.league_position || null,
    directorate: row.directorate || null,
  };
}

export async function myAccessTier(sql, identity) {
  await assertEnabled(sql, identity);
  const tier = myTier(identity);
  return {
    success: true,
    tier,
    tierLabel: tierLabel(tier),
    canViewTeam: tier === TIERS.ADMIN || (tier >= TIERS.DIRETORIA && S.hasCapability(identity, 'team.view')),
  };
}

export async function teamBelow(sql, identity) {
  await assertEnabled(sql, identity);
  S.requireCapability(identity, 'team.view');
  const viewerTier = myTier(identity);
  if (viewerTier < TIERS.DIRETORIA) throw E.ForbiddenError('Acesso não autorizado para este recurso.');

  const rows = await sql`
    SELECT p.id, p.full_name, p.username, p.avatar_url, p.league_position, p.directorate,
           laift_access_tier(p.id) AS tier,
           ARRAY(SELECT mr.role FROM member_roles mr WHERE mr.profile_id = p.id ORDER BY mr.role) AS functional_roles
    FROM profiles p
    WHERE p.id <> ${identity.profileId}::uuid
      AND p.status = 'active'::account_status
      AND laift_can_view_profile(${identity.profileId}::uuid, p.id)
    ORDER BY laift_access_tier(p.id) DESC, p.full_name
    LIMIT ${MAX_LIST}
  `;
  // Segunda trava, em JS: nada do mesmo nível ou acima passa, mesmo que a consulta mude um dia.
  const people = rows.filter((r) => canViewTier(viewerTier, Number(r.tier))).map(summary);
  return { success: true, tier: viewerTier, tierLabel: tierLabel(viewerTier), people };
}

export async function teamMember(sql, identity, targetId) {
  await assertEnabled(sql, identity);
  const id = S.normalizeText(targetId);
  if (!UUID_RE.test(id)) throw E.ValidationError('Pessoa inválida.');
  const self = id === identity.profileId;
  if (!self) S.requireCapability(identity, 'team.view');

  const rows = await sql`
    SELECT p.id, p.full_name, p.username, p.avatar_url, p.league_position, p.directorate,
           laift_access_tier(p.id) AS tier,
           ARRAY(SELECT mr.role FROM member_roles mr WHERE mr.profile_id = p.id ORDER BY mr.role) AS functional_roles
    FROM profiles p
    WHERE p.id = ${id}::uuid AND laift_can_view_profile(${identity.profileId}::uuid, p.id)
    LIMIT 1
  `;
  // Mesma resposta para "não existe" e "acima de você": não revela quem está acima.
  if (!rows.length || !canViewTier(myTier(identity), Number(rows[0].tier), self)) {
    throw E.ForbiddenError('Acesso não autorizado para este recurso.');
  }
  return { success: true, person: summary(rows[0]) };
}
