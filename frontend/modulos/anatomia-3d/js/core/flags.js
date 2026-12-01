/**
 * flags.js — chaves para ligar/desligar as novidades sem reverter tudo.
 * ---------------------------------------------------------------------------
 * Rollback de uma novidade (docs/atlas-rollback.md §2): trocar o padrão para
 * `false` aqui num PR de 1 linha. Para TESTAR sem publicar, a URL aceita
 * `?flags=-onboarding,-hints` (o sinal de menos desliga; sem sinal liga) e
 * os testes podem definir `window.__atlasFlags = { hints: false }` antes do
 * atlas carregar.
 */

export const FLAG_DEFAULTS = Object.freeze({
  onboarding: true,   // apresentação de 3 telas (js/ui/onboarding.js)
  hints: true,        // dicas contextuais (js/ui/hints.js)
  progressBar: true,  // barra de carregamento (js/ui/progress-bar.js)
  slowDevice: true,   // avisos de demora/offline (js/ui/slow-device.js)
  pulse: true,        // pulso no destaque ao selecionar (js/engine/selection.js)
  confetti: true,     // confetes no acerto do quiz (js/modes/quiz.js)
  peek: true,         // peek com selos e "Ver mais" (js/ui/infocard.js)
  tts: true,          // "Ouvir" a ficha com speechSynthesis pt-BR (js/ui/infocard.js)
  explode: true,      // "Separar peças" (vista explodida), no menu Mais opções (js/ui/explode-entry.js; carregada sob demanda)
  systemic: false,    // "Visão sistêmica" da Fisiologia — desligada até o teste de papel (guia-revisao.md §5)
  quizSetup: true,    // Quiz: escolha de sistema e dificuldade e sorteio de 10 casos (js/modes/quiz-select.js)
  trilhas: true,      // modo "Trilhas e desafios": trilhas guiadas, "encontre a estrutura" e desafio diário (js/modes/trilhas.js)
  telemetry: false,   // uso anônimo em lote pela ponte (js/core/telemetry.js); ligar depois da migração 014 e do deploy da Worker
  listaSem3D: true,   // MOB-11: sem WebGL 2 ou com 3D por software, abre busca, navegador e fichas sem o 3D (js/ui/lista-sem-3d.js)
  offline: true,      // Service Worker: abre o atlas sem rede depois da 1ª visita (sw.js, js/core/offline.js); desligar remove o SW dos aparelhos
});

/**
 * @param {string} [search] location.search
 * @param {Object} [overrides] window.__atlasFlags
 * @returns {Readonly<typeof FLAG_DEFAULTS>}
 */
export function parseFlags(search = '', overrides = null) {
  const flags = { ...FLAG_DEFAULTS };
  if (overrides && typeof overrides === 'object') {
    for (const [k, v] of Object.entries(overrides)) if (k in flags) flags[k] = !!v;
  }
  const raw = new URLSearchParams(search || '').get('flags');
  if (raw) {
    for (const part of raw.split(',')) {
      const name = part.trim().replace(/^[-+]/, '');
      if (name in flags) flags[name] = !part.trim().startsWith('-');
    }
  }
  return Object.freeze(flags);
}

export const ATLAS_FLAGS = parseFlags(
  typeof location !== 'undefined' ? location.search : '',
  typeof window !== 'undefined' ? window.__atlasFlags : null,
);
