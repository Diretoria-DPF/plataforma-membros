/**
 * cena-neuronio.js — nível 3: neurônio motor com corpo celular aberto
 * (núcleo, retículo rugoso, Golgi, mitocôndrias), dendritos, axônio e terminais.
 */
import { THREE, v, malha, esfera, tubo, capsula, mitocondria, criarPecas } from './formas.js';

const SOMA = Object.freeze({ x: -4, raio: 1.75 });

export function criarCena({ celular }) {
  const grupo = new THREE.Group();
  const pecas = criarPecas(grupo, [
    'soma', 'nucleo', 'dendritos', 'reticulo', 'golgi', 'mitocondrias', 'cone', 'axonio-motor', 'mielina-motor', 'terminal-motor',
  ]);
  const seg = celular ? 20 : 40;
  const add = (id, ...objs) => pecas.get(id).add(...objs);
  const centro = v(SOMA.x, 0, 0);

  // Corpo celular translúcido, para as organelas aparecerem.
  add('soma', esfera(SOMA.raio, 0xe9a23b, centro, { seg, opacidade: 0.26 }));
  const contorno = malha(new THREE.TorusGeometry(SOMA.raio, 0.06, 8, seg * 2), 0xc77d12, undefined, centro);
  add('soma', contorno);

  const nucleo = v(SOMA.x - 0.25, 0.15, 0);
  add('nucleo', esfera(0.62, 0x7b52c4, nucleo, { seg, opacidade: 0.85 }), esfera(0.2, 0x3d2470, v(nucleo.x + 0.12, 0.28, 0.55)));

  // Retículo rugoso: lâminas curvas em volta do núcleo, com ribossomos.
  for (let i = 0; i < 4; i++) {
    const raio = 0.82 + i * 0.17;
    const inicio = Math.PI * 0.62 + i * 0.07;
    const arco = Math.PI * 0.62;
    const lamina = malha(new THREE.TorusGeometry(raio, 0.045, 6, 28, arco), 0x2f8f9d, undefined, v(nucleo.x, nucleo.y, 0.2 - i * 0.05));
    lamina.rotation.z = inicio;
    add('reticulo', lamina);
    for (let k = 0; k <= (celular ? 4 : 8); k++) {
      const a = inicio + (arco * k) / (celular ? 4 : 8);
      add('reticulo', esfera(0.055, 0x14545d, v(nucleo.x + Math.cos(a) * raio, nucleo.y + Math.sin(a) * raio, 0.29 - i * 0.05), { seg: 8 }));
    }
  }

  // Golgi: cisternas empilhadas e vesículas.
  for (let i = 0; i < 4; i++) {
    const c = malha(new THREE.TorusGeometry(0.55 - i * 0.07, 0.065, 8, 24, Math.PI * 0.75), 0xd4477f, undefined,
      v(SOMA.x + 0.35, -0.35 - i * 0.17, 0.45));
    c.rotation.z = Math.PI * 1.12;
    add('golgi', c);
  }
  for (const [x, y] of [[0.95, -0.62], [0.82, -1.0], [-0.2, -0.85]]) add('golgi', esfera(0.1, 0xe879a6, v(SOMA.x + x, y, 0.5), { seg: 10 }));

  add('mitocondrias',
    mitocondria(v(SOMA.x + 0.75, 0.9, 0.3), v(1, 0.5), 1),
    mitocondria(v(SOMA.x - 0.1, 1.35, -0.1), v(1, -0.1), 0.9),
    mitocondria(v(SOMA.x - 1.1, -0.85, 0.35), v(0.5, 1), 0.9),
    mitocondria(v(SOMA.x + 1.15, 0.05, -0.3), v(0.2, 1), 0.85),
    mitocondria(v(1.2, 0, 0.05), v(1, 0), 0.55));

  // Dendritos: três ordens de ramos, cada vez mais finos.
  const ramo = (origem, angulo, comprimento, raio, nivel, z) => {
    const dir = v(Math.cos(angulo), Math.sin(angulo), z);
    const meio = origem.clone().addScaledVector(dir, comprimento * 0.5).add(v(-dir.y * 0.12, dir.x * 0.12, 0));
    const fim = origem.clone().addScaledVector(dir, comprimento);
    add('dendritos', tubo([origem, meio, fim], raio, 0xd98c1f, { seg: celular ? 8 : 16, radial: celular ? 5 : 8 }));
    add('dendritos', esfera(raio, 0xd98c1f, fim, { seg: 8 }));
    if (nivel <= (celular ? 1 : 0)) return;
    ramo(fim, angulo + 0.5, comprimento * 0.7, raio * 0.6, nivel - 1, -z);
    ramo(fim, angulo - 0.45, comprimento * 0.62, raio * 0.6, nivel - 1, z);
  };
  [1.75, 2.5, 3.2, 3.95, 4.55].forEach((a, i) => {
    const origem = v(SOMA.x + Math.cos(a) * SOMA.raio * 0.95, Math.sin(a) * SOMA.raio * 0.95, 0);
    ramo(origem, a, 1.15, 0.2, 2, (i % 2 ? 0.18 : -0.18));
  });

  // Cone de implantação: o corpo celular afina até virar axônio.
  const cone = malha(new THREE.CylinderGeometry(0.17, 0.62, 1.05, seg, 1, true), 0xc77d12, { duplo: true }, v(SOMA.x + 2.12, 0, 0));
  cone.rotation.z = -Math.PI / 2;
  add('cone', cone);

  const eixo = [v(-1.4, 0), v(0, 0.06), v(1.5, -0.04), v(3, 0.05), v(4.4, 0)];
  add('axonio-motor', tubo(eixo, 0.15, 0xe0a800, { seg: celular ? 32 : 64, radial: 10 }));
  for (const x of [-0.75, 0.5, 1.75, 3.0]) {
    add('mielina-motor', capsula(v(x + 0.35, 0.02, 0), 0.34, 0.45, 0xcfc4ef, { direcao: v(1, 0), opacidade: x === 0.5 ? 0.55 : 1, seg: celular ? 10 : 20 }));
  }

  // Terminais: ramos finais com botões.
  const pontas = [[6.2, 1.45], [6.7, 0.5], [6.6, -0.55], [6.0, -1.45]];
  pontas.forEach(([x, y], i) => {
    add('terminal-motor', tubo([v(4.35, 0), v(5.2, y * 0.35), v(x, y)], 0.085, 0xe0a800, { seg: 20 }));
    add('terminal-motor', esfera(0.3, 0xb7791f, v(x + 0.15, y, 0), { seg: 16 }));
    for (let k = 0; k < 3; k++) {
      add('terminal-motor', esfera(0.06, 0xfff1c9, v(x + 0.1 + k * 0.09, y + (k - 1) * 0.09, 0.3), { seg: 8 }));
    }
    if (i === 1) add('mitocondrias', mitocondria(v(x - 0.45, y - 0.12, 0.12), v(1, 0.3), 0.45));
  });

  return {
    grupo,
    pecas,
    ancoras: {
      soma: v(SOMA.x, -1.75, 0),
      nucleo: v(nucleo.x, nucleo.y, 0.65),
      dendritos: v(SOMA.x - 2.3, 1.9, 0),
      reticulo: v(SOMA.x - 1.35, 0.35, 0.3),
      golgi: v(SOMA.x + 0.4, -0.95, 0.5),
      mitocondrias: v(SOMA.x + 0.75, 1.05, 0.4),
      cone: v(SOMA.x + 2.15, -0.45, 0),
      'axonio-motor': v(1.25, -0.15, 0.1),
      'mielina-motor': v(2.1, 0.4, 0),
      'terminal-motor': v(6.8, 0.55, 0),
    },
    direcao: v(0.05, 0.12, 1),
    retrato: { giroZ: -Math.PI / 2, direcao: v(0.05, 0.05, 1) },
  };
}
