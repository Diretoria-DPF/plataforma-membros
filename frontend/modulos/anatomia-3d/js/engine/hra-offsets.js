/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * hra-offsets.js — deslocamento dos órgãos do HRA ("za:vh-*" e "za:allen-*") para o referencial do Z-Anatomy.
 * Sem dependências (usado no navegador pelo registry e no Node por scripts/atlas/build-anchor-map.mjs).
 * Medidas com as próprias malhas, centro a centro (05/12/2026, mesma escala e eixos):
 *  - masculino (VH_M): coração, fígado, rim e próstata → [0, 0,81, 0] (diferença < 2,6 cm);
 *  - feminino (VH_F): coração, fígado, rim e pâncreas → [−0,012, 0,849, 0,087] (antes só a altura era
 *    corrigida e os órgãos femininos ficavam ~9 cm para trás);
 *  - encéfalo (arquivo brain-female: Allen e VH_F): mesencéfalo e bulbo do Z-Anatomy, que continuam no 3D →
 *    [0,0056, 0,842, 0,0525] (antes o Allen nem era alinhado e ficava na altura da pelve).
 * TODO(pipeline): aplicar em tools/atlas-pipeline e remover daqui.
 */
export const HRA_SID_RE = /^za:(vh|allen)-/;
export const HRA_OFFSETS = Object.freeze({
  masculino: Object.freeze([0, 0.81, 0]),
  feminino: Object.freeze([-0.012, 0.849, 0.087]),
  encefalo: Object.freeze([0.0056, 0.842, 0.0525]),
});

/** Deslocamento do nó do HRA conforme a origem (sid e arquivo ou coleção do órgão). */
export function hraOffsetFor(sid, origem = '') {
  if (/^za:allen-/.test(sid) || /brain-(fe)?male/.test(String(origem))) return HRA_OFFSETS.encefalo;
  if (/^za:vh-f-/.test(sid)) return HRA_OFFSETS.feminino;
  return HRA_OFFSETS.masculino;
}
