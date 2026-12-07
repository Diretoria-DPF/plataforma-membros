/**
 * palco.js — desenha as cenas esquemáticas (níveis 2 a 4) num canvas próprio.
 * ---------------------------------------------------------------------------
 * Cada cena é um módulo baixado na primeira visita. Câmera enquadrada pela
 * caixa da cena, giro por arraste, escolha de peça por raio e rótulos em HTML.
 * Só redesenha quando algo muda (`quadro` devolve se desenhou).
 */
import * as THREE from '../../vendor/three/three.module.js';
import { distanciaDeEnquadramento, semSobreposicao } from './regras.js';

const CENAS = {
  nervo: () => import('./cena-nervo.js'),
  neuronio: () => import('./cena-neuronio.js'),
  sinapse: () => import('./cena-sinapse.js'),
};
const FOV = 35;
const DESTAQUE = 0x2b4a8b;

export function criarPalco({ host, celular, nomeDe, onEscolher }) {
  const { h } = window.LaiftDom;
  const renderer = new THREE.WebGLRenderer({ antialias: !celular, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, celular ? 1.5 : 2));
  renderer.domElement.className = 'escalas-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const camada = h('div', { className: 'escalas-rotulos', 'aria-hidden': 'true' });
  host.append(renderer.domElement, camada);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b6f80, 1.7));
  const luz = new THREE.DirectionalLight(0xffffff, 1.3);
  luz.position.set(3, 5, 6);
  scene.add(luz);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  const pivo = new THREE.Group();
  scene.add(pivo);

  const prontas = new Map();
  const centro = new THREE.Vector3();
  const tamanho = new THREE.Vector3();
  const direcao = new THREE.Vector3(0, 0, 1);
  let atual = null; // { id, cena, rotulos }
  let multiplicador = 1;
  let giro = { x: 0, y: 0 };
  let escolhida = null;
  let sujo = true;
  let larguraUtil = 1;

  const medidas = () => ({ w: Math.max(1, host.clientWidth), h: Math.max(1, host.clientHeight) });

  async function carregar(id) {
    if (!prontas.has(id)) {
      const promessa = CENAS[id]().then((m) => m.criarCena({ celular }));
      prontas.set(id, promessa);
      promessa.catch(() => prontas.delete(id)); // permite tentar de novo
    }
    return prontas.get(id);
  }

  /** Gira a cena conforme a tela e mede a caixa para enquadrar. */
  function enquadrar() {
    if (!atual) return;
    const { w, h: alto } = medidas();
    const { cena } = atual;
    const deitada = w / alto < 0.85;
    const ajuste = deitada ? cena.retrato : null;
    cena.grupo.rotation.set(0, 0, ajuste ? ajuste.giroZ : 0);
    cena.grupo.position.set(0, 0, 0);
    pivo.rotation.set(0, 0, 0);
    cena.grupo.updateWorldMatrix(true, true);
    const caixa = new THREE.Box3().setFromObject(cena.grupo);
    caixa.getCenter(centro);
    caixa.getSize(tamanho);
    cena.grupo.position.sub(centro);
    direcao.copy(ajuste ? ajuste.direcao : cena.direcao).normalize();
    larguraUtil = (ajuste && ajuste.larguraUtil) || 1;
    renderer.setSize(w, alto, false);
    camera.aspect = w / alto;
    camera.updateProjectionMatrix();
    sujo = true;
  }

  function posicionarCamera() {
    const d = distanciaDeEnquadramento({
      largura: tamanho.x * larguraUtil, altura: tamanho.y, profundidade: tamanho.z, fovGraus: FOV, aspecto: camera.aspect, margem: 1.1,
    }) * multiplicador;
    camera.position.copy(direcao).multiplyScalar(d);
    camera.lookAt(0, 0, 0);
    pivo.rotation.set(giro.x, giro.y, 0);
  }

  function criarRotulos(cena) {
    camada.replaceChildren();
    return Object.entries(cena.ancoras).map(([id, ponto]) => {
      const el = h('span', { className: 'escalas-rotulo', dataset: { peca: id }, text: nomeDe(id) });
      camada.appendChild(el);
      return { id, ponto, el };
    });
  }

  function desenharRotulos() {
    const { w, h: alto } = medidas();
    const p = new THREE.Vector3();
    const caixas = [];
    for (const r of atual.rotulos) {
      if (!atual.cena.pecas.get(r.id).visible) { r.el.hidden = true; continue; }
      r.el.hidden = false;
      p.copy(r.ponto).applyMatrix4(atual.cena.grupo.matrixWorld).project(camera);
      const largura = r.el.offsetWidth;
      const altura = r.el.offsetHeight;
      const x = Math.min(Math.max((p.x * 0.5 + 0.5) * w - largura / 2, 4), w - largura - 4);
      const y = Math.min(Math.max((0.5 - p.y * 0.5) * alto - altura / 2, 4), alto - altura - 4);
      r.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      caixas.push({ id: r.id, x, y, w: largura + 2, h: altura + 2, prioridade: r.id === escolhida ? 100 : 1 });
    }
    const cabem = semSobreposicao(caixas);
    for (const r of atual.rotulos) {
      r.el.style.visibility = cabem.has(r.id) ? 'visible' : 'hidden';
      r.el.classList.toggle('escalas-rotulo-ativo', r.id === escolhida);
    }
  }

  function destacar(id) {
    escolhida = id;
    if (!atual) return;
    for (const [peca, grupo] of atual.cena.pecas) {
      grupo.traverse((o) => { if (o.material && o.material.emissive) o.material.emissive.setHex(peca === id ? DESTAQUE : 0); });
    }
    sujo = true;
  }

  const raio = new THREE.Raycaster();
  function escolher(clientX, clientY) {
    if (!atual) return;
    const r = renderer.domElement.getBoundingClientRect();
    raio.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), camera);
    const visiveis = [...atual.cena.pecas.values()].filter((g) => g.visible);
    const pecas = raio.intersectObjects(visiveis, true)
      .filter((hit) => hit.object.visible)
      .map((hit) => { let o = hit.object; while (o && !o.userData.peca) o = o.parent; return o && o.userData.peca; })
      .filter(Boolean);
    // A fenda é só um fundo: qualquer outra peça sob o toque ganha dela.
    const id = pecas.find((p) => p !== 'fenda') || pecas[0];
    if (id) onEscolher(id);
  }

  const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(() => enquadrar()) : null;
  if (observador) observador.observe(host);

  return {
    /** @returns {Promise<boolean>} false se outra cena foi pedida enquanto esta carregava. */
    async mostrar(id) {
      const cena = await carregar(id);
      pivo.clear();
      pivo.add(cena.grupo);
      giro = { x: 0, y: 0 };
      atual = { id, cena, rotulos: criarRotulos(cena) };
      enquadrar();
      destacar(null);
      return true;
    },
    esconder() { atual = null; pivo.clear(); camada.replaceChildren(); sujo = true; },
    distancia(m) { multiplicador = m; sujo = true; },
    girar(dx, dy) {
      giro = { x: Math.min(Math.max(giro.x + dy * 0.006, -0.9), 0.9), y: giro.y + dx * 0.008 };
      sujo = true;
    },
    visibilidade(eVisivel) {
      if (!atual) return;
      for (const [id, grupo] of atual.cena.pecas) grupo.visible = eVisivel(id);
      sujo = true;
    },
    pecasVisiveis: () => (atual ? [...atual.cena.pecas].filter(([, g]) => g.visible).map(([id]) => id) : []),
    animar(quadro) {
      if (atual && atual.cena.atualizar) { atual.cena.atualizar(quadro); sujo = true; }
    },
    destacar,
    escolher,
    quadro() {
      if (!atual || !sujo) return false;
      sujo = false;
      posicionarCamera();
      scene.updateMatrixWorld(true);
      renderer.render(scene, camera);
      desenharRotulos();
      return true;
    },
    encerrar() {
      if (observador) observador.disconnect();
      for (const promessa of prontas.values()) {
        promessa.then((cena) => cena.grupo.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        })).catch(() => {});
      }
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
