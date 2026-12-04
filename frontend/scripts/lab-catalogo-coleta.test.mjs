/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Catálogo do Laboratório, E2: extratores do PubChem (licença por fonte, GHS, 3D) e montagem da ficha.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const imp = (rel) => import(pathToFileURL(path.join(raiz, 'tools', 'lab', 'catalogo', rel)).href);
const pc = await imp('lib/pubchem.mjs');
const mp = await imp('mapear.mjs');

const ref = (n, SourceName, LicenseURL = '') => ({ ReferenceNumber: n, SourceName, LicenseURL });
const info = (n, s, Name) => ({ ReferenceNumber: n, ...(Name ? { Name } : {}), Value: { StringWithMarkup: [{ String: s }] } });

test('licença: aceita domínio público e CC BY; recusa NC, BY-SA, "todos os direitos" e fonte sem licença', () => {
  assert.equal(pc.fonteAberta(ref(1, 'Hazardous Substances Data Bank (HSDB)')).chave, 'hsdb');
  assert.equal(pc.fonteAberta(ref(1, 'CAMEO Chemicals')).licenca, 'domínio público');
  // 04/12/2026: NIOSH com "The" no nome, PAC (Depto. de Energia), NDC (FDA), NCI e ICSC (OIT/OMS, autorizada) entram; DrugBank, HMDB, IUPAC (NC) e Haz-Map não.
  assert.equal(pc.fonteAberta(ref(1, 'The National Institute for Occupational Safety and Health (NIOSH)', 'https://www.cdc.gov/Other/disclaimer.html')).chave, 'niosh');
  assert.equal(pc.fonteAberta(ref(1, 'PAC Chemical Database, U.S. Department of Energy')).chave, 'doe-pac');
  assert.equal(pc.fonteAberta(ref(1, 'National Drug Code (NDC) Directory')).chave, 'fda');
  assert.equal(pc.fonteAberta(ref(1, 'NCI Investigational Drugs')).licenca, 'domínio público');
  assert.equal(pc.fonteAberta(ref(1, 'ILO-WHO International Chemical Safety Cards (ICSCs)')).chave, 'icsc'); // autorizada pela Diretoria
  for (const nome of ['DrugBank', 'Human Metabolome Database (HMDB)', 'IUPAC Digitized pKa Dataset', 'Haz-Map, Information on Hazardous Chemicals and Occupational Diseases', 'SangsterLogP']) {
    assert.equal(pc.fonteAberta(ref(1, nome)), null, nome);
  }
  assert.equal(pc.fonteAberta(ref(1, 'Baker Lab', 'https://creativecommons.org/licenses/by/4.0/')).licenca, 'CC BY');
  assert.equal(pc.fonteAberta(ref(1, 'DrugBank', 'https://www.drugbank.ca/legal/terms_of_use')), null);
  assert.equal(pc.fonteAberta(ref(1, 'Algum', 'https://creativecommons.org/licenses/by-nc/4.0/')), null);
  assert.equal(pc.fonteAberta(ref(1, 'Outro', 'https://creativecommons.org/licenses/by-sa/4.0/')), null);
  assert.equal(pc.fonteAberta(ref(1, 'Haz-Map, Information on Hazardous Chemicals')), null);
  assert.equal(pc.fonteAberta(ref(1, 'Human Metabolome Database (HMDB)', 'https://www.hmdb.ca/citing')), null);
});

const record = {
  Reference: [ref(1, 'DrugBank'), ref(2, 'Hazardous Substances Data Bank (HSDB)'), ref(3, 'CAMEO Chemicals'), ref(4, 'European Chemicals Agency (ECHA)')],
  Section: [{
    TOCHeading: 'Chemical and Physical Properties',
    Section: [{
      TOCHeading: 'Experimental Properties',
      Section: [
        { TOCHeading: 'Melting Point', Information: [info(1, '170 °C (DrugBank)'), info(2, '168 °C'), info(3, '336 to 342 °F (NTP, 1992)'), info(2, '168 °C')] },
      ],
    }, {
      TOCHeading: 'GHS Classification',
      Information: [
        info(1, 'Danger', 'Signal'),
        { ReferenceNumber: 4, Name: 'Pictogram(s)', Value: { StringWithMarkup: [{ String: ' ', Markup: [{ URL: 'https://pubchem.ncbi.nlm.nih.gov/images/ghs/GHS07.svg' }] }] } },
        info(4, 'Warning', 'Signal'),
        { ReferenceNumber: 4, Name: 'GHS Hazard Statements', Value: { StringWithMarkup: [{ String: 'H302 (95.6%): Harmful if swallowed' }, { String: 'H315+H320 (20%): x' }] } },
      ],
    }],
  }],
};

test('valoresAbertos: descarta DrugBank, tira repetidos e guarda a fonte de cada valor', () => {
  const fontes = {};
  const v = pc.valoresAbertos(record, 'Melting Point', { fontes });
  assert.deepEqual(v, [{ texto: '168 °C', fonte: 'hsdb' }, { texto: '336 to 342 °F (NTP, 1992)', fonte: 'cameo' }]);
  assert.deepEqual(Object.keys(fontes).sort(), ['cameo', 'hsdb']);
});

test('GHS: primeiro bloco de fonte aberta, palavra em PT e frases H sem porcentagem', () => {
  assert.deepEqual(pc.extrairGhs(record), { pictogramas: ['GHS07'], palavra: 'Atenção', frases_h: ['H302', 'H315+H320'], fonte: 'echa' });
});

test('temperaturaC: °C, °F convertido e faixa pela média', () => {
  assert.equal(pc.temperaturaC('168 °C'), 168);
  assert.equal(pc.temperaturaC('336 to 342 °F (NTP, 1992)'), 170.6);
  assert.equal(pc.temperaturaC('168-172'), 170);
  assert.equal(pc.temperaturaC('decomposes'), null);
});

test('lerSdf: elementos, coordenadas e ligações com índice base 0', () => {
  const sdf = ['702', '  -OEChem-', '', '  3  2  0     0  0  0  0  0  0999 V2000',
    '    1.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0',
    '    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0',
    '   -1.2346    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0',
    '  1  2  1  0  0  0  0', '  2  3  1  0  0  0  0', 'M  END', '$$$$', ''].join('\n');
  const m = pc.lerSdf(sdf).get(702);
  assert.deepEqual(m.e, ['O', 'C', 'C']);
  assert.deepEqual(m.b, [0, 1, 1, 1, 2, 1]);
  assert.equal(m.x[6], -1.235);
});

test('sinônimos: sem códigos de registro, CAS ou nomes já usados', () => {
  const s = mp.sinonimosCurtos(['Paracetamol', 'acetaminophen', '103-90-2', 'UNII-362O9ITL9D', 'CHEMBL112', 'Tylenol', 'TYLENOL', 'NSC 109028'], ['paracetamol']);
  assert.deepEqual(s, ['acetaminophen', 'Tylenol']);
});

test('faixas da FDA IID: a maior potência por via e unidade, e a exposição diária máxima', () => {
  const f = mp.faixasPorVia([
    { via: 'ORAL', forma: 'TABLET', potencia: '40', unidade: 'mg', max_diaria: '', unidade_max_diaria: '' },
    { via: 'ORAL', forma: 'CAPSULE', potencia: '120', unidade: 'mg', max_diaria: '900', unidade_max_diaria: 'mg' },
    { via: 'TOPICAL', forma: 'CREAM', potencia: '5', unidade: '%w/w', max_diaria: '', unidade_max_diaria: '' },
  ]);
  assert.deepEqual(f, [
    { via: 'ORAL', forma: 'CAPSULE', max: 900, unidade: 'mg', tipo: 'max_diaria' },
    { via: 'ORAL', forma: 'CAPSULE', max: 120, unidade: 'mg', tipo: 'potencia' },
    { via: 'TOPICAL', forma: 'CREAM', max: 5, unidade: '%w/w', tipo: 'potencia' },
  ]);
});

test('ficha: fonte em cada bloco, papel de formulação só com faixa documentada, texto vazio até a E3', () => {
  const sem = { inchikey: 'RZVAJINKPMORJF-UHFFFAOYSA-N', cid: '1983', familia: 'farmaco', familias: 'farmaco;excipiente', prioridade: '1',
    origens: 'rename;excipiente', nome_pt: 'paracetamol', nome_pt_fonte: 'DCB', dcb: '6798', nome_en: 'acetaminophen', titulo: 'Acetaminophen',
    formula: 'C8H9NO2', cas: '103-90-2', atc: 'N02BE01', unii: '362O9ITL9D', chebi: '', qid: 'Q57055', hsdb: '' };
  const col = { propriedades: { MolecularWeight: '151.16', XLogP: 0.5, MolecularFormula: 'C8H9NO2', SMILES: 'CC(=O)NC1=CC=C(C=C1)O' },
    sinonimos: ['Tylenol'], tres_d: { e: ['C'], x: [0, 0, 0], b: [] }, usos: [{ pt: 'analgésico', en: 'analgesic' }],
    experimentais: { ponto_fusao: [{ texto: '168 °C', fonte: 'hsdb' }] }, ghs: null, toxicologia: {}, farmacologia: {}, fontes: { hsdb: {} } };
  const f = mp.montarFicha(sem, col, { faixas: [{ via: 'ORAL', forma: 'TABLET', max: 40, unidade: 'mg', tipo: 'potencia' }], data: '2026-12-03' });
  assert.equal(f.id, sem.inchikey);
  assert.equal(f.rename, true);
  assert.deepEqual(f.nome.pt, 'paracetamol');
  assert.equal(f.nome.pt_fonte, 'dcb');
  assert.deepEqual(f.calculadas.massa_molar, { v: 151.16, u: 'g/mol', fonte: 'pubchem' });
  assert.equal(f.experimentais.ponto_fusao[0].c, 168);
  assert.deepEqual(f.farmacologia.atc, { v: ['N02BE01'], fonte: 'wikidata' });
  assert.equal(f.formulacao.papel, 'excipiente');
  assert.equal(f.formulacao.faixa.fonte, 'fda-iid');
  assert.equal(f.estrutura.tem_3d, true);
  assert.equal(f.texto, null);
  for (const k of ['pubchem', 'dcb', 'rename', 'fda-iid', 'wikidata', 'hsdb']) assert.ok(f.fontes.includes(k), k);
  const semFaixa = mp.montarFicha({ ...sem, familias: 'farmaco', origens: 'rename' }, col, { faixas: [], data: '2026-12-03' });
  assert.deepEqual(semFaixa.formulacao, { papel: 'ativo', faixa: null, funcoes: null });
});
