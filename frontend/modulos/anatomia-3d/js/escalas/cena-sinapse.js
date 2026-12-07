/**
 * cena-sinapse.js — nível 4: junção neuromuscular (sinapse colinérgica) em corte.
 * ---------------------------------------------------------------------------
 * Terminal em cima, fenda no meio, sarcolema com dobras embaixo. `atualizar`
 * desenha um quadro da linha do tempo (regras.quadroSinapse): vesícula funde,
 * acetilcolina atravessa, liga ao receptor e é quebrada pela acetilcolinesterase.
 */
import { THREE, v, malha, esfera, cilindro, tubo, capsula, mitocondria, criarPecas } from './formas.js';

const COR_ACH = 0xd6247a;
const COR_RECEPTOR = 0x2f6fb0;
const COR_ABERTO = 0x25c2e0;
const DOBRAS = [-2.4, -1.2, 0, 1.2, 2.4];
const Y_MEMBRANA = 0.95; // base do terminal
const LIBERACAO = v(0, Y_MEMBRANA - 0.08, 0.15);

/** Contorno do sarcolema: topo em y=0 com dobras estreitas. */
function contornoSarcolema() {
  const pontos = [v(-4.4, 0)];
  for (const x of DOBRAS) pontos.push(v(x - 0.26, 0), v(x - 0.12, -0.12), v(x - 0.1, -0.62), v(x, -0.78), v(x + 0.1, -0.62), v(x + 0.12, -0.12), v(x + 0.26, 0));
  pontos.push(v(4.4, 0));
  return pontos;
}

function receptor(posicao, seg) {
  const g = new THREE.Group();
  const subunidades = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const s = cilindro(v(Math.cos(a) * 0.115, -0.2, Math.sin(a) * 0.115), v(Math.cos(a) * 0.115, 0.24, Math.sin(a) * 0.115), 0.062, COR_RECEPTOR, { seg });
    s.userData.angulo = a;
    subunidades.push(s);
    g.add(s);
  }
  g.position.copy(posicao);
  return { grupo: g, subunidades };
}

/** Abre (afasta as subunidades e clareia) ou fecha o canal. */
function abrir(r, aberto) {
  const raio = aberto ? 0.165 : 0.115;
  for (const s of r.subunidades) {
    s.position.x = Math.cos(s.userData.angulo) * raio;
    s.position.z = Math.sin(s.userData.angulo) * raio;
    s.material.color.setHex(aberto ? COR_ABERTO : COR_RECEPTOR);
  }
}

export function criarCena({ celular }) {
  const grupo = new THREE.Group();
  const pecas = criarPecas(grupo, ['terminal', 'vesiculas', 'mitocondrias-terminal', 'acetilcolina', 'fenda', 'receptor', 'ache', 'fibra']);
  const add = (id, ...objs) => pecas.get(id).add(...objs);
  const seg = celular ? 10 : 18;

  // Terminal: metade de trás de um botão (corte), com o contorno da membrana.
  const perfil = [[0.001, Y_MEMBRANA], [2.4, Y_MEMBRANA], [3.15, 1.25], [3.45, 2.1], [3.05, 3.15], [1.75, 3.9], [0.85, 4.35], [0.7, 5.2]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const casca = malha(new THREE.LatheGeometry(perfil, celular ? 18 : 36, Math.PI / 2, Math.PI), 0xf0c36a, { duplo: true });
  casca.scale.z = 0.35;
  add('terminal', casca);
  const borda = [...perfil.slice(1).reverse().map((p) => v(p.x, p.y)), v(0, Y_MEMBRANA), ...perfil.slice(1).map((p) => v(-p.x, p.y))];
  add('terminal', tubo(borda, 0.085, 0xb7791f, { seg: celular ? 80 : 160 }));

  // Vesículas com acetilcolina dentro; a primeira é a que se funde.
  const vesicula = (pos) => {
    const g = new THREE.Group();
    g.add(esfera(0.34, 0xfff4d6, v(0, 0, 0), { seg, opacidade: 0.55 }));
    const anel = malha(new THREE.TorusGeometry(0.34, 0.035, 6, seg * 2), 0x8a5a12);
    g.add(anel);
    for (const [x, y] of [[-0.12, 0.05], [0.11, 0.1], [0.02, -0.13]]) g.add(esfera(0.07, COR_ACH, v(x, y, 0.05), { seg: 8 }));
    g.position.copy(pos);
    add('vesiculas', g);
    return g;
  };
  const ativa = vesicula(v(0, 2.1, 0.15));
  const repouso = [[-1.55, 1.55], [1.5, 1.5], [-2.3, 2.15], [2.35, 2.2], [-0.85, 2.55], [0.9, 2.75], [-1.7, 2.95], [0.05, 3.2], [1.85, 3.05]];
  (celular ? repouso.slice(0, 6) : repouso).forEach(([x, y]) => vesicula(v(x, y, 0.05)));

  add('mitocondrias-terminal',
    mitocondria(v(-2.55, 1.45, 0), v(1, 0.6), 1.15),
    mitocondria(v(2.6, 3.0, -0.1), v(1, -0.7), 1.05),
    mitocondria(v(-0.7, 3.65, -0.1), v(1, 0.15), 1));

  // Fenda: faixa translúcida entre as duas membranas.
  add('fenda', malha(new THREE.PlaneGeometry(8.8, Y_MEMBRANA - 0.1), 0x7fc4e8, { opacidade: 0.2, duplo: true }, v(0, Y_MEMBRANA / 2 + 0.02, -0.55)));

  // Fibra muscular: sarcoplasma recortado pelas dobras, membrana e miofibrilas.
  const contorno = contornoSarcolema();
  const forma = new THREE.Shape();
  forma.moveTo(-4.4, -2.9);
  contorno.forEach((p) => forma.lineTo(p.x, p.y));
  forma.lineTo(4.4, -2.9);
  forma.closePath();
  add('fibra', malha(new THREE.ExtrudeGeometry(forma, { depth: 1.3, bevelEnabled: false }), 0xc4606a, undefined, v(0, 0, -1)));
  for (const z of [0.31, -1]) {
    add('fibra', tubo(contorno.map((p) => v(p.x, p.y, z)), 0.06, 0x7d2832, { seg: celular ? 160 : 320, radial: 6 }));
  }
  for (const y of [-1.35, -1.9, -2.45]) {
    add('fibra', cilindro(v(-4.4, y, 0.3), v(4.4, y, 0.3), 0.22, 0xe3969b, { seg }));
    for (let x = -4; x <= 4; x += celular ? 1.6 : 0.8) {
      add('fibra', cilindro(v(x, y, 0.3), v(x + 0.18, y, 0.3), 0.235, 0x9c3f4a, { seg }));
    }
  }

  // Receptores nas cristas, junto à boca das dobras.
  const receptores = [];
  for (const x of [-3.0, -1.75, -0.65, 0.65, 1.75, 3.0]) {
    for (const z of celular ? [0.15] : [0.15, -0.6]) {
      const r = receptor(v(x, 0, z), celular ? 6 : 10);
      add('receptor', r.grupo);
      receptores.push({ ...r, x, frente: z > 0 });
    }
  }

  // Acetilcolinesterase: aglomerados presos na fenda e nas dobras.
  const enzimas = [];
  const posicoesAche = [[-2.4, 0.3], [-1.2, 0.34], [0, 0.3], [1.2, 0.34], [2.4, 0.3], [-1.2, -0.3], [1.2, -0.3], [-3.7, 0.32], [3.7, 0.32]];
  (celular ? posicoesAche.slice(0, 5) : posicoesAche).forEach(([x, y]) => {
    const g = new THREE.Group();
    for (const [dx, dy] of [[-0.09, 0], [0.09, 0.02], [0, 0.11], [0, -0.07]]) {
      g.add(malha(new THREE.IcosahedronGeometry(0.1, 0), 0x2e9e5b, undefined, v(dx, dy, 0)));
    }
    g.position.set(x, y, 0.4);
    add('ache', g);
    enzimas.push(g.position);
  });

  // Acetilcolina solta: duas por receptor ativo (três receptores) e algumas que sobram.
  const ativos = receptores.filter((r) => r.frente && Math.abs(r.x) <= 1.75).filter((r) => r.x !== 0.65);
  const alvos = ativos.flatMap((r) => [v(r.x - 0.11, 0.33, 0.28), v(r.x + 0.11, 0.33, 0.28)]);
  alvos.push(v(2.4, 0.42, 0.45), v(-2.4, 0.42, 0.45));
  const moleculas = alvos.map((alvo, i) => {
    const inicio = LIBERACAO.clone().add(v(((i % 4) - 1.5) * 0.16, 0, (i % 2) * 0.1));
    const acetilcolina = esfera(0.105, COR_ACH, inicio, { seg: 10 });
    const colina = esfera(0.075, 0x8b3fb0, inicio, { seg: 8 });
    const acetato = esfera(0.055, 0xf08c00, inicio, { seg: 8 });
    add('acetilcolina', acetilcolina, colina, acetato);
    const enzima = enzimas.reduce((perto, p) => (p.distanceTo(alvo) < perto.distanceTo(alvo) ? p : perto), enzimas[0]);
    return { inicio, alvo, enzima, acetilcolina, colina, acetato };
  });

  const suave = (k) => k * k * (3 - 2 * k);

  function atualizar(quadro) {
    const f = suave(quadro.fusao);
    ativa.position.y = 2.1 - f * (2.1 - Y_MEMBRANA - 0.22);
    ativa.scale.set(1 + Math.max(0, f - 0.7), 1 - Math.max(0, f - 0.7) * 2.4, 1);
    const liberou = quadro.etapa !== 'liberacao' || quadro.fusao > 0.75;
    const quebrando = quadro.etapa === 'degradacao';
    // Metade da etapa para ir até a enzima, metade para os produtos se afastarem.
    const ida = suave(Math.min(1, quadro.quebra * 2));
    const depois = Math.max(0, quadro.quebra * 2 - 1);
    for (const m of moleculas) {
      const livre = !quebrando || ida < 1;
      m.acetilcolina.visible = liberou && livre;
      m.colina.visible = m.acetato.visible = !livre;
      const t = suave(quadro.travessia);
      m.acetilcolina.position.lerpVectors(m.inicio, m.alvo, t);
      m.acetilcolina.position.x += Math.sin(t * Math.PI * 3) * 0.12 * (1 - t);
      if (quebrando) m.acetilcolina.position.lerpVectors(m.alvo, m.enzima, ida);
      m.colina.position.copy(m.enzima).add(v(-0.18 - depois * 0.25, 0.1 + depois * 0.35, 0.1));
      m.acetato.position.copy(m.enzima).add(v(0.18 + depois * 0.25, 0.08 + depois * 0.28, 0.1));
    }
    for (const r of ativos) abrir(r, quadro.canalAberto);
  }

  return {
    grupo,
    pecas,
    atualizar,
    ancoras: {
      terminal: v(0, 4.3, 0),
      vesiculas: v(1.5, 1.85, 0.4),
      'mitocondrias-terminal': v(2.6, 3.25, 0.2),
      acetilcolina: v(-0.2, 0.75, 0.4),
      fenda: v(-3.6, 0.55, 0),
      receptor: v(1.75, 0.05, 0.4),
      ache: v(2.4, 0.3, 0.5),
      fibra: v(0.6, -1.9, 0.6),
    },
    direcao: v(0.04, 0.16, 1),
    retrato: { giroZ: 0, direcao: v(0.02, 0.16, 1), larguraUtil: 0.74 },
  };
}
