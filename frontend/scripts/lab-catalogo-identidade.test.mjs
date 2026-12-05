/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Catálogo do Laboratório: identidade das sementes (validação de 04/12/2026). Polímero e mistura não emprestam nome,
// CAS e UNII à molécula que o PubChem devolve pelo nome; viram ficha sem estrutura (tools/lab/catalogo/lib/identidade.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = (rel) => import(pathToFileURL(path.join(raiz, 'tools', 'lab', 'catalogo', rel)).href);
const id = await imp('lib/identidade.mjs');
const rs = await imp('resolver.mjs');
const mp = await imp('mapear.mjs');
const va = await imp('validar.mjs');
const rss = await imp('ressemear.mjs');
const cp = await imp('compactar.mjs');

test('nomes da validação de 04/12: polímeros e misturas reconhecidos pelo nome da fonte', () => {
  for (const n of ['polyethylene glycol 20000', 'polyethylene glycol 200', 'macrogol', 'dimethicone 350', 'dimeticona', 'crospovidone',
    'polyvinylpolypyrrolidone', 'povidone iodine', 'carbomer homopolymer type c (allyl pentaerythritol crosslinked)', 'hypromellose']) {
    assert.equal(id.tipoMacro(n), 'polimero', n);
  }
  for (const n of ['coco-betaine', 'palmitostearic acid', 'mineral oil', 'Oils, Melaleuca', 'C16-18 alkyl glycosides', 'óleo de rícino',
    'soybean phosphatidylcholine', 'glyceryl mono- and dipalmitostearate']) {
    assert.equal(id.tipoMacro(n), 'mistura', n);
  }
  // moléculas definidas, inclusive as que a regra poderia pegar por engano
  for (const n of ['ethylene glycol', 'tetraethylene glycol', 'octamethyltrisiloxane', 'N-vinyl-2-pyrrolidone', 'sarcosine', 'stearic acid',
    'Oil red O', 'Vermelho óleo O', 'cyclodextrin', 'Spectinomycin', 'Dimyristoylphosphatidylcholine', 'cyclomethicone 5', 'polymyxin B',
    'polythiazide', 'sodium stearate', 'paracetamol', 'aromatic']) {
    assert.equal(id.tipoMacro(n), null, n);
  }
});

test('CAS que não acha composto e CID só por nome ou UNII: identidade não confirmada', async () => {
  const pubchem = { '25322-68-3': null, 'polyethylene glycol 20000': 174, 'R95B8J264J': 8200, '57-11-4': 5281, 'paracetamol': 1983 };
  const busca = { porNome: async (t) => pubchem[t] ?? null, porInchikey: async () => null };
  const peg = await rs.resolverPedido({ origem: 'excipiente', nome: 'polyethylene glycol 20000', nome_en: 'polyethylene glycol 20000', cas: '25322-68-3', consulta: '25322-68-3' }, busca);
  assert.equal(peg.cid, 174);
  assert.equal(peg.via, 'nome_apos_cas');
  assert.equal(id.identidadeConfirmada(peg), false);
  const unii = await rs.resolverPedido({ origem: 'excipiente', nome: 'x', nome_en: 'x', cas: '25322-68-3', unii: 'R95B8J264J', consulta: '25322-68-3' }, busca);
  assert.equal(unii.via, 'unii');
  assert.equal(id.identidadeConfirmada(unii), false);
  const est = await rs.resolverPedido({ origem: 'rename', nome: 'ácido esteárico', cas: '57-11-4', consulta: '57-11-4' }, busca);
  assert.equal(est.via, 'cas');
  assert.equal(id.identidadeConfirmada(est), true);
  const semCas = await rs.resolverPedido({ origem: 'eml', nome: 'paracetamol', consulta: 'paracetamol' }, busca);
  assert.equal(semCas.via, 'nome');
  assert.equal(id.identidadeConfirmada(semCas), true);
  const daFonte = await rs.resolverPedido({ origem: 'toxicologia', nome: 'ethylene glycol', cid: 174 }, busca);
  assert.equal(daFonte.via, 'fonte');
});

test('polímeros e misturas: uma ficha por UNII ou item do Wikidata; CAS compartilhado não junta materiais diferentes', () => {
  const dcb = [
    { dcb: '5474', nome: 'macrogol', cas: '25322-68-3', classe: 'INF' },
    { dcb: '2642', nome: 'crospovidona', cas: '9003-39-8', classe: 'EXA' },
    { dcb: '7289', nome: 'povidona', cas: '9003-39-8', classe: 'INF' },
  ];
  const p = (o) => ({ ...o, tipo: id.tipoMacro([o.nome, o.nome_en, o.nome_pt, o.nome_pt_wd]) });
  const macros = rs.agruparMacros([
    p({ origem: 'excipiente', nome: 'polyethylene glycol 200', nome_en: 'polyethylene glycol 200', cas: '25322-68-3', unii: 'R95B8J264J' }),
    p({ origem: 'excipiente', nome: 'polyethylene glycol 20000', nome_en: 'polyethylene glycol 20000', cas: '25322-68-3', unii: '5WKN5KL2O8' }),
    p({ origem: 'excipiente', nome: 'crospovidone', nome_en: 'crospovidone', cas: '9003-39-8', unii: '2S7830E561' }),
    p({ origem: 'excipiente', nome: 'povidone', nome_en: 'povidone', cas: '9003-39-8', unii: 'FZ989GH94E' }),
    p({ origem: 'excipiente', nome: 'crospovidona', nome_pt: 'crospovidona', dcb: '2642', cas: '9003-39-8' }), // só DCB: não vira ficha
    p({ origem: 'excipiente', nome: 'coco-betaine', nome_en: 'coco-betaine', cas: '68424-94-2', unii: '03DH2IZ3FY' }),
    p({ origem: 'atc', nome: 'polyvinylpolypyrrolidone', nome_en: 'polyvinylpolypyrrolidone', cas: '25249-54-1', atc: 'A07BC03', qid: 'Q3003746' }),
  ], { dcb });
  const porId = Object.fromEntries(macros.map((m) => [m.id, m]));
  assert.deepEqual(Object.keys(porId).sort(), ['UNII-03DH2IZ3FY', 'UNII-2S7830E561', 'UNII-5WKN5KL2O8', 'UNII-FZ989GH94E', 'UNII-R95B8J264J', 'WD-Q3003746']);
  assert.equal(porId['UNII-5WKN5KL2O8'].nome_pt, 'macrogol'); // CAS com um único nome na DCB
  assert.equal(porId['UNII-5WKN5KL2O8'].tipo, 'polimero');
  assert.equal(porId['UNII-FZ989GH94E'].nome_pt, undefined); // 9003-39-8 é povidona e crospovidona na DCB: sem nome PT
  assert.equal(porId['UNII-03DH2IZ3FY'].tipo, 'mistura');
  assert.equal(porId['WD-Q3003746'].familia, 'farmaco');
  assert.equal(porId['WD-Q3003746'].atc, 'A07BC03');
  assert.equal(macros[0].id, 'WD-Q3003746'); // ATC (prioridade 3) antes dos excipientes
});

test('ficha de polímero: sem CID, estrutura, 3D e propriedades; com nomes, CAS, UNII e faixa da FDA IID', () => {
  const sem = { id: 'UNII-5WKN5KL2O8', tipo: 'polimero', familia: 'excipiente', familias: 'excipiente', prioridade: '4', origens: 'excipiente',
    nome_pt: 'macrogol', nome_pt_fonte: 'DCB', dcb: '5474', nome_en: 'polyethylene glycol 20000', cas: '25322-68-3', unii: '5WKN5KL2O8', atc: '', qid: '' };
  const faixas = mp.faixasPorVia([{ via: 'ORAL', forma: 'TABLET', potencia: '10', unidade: 'mg', max_diaria: '', unidade_max_diaria: '' }]);
  const f = mp.montarFichaMacro(sem, { faixas, data: '2026-12-05' });
  assert.equal(f.tipo, 'polimero');
  assert.equal(f.cid, undefined);
  assert.equal(f.estrutura.tem_3d, false);
  assert.equal(f.estrutura.formula, null);
  assert.deepEqual(f.calculadas, {});
  assert.deepEqual(f.experimentais, {});
  assert.equal(f.ids.cas, '25322-68-3');
  assert.equal(f.formulacao.faixa.v[0].max, 10);
  assert.deepEqual(f.fontes, ['dcb', 'fda-iid']);
  assert.deepEqual(va.errosDeIdentidade(f, 'p'), []);
  assert.equal(cp.linhaIndice(f, 0, false)[7], 'p');
});

test('validador: nome de polímero em ficha de molécula e estrutura em ficha de polímero são erros', () => {
  const mol = { id: 'LYCAIKOWRPUZTN-UHFFFAOYSA-N', cid: 174, nome: { pt: 'macrogol', en: 'polyethylene glycol 20000' }, estrutura: { tem_3d: true } };
  assert.match(va.errosDeIdentidade(mol, '3').join('\n'), /nome de polímero .* em ficha de molécula/);
  assert.deepEqual(va.errosDeIdentidade({ ...mol, nome: { pt: 'etilenoglicol', en: 'ethylene glycol' } }, '3'), []);
  const pol = { id: 'UNII-5WKN5KL2O8', tipo: 'polimero', cid: 174, nome: { en: 'polyethylene glycol 20000' },
    estrutura: { formula: 'C2H6O2', tem_3d: true }, calculadas: { massa_molar: { v: 62.07, fonte: 'pubchem' } }, experimentais: {} };
  const e = va.errosDeIdentidade(pol, '').join('\n');
  for (const re of [/com CID/, /com estrutura/, /propriedades calculadas/, /marca de tipo/]) assert.match(e, re);
  assert.match(va.errosDeIdentidade({ ...pol, id: 'LYCAIKOWRPUZTN-UHFFFAOYSA-N' }, 'p').join('\n'), /sem id UNII-/);
});

test('ressemear: a molécula fica com o próprio nome e CAS e perde o que era do polímero; a coleta fica', () => {
  const publicada = {
    id: 'LYCAIKOWRPUZTN-UHFFFAOYSA-N', cid: 174, familia: 'excipiente', familias: ['excipiente', 'reagente', 'toxicologia'], prioridade: 4, rename: false,
    nome: { pt: 'macrogol', pt_fonte: 'dcb', dcb: '5474', en: 'polyethylene glycol 20000', iupac: 'ethane-1,2-diol', sinonimos: ['Ethylene glycol', '1,2-ethanediol'] },
    ids: { cas: '25322-68-3', unii: '5WKN5KL2O8', chebi: 'CHEBI:30742', wikidata: 'Q194207', hsdb: '5012' },
    estrutura: { formula: 'C2H6O2', smiles: 'C(CO)O', tem_3d: true, fonte: 'pubchem' },
    calculadas: { massa_molar: { v: 62.07, u: 'g/mol', fonte: 'pubchem' } },
    experimentais: { ponto_ebulicao: [{ texto: '197.3 °C', fonte: 'hsdb', c: 197.3, v: 197.3 }] },
    seguranca: { ghs: null }, toxicologia: {}, farmacologia: {},
    formulacao: { papel: 'excipiente', faixa: { v: [{ via: 'ORAL', forma: 'TABLET', max: 1, unidade: 'mg', tipo: 'potencia' }], fonte: 'fda-iid' }, funcoes: null },
    usos: null, texto: null, fontes: ['chebi', 'dcb', 'fda-iid', 'hsdb', 'pubchem'], coletado_em: '2026-12-04',
  };
  const sem = { inchikey: publicada.id, cid: '174', familia: 'reagente', familias: 'reagente;toxicologia', prioridade: '5', origens: 'reagente;toxicologia',
    nome_pt: 'etilenoglicol', nome_pt_fonte: 'wikidata', dcb: '', nome_en: 'ethylene glycol', titulo: 'Ethylene Glycol', formula: 'C2H6O2',
    cas: '107-21-1', atc: '', unii: '', chebi: 'CHEBI:30742', qid: 'Q194207', hsdb: '5012', papeis: 'solvente;toxina;veneno', sitelinks: '59' };
  const f = rss.aplicarSemente(publicada, sem, []);
  assert.equal(f.nome.en, 'ethylene glycol');
  assert.equal(f.nome.pt, 'etilenoglicol');
  assert.equal(f.ids.cas, '107-21-1');
  assert.equal(f.ids.unii, null);
  assert.equal(f.familia, 'reagente');
  assert.equal(f.formulacao, null);
  assert.deepEqual(f.nome.sinonimos, ['1,2-ethanediol']);
  assert.deepEqual(f.fontes, ['chebi', 'hsdb', 'pubchem', 'wikidata']);
  assert.deepEqual(f.experimentais, publicada.experimentais);
  assert.equal(f.estrutura.tem_3d, true);
});

test('tela: o índice marca polímero (p) e mistura (m) e a ficha não pede 2D', async () => {
  const C = createRequire(import.meta.url)(path.join(raiz, 'frontend', 'modulos', 'laboratorio', 'substancias', 'lab-catalogo.js'));
  const it = C.item(['UNII-5WKN5KL2O8', 'macrogol', 'polyethylene glycol 20000', '', 'e', '', 3, 'p']);
  assert.equal(it.tipo, 'polimero');
  assert.equal(it.tem3d, false);
  assert.equal(C.item(['UNII-03DH2IZ3FY', '', 'coco-betaine', '', 'e', '', 3, 'm']).tipo, 'mistura');
  assert.equal(C.item(['RZVAJINKPMORJF-UHFFFAOYSA-N', 'paracetamol', 'acetaminophen', '', 'f', 'C8H9NO2', 0, 'r3']).tipo, null);
  assert.equal(await C.obterMol2d(it), null);
  assert.equal(C.ROTULO_TIPO.polimero, 'Polímero');
});
