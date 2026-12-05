/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Microscópio (docs/planos/MICROSCOPIO-JOGO.md): dados e motor do jogo — campo gerado, XP, níveis, desbloqueios,
// conquistas, contagem diferencial e missão da semana.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../modulos/microscopio/jogo-dados.js');
const J = require('../modulos/microscopio/jogo-motor.js');

test('dados: cinco leucócitos com tamanho em µm, pistas e fonte; pesos coerentes com a referência', () => {
  assert.deepEqual(J.LEUCOCITOS, ['neutrofilo', 'linfocito', 'monocito', 'eosinofilo', 'basofilo']);
  for (const e of D.ENTIDADES) {
    assert.ok(e.diametro[0] > 0 && e.diametro[1] >= e.diametro[0], e.id);
    assert.ok(e.pistas.length >= 2 && e.fontes.length >= 1, e.id);
  }
  const total = J.LEUCOCITOS.reduce((s, id) => s + J.entidade(id).peso, 0);
  for (const id of J.LEUCOCITOS) {
    const pct = (100 * J.entidade(id).peso) / total;
    const [a, b] = D.REFERENCIA_LEUCOCITARIA.faixas[id];
    assert.ok(pct >= a && pct <= b, `${id}: ${pct.toFixed(1)}% dentro de ${a}–${b}`);
  }
  assert.ok(J.entidade('monocito').diametro[1] > J.entidade('neutrofilo').diametro[1], 'monócito é o maior');
  assert.ok(J.entidade('plaqueta').diametro[1] < J.entidade('hemacia').diametro[0], 'plaqueta menor que a hemácia');
});

test('campo: reproduzível pela semente, dentro dos limites e leucócitos sem sobreposição', () => {
  const a = J.gerarCampo(42, { largura: 150, altura: 110, leucocitos: 6 });
  const b = J.gerarCampo(42, { largura: 150, altura: 110, leucocitos: 6 });
  assert.deepEqual(a, b);
  const leuco = a.celulas.filter((c) => J.entidade(c.tipo).leucocito);
  assert.equal(leuco.length, 6);
  assert.ok(a.celulas.filter((c) => c.tipo === 'hemacia').length > 100, 'muitas hemácias de fundo');
  for (const c of a.celulas) assert.ok(c.x - c.d / 2 > 0 && c.x + c.d / 2 < 150 && c.y - c.d / 2 > 0 && c.y + c.d / 2 < 110, `${c.tipo} ${c.n} dentro do campo`);
  for (let i = 0; i < leuco.length; i++) for (let j = i + 1; j < leuco.length; j++) {
    const p = leuco[i]; const q = leuco[j];
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= (p.d + q.d) / 2, 'leucócitos não se sobrepõem');
  }
  const caso = J.gerarCampo(7, { leucocitos: 10, composicao: { eosinofilo: 1 } });
  assert.ok(caso.celulas.filter((c) => J.entidade(c.tipo).leucocito).every((c) => c.tipo === 'eosinofilo'), 'composição do caso respeitada');
});

test('progressão: XP por acerto, atlas custa XP, erro zera a sequência; níveis e desbloqueios', () => {
  const p = J.perfilNovo();
  assert.equal(J.nivelDe(0), 1);
  assert.equal(J.desbloqueado(p, 'contador'), true);
  assert.equal(J.desbloqueado(p, 'atlas'), false);
  let r = J.registrar(p, 'neutrofilo', true, {});
  assert.equal(r.xp, 10);
  assert.deepEqual(r.conquistas, ['primeira']);
  assert.equal(J.registrar(p, 'neutrofilo', true, { cronometrado: true }).xp, 15);
  assert.equal(J.registrar(p, 'neutrofilo', true, { dica: true }).xp, 6);
  assert.equal(p.sequencia, 3);
  J.registrar(p, 'linfocito', false, {});
  assert.equal(p.sequencia, 0);
  assert.equal(p.melhorSequencia, 3);
  assert.equal(p.xp, 31);
  for (let i = 0; i < 10; i++) r = J.registrar(p, 'basofilo', true, {});
  assert.ok(p.conquistas.includes('sequencia10') && p.conquistas.includes('basofilo'));
  assert.equal(J.nivelDe(p.xp), 2);
  assert.equal(J.desbloqueado(p, 'atlas'), true);
  assert.deepEqual(J.progresso(100), { nivel: 2, atual: 0, falta: 150, proximo: 150 });
  assert.equal(J.progresso(99999).proximo, null);
  const b = J.bonus(p, 'caso', 50);
  assert.deepEqual(b.conquistas, ['caso']);
  assert.deepEqual(J.bonus(p, 'caso', 50).conquistas, [], 'conquista não se repete');
});

test('contagem diferencial: percentuais, faixa de referência e contagem exata (±3 pp)', () => {
  const real = { neutrofilo: 60, linfocito: 30, monocito: 6, eosinofilo: 3, basofilo: 1 };
  const av = J.avaliarDiferencial(real, real);
  assert.equal(av.total, 100);
  assert.equal(av.exata, true);
  assert.ok(av.linhas.every((l) => l.dentroDaFaixa));
  const errada = J.avaliarDiferencial({ neutrofilo: 50, linfocito: 40, monocito: 6, eosinofilo: 3, basofilo: 1 }, real);
  assert.equal(errada.exata, false);
  assert.equal(errada.linhas[0].diferenca, -10);
  const eos = J.avaliarDiferencial({ neutrofilo: 45, linfocito: 30, monocito: 5, eosinofilo: 19, basofilo: 1 }, real);
  assert.equal(eos.linhas.find((l) => l.tipo === 'eosinofilo').dentroDaFaixa, false, 'eosinofilia fora da faixa');
});

test('casos clínicos e missão da semana: a resposta correta é uma das opções e a composição aponta o achado', () => {
  const achado = { eosinofilia: 'eosinofilo', neutrofilia: 'neutrofilo', linfocitose: 'linfocito' };
  for (const c of D.CASOS) {
    assert.ok(c.opcoes.some((o) => o[0] === c.correta), c.id);
    const tipo = achado[c.correta];
    const [, max] = D.REFERENCIA_LEUCOCITARIA.faixas[tipo];
    const total = Object.values(c.composicao).reduce((s, x) => s + x, 0);
    assert.ok((100 * c.composicao[tipo]) / total > max, `${c.id}: ${tipo} acima da referência`);
  }
  const s1 = J.casoDaSemana(new Date('2026-12-01T12:00:00Z'));
  assert.equal(J.casoDaSemana(new Date('2026-12-03T12:00:00Z')).id, s1.id, 'mesma semana, mesmo caso');
  assert.notEqual(J.casoDaSemana(new Date('2026-12-08T12:00:00Z')).id, s1.id, 'semana seguinte, outro caso');
});

test('artefatos: inventário inicial com objetivas, régua, contador e campo claro; níveis de desbloqueio crescentes', () => {
  const inicio = D.ARTEFATOS.filter((a) => a.nivel === 1).map((a) => a.id);
  assert.deepEqual(inicio, ['objetivas', 'regua', 'contador', 'campo-claro']);
  for (const a of D.ARTEFATOS) assert.ok(a.nivel >= 1 && a.nivel <= D.NIVEIS.length, a.id);
  assert.deepEqual(D.OBJETIVAS.map((o) => o.identifica), [false, true, true]);
});

test('fotos reais (acervo PBC): 24 por tipo, arquivos presentes, nomes neutros, CC BY 4.0 com fonte e alterações', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const pasta = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'modulos', 'microscopio', 'fotos', 'sangue');
  const j = JSON.parse(fs.readFileSync(path.join(pasta, 'fotos.json'), 'utf8'));
  assert.equal(j.licenca, 'CC BY 4.0');
  assert.match(j.licencaUrl, /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.match(j.fonte, /Acevedo/);
  assert.ok(j.conjunto && j.alteracoes && j.coloracao && j.equipamento);
  for (const tipo of ['neutrofilo', 'linfocito', 'monocito', 'eosinofilo', 'basofilo', 'plaqueta']) {
    assert.equal(j.fotos.filter((f) => f.tipo === tipo).length, 24, tipo);
    assert.ok(J.entidade(tipo), `${tipo} existe nos dados do jogo`);
  }
  for (const f of j.fotos) {
    assert.match(f.arquivo, /^pbc-\d{3}\.webp$/, 'o nome do arquivo não entrega a resposta');
    assert.ok(fs.statSync(path.join(pasta, f.arquivo)).size < 40000, `${f.arquivo} leve`);
  }
});

test('casos clínicos: composição soma 100, a opção certa existe e o achado aparece na composição', () => {
  const alvo = { eosinofilia: 'eosinofilo', neutrofilia: 'neutrofilo', linfocitose: 'linfocito' };
  for (const c of D.CASOS) {
    const soma = J.LEUCOCITOS.reduce((s, id) => s + (c.composicao[id] || 0), 0);
    assert.equal(soma, 100, c.id);
    assert.ok(c.opcoes.some((o) => o[0] === c.correta), c.id);
    const tipo = alvo[c.correta];
    assert.ok(c.composicao[tipo] > D.REFERENCIA_LEUCOCITARIA.faixas[tipo][1], `${c.id}: ${tipo} acima da faixa`);
  }
  // Oxiúros (coceira anal noturna) quase não causam eosinofilia: o caso usa helmintos que passam pelos tecidos.
  const p = D.CASOS.find((c) => c.id === 'parasitose');
  assert.doesNotMatch(p.historia, /coceira anal/i);
});

test('textos da tela: nada de "conferir no exemplar" nem rascunho para o jogador', async () => {
  const { readFile } = await import('node:fs/promises');
  const ui = await readFile(new URL('../modulos/microscopio/jogo-ui.js', import.meta.url), 'utf8');
  const strings = ui.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  assert.doesNotMatch(strings, /'[^']*(conferir no exemplar|rascunho)[^']*'/i);
});

test('áreas M2 a M4: estruturas com tamanho, campo, pistas e obra cadastrada; casos apontam para estruturas da área', async () => {
  const AR = require('../modulos/microscopio/jogo-dados-areas.js');
  const { readFile } = await import('node:fs/promises');
  const fontes = JSON.parse(await readFile(new URL('../modulos/anatomia-3d/data/atlas/fontes.json', import.meta.url), 'utf8'));
  const obras = new Set(fontes.obras.map((o) => o.id));
  assert.deepEqual(AR.AREAS.map((a) => a.etapa), ['M2', 'M3', 'M4']);
  const ids = new Set();
  for (const e of AR.ESTRUTURAS) {
    assert.ok(!ids.has(e.id), `${e.id} repetido`);
    ids.add(e.id);
    assert.ok(AR.AREAS.some((a) => a.id === e.area), e.id);
    assert.ok(e.tamanho[0] > 0 && e.tamanho[1] >= e.tamanho[0] && e.campo > e.tamanho[1] * 0.9, `${e.id}: o campo cabe a estrutura`);
    assert.ok(['µm', 'nm'].includes(e.unidade), e.id);
    assert.ok(e.pistas.length >= 3 && e.tecnica, e.id);
    for (const f of e.fontes) {
      assert.ok(obras.has(f.obraId), `${e.id}: obra ${f.obraId} fora de fontes.json`);
      assert.ok(AR.OBRAS[f.obraId], `${e.id}: obra ${f.obraId} sem nome curto`);
    }
  }
  for (const a of AR.AREAS) {
    assert.ok(AR.ESTRUTURAS.filter((e) => e.area === a.id).length >= 10, `${a.id}: ao menos 10 estruturas`);
    assert.equal(AR.CASOS_AREAS.filter((c) => c.area === a.id).length, 3, `${a.id}: 3 casos`);
    assert.ok(AR.CONQUISTAS_AREAS.some((c) => c.id === 'area-' + a.id), a.id);
  }
  for (const c of AR.CASOS_AREAS) {
    const e = AR.ESTRUTURAS.find((x) => x.id === c.achado);
    assert.ok(e && e.area === c.area, `${c.id}: achado da mesma área`);
    assert.doesNotMatch(c.explicacao + c.historia, /\b\d+ ?mg\b|posologia|dose de/i, `${c.id}: sem dose`);
  }
});

test('áreas M2 a M4: todo desenho existe e cabe no quadro', async () => {
  const { readFile } = await import('node:fs/promises');
  const AR = require('../modulos/microscopio/jogo-dados-areas.js');
  const src = await readFile(new URL('../modulos/microscopio/jogo-desenho-areas.js', import.meta.url), 'utf8');
  for (const e of AR.ESTRUTURAS) assert.ok(src.includes(`'${e.id}':`) || src.includes(` ${e.id}:`), `${e.id}: sem desenho`);
});

test('fotos das áreas M2 a M4: licença aberta, crédito completo, estrutura existente e nome neutro', async () => {
  const { readFile, stat } = await import('node:fs/promises');
  const AR = require('../modulos/microscopio/jogo-dados-areas.js');
  const j = JSON.parse(await readFile(new URL('../modulos/microscopio/fotos/areas/fotos.json', import.meta.url), 'utf8'));
  assert.ok(j.fotos.length >= 8);
  for (const f of j.fotos) {
    assert.ok(AR.ESTRUTURAS.some((e) => e.id === f.id), `${f.id}: estrutura existe`);
    assert.match(f.licenca, /^(CC BY(-SA)? [1-4]\.0|CC0|Public domain)$/, f.id);
    assert.ok(f.autor && f.licencaUrl && f.alteracoes && f.tecnica, f.id);
    assert.match(f.pagina, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, f.id);
    assert.match(f.arquivo, /^area-\d{2}\.webp$/, `${f.id}: nome neutro`);
    const st = await stat(new URL('../modulos/microscopio/fotos/areas/' + f.arquivo, import.meta.url));
    assert.ok(st.size > 5000 && st.size < 300000, f.arquivo);
  }
});
