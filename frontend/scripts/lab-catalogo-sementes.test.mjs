/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Catálogo do Laboratório, E1: leitores das sementes (tools/lab/catalogo) e o consolidado gravado no repositório.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const cat = path.join(raiz, 'tools', 'lab', 'catalogo');
const imp = (rel) => import(pathToFileURL(path.join(cat, rel)).href);
const zip = await imp('lib/zip.mjs');
const csv = await imp('lib/csv.mjs');
const sem = await imp('sementes.mjs');
const res = await imp('resolver.mjs');

/** ZIP mínimo (deflate) para testar o leitor sem arquivo binário no repositório. */
function montarZip(arquivos) {
  const locais = [];
  const centrais = [];
  let off = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const n = Buffer.from(nome);
    const dado = zlib.deflateRawSync(Buffer.from(conteudo));
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(dado.length, 18); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(dado.length, 20); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(off, 42);
    locais.push(loc, n, dado);
    centrais.push(cen, n);
    off += 30 + n.length + dado.length;
  }
  const dir = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arquivos).length, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, dir, fim]);
}

test('lerXlsx lê strings compartilhadas, números, inlineStr e colunas vazias', () => {
  const buf = montarZip({
    'xl/sharedStrings.xml': '<sst><si><t>Nº DCB</t></si><si><t>ácido &amp; sal</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c></row>'
      + '<row r="2"><c r="A2"><v>7</v></c><c r="C2" t="s"><v>1</v></c><c r="D2" t="inlineStr"><is><t>IFA</t></is></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(zip.lerXlsx(buf), [['Nº DCB'], ['7', '', 'ácido & sal', 'IFA']]);
});

test('CSV: ida e volta com vírgula, aspas e quebra de linha', () => {
  const linhas = [{ a: 'x, y', b: 'diz "oi"' }, { a: 'linha\nnova', b: '' }];
  assert.deepEqual(csv.lerCsvTexto(csv.paraCsv(['a', 'b'], linhas)), linhas);
});

test('CAS: dígito verificador e formatação da FDA IID', () => {
  assert.equal(sem.casValido('50-78-2'), true);
  assert.equal(sem.casValido('50-78-3'), false);
  assert.equal(sem.formatarCas('98555'), '98-55-5');
  assert.equal(sem.formatarCas('50782'), '50-78-2');
  assert.equal(sem.formatarCas('12'), '');
});

test('DCB: só IFA, INF e EXA; CAS inválido vira vazio', () => {
  const l = sem.extrairDcb([['LISTA'], ['Nº DCB', 'NOME'], ['1', 'abacavir', '136470-78-5', 'IFA'], ['2', 'arnica', '', 'PM'], ['3', 'carmelose', 'x', 'EXA']]);
  assert.deepEqual(l, [{ dcb: '1', nome: 'abacavir', cas: '136470-78-5', classe: 'IFA' }, { dcb: '3', nome: 'carmelose', cas: '', classe: 'EXA' }]);
});

test('RENAME: casa o nome DCB mais longo na 1ª coluna, mesmo quebrado em duas linhas', () => {
  const dcb = [
    { dcb: '1', nome: 'metformina', cas: '' }, { dcb: '2', nome: 'cloridrato de metformina', cas: '1115-70-4' },
    { dcb: '3', nome: 'carvão vegetal ativado', cas: '' }, { dcb: '4', nome: 'paracetamol', cas: '103-90-2' },
  ];
  const texto = ['APÊNDICE A', 'sumário: paracetamol', '', 'A: Aparelho digestivo e metabolismo', '',
    ' carvão vegetal ativado               -             pó para suspensão oral   Básico                     A07BA01',
    ' cloridrato de              500 mg                  comprimido             Básico                     A10BA02',
    ' metformina                 850 mg                  comprimido             Básico                     A10BA02', '', 'APÊNDICE B', ' paracetamol'].join('\n');
  const { itens, atcs } = sem.extrairRename(texto, dcb);
  assert.deepEqual(itens.map((i) => i.nome).sort(), ['carvão vegetal ativado', 'cloridrato de metformina']);
  assert.deepEqual(atcs, ['A07BA01', 'A10BA02']);
});

test('EML: só o nome do medicamento, sem repetição', () => {
  const html = '<h5 class="medicine-name" title="Amoxicillin"></h5><h5 class="medicine-name" title="amoxicillin"></h5><h5 class="medicine-name" title="Zinc sulfate"></h5>';
  assert.deepEqual(sem.extrairEml(html), [{ nome_en: 'amoxicillin' }, { nome_en: 'Zinc sulfate' }]);
});

test('FDA IID: agrega por UNII e guarda a faixa por via', () => {
  const { iid, faixas } = sem.extrairIid([
    ['INGREDIENT_NAME', 'ROUTE', 'DOSAGE_FORM', 'CAS_NUMBER', 'UNII', 'POTENCY_AMOUNT', 'POTENCY_UNIT', 'MAXIMUM_DAILY_EXPOSURE', 'MAXIMUM_DAILY_EXPOSURE_UNIT'],
    ['TALC', 'ORAL', 'TABLET', '14807966', '7SEV7J4R1U', '40', 'mg', '', ''],
    ['TALC', 'TOPICAL', 'POWDER', '14807966', '7SEV7J4R1U', '90', '%w/w', '', ''],
    // sem UNII válido ("NA"): fora, senão ingredientes diferentes virariam um só
    ['SOME COPOLYMER', 'ORAL', 'TABLET', '8047378', 'NA', '1', 'mg', '', ''],
    ['OTHER INGREDIENT', 'ORAL', 'TABLET', '', 'NA', '2', 'mg', '', ''],
  ]);
  assert.equal(iid.length, 1);
  assert.equal(iid[0].cas, '14807-96-6');
  assert.equal(iid[0].vias, 'ORAL;TOPICAL');
  assert.equal(faixas.length, 2);
});

test('EML: associações viram componentes; vacinas e biológicos saem', () => {
  assert.deepEqual(res.partesEml('amoxicillin + clavulanic acid'), ['amoxicillin', 'clavulanic acid']);
  assert.deepEqual(res.partesEml('BCG vaccine'), []);
  assert.deepEqual(res.partesEml('artemether + lumefantrine (dispersible)'), ['artemether', 'lumefantrine']);
});

test('bloqueio CBRN do servidor vale no pipeline (nome e identificador)', () => {
  assert.equal(res.bloqueado({ nomes: ['Sarin'] }), true);
  assert.equal(res.bloqueado({ nomes: ['phosgene'] }), true);
  assert.equal(res.bloqueado({ nomes: ['x'], inchikey: 'DYAHQFWOVKZOOW-UHFFFAOYSA-N' }), true);
  assert.equal(res.bloqueado({ nomes: ['paracetamol'], cid: 1983 }), false);
  for (const n of ['(R)-sarin', 'chlorosarin', 'A-232 nerve agent', 'VX', 'thiophosgene', 'hydrogen cyanide', 'lewisite']) {
    assert.equal(res.bloqueado({ nomes: [n] }), true, n);
  }
  assert.equal(res.bloqueado({ nomes: ['bis(2-chloroethyl) sulfide'], inchikey: 'QKSKPIVNLNLAAV-UHFFFAOYSA-N' }), true);
});

test('bloqueio CBRN no pipeline casa o termo inteiro: sem falso positivo em nome de fonte', () => {
  // A regra anti-burla do servidor (letras juntadas) acha "ricin" em anfotericina e "sarin" em fusarina.
  for (const n of ['amphotericin B', 'anfotericina B', 'tricina', 'ricinoleic acid', 'fusarin c', 'hypericin', 'beauvericin', 'tyrothricin']) {
    assert.equal(res.bloqueado({ nomes: [n] }), false, n);
  }
});

// ---------- consolidado gravado no repositório (aceite da E1) ----------
const arqConsolidado = path.join(cat, 'sementes', 'consolidado.csv');
const consolidado = fs.existsSync(arqConsolidado) ? csv.lerCsv(arqConsolidado) : null;

test('E1: consolidado com ≥ 5.000 InChIKeys únicos e bem formados', { skip: !consolidado && 'consolidado.csv ainda não gerado' }, () => {
  assert.ok(consolidado.length >= 5000, `só ${consolidado.length}`);
  const iks = new Set();
  for (const e of consolidado) {
    assert.match(e.inchikey, res.RE_INCHIKEY);
    assert.ok(!iks.has(e.inchikey), `duplicado ${e.inchikey}`);
    iks.add(e.inchikey);
    assert.ok(Number(e.cid) > 0);
    assert.ok(['farmaco', 'excipiente', 'reagente', 'toxicologia'].includes(e.familia));
  }
});

test('E1: nada da lista de bloqueio CBRN no consolidado', { skip: !consolidado && 'consolidado.csv ainda não gerado' }, () => {
  for (const e of consolidado) {
    assert.equal(res.bloqueado({ nomes: [e.nome_pt, e.nome_en, e.titulo], cid: e.cid, inchikey: e.inchikey }), false, e.nome_en);
  }
});

test('E1: a RENAME vem primeiro e todo nome DCB traz o nº DCB', { skip: !consolidado && 'consolidado.csv ainda não gerado' }, () => {
  const prio = consolidado.map((e) => Number(e.prioridade));
  assert.deepEqual(prio, [...prio].sort((a, b) => a - b));
  assert.equal(consolidado[0].prioridade, '1');
  for (const e of consolidado) if (e.nome_pt_fonte === 'DCB') assert.match(e.dcb, /^\d+$/);
});
