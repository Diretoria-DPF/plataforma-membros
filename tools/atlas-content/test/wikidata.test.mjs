/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Testes para o módulo wikidata (Special:EntityData, sem SPARQL, sem rede)
 */

import assert from 'node:assert';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { entityUrl, entityToEntry, loadKnownIds, pickEntity, resolveQids, sidBase } from '../wikidata.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixturesDir = path.join(__dirname, 'fixtures');
const contentDir = path.join(fixturesDir, 'wikidata-content', 'content');
const tmpDir = path.join(__dirname, '.tmp');
const entityData = JSON.parse(fs.readFileSync(path.join(fixturesDir, 'entitydata.sample.json'), 'utf-8'));

if (!fs.existsSync(tmpDir)) {
  fs.mkdirSync(tmpDir, { recursive: true });
}

/**
 * Teste 1: só caminhos permitidos pelo robots.txt
 */
function testEntityUrl() {
  console.log('Teste 1: entityUrl usa Special:EntityData/<QID>.json...');
  assert.strictEqual(entityUrl('Q1072'), 'https://www.wikidata.org/wiki/Special:EntityData/Q1072.json');
  assert.throws(() => entityUrl('Q1072/../../sparql'), /QID inválido/);
  assert.throws(() => entityUrl(''), /QID inválido/);
  const src = fs.readFileSync(path.join(__dirname, '..', 'wikidata.mjs'), 'utf-8');
  assert(!src.includes('query.wikidata.org/sparql'), 'wikidata.mjs não pode chamar o SPARQL');
  console.log('  ✓ entityUrl passa');
}

/**
 * Teste 2: resolveQids descobre QIDs sem rede
 */
function testResolveQids() {
  console.log('Teste 2: resolveQids usa fichas, sid-aliases, lado, xref FMA e --qids...');
  assert.strictEqual(sidBase('fma:7205-l'), 'fma:7205');
  assert.strictEqual(sidBase('za:aorta'), 'za:aorta');

  const known = loadKnownIds(contentDir);
  assert.strictEqual(known.aliases['za:figado-legado'], 'fma:7197');

  const structures = [
    { sid: 'fma:7088' },             // xref FMA (ficha za:coracao-legado tem fma 7088)
    { sid: 'fma:7197' },             // sid-aliases (za:figado-legado -> fma:7197)
    { sid: 'za:coracao-legado-l' },  // par de lado
    { sid: 'fma:9611' },             // ficha sem wikidata -> nada
    { sid: 'za:aorta' }              // só no --qids
  ];
  const map = resolveQids(structures, { ...known, extra: { 'za:aorta': 'Q101004', 'fma:7088': 'nao-e-qid' } });
  assert.strictEqual(map.get('fma:7088'), 'Q1072');
  assert.strictEqual(map.get('fma:7197'), 'Q9368');
  assert.strictEqual(map.get('za:coracao-legado-l'), 'Q1072');
  assert.strictEqual(map.has('fma:9611'), false);
  assert.strictEqual(map.get('za:aorta'), 'Q101004');

  // --qids tem prioridade sobre as fichas
  const prio = resolveQids([{ sid: 'fma:7088' }], { ...known, extra: { 'fma:7088': 'Q5' } });
  assert.strictEqual(prio.get('fma:7088'), 'Q5');
  console.log('  ✓ resolveQids passa');
}

/**
 * Teste 3: entityToEntry lê o JSON do EntityData
 */
function testEntityToEntry() {
  console.log('Teste 3: entityToEntry mapeia o EntityData para o formato de wikidata.json...');
  const liver = entityToEntry(pickEntity(entityData, 'Q9368'), '2026-12-05');
  assert.deepStrictEqual(liver, {
    qid: 'Q9368',
    fma: '7197',
    uberon: 'UBERON:0002107',
    ta2: 'A05.8.01.001',
    mesh: 'D008099',
    icd10: [],
    label_pt: 'fígado',
    aliases_pt: [],
    ptwiki: 'Fígado',
    retrieved: '2026-12-05'
  });

  // Valores faltantes, rank, aliases e redirecionamento
  const ent = {
    id: 'Q42',
    labels: { pt: { value: 'coisa' } },
    aliases: { pt: [{ value: 'coisa' }, { value: 'troço' }] },
    claims: {
      P494: [
        { rank: 'deprecated', mainsnak: { snaktype: 'value', datavalue: { value: 'X00' } } },
        { rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'I50' } } },
        { rank: 'normal', mainsnak: { snaktype: 'somevalue' } }
      ],
      P486: [
        { rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: 'D1' } } },
        { rank: 'preferred', mainsnak: { snaktype: 'value', datavalue: { value: 'D2' } } }
      ]
    }
  };
  const e = entityToEntry(pickEntity({ entities: { Q42: ent } }, 'Q99'));
  assert.strictEqual(e.qid, 'Q42', 'redirecionamento: usa a única entidade');
  assert.deepStrictEqual(e.icd10, ['I50']);
  assert.strictEqual(e.mesh, 'D2');
  assert.deepStrictEqual(e.aliases_pt, ['troço']);
  assert.strictEqual(e.uberon, undefined);
  assert.strictEqual(e.ptwiki, undefined);
  assert.strictEqual(entityToEntry(null), null);
  console.log('  ✓ entityToEntry passa');
}

/**
 * Teste 4: CLI end-to-end com fixture offline
 */
function testCLIEndToEnd() {
  console.log('Teste 4: CLI end-to-end com fixture offline...');

  const inputFile = path.join(fixturesDir, 'structures.sample.json');
  const outputFile = path.join(tmpDir, 'output.json');
  if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);

  execFileSync('node', [
    'wikidata.mjs', '--in', inputFile, '--out', outputFile,
    '--content-dir', contentDir,
    '--offline-fixture', path.join(fixturesDir, 'entitydata.sample.json')
  ], { cwd: path.join(__dirname, '..'), stdio: 'pipe' });

  const output = JSON.parse(fs.readFileSync(outputFile, 'utf-8'));
  assert.deepStrictEqual(Object.keys(output).sort(), ['fma:7088', 'fma:7197']);
  assert.strictEqual(output['fma:7088'].qid, 'Q1072');
  assert.strictEqual(output['fma:7088'].uberon, 'UBERON:0000948');
  assert.strictEqual(output['fma:7088'].ptwiki, 'Coração');
  assert.strictEqual(output['fma:7197'].fma, '7197');
  for (const [sid, data] of Object.entries(output)) {
    assert(Array.isArray(data.aliases_pt), `${sid}: aliases_pt deve ser array`);
    assert(Array.isArray(data.icd10), `${sid}: icd10 deve ser array`);
    assert(/^\d{4}-\d{2}-\d{2}$/.test(data.retrieved), `${sid}: retrieved AAAA-MM-DD`);
  }
  console.log('  ✓ CLI end-to-end passa');
}

function runAllTests() {
  console.log('Executando testes...\n');
  try {
    testEntityUrl();
    testResolveQids();
    testEntityToEntry();
    testCLIEndToEnd();
    console.log('\n✓ Todos os testes passaram!');
    return 0;
  } catch (err) {
    console.error('\n✗ Teste falhou:', err.message);
    console.error(err.stack);
    return 1;
  }
}

process.exit(runAllTests());
