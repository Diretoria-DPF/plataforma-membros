/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Atlas em escalas: níveis, zoom, árvore de chaves, transições, animação da sinapse e dados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  Z_INICIAL, estadoInicial, aplicarZoom, irPara, deltaDaRoda, deltaDaPinca, distanciaRelativa,
  planoTransicao, criarChaves, alternarNivel, alternarPeca, pecaVisivel, nivelDaPeca, migalhas,
  ETAPAS, CICLO_S, quadroSinapse, inicioDaProximaEtapa, distanciaDeEnquadramento, semSobreposicao, enquadramentoNoPalco,
} from '../../modulos/anatomia-3d/js/escalas/regras.js';
import { temEscalas } from '../../modulos/anatomia-3d/js/ui/escalas-entry.js';

const ler = (p) => JSON.parse(fs.readFileSync(new URL(`../../modulos/anatomia-3d/data/atlas/${p}`, import.meta.url), 'utf8'));
const DADOS = ler('escalas/sinapse.json');
const MOLECULAR = ler('molecular/nervoso.json');
const TOTAL = DADOS.niveis.length;

test('o piloto tem 4 níveis, do corpo à junção neuromuscular', () => {
  assert.deepEqual(DADOS.niveis.map((n) => n.id), ['corpo', 'nervo', 'neuronio', 'sinapse']);
});

test('aproximar anda dentro do nível e só depois passa ao próximo', () => {
  const a = aplicarZoom(estadoInicial(), 0.35, TOTAL);
  assert.equal(a.nivel, 0);
  assert.equal(a.mudou, 0);
  assert.ok(a.z > Z_INICIAL);
  const b = aplicarZoom(a, 0.35, TOTAL);
  assert.equal(b.nivel, 1);
  assert.equal(b.mudou, 1);
  assert.ok(b.z > 0 && b.z < 0.5, 'chega afastado no nível novo');
});

test('afastar volta ao nível anterior, chegando de perto', () => {
  const v = aplicarZoom({ nivel: 2, z: 0.1 }, -0.35, TOTAL);
  assert.equal(v.nivel, 1);
  assert.equal(v.mudou, -1);
  assert.ok(v.z > 0.5 && v.z < 1);
});

test('não passa do primeiro nem do último nível e não muda a entrada', () => {
  const inicio = Object.freeze({ nivel: 0, z: 0.1 });
  assert.deepEqual(aplicarZoom(inicio, -5, TOTAL), { nivel: 0, z: 0, mudou: 0 });
  assert.deepEqual(aplicarZoom({ nivel: TOTAL - 1, z: 0.9 }, 5, TOTAL), { nivel: TOTAL - 1, z: 1, mudou: 0 });
  assert.equal(inicio.z, 0.1);
});

test('migalha clicada leva direto ao nível, no sentido certo', () => {
  assert.deepEqual(irPara({ nivel: 0, z: 0.5 }, 3, TOTAL), { nivel: 3, z: Z_INICIAL, mudou: 1 });
  assert.deepEqual(irPara({ nivel: 3, z: 0.5 }, 1, TOTAL), { nivel: 1, z: Z_INICIAL, mudou: -1 });
  assert.equal(irPara({ nivel: 1, z: 0.5 }, 99, TOTAL).nivel, TOTAL - 1);
  assert.equal(irPara({ nivel: 1, z: 0.7 }, 1, TOTAL).mudou, 0);
});

test('roda e pinça: sentido e limite por evento', () => {
  assert.ok(deltaDaRoda(-100, 0) > 0, 'rolar para cima aproxima');
  assert.ok(deltaDaRoda(100, 0) < 0);
  assert.ok(Math.abs(deltaDaRoda(-100000, 0)) <= 0.25);
  assert.ok(deltaDaRoda(-3, 1) > deltaDaRoda(-3, 0), 'deltaMode em linhas vale mais que em pixels');
  assert.ok(deltaDaPinca(100, 150) > 0);
  assert.ok(deltaDaPinca(150, 100) < 0);
  assert.equal(deltaDaPinca(0, 100), 0);
});

test('a distância da câmera diminui conforme o zoom', () => {
  assert.ok(distanciaRelativa(0) > distanciaRelativa(0.5));
  assert.ok(distanciaRelativa(0.5) > distanciaRelativa(1));
  assert.equal(distanciaRelativa(Z_INICIAL) > 0, true);
});

test('transição: câmera no computador, só esmaecimento no celular, nada com movimento reduzido', () => {
  const pc = planoTransicao({ sentido: 1, reducedMotion: false, celular: false });
  assert.ok(pc.ms > 0 && pc.camera !== 1);
  assert.ok(pc.camera > 1, 'aproximando, a cena nova começa mais longe');
  assert.ok(planoTransicao({ sentido: -1, reducedMotion: false, celular: false }).camera < 1);
  const cel = planoTransicao({ sentido: 1, reducedMotion: false, celular: true });
  assert.equal(cel.camera, 1);
  assert.ok(cel.ms > 0 && cel.ms <= pc.ms);
  assert.deepEqual(planoTransicao({ sentido: 1, reducedMotion: true, celular: false }), { ms: 0, camera: 1 });
});

test('árvore: chave do nível esconde as peças sem perder o estado de cada uma', () => {
  const c0 = criarChaves(DADOS);
  assert.equal(pecaVisivel(c0, 'nervo', 'epineuro'), true);
  const c1 = alternarPeca(c0, 'nervo', 'epineuro');
  assert.equal(pecaVisivel(c1, 'nervo', 'epineuro'), false);
  assert.equal(pecaVisivel(c0, 'nervo', 'epineuro'), true, 'imutável');
  const c2 = alternarNivel(c1, 'nervo');
  assert.equal(pecaVisivel(c2, 'nervo', 'mielina'), false);
  const c3 = alternarNivel(c2, 'nervo');
  assert.equal(pecaVisivel(c3, 'nervo', 'mielina'), true);
  assert.equal(pecaVisivel(c3, 'nervo', 'epineuro'), false);
});

test('cada peça pertence a um único nível, e peça igual em níveis diferentes tem chave própria', () => {
  const ids = DADOS.niveis.flatMap((n) => n.pecas.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
  assert.equal(nivelDaPeca(DADOS, 'receptor'), 3);
  assert.equal(nivelDaPeca(DADOS, 'epineuro'), 1);
  assert.equal(nivelDaPeca(DADOS, 'inexistente'), -1);
});

test('caminho visível: do primeiro nível até o atual, com o atual marcado', () => {
  const m = migalhas(DADOS, 2);
  assert.equal(m.length, TOTAL);
  assert.deepEqual(m.map((x) => x.atual), [false, false, true, false]);
  assert.equal(m[0].nome, 'Nervo mediano');
});

test('animação da sinapse: liberação, travessia, ligação e degradação em ciclo', () => {
  assert.deepEqual(ETAPAS.map((e) => e.id), ['liberacao', 'difusao', 'ligacao', 'degradacao']);
  const em = (id) => ETAPAS.reduce((acc, e) => (acc.achou ? acc : e.id === id ? { t: acc.t + e.s / 2, achou: true } : { t: acc.t + e.s, achou: false }), { t: 0, achou: false }).t;
  const lib = quadroSinapse(em('liberacao'));
  assert.equal(lib.etapa, 'liberacao');
  assert.ok(lib.fusao > 0 && lib.travessia === 0 && !lib.canalAberto);
  assert.ok(quadroSinapse(em('difusao')).travessia > 0);
  assert.equal(quadroSinapse(em('ligacao')).canalAberto, true);
  const deg = quadroSinapse(em('degradacao'));
  assert.equal(deg.canalAberto, false);
  assert.ok(deg.quebra > 0);
  assert.deepEqual(quadroSinapse(CICLO_S + em('difusao')), quadroSinapse(em('difusao')));
  assert.equal(quadroSinapse(inicioDaProximaEtapa(0)).etapa, 'difusao');
  assert.equal(quadroSinapse(inicioDaProximaEtapa(CICLO_S - 0.1)).etapa, 'liberacao');
});

test('enquadramento: tela estreita exige câmera mais longe', () => {
  const base = { largura: 12, altura: 4, profundidade: 2, fovGraus: 40 };
  assert.ok(distanciaDeEnquadramento({ ...base, aspecto: 0.5 }) > distanciaDeEnquadramento({ ...base, aspecto: 2 }));
});

test('rótulos que se cobrem: fica o de maior prioridade', () => {
  const visiveis = semSobreposicao([
    { id: 'a', x: 0, y: 0, w: 80, h: 20, prioridade: 1 },
    { id: 'b', x: 40, y: 5, w: 80, h: 20, prioridade: 2 },
    { id: 'c', x: 300, y: 0, w: 80, h: 20, prioridade: 0 },
  ]);
  assert.deepEqual([...visiveis].sort(), ['b', 'c']);
});

test('"Ver em escalas" só para estrutura do sistema nervoso', () => {
  assert.equal(temEscalas({ system: 'nervoso' }), true);
  assert.equal(temEscalas({ system: 'muscular' }), false);
  assert.equal(temEscalas(null), false);
});

test('textos: curtos, em português, sem dose nem rótulos de bastidor, cada um com fonte aberta', () => {
  const pecas = DADOS.niveis.flatMap((n) => n.pecas);
  assert.ok(pecas.length >= 24);
  const todos = [...pecas, ...DADOS.etapas];
  for (const p of todos) {
    assert.ok(p.nome && p.texto, p.id);
    assert.ok(p.texto.length <= 240, `${p.id}: ${p.texto.length} caracteres`);
    assert.ok(Array.isArray(p.fontes) && p.fontes.length > 0, `${p.id}: sem fonte`);
    for (const f of p.fontes) {
      const fonte = DADOS.fontes[f];
      assert.ok(fonte, `${p.id}: fonte ${f} não cadastrada`);
      assert.match(fonte.url, /^https:\/\/(pt|en)\.wikipedia\.org\/w\/index\.php\?title=.+&oldid=\d+$/);
      assert.equal(fonte.licenca, 'CC BY-SA 4.0');
    }
    assert.doesNotMatch(`${p.nome} ${p.texto}`, /revisad|em revis|planejad|proposta|pendente|openstax|\bdose|\d\s?(mg|µg|mcg)\b/i);
    if (p.molecular) assert.ok(MOLECULAR.itens.some((i) => i.id === p.molecular), `${p.id}: ${p.molecular} fora do catálogo molecular`);
  }
  assert.deepEqual(DADOS.etapas.map((e) => e.id), ETAPAS.map((e) => e.id));
});

test('os níveis 2 a 4 se declaram modelo didático esquemático', () => {
  for (const n of DADOS.niveis.slice(1)) assert.match(n.aviso, /Modelo didático esquemático/);
});

test('as cenas só chegam sob demanda (nenhum import estático a partir do boot)', () => {
  const raiz = new URL('../../modulos/anatomia-3d/', import.meta.url);
  const entrada = fs.readFileSync(new URL('js/ui/escalas-entry.js', raiz), 'utf8');
  assert.doesNotMatch(entrada, /^\s*import\s[^(]/m);
  const visor = fs.readFileSync(new URL('js/escalas/palco.js', raiz), 'utf8');
  assert.doesNotMatch(visor, /^\s*import\s.*cena-/m);
  for (const f of fs.readdirSync(new URL('js/escalas/', raiz))) {
    assert.doesNotMatch(fs.readFileSync(new URL(`js/escalas/${f}`, raiz), 'utf8'), /innerHTML|insertAdjacentHTML|https?:\/\/cdn/, f);
  }
});

test('nível 1 enquadra o nervo no centro da área livre do palco', () => {
  const canvas = { left: 0, top: 100, width: 400, height: 600 };
  const palco = { left: 0, top: 100, width: 400, height: 300 };
  const r = enquadramentoNoPalco(canvas, palco);
  assert.deepEqual(r.offset, { fullWidth: 400, fullHeight: 600, x: 0, y: 150, width: 400, height: 600 });
  assert.ok(Math.abs(r.folga - 1.15 * 4 / 3) < 1e-9, 'metade da altura livre (x2), descontada a tela estreita (x2/3)');
});

test('sem medida do palco ou do canvas não há deslocamento', () => {
  assert.equal(enquadramentoNoPalco({ left: 0, top: 0, width: 0, height: 0 }, { left: 0, top: 0, width: 10, height: 10 }), null);
});
