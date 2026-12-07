/**
 * regras.js — lógica pura do "Atlas em escalas" (sem DOM e sem three.js).
 * ---------------------------------------------------------------------------
 * Zoom semântico: cada nível é uma cena; `z` (0 a 1) é a aproximação dentro do
 * nível. Passar de 1 leva ao nível seguinte; ficar abaixo de 0 volta ao anterior.
 * Também aqui: árvore de chaves, transições, linha do tempo da sinapse,
 * enquadramento e arrumação dos rótulos. Nada muta a entrada.
 */

/** Aproximação ao abrir ou ao saltar para um nível. */
export const Z_INICIAL = 0.4;
/** Passo dos botões e das teclas +/−: dois toques trocam de nível. */
export const Z_PASSO = 0.35;
const Z_AO_DESCER = 0.3;
const Z_AO_SUBIR = 0.7;
const MAX_POR_EVENTO = 0.25;

const limitar = (v, min, max) => Math.min(Math.max(v, min), max);

export const estadoInicial = () => ({ nivel: 0, z: Z_INICIAL });

/** @returns {{nivel: number, z: number, mudou: -1|0|1}} */
export function aplicarZoom(estado, delta, total) {
  const z = estado.z + delta;
  if (z > 1 && estado.nivel < total - 1) return { nivel: estado.nivel + 1, z: Z_AO_DESCER, mudou: 1 };
  if (z < 0 && estado.nivel > 0) return { nivel: estado.nivel - 1, z: Z_AO_SUBIR, mudou: -1 };
  return { nivel: estado.nivel, z: limitar(z, 0, 1), mudou: 0 };
}

export function irPara(estado, nivel, total) {
  const alvo = limitar(nivel, 0, total - 1);
  if (alvo === estado.nivel) return { nivel: alvo, z: estado.z, mudou: 0 };
  return { nivel: alvo, z: Z_INICIAL, mudou: Math.sign(alvo - estado.nivel) };
}

/** Roda do mouse/trackpad → variação de z (para cima aproxima). */
export function deltaDaRoda(deltaY, deltaMode = 0) {
  const px = deltaY * (deltaMode === 1 ? 33 : deltaMode === 2 ? 400 : 1);
  return limitar(-px * 0.0012, -MAX_POR_EVENTO, MAX_POR_EVENTO);
}

/** Pinça: distância entre os dedos antes e depois. */
export function deltaDaPinca(antes, depois) {
  if (!(antes > 0) || !(depois > 0)) return 0;
  return limitar(Math.log2(depois / antes) * 0.8, -MAX_POR_EVENTO, MAX_POR_EVENTO);
}

/** Multiplicador da distância de enquadramento para um `z` (1 em Z_INICIAL). */
export const distanciaRelativa = (z) => Math.pow(1.8, Z_INICIAL - z);

/**
 * @returns {{ms: number, camera: number}} duração do esmaecimento (cada metade) e
 *   multiplicador de distância com que a cena nova entra.
 */
export function planoTransicao({ sentido, reducedMotion, celular }) {
  if (reducedMotion) return { ms: 0, camera: 1 };
  if (celular) return { ms: 160, camera: 1 };
  return { ms: 240, camera: sentido >= 0 ? 1.35 : 0.75 };
}

export function criarChaves(dados) {
  const niveis = {};
  const pecas = {};
  for (const n of dados.niveis) {
    niveis[n.id] = true;
    for (const p of n.pecas) pecas[`${n.id}/${p.id}`] = true;
  }
  return { niveis, pecas };
}

export const alternarNivel = (chaves, nivel) => ({ ...chaves, niveis: { ...chaves.niveis, [nivel]: !chaves.niveis[nivel] } });

export const alternarPeca = (chaves, nivel, peca) => {
  const k = `${nivel}/${peca}`;
  return { ...chaves, pecas: { ...chaves.pecas, [k]: !chaves.pecas[k] } };
};

export const pecaVisivel = (chaves, nivel, peca) => !!chaves.niveis[nivel] && !!chaves.pecas[`${nivel}/${peca}`];

export const nivelDaPeca = (dados, peca) => dados.niveis.findIndex((n) => n.pecas.some((p) => p.id === peca));

/** Caminho do corpo à sinapse; todos clicáveis, o atual marcado. */
export const migalhas = (dados, atual) => dados.niveis.map((n, indice) => ({ id: n.id, nome: n.nome, indice, atual: indice === atual }));

/** Linha do tempo da sinapse (segundos). Os textos de cada etapa vêm dos dados. */
export const ETAPAS = Object.freeze([
  Object.freeze({ id: 'liberacao', s: 2 }),
  Object.freeze({ id: 'difusao', s: 1.8 }),
  Object.freeze({ id: 'ligacao', s: 2.2 }),
  Object.freeze({ id: 'degradacao', s: 2.4 }),
]);
export const CICLO_S = ETAPAS.reduce((acc, e) => acc + e.s, 0);

function localizar(t) {
  let resto = ((t % CICLO_S) + CICLO_S) % CICLO_S;
  for (let i = 0; i < ETAPAS.length; i++) {
    if (resto < ETAPAS[i].s || i === ETAPAS.length - 1) return { i, k: limitar(resto / ETAPAS[i].s, 0, 1), resto };
    resto -= ETAPAS[i].s;
  }
  return { i: 0, k: 0, resto: 0 };
}

/**
 * Estado desenhável no instante `t`: `fusao`, `travessia` e `quebra` vão de 0 a 1;
 * `canalAberto` vale só enquanto a acetilcolina está no receptor.
 */
export function quadroSinapse(t) {
  const { i, k } = localizar(t);
  const arred = (v) => Math.round(v * 1000) / 1000;
  return {
    etapa: ETAPAS[i].id,
    fusao: i === 0 ? arred(k) : 1,
    travessia: i < 1 ? 0 : i === 1 ? arred(k) : 1,
    canalAberto: i === 2,
    quebra: i === 3 ? arred(k) : 0,
  };
}

/** Início (s) da etapa seguinte à do instante `t`, para avançar quadro a quadro. */
export function inicioDaProximaEtapa(t) {
  const alvo = (localizar(t).i + 1) % ETAPAS.length;
  // Meio da etapa: o quadro parado já mostra o que ela faz.
  return ETAPAS.slice(0, alvo).reduce((acc, e) => acc + e.s, 0) + ETAPAS[alvo].s * 0.6;
}

/** Distância da câmera para a caixa caber na tela (campo de visão vertical). */
export function distanciaDeEnquadramento({ largura, altura, profundidade, fovGraus, aspecto, margem = 1.08 }) {
  const t = Math.tan((fovGraus * Math.PI) / 360);
  return Math.max(altura / 2 / t, largura / 2 / (t * aspecto)) * margem + profundidade / 2;
}

/** Ids dos rótulos que cabem sem se cobrir; maior prioridade primeiro. */
export function semSobreposicao(caixas) {
  const postos = [];
  const visiveis = new Set();
  for (const c of [...caixas].sort((a, b) => b.prioridade - a.prioridade)) {
    const bate = postos.some((o) => c.x < o.x + o.w && o.x < c.x + c.w && c.y < o.y + o.h && o.y < c.y + c.h);
    if (bate) continue;
    postos.push(c);
    visiveis.add(c.id);
  }
  return visiveis;
}

/**
 * Nível 1: o canvas do Atlas fica por baixo da tela das escalas. Devolve o
 * deslocamento que centraliza a câmera na área livre do palco e a folga de
 * enquadramento (maior quando o palco é bem menor que o canvas).
 */
export function enquadramentoNoPalco(canvas, palco) {
  if (!canvas.width || !canvas.height || !palco.width || !palco.height) return null;
  const x = canvas.width / 2 - (palco.left - canvas.left + palco.width / 2);
  const y = canvas.height / 2 - (palco.top - canvas.top + palco.height / 2);
  return {
    offset: { fullWidth: canvas.width, fullHeight: canvas.height, x: Math.round(x), y: Math.round(y), width: canvas.width, height: canvas.height },
    // O enquadramento do motor limita pela largura em tela estreita, mas o nervo é comprido na vertical.
    folga: 1.15 * Math.max(1, canvas.height / palco.height) * Math.min(1, canvas.width / canvas.height),
  };
}
