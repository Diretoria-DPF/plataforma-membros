/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Catálogo do Laboratório, E3–E5: textos por IA (regras), compactação 3D, revisão da Diretoria, vazão do PubChem
// e o validador (esquema, orçamento de peso, fontes, CBRN) sobre os pacotes publicados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = (rel) => import(pathToFileURL(path.join(raiz, 'tools', 'lab', 'catalogo', rel)).href);
const tx = await imp('textos.mjs');
const cp = await imp('compactar.mjs');
const pl = await imp('planilha.mjs');
const ar = await imp('aplicar-revisao.mjs');
const rede = await imp('lib/rede.mjs');
const pc = await imp('lib/pubchem.mjs');
const va = await imp('validar.mjs');

const ficha = {
  id: 'RZVAJINKPMORJF-UHFFFAOYSA-N', familia: 'farmaco', familias: ['farmaco'], prioridade: 1, rename: true,
  nome: { pt: 'paracetamol', en: 'acetaminophen', iupac: 'N-(4-hydroxyphenyl)acetamide', sinonimos: ['Tylenol'] },
  estrutura: { formula: 'C8H9NO2', tem_3d: true }, calculadas: { massa_molar: { v: 151.16, u: 'g/mol', fonte: 'pubchem' } },
  experimentais: {}, seguranca: { ghs: { pictogramas: ['GHS07'], palavra: 'Atenção', frases_h: ['H302'], fonte: 'echa' } },
  toxicologia: {}, farmacologia: { atc: { v: ['N02BE01'], fonte: 'wikidata' } }, formulacao: { papel: 'ativo', faixa: null, funcoes: null },
  usos: null, fontes: ['pubchem'],
};

test('E3: os fatos levam só dados de fonte e o hash muda quando os fatos mudam', () => {
  const f = tx.fatosDaFicha(ficha);
  assert.equal(f.nome_pt, 'paracetamol');
  assert.deepEqual(f.atc, ['N02BE01']);
  assert.equal(f.ghs.palavra, 'Atenção');
  assert.notEqual(tx.hashFatos(f), tx.hashFatos({ ...f, nome_pt: 'outro' }));
});

test('E3: número no texto só se estiver nos fatos', () => {
  const fatos = tx.fatosDaFicha(ficha);
  assert.deepEqual(tx.numerosForaDosFatos('Massa molar de 151,16 g/mol; código N02BE01.', fatos), []);
  assert.deepEqual(tx.numerosForaDosFatos('Dose usual de 500 mg a cada 6 horas.', fatos), ['500', '6']);
});

test('E3: valida o JSON do modelo (esquema, números, síntese) e ignora nome_pt quando já há nome', () => {
  const fatos = tx.fatosDaFicha(ficha);
  const bom = JSON.stringify({ nome_pt: 'x', resumo: 'O paracetamol é um analgésico e antitérmico de uso amplo, da classe dos derivados do para-aminofenol.', farmacologia: null, seguranca: 'Nocivo se ingerido.', formulacao: null });
  const v = tx.validarTexto(bom, fatos);
  assert.equal(v.ok, true);
  assert.equal(v.texto.nome_pt, null);
  assert.equal(tx.validarTexto('{"resumo":"curto"}', fatos).ok, false);
  assert.match(tx.validarTexto(JSON.stringify({ resumo: 'O paracetamol é usado em doses de 750 mg por via oral em adultos e crianças maiores.' }), fatos).motivo, /números/);
  assert.match(tx.validarTexto(JSON.stringify({ resumo: 'O paracetamol é obtido por uma rota sintética simples a partir de reagentes comuns em laboratório.' }), fatos).motivo, /síntese/);
  assert.equal(tx.validarTexto('não é json', fatos).ok, false);
});

test('E4: 3D compacto ida e volta (coordenadas ×100 em delta, elementos de 2 letras)', () => {
  const m = { e: ['C', 'Cl', 'N', 'O'], x: [0, 0, 0, 1.76, 0.01, -0.02, -1.33, 0.5, 0.25, 2.5, -1.25, 0.75], b: [0, 1, 1, 0, 2, 1, 2, 3, 2] };
  const c = cp.compactar3d(m);
  assert.equal(c.e, 'CClNO');
  assert.ok(c.c.every(Number.isInteger));
  assert.deepEqual(cp.expandir3d(c), m);
});

test('E4/E5: texto entra como em_revisao e só vira aprovado com o hash do texto em revisao.json', () => {
  const fatos = tx.fatosDaFicha(ficha);
  const t = { id: ficha.id, hash: tx.hashFatos(fatos), ia: true, status: 'em_revisao', modelo: 'm', gerado_em: '2026-12-03', nome_pt: null, resumo: 'Resumo.', farmacologia: null, seguranca: null, formulacao: null };
  const textos = new Map([[ficha.id, t]]);
  assert.equal(cp.textoDaFicha(ficha, textos, {}).status, 'em_revisao');
  assert.equal(cp.textoDaFicha(ficha, textos, { [ficha.id]: cp.hashTexto(t) }).status, 'aprovado');
  assert.equal(cp.textoDaFicha(ficha, textos, { [ficha.id]: 'outro' }).status, 'em_revisao');
  assert.equal(cp.textoDaFicha({ ...ficha, nome: { ...ficha.nome, pt: 'mudou' } }, textos, {}), null);
});

test('E5: planilha agrupada por família, RENAME primeiro, só textos em revisão', () => {
  const base = { ...ficha, texto: { status: 'em_revisao', resumo: 'r', hash: 'h', modelo: 'm' } };
  const l = pl.linhasPlanilha([
    { ...base, id: 'A', familia: 'toxicologia', rename: false, prioridade: 6 },
    { ...base, id: 'B', familia: 'farmaco', rename: false, prioridade: 3 },
    { ...base, id: 'C', familia: 'farmaco', rename: true, prioridade: 1 },
    { ...base, id: 'D', familia: 'excipiente', rename: false, prioridade: 4, texto: { ...base.texto, status: 'aprovado' } },
  ], { pubchem: { nome: 'PubChem' } });
  assert.deepEqual(l.map((x) => x.id), ['C', 'B', 'A']);
  assert.equal(l[0].rename, 'sim');
  assert.equal(l[0].fontes, 'PubChem');
});

test('E5: aplicar a revisão (aprovar, corrigir, recusar e texto que mudou)', () => {
  const mk = (id) => ({ id, hash: 'f', resumo: `Resumo ${id}.`, nome_pt: null, farmacologia: null, seguranca: null, formulacao: null });
  const textos = new Map(['A', 'B', 'C', 'D'].map((id) => [id, mk(id)]));
  const h = (id) => cp.hashTexto(textos.get(id));
  const linhas = [
    { id: 'A', hash: h('A'), decisao: 'aprovar', revisor: 'Dir' },
    { id: 'B', hash: h('B'), decisao: 'CORRIGIR', corr_resumo: 'Texto corrigido.' },
    { id: 'C', hash: h('C'), decisao: 'RECUSAR' },
    { id: 'D', hash: 'velho', decisao: 'APROVAR' },
  ];
  const aprovados = {};
  const r = ar.aplicarDecisoes(linhas, textos, aprovados, '2026-12-04');
  assert.deepEqual([r.aprovados, r.corrigidos, r.recusados, r.ignorados.length], [1, 1, 1, 1]);
  assert.equal(textos.get('B').resumo, 'Texto corrigido.');
  assert.equal(aprovados.B, cp.hashTexto(textos.get('B')));
  assert.equal(textos.has('C'), false);
  assert.equal(aprovados.D, undefined);
});

test('rede: lê o X-Throttling-Control do PubChem e desacelera no amarelo, pausa no vermelho', () => {
  assert.equal(rede.estadoThrottling('Request Count status: Green (0%), Request Time status: Yellow (62%), Service status: Green (5%)'), 'yellow');
  assert.equal(rede.estadoThrottling('Request Count status: Red (80%), Request Time status: Green (1%)'), 'red');
  assert.equal(rede.estadoThrottling(null), null);
  const h = 'teste.invalid';
  assert.ok(rede.ajustarRitmo(h, 'yellow') > 0);
  assert.equal(rede.ajustarRitmo(h, 'green'), 0);
});

test('coleta em lote: filtra anotações pelos nossos CIDs e monta o record do extrator', () => {
  const anot = [
    { SourceName: 'Hazardous Substances Data Bank (HSDB)', LinkedRecords: { CID: [1983] }, Data: [{ Value: { StringWithMarkup: [{ String: '168 °C' }] } }] },
    { SourceName: 'DrugBank', LinkedRecords: { CID: [1983] }, Data: [{ Value: { StringWithMarkup: [{ String: '170 °C' }] } }] },
    { SourceName: 'CAMEO Chemicals', LinkedRecords: { CID: [999] }, Data: [{ Value: { StringWithMarkup: [{ String: 'x' }] } }] },
  ];
  const f = pc.filtrarAnotacoes(anot, new Set([1983]));
  assert.equal(f.length, 2);
  const recs = new Map();
  for (const a of f) for (const cid of a.cids) pc.juntarAnotacao(recs, cid, 'Melting Point', a);
  assert.deepEqual(pc.valoresAbertos(recs.get(1983), 'Melting Point'), [{ texto: '168 °C', fonte: 'hsdb' }]);
});

test('validador: valor sem fonte cadastrada é apontado', () => {
  const fontes = { pubchem: {} };
  assert.deepEqual(va.valoresSemFonte({ a: { v: 1, fonte: 'pubchem' }, b: [{ texto: 'x', fonte: 'nada' }] }, fontes), ['b[0]']);
});

// ---------- pacotes publicados (aceite da E4) ----------
const dirCat = path.join(raiz, 'frontend', 'modulos', 'laboratorio', 'catalogo');
const publicado = fs.existsSync(path.join(dirCat, 'indice.json'));

test('E4: catálogo publicado passa no validador (esquema, orçamento, fontes, CBRN)', { skip: !publicado && 'catálogo ainda não gerado' }, () => {
  const r = va.validarCatalogo(dirCat);
  assert.deepEqual(r.erros.slice(0, 20), []);
  assert.ok(r.fichas >= 5000, `só ${r.fichas} fichas`);
  assert.ok(r.tam.indice <= va.ORCAMENTO_GZIP.indice);
  assert.ok(r.tam.maiorPacote <= va.ORCAMENTO_GZIP.pacote);
});

test('E4: nada do catálogo entra no PRECACHE do service worker', () => {
  const sw = fs.readFileSync(path.join(raiz, 'frontend', 'sw.js'), 'utf8');
  const pre = sw.slice(sw.indexOf('var PRECACHE'), sw.indexOf('];', sw.indexOf('var PRECACHE')));
  assert.doesNotMatch(pre, /laboratorio\/catalogo/);
});

test('PoolGroq: pausa por minuto (429 curto) espera e segue; limite diário esgota e devolve null', async () => {
  const original = globalThis.fetch;
  const respostas = [];
  globalThis.fetch = async () => respostas.shift();
  const r429 = (ra) => ({ ok: false, status: 429, headers: { get: (h) => (h === 'retry-after' ? String(ra) : null) } });
  const ok = { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{}' } }], usage: { total_tokens: 7 } }) };
  try {
    const pool = new tx.PoolGroq(['k'.repeat(30), 'j'.repeat(30)], ['m1']);
    pool.pausaMinMs = 1;
    // Muitas pausas curtas seguidas não podem virar "esgotado" (era o defeito que parava a geração após 11 textos).
    for (let i = 0; i < 60; i++) respostas.push(r429(0));
    respostas.push(ok);
    const r = await pool.chamar([{ role: 'user', content: 'x' }]);
    assert.equal(r.tokens, 7);
    respostas.push(r429(3600), r429(3600));
    assert.equal(await pool.chamar([{ role: 'user', content: 'x' }]), null);
    assert.ok(pool.vazio());
  } finally { globalThis.fetch = original; }
});

test('compactar --textos: troca só o texto nos pacotes publicados e marca o aprovado no índice', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'));
  const ficha = {
    id: 'AAAAAAAAAAAAAA-BBBBBBBBBB-C', familia: 'excipiente', prioridade: 1, rename: false,
    nome: { pt: '', en: 'test', sinonimos: [] }, estrutura: { formula: 'H2O', tem_3d: true }, texto: null, fontes: [],
  };
  fs.mkdirSync(path.join(dir, 'p'));
  fs.writeFileSync(path.join(dir, 'p', '00.json'), JSON.stringify({ v: 1, pacote: 0, fichas: [ficha] }));
  fs.writeFileSync(path.join(dir, 'indice.json'), JSON.stringify({ v: 1, itens: [cp.linhaIndice(ficha, 0, true)] }));
  const t = { id: ficha.id, hash: tx.hashFatos(tx.fatosDaFicha(ficha)), modelo: 'm', gerado_em: '2026-12-04', nome_pt: 'teste', resumo: 'Resumo.' };
  const textos = new Map([[ficha.id, t]]);
  // Sem aprovação: texto entra como em revisão e o índice não ganha nome nem marca.
  assert.deepEqual(cp.atualizarTextosNosPacotes({ dir, textos }), { fichas: 1, comTexto: 1 });
  let p = JSON.parse(fs.readFileSync(path.join(dir, 'p', '00.json'), 'utf8')).fichas[0];
  assert.equal(p.texto.status, 'em_revisao');
  assert.deepEqual(Object.keys(p), Object.keys(ficha)); // mesma ordem de chaves
  let ind = JSON.parse(fs.readFileSync(path.join(dir, 'indice.json'), 'utf8')).itens[0];
  assert.equal(ind[1], '');
  assert.equal(ind[7], '3q');
  // Aprovado pela Diretoria (hash do texto em revisao.json): status aprovado, nome PT e marca x no índice.
  fs.writeFileSync(path.join(dir, 'revisao.json'), JSON.stringify({ v: 1, aprovados: { [ficha.id]: cp.hashTexto(t) } }));
  cp.atualizarTextosNosPacotes({ dir, textos });
  p = JSON.parse(fs.readFileSync(path.join(dir, 'p', '00.json'), 'utf8')).fichas[0];
  ind = JSON.parse(fs.readFileSync(path.join(dir, 'indice.json'), 'utf8')).itens[0];
  assert.equal(p.texto.status, 'aprovado');
  assert.equal(ind[1], 'teste');
  assert.equal(ind[7], '3xq');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('PoolGroq: teto de tokens por modelo guarda a cota da Guia (o modelo sai de todas as chaves)', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{}' } }], usage: { total_tokens: 600 } }) });
  try {
    const pool = new tx.PoolGroq(['k'.repeat(30), 'j'.repeat(30)], ['m1', 'm2'], { tetoTokens: 1000 });
    const usados = [];
    for (let i = 0; i < 4; i++) usados.push((await pool.chamar([{ role: 'user', content: 'x' }])).modelo);
    assert.deepEqual(usados, ['m1', 'm1', 'm2', 'm2']); // 2 × 600 passa de 1.000: m1 sai e o rodízio segue no m2
    assert.ok(pool.vazio());
    assert.equal(await pool.chamar([{ role: 'user', content: 'x' }]), null);
  } finally { globalThis.fetch = original; }
});
