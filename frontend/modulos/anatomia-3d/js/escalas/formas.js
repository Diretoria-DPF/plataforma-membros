/**
 * formas.js — peças geométricas comuns às cenas esquemáticas (three.js vendorizado).
 * Cada malha tem o próprio material: destacar uma peça não muda as outras.
 */
import * as THREE from '../../vendor/three/three.module.js';

export { THREE };

export const v = (x, y, z = 0) => new THREE.Vector3(x, y, z);

export function material(cor, { opacidade = 1, duplo = false, aspero = 0.65 } = {}) {
  return new THREE.MeshStandardMaterial({
    color: cor,
    roughness: aspero,
    metalness: 0,
    transparent: opacidade < 1,
    opacity: opacidade,
    depthWrite: opacidade >= 1,
    side: duplo ? THREE.DoubleSide : THREE.FrontSide,
  });
}

export function malha(geometria, cor, opcoes, posicao) {
  const m = new THREE.Mesh(geometria, material(cor, opcoes));
  if (posicao) m.position.copy(posicao);
  return m;
}

export const esfera = (raio, cor, posicao, { seg = 16, ...opcoes } = {}) =>
  malha(new THREE.SphereGeometry(raio, seg, Math.max(6, Math.round(seg * 0.7))), cor, opcoes, posicao);

/** Cilindro entre dois pontos; `raioFim` diferente afina a ponta. */
export function cilindro(de, ate, raio, cor, { raioFim = raio, seg = 16, aberto = false, ...opcoes } = {}) {
  const eixo = ate.clone().sub(de);
  const m = malha(new THREE.CylinderGeometry(raioFim, raio, eixo.length(), seg, 1, aberto), cor, opcoes);
  m.position.copy(de).addScaledVector(eixo, 0.5);
  m.quaternion.setFromUnitVectors(v(0, 1, 0), eixo.normalize());
  return m;
}

export function tubo(pontos, raio, cor, { seg = 32, radial = 8, ...opcoes } = {}) {
  const curva = new THREE.CatmullRomCurve3(pontos);
  return malha(new THREE.TubeGeometry(curva, seg, raio, radial, false), cor, opcoes);
}

export function capsula(posicao, raio, comprimento, cor, { direcao, seg = 12, ...opcoes } = {}) {
  const m = malha(new THREE.CapsuleGeometry(raio, comprimento, 4, seg), cor, opcoes, posicao);
  if (direcao) m.quaternion.setFromUnitVectors(v(0, 1, 0), direcao.clone().normalize());
  return m;
}

/** Mitocôndria: cápsula com cristas aparentes (anéis). */
export function mitocondria(posicao, direcao, escala = 1, seg = 12) {
  const g = new THREE.Group();
  const eixo = direcao.clone().normalize();
  g.add(capsula(v(0, 0, 0), 0.16 * escala, 0.34 * escala, 0xd9673a, { seg }));
  for (const y of [-0.14, 0, 0.14]) {
    const anel = malha(new THREE.TorusGeometry(0.162 * escala, 0.022 * escala, 6, seg), 0xf3b48c);
    anel.rotation.x = Math.PI / 2;
    anel.position.y = y * escala;
    g.add(anel);
  }
  g.position.copy(posicao);
  g.quaternion.setFromUnitVectors(v(0, 1, 0), eixo);
  return g;
}

/** Um grupo por peça da árvore, já preso à cena. */
export function criarPecas(grupo, ids) {
  const pecas = new Map();
  for (const id of ids) {
    const g = new THREE.Group();
    g.userData.peca = id;
    grupo.add(g);
    pecas.set(id, g);
  }
  return pecas;
}
