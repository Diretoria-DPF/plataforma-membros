/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Ficha do catálogo: seção "Alvos" (mecanismo do ChEMBL + alvo UniProt da ponte do Atlas + cruzamento com o Atlas molecular).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const C = createRequire(import.meta.url)('../modulos/laboratorio/substancias/lab-catalogo.js');
const ler = (rel) => JSON.parse(fs.readFileSync(path.join(raiz, rel), 'utf8'));

const alvosPonte = [{ u: 'P22303', g: 'ACHE', n: 'Acetylcholinesterase', p: 'acetilcolinesterase' }, { u: 'P35354', g: 'PTGS2', n: 'Cyclooxygenase-2' }];
const acoes = { INHIBITOR: 'inibidor' };

test('alvosDaFicha liga mecanismo, ação em português, UniProt, gene e marca o Atlas', () => {
  const r = C.alvosDaFicha([{ moa: 'AChE inhibitor', tipo: 'INHIBITOR', alvo: 'CHEMBL220' }],
    [[0, 'INHIBITOR', 'CHEMBL220']], alvosPonte, acoes, ['P22303']);
  assert.equal(r.length, 1);
  assert.equal(r[0].acao, 'inibidor');
  assert.deepEqual(r[0].alvos, [{ uniprot: 'P22303', gene: 'ACHE', nome: 'acetilcolinesterase', noAtlas: true }]);
});

test('alvosDaFicha usa o nome em inglês quando falta o português e não marca o que o Atlas não tem', () => {
  const r = C.alvosDaFicha([{ moa: 'COX inhibitor', tipo: 'INHIBITOR', alvo: 'CHEMBL230' }],
    [[1, 'INHIBITOR', 'CHEMBL230']], alvosPonte, acoes, new Set(['P22303']));
  assert.equal(r[0].alvos[0].nome, 'Cyclooxygenase-2');
  assert.equal(r[0].alvos[0].noAtlas, false);
});

test('alvosDaFicha sem ponte mantém só o dado da fonte; sem mecanismo devolve vazio; sem repetir', () => {
  const m = { moa: 'X modulator', tipo: 'MODULATOR', alvo: 'CHEMBL1' };
  const r = C.alvosDaFicha([m, m], undefined, alvosPonte, acoes, []);
  assert.equal(r.length, 1);
  assert.equal(r[0].acao, 'modulator');
  assert.deepEqual(r[0].alvos, []);
  assert.equal(r[0].chembl, 'CHEMBL1');
  assert.deepEqual(C.alvosDaFicha(undefined, [], alvosPonte, acoes, []), []);
  assert.deepEqual(C.alvosDaFicha([{ tipo: 'INHIBITOR' }], [], alvosPonte, acoes, []), []);
});

test('alvosDaFicha ignora ligação de outro alvo ChEMBL e UniProt repetido', () => {
  const r = C.alvosDaFicha([{ moa: 'M', tipo: 'INHIBITOR', alvo: 'CHEMBL220' }],
    [[0, 'INHIBITOR', 'CHEMBL999'], [0, 'INHIBITOR', 'CHEMBL220'], [0, 'INHIBITOR', 'CHEMBL220']], alvosPonte, acoes, []);
  assert.equal(r[0].alvos.length, 1);
});

test('atlas-molecular.json acompanha docs/atlas-conteudo/molecular/nervoso.json', () => {
  const doc = ler('docs/atlas-conteudo/molecular/nervoso.json').itens.map((i) => i.id).filter((i) => i.startsWith('uniprot:')).map((i) => i.slice(8));
  const lab = ler('frontend/modulos/laboratorio/catalogo/atlas-molecular.json').nervoso.uniprot;
  assert.deepEqual([...lab].sort(), [...doc].sort());
});
