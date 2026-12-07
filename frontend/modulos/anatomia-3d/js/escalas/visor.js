/**
 * visor.js — tela do "Atlas em escalas": caminho clicável, palco, árvore de
 * chaves, ficha da peça e controles. No nível 1 o palco é transparente e quem
 * aparece é o próprio Atlas (corpo.js); nos demais, as cenas de palco.js.
 */
import {
  Z_PASSO, ETAPAS, estadoInicial, aplicarZoom, irPara, distanciaRelativa, planoTransicao, criarChaves,
  alternarNivel, alternarPeca, pecaVisivel, migalhas, quadroSinapse, inicioDaProximaEtapa,
} from './regras.js';
import { criarPalco } from './palco.js';
import { criarArvore } from './arvore.js';
import { ligarGestos } from './gestos.js';
import { nomeDaFonte } from '../core/molecular.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const eCelular = () => !window.matchMedia('(min-width: 600px) and (min-height: 600px)').matches;

export function criarVisor({ dados, molecular, corpo, reducedMotion, onFechar }) {
  const { h } = window.LaiftDom;
  const celular = eCelular();
  const total = dados.niveis.length;
  const itensMoleculares = new Map(((molecular && molecular.itens) || []).map((i) => [i.id, i]));
  let estado = estadoInicial();
  let chaves = criarChaves(dados);
  let escolhida = null;
  let transicao = false;
  let tocando = !reducedMotion();
  let tempo = ETAPAS[0].s * 0.6;
  let etapaNaTela = '';
  let encerrado = false;
  let ultimoQuadro = null;
  let corpoPronto = false;

  const nivelAtual = () => dados.niveis[estado.nivel];
  const peca = (id) => dados.niveis.flatMap((n) => n.pecas).find((p) => p.id === id);

  // ---- Estrutura ----
  const botao = (rotulo, texto, aoClicar, extra = {}) => h('button', {
    type: 'button', className: 'escalas-botao', 'aria-label': rotulo, title: rotulo, text: texto, onClick: aoClicar, ...extra,
  });
  const caminho = h('ol', {});
  const fechar = botao('Fechar a vista em escalas', '×', () => encerrar(), { className: 'escalas-botao escalas-fechar' });
  const topo = h('header', { className: 'escalas-topo' }, [
    h('nav', { className: 'escalas-caminho', 'aria-label': 'Caminho das escalas' }, [caminho]), fechar,
  ]);

  const status = h('p', { className: 'escalas-status', role: 'status' });
  const aviso = h('p', { className: 'escalas-aviso' });
  const veu = h('div', { className: 'escalas-veu', 'aria-hidden': 'true' });
  const palcoEl = h('div', {
    className: 'escalas-palco', tabindex: '0', role: 'group',
    'aria-label': 'Cena. Mais e menos aproximam e afastam; as setas giram.',
  }, [status]);

  const arvore = criarArvore({
    dados,
    onChaveNivel: (id) => { chaves = alternarNivel(chaves, id); aplicarChaves(); },
    onChavePeca: (nivel, id) => { chaves = alternarPeca(chaves, nivel, id); aplicarChaves(); },
    onNivel: (i) => saltar(i),
    onPeca: async (i, id) => {
      if (i !== estado.nivel) await saltar(i);
      escolher(id);
      if (celular) mostrarArvore(false);
    },
  });
  const arvoreEl = h('aside', { className: 'escalas-arvore', id: 'escalas-arvore', 'aria-label': 'Árvore das escalas' }, [
    h('div', { className: 'escalas-arvore-topo' }, [
      h('h2', { text: 'Escalas e peças' }),
      botao('Fechar a árvore', '×', () => mostrarArvore(false), { className: 'escalas-botao escalas-arvore-fechar' }),
    ]),
    arvore.elemento,
  ]);

  const infoNome = h('h2', { className: 'escalas-info-nome' });
  const infoTexto = h('p', { className: 'escalas-info-texto' });
  const infoFontes = h('ul', { className: 'escalas-fontes', 'aria-label': 'Fontes' });
  const info = h('section', { className: 'escalas-info', 'aria-label': 'Sobre a peça', tabindex: '0' }, [infoNome, infoTexto, infoFontes]);

  const etapaNome = h('strong', {});
  const etapaTexto = h('span', {});
  const etapaFontes = h('ul', { className: 'escalas-fontes', 'aria-label': 'Fontes da etapa' });
  const botaoPausa = botao('Pausar a animação', 'Pausar', () => { tocando = !tocando; pintarPausa(); });
  const animacao = h('div', { className: 'escalas-animacao' }, [
    h('p', { className: 'escalas-etapa' }, [etapaNome, ' ', etapaTexto]),
    h('div', { className: 'escalas-animacao-botoes' }, [
      botaoPausa,
      botao('Próxima etapa', 'Próxima etapa', () => { tocando = false; tempo = inicioDaProximaEtapa(tempo); pintarPausa(); pintarEtapa(); }),
    ]),
    etapaFontes,
  ]);

  const menos = botao('Afastar', '−', () => zoom(-Z_PASSO));
  const mais = botao('Aproximar', '+', () => zoom(Z_PASSO));
  const verArvore = botao('Escalas e peças', 'Peças', () => mostrarArvore(!arvoreEl.classList.contains('escalas-aberta')), {
    className: 'escalas-botao escalas-ver-arvore', 'aria-controls': 'escalas-arvore', 'aria-expanded': 'false',
  });
  const controles = h('div', { className: 'escalas-controles' }, [menos, mais, verArvore]);

  const raiz = h('div', { className: 'escalas', role: 'dialog', 'aria-modal': 'true', 'aria-label': dados.titulo }, [
    topo, arvoreEl, h('div', { className: 'escalas-centro' }, [palcoEl, veu, aviso, controles]),
    h('div', { className: 'escalas-lado' }, [animacao, info]),
  ]);
  document.body.appendChild(raiz);
  document.body.classList.add('atlas-escalas-aberto');
  const canvasAtlas = document.getElementById('atlas-canvas');
  const tabAnterior = canvasAtlas ? canvasAtlas.getAttribute('tabindex') : null;
  if (canvasAtlas) canvasAtlas.setAttribute('tabindex', '-1');

  let palco = null;
  try {
    palco = criarPalco({ host: palcoEl, celular, nomeDe: (id) => (peca(id) || { nome: id }).nome, onEscolher: (id) => escolher(id) });
  } catch (err) {
    console.warn('[atlas] palco das escalas indisponível:', err);
    status.textContent = 'Este aparelho não conseguiu abrir a cena 3D.';
  }

  // ---- Pintura ----
  function pintarFontes(lista, fontes, itemMolecular) {
    const links = (fontes || []).map((id) => dados.fontes[id]).filter(Boolean).map((f) => ({ nome: f.nome, url: f.url, licenca: f.licenca }));
    if (itemMolecular && itemMolecular.fonte) {
      const f = itemMolecular.fonte;
      links.push({ nome: `${nomeDaFonte(f)} ${itemMolecular.id.split(':')[1]}`, url: f.url, licenca: f.licenca });
    }
    lista.replaceChildren(...links.map((f) => h('li', {}, [
      h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer', text: f.nome }), ` (${f.licenca})`,
    ])));
  }

  function pintarInfo() {
    const nivel = nivelAtual();
    const p = (escolhida && nivel.pecas.find((x) => x.id === escolhida)) || nivel.pecas[0];
    infoNome.textContent = p.nome;
    infoTexto.textContent = p.texto;
    pintarFontes(infoFontes, p.fontes, p.molecular ? itensMoleculares.get(p.molecular) : null);
  }

  function pintarPausa() {
    botaoPausa.textContent = tocando ? 'Pausar' : 'Reproduzir';
    botaoPausa.setAttribute('aria-label', tocando ? 'Pausar a animação' : 'Reproduzir a animação');
    botaoPausa.title = botaoPausa.getAttribute('aria-label');
    // Parado, cada etapa é anunciada; rodando, o leitor de tela não é interrompido.
    animacao.setAttribute('aria-live', tocando ? 'off' : 'polite');
  }

  function pintarEtapa() {
    const quadro = quadroSinapse(tempo);
    ultimoQuadro = quadro;
    if (palco) palco.animar(quadro);
    if (quadro.etapa === etapaNaTela) return;
    etapaNaTela = quadro.etapa;
    const e = dados.etapas.find((x) => x.id === quadro.etapa);
    etapaNome.textContent = e.nome;
    etapaTexto.textContent = e.texto;
    pintarFontes(etapaFontes, e.fontes);
  }

  function pintarNivel() {
    const nivel = nivelAtual();
    raiz.dataset.nivel = nivel.id;
    caminho.replaceChildren(...migalhas(dados, estado.nivel).map((m) => h('li', {}, [
      h('button', {
        type: 'button', className: 'escalas-migalha', 'aria-current': m.atual ? 'step' : 'false',
        dataset: { nivel: m.id }, text: m.nome, onClick: () => saltar(m.indice),
      }),
    ])));
    const marcada = caminho.querySelector('[aria-current="step"]');
    if (marcada) marcada.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    aviso.textContent = nivel.aviso;
    animacao.hidden = nivel.id !== 'sinapse';
    menos.disabled = estado.nivel === 0 && estado.z <= 0;
    mais.disabled = estado.nivel === total - 1 && estado.z >= 1;
  }

  function aplicarChaves() {
    const nivel = nivelAtual();
    if (estado.nivel === 0) {
      corpo.aplicar({ mediano: pecaVisivel(chaves, nivel.id, 'mediano'), ossos: pecaVisivel(chaves, nivel.id, 'ossos') });
    } else if (palco) {
      palco.visibilidade((id) => pecaVisivel(chaves, nivel.id, id));
    }
    arvore.atualizar({ chaves, nivel: estado.nivel, peca: escolhida });
  }

  function escolher(id) {
    escolhida = id;
    if (palco && estado.nivel > 0) palco.destacar(id);
    pintarInfo();
    info.scrollTop = 0;
    arvore.atualizar({ chaves, nivel: estado.nivel, peca: escolhida });
  }

  function mostrarArvore(sim) {
    arvoreEl.classList.toggle('escalas-aberta', sim);
    verArvore.setAttribute('aria-expanded', String(sim));
  }

  // ---- Níveis e zoom ----
  async function montarNivel() {
    escolhida = null;
    pintarNivel();
    pintarInfo();
    if (estado.nivel === 0) {
      if (palco) palco.esconder();
      status.textContent = corpoPronto ? '' : 'Carregando o sistema nervoso…';
    } else if (palco) {
      status.textContent = 'Montando a cena…';
      try {
        await palco.mostrar(nivelAtual().id);
        status.textContent = '';
      } catch (err) {
        console.warn('[atlas] cena das escalas não carregou:', err);
        status.textContent = 'Não foi possível carregar esta cena. Toque no nível para tentar de novo.';
      }
      if (nivelAtual().id === 'sinapse') { etapaNaTela = ''; pintarEtapa(); }
    }
    aplicarChaves();
  }

  async function trocar(sentido) {
    transicao = true;
    raiz.dataset.transicao = 'true';
    const plano = planoTransicao({ sentido, reducedMotion: reducedMotion(), celular });
    veu.style.transitionDuration = `${plano.ms}ms`;
    veu.classList.add('escalas-veu-fechado');
    await espera(plano.ms);
    if (encerrado) return;
    await montarNivel();
    if (estado.nivel === 0) corpo.enquadrar(palcoEl);
    veu.classList.remove('escalas-veu-fechado');
    const inicio = performance.now();
    const alvo = distanciaRelativa(estado.z);
    // A cena nova chega de mais longe (descendo) ou de mais perto (subindo).
    while (plano.camera !== 1 && !encerrado && palco) {
      const k = Math.min(1, (performance.now() - inicio) / plano.ms);
      palco.distancia(alvo * (plano.camera + (1 - plano.camera) * (1 - (1 - k) ** 3)));
      if (k >= 1) break;
      await new Promise((r) => requestAnimationFrame(r));
    }
    if (palco) palco.distancia(alvo);
    transicao = false;
    raiz.dataset.transicao = 'false';
  }

  function zoom(delta) {
    if (transicao || !delta) return Promise.resolve();
    const antes = estado;
    const novo = aplicarZoom(estado, delta, total);
    estado = { nivel: novo.nivel, z: novo.z };
    if (novo.mudou) return trocar(novo.mudou);
    const razao = distanciaRelativa(estado.z) / distanciaRelativa(antes.z);
    if (estado.nivel === 0) corpo.zoom(razao);
    else if (palco) palco.distancia(distanciaRelativa(estado.z));
    pintarNivel();
    return Promise.resolve();
  }

  function saltar(indice) {
    if (transicao) return Promise.resolve();
    const novo = irPara(estado, indice, total);
    estado = { nivel: novo.nivel, z: novo.z };
    if (novo.mudou) return trocar(novo.mudou);
    return montarNivel();
  }

  // ---- Laço: espera o corpo chegar, anda a sinapse e desenha ----
  let antes = performance.now();
  let laco = requestAnimationFrame(function passo(agora) {
    if (encerrado) return;
    const dt = Math.min(0.1, Math.max(0, (agora - antes) / 1000));
    antes = agora;
    if (!corpoPronto && corpo.pronto()) {
      corpoPronto = true;
      if (estado.nivel === 0) { status.textContent = ''; aplicarChaves(); corpo.enquadrar(palcoEl); }
    }
    if (estado.nivel > 0 && palco) {
      if (tocando && nivelAtual().id === 'sinapse' && !transicao) { tempo += dt; pintarEtapa(); }
      palco.quadro();
    }
    laco = requestAnimationFrame(passo);
  });

  // ---- Teclado e gestos ----
  ligarGestos(palcoEl, {
    zoom,
    girar: (dx, dy) => { if (palco && estado.nivel > 0) palco.girar(dx, dy); },
    toque: (x, y) => { if (palco && estado.nivel > 0) palco.escolher(x, y); },
  });
  raiz.addEventListener('keydown', (evt) => {
    if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
    evt.stopPropagation(); // os atalhos do Atlas por baixo não valem aqui
    if (evt.key === 'Escape') {
      evt.preventDefault();
      if (arvoreEl.classList.contains('escalas-aberta')) { mostrarArvore(false); verArvore.focus(); } else encerrar();
    } else if (evt.key === '+' || evt.key === '=') zoom(Z_PASSO);
    else if (evt.key === '-' || evt.key === '_') zoom(-Z_PASSO);
    else if (evt.target === palcoEl && /^Arrow/.test(evt.key) && palco) {
      evt.preventDefault();
      palco.girar(({ ArrowLeft: -20, ArrowRight: 20 })[evt.key] || 0, ({ ArrowUp: -20, ArrowDown: 20 })[evt.key] || 0);
    }
  });

  function encerrar() {
    if (encerrado) return;
    encerrado = true;
    cancelAnimationFrame(laco);
    if (palco) palco.encerrar();
    raiz.remove();
    document.body.classList.remove('atlas-escalas-aberto');
    if (canvasAtlas && tabAnterior !== null) canvasAtlas.setAttribute('tabindex', tabAnterior);
    corpo.restaurar();
    delete window.__atlasEscalas;
    onFechar();
  }

  corpo.entrar();
  pintarPausa();
  montarNivel();
  raiz.dataset.transicao = 'false';
  fechar.focus({ preventScroll: true });

  // Gancho de teste, só leitura (scripts/e2e/atlas-escalas.e2e.js).
  window.__atlasEscalas = Object.freeze({
    estado: () => ({
      nivel: estado.nivel, z: estado.z, transicao, tocando, tempo, quadro: ultimoQuadro, corpoPronto,
      visiveis: palco ? palco.pecasVisiveis() : [],
    }),
  });

  return { encerrar };
}
