/**
 * cena-nervo.js — nível 2: o nervo aberto em camadas (epineuro, fascículos,
 * endoneuro, axônios e mielina), cada uma avançando além da anterior.
 */
import { THREE, v, malha, esfera, cilindro, tubo, criarPecas } from './formas.js';

const FASCICULOS = [[1.35, 0.45], [-0.15, 1.5], [-1.45, 0.3], [0, -1.4], [0, 0.05]];
const R_FASCICULO = 0.72;

const disco = (x, y, z, raio, cor, seg) => {
  const m = malha(new THREE.CircleGeometry(raio, seg), cor, { duplo: true }, v(x, y, z));
  m.rotation.y = Math.PI / 2;
  return m;
};

export function criarCena({ celular }) {
  const grupo = new THREE.Group();
  const pecas = criarPecas(grupo, ['epineuro', 'fasciculo', 'endoneuro', 'axonio', 'mielina', 'ranvier', 'vasos']);
  const seg = celular ? 18 : 36;
  const add = (id, ...objs) => pecas.get(id).add(...objs);

  add('epineuro',
    cilindro(v(-6, 0), v(-1, 0), 2.6, 0xd7b27e, { seg, aberto: true, duplo: true }),
    disco(-1, 0, 0, 2.6, 0xefdcb8, seg),
    disco(-6, 0, 0, 2.6, 0xd7b27e, seg));

  const [dy, dz] = FASCICULOS[0];
  FASCICULOS.forEach(([y, z], i) => {
    const destaque = i === 0;
    const fim = destaque ? 1.6 : 0.5 + (i % 2) * 0.45;
    add('fasciculo', cilindro(v(-1.2, y, z), v(fim, y, z), R_FASCICULO, 0xc7745a, { seg, aberto: true, duplo: true }));
    add('fasciculo', disco(fim - 0.01, y, z, R_FASCICULO, 0xf0c3a6, seg));
    if (destaque) return;
    // Cortes das fibras na face do fascículo: axônio (centro) dentro da mielina.
    const anel = [[0, 0], [0.4, 0], [-0.4, 0], [0.2, 0.35], [-0.2, 0.35], [0.2, -0.35], [-0.2, -0.35]];
    for (const [oy, oz] of celular ? anel.slice(0, 5) : anel) {
      add('mielina', disco(fim, y + oy, z + oz, 0.15, 0xdcd5f2, 12));
      add('axonio', disco(fim + 0.012, y + oy, z + oz, 0.065, 0xe0a800, 10));
    }
  });

  // Axônios que saem do fascículo em destaque.
  const feixe = [[0.36, 0.1], [-0.36, 0.08], [0.05, -0.4], [0.2, 0.4], [-0.22, -0.3], [-0.2, 0.38]];
  (celular ? feixe.slice(0, 4) : feixe).forEach(([oy, oz], i) => {
    const fim = 2.5 + (i % 3) * 0.45;
    add('axonio', cilindro(v(-0.5, dy + oy, dz + oz), v(fim, dy + oy, dz + oz), 0.09, 0xe0a800, { seg: 10 }));
  });

  // Um axônio levado até o fim: endoneuro, mielina em segmentos e nódulos.
  add('axonio', cilindro(v(-0.5, dy, dz), v(7.4, dy, dz), 0.14, 0xe0a800, { seg: 14 }));
  add('axonio', esfera(0.14, 0xe0a800, v(7.4, dy, dz)));
  add('endoneuro', cilindro(v(1.6, dy, dz), v(3.9, dy, dz), 0.56, 0x6fa8dc, { seg, aberto: true, duplo: true, opacidade: 0.3 }));
  for (const x of [2.15, 3.5, 4.85, 6.2]) {
    add('mielina', cilindro(v(x, dy, dz), v(x + 1.05, dy, dz), 0.34, 0xdcd5f2, { seg }));
    add('mielina', disco(x, dy, dz, 0.34, 0xc3b8ea, seg), disco(x + 1.05, dy, dz, 0.34, 0xc3b8ea, seg));
  }
  for (const x of [3.35, 4.7, 6.05]) {
    const anel = malha(new THREE.TorusGeometry(0.2, 0.05, 8, 24), 0xe4572e, undefined, v(x, dy, dz));
    anel.rotation.y = Math.PI / 2;
    add('ranvier', anel);
  }

  // Vasos serpenteando pela superfície do epineuro (artéria e veia).
  const vaso = (angulo, cor, raio) => {
    const pontos = [];
    for (let i = 0; i <= 8; i++) {
      const a = angulo + Math.sin(i * 1.3) * 0.18;
      pontos.push(v(-6 + i * 0.63, Math.sin(a) * 2.66, Math.cos(a) * 2.66));
    }
    return tubo(pontos, raio, cor, { seg: celular ? 24 : 48 });
  };
  add('vasos', vaso(0.35, 0xb3342c, 0.12), vaso(0.65, 0x2f5fa8, 0.15), vaso(-0.4, 0xb3342c, 0.08));

  return {
    grupo,
    pecas,
    ancoras: {
      epineuro: v(-4.3, -1.4, 2.2),
      fasciculo: v(0.9, -0.15, 2.2),
      endoneuro: v(2.4, dy + 0.55, dz),
      axonio: v(7.3, dy, dz),
      mielina: v(5.35, dy + 0.34, dz),
      ranvier: v(4.7, dy - 0.25, dz),
      vasos: v(-3.2, 2.5, 1),
    },
    direcao: v(0.6, 0.32, 1),
    // Em tela estreita o nervo fica de pé (axônios para baixo).
    retrato: { giroZ: -Math.PI / 2, direcao: v(0.35, -0.55, 1) },
  };
}
