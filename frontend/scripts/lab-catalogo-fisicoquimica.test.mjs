/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Banco físico-químico do catálogo (tools/lab/catalogo/fisicoquimica.mjs): texto da fonte → número em unidade fixa.
// Na dúvida, vazio: inequação, estimativa, solução, gás, qualitativo e unidade que depende da massa molar ficam de fora.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const F = await import(pathToFileURL(path.join(RAIZ, 'tools/lab/catalogo/fisicoquimica.mjs')).href);

test('números da fonte: notação 1X10-8, milhar com vírgula e decimal', () => {
  assert.equal(F.numero('1.2X10-8'), 1.2e-8);
  assert.equal(F.numero('14,000'), 14000);
  assert.equal(F.numero('3,5'), 3.5);
  assert.equal(F.numero('abc'), null);
});

test('solubilidade em água em mg/L', () => {
  assert.equal(F.solubilidadeAgua('In water, 14,000 mg/L at 25 °C'), 14000);
  assert.equal(F.solubilidadeAgua('In water, 10.3 g/100 g water at 25 °C'), 103000);
  assert.equal(F.solubilidadeAgua('Solubility in water: 12 mg/mL'), 12000);
  assert.equal(F.solubilidadeAgua('In water, miscible /1X10+6 mg/L/ at 25 °C'), 1000000);
  assert.equal(F.solubilidadeAgua('Miscible with water'), 1000000);
  assert.equal(F.solubilidadeAgua('Soluble in water'), null);
  assert.equal(F.solubilidadeAgua('Soluble in ethanol, 50 mg/mL'), null); // não fala de água
  assert.equal(F.solubilidadeAgua('In water, approximately 2X10-4 mol/L'), null); // depende da massa molar
});

test('densidade em g/cm³', () => {
  assert.equal(F.densidade('0.7893 g/cu cm at 20 °C'), 0.7893);
  assert.equal(F.densidade('1180 kg/m3'), 1.18);
  assert.equal(F.densidade('Relative density (water = 1): 1.26'), 1.26);
  assert.equal(F.densidade('0.79 at 68 °F (USCG, 1999) - Less dense than water; will float'), 0.79);
  assert.equal(F.densidade('1.19 - 1.27 at 20 °C'), 1.23);
  assert.equal(F.densidade('1.21 (14% aqueous solution, 20 °C)'), null);
  assert.equal(F.densidade('Bulk density: 40-100 lb/cubic ft'), null);
});

test('log P, pKa, pressão de vapor e índice de refração', () => {
  assert.equal(F.logp('log Kow = -0.31'), -0.31);
  assert.equal(F.logp('log Kow = - 0.02'), -0.02);
  assert.equal(F.logp('log Kow = < -4.7'), null);
  assert.equal(F.logp('log Kow = 3.2 /Estimated/'), null);
  assert.equal(F.pka('pKa = 9.38 at 25 °C'), 9.38);
  assert.equal(F.pka('pKa approximately 4.5'), 4.5);
  assert.equal(F.pka('pKb1 = 6.16'), null);
  assert.equal(F.pressaoVapor('59.3 mm Hg at 25 °C'), 59.3);
  assert.equal(F.pressaoVapor('6.31X10-8 mm Hg at 25 °C'), 6.31e-8);
  assert.equal(F.pressaoVapor('1 kPa at 20 °C'), 7.501);
  assert.equal(F.pressaoVapor('Negligible'), null);
  assert.equal(F.indiceRefracao('Index of refraction: 1.3611 at 20 °C/D'), 1.3611);
  assert.equal(F.indiceRefracao('Index of refraction: 2.0041, 2.0203'), 2.0041);
  assert.equal(F.indiceRefracao('4.76 g/100 cc water'), null);
});

test('linhas: o primeiro valor legível na ordem das fontes, com a fonte; calculadas do PubChem', () => {
  const ficha = {
    id: 'X', calculadas: { massa_molar: { v: 46.07 }, xlogp: { v: -0.1 }, tpsa: { v: 20.2 } },
    experimentais: {
      ponto_fusao: [{ texto: '-114.14 °C', fonte: 'hsdb', c: -114.1 }],
      solubilidade: [{ texto: 'Miscible with ether', fonte: 'hsdb' }, { texto: 'In water, miscible /1X10+6 mg/L/', fonte: 'cameo' }],
      densidade: [{ texto: 'Bulk density 3 lb/cubic ft', fonte: 'hsdb' }, { texto: '0.7893 g/cu cm', fonte: 'niosh' }],
    },
  };
  const { itens, fontes, listaFontes } = F.linhas([ficha]);
  const col = (k) => F.COLUNAS.findIndex((c) => c.chave === k);
  assert.equal(itens[0][0], 'X');
  assert.equal(itens[0][col('massa_molar') + 1], 46.07);
  assert.equal(itens[0][col('ponto_fusao') + 1], -114.1);
  assert.equal(itens[0][col('solubilidade_agua') + 1], 1000000);
  assert.equal(listaFontes[fontes[0][col('solubilidade_agua')]], 'cameo');
  assert.equal(itens[0][col('densidade') + 1], 0.7893);
  assert.equal(listaFontes[fontes[0][col('densidade')]], 'niosh');
  assert.equal(itens[0][col('pka') + 1], null);
  assert.equal(fontes[0][col('pka')], -1);
});

test('temperatura com desigualdade ou aproximação não vira valor exato; anotação grava o número normalizado', () => {
  const f = { experimentais: {
    ponto_ebulicao: [{ texto: '>500 °C', fonte: 'icsc', c: 500 }, { texto: 'approx 480 °C', fonte: 'hsdb', c: 480 }],
    ponto_fusao: [{ texto: '168 °C', fonte: 'hsdb', c: 168 }],
    solubilidade: [{ texto: 'In water, 14,000 mg/L at 25 °C', fonte: 'hsdb' }, { texto: 'Soluble in ethanol', fonte: 'hsdb' }],
  } };
  assert.equal(F.valorDe(f, 'ponto_ebulicao'), null);
  F.anotarValores(f);
  assert.equal(f.experimentais.ponto_ebulicao[0].v, undefined);
  assert.equal(f.experimentais.ponto_fusao[0].v, 168);
  assert.equal(f.experimentais.solubilidade[0].v, 14000);
  assert.equal(f.experimentais.solubilidade[1].v, undefined);
  F.anotarValores(f); // de novo: mesmo resultado
  assert.equal(f.experimentais.solubilidade[0].v, 14000);
});
