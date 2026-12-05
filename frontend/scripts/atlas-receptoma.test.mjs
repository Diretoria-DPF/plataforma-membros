/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Receptoma do Atlas (tools/atlas-content/receptoma.mjs): funções puras e o arquivo publicado
// (fonte e licença declaradas, ids de ontologia só no prefixo certo, índices válidos, nome em PT para cada célula e tecido).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classe, pares, locais, singular, SAIDA } from '../../tools/atlas-content/receptoma.mjs';

test('classe vem só das palavras-chave do UniProt', () => {
  assert.equal(classe('Receptor; G protein-coupled receptor; Transducer'), 'gpcr');
  assert.equal(classe('Olfaction; G protein-coupled receptor'), 'olfativo');
  assert.equal(classe('Ligand-gated ion channel; Receptor'), 'canal');
  assert.equal(classe('Kinase; Receptor'), 'quinase');
  assert.equal(classe('DNA-binding; Nucleus; Receptor'), 'nuclear');
  assert.equal(classe('Receptor'), 'outro');
});

test('pares lê "nome: valor" e ignora lixo', () => {
  assert.deepEqual(pares('brain: 62.0;pituitary gland: 56.6'), [['brain', 62], ['pituitary gland', 56.6]]);
  assert.deepEqual(pares(''), []);
  assert.deepEqual(pares('x: abc'), []);
});

test('locais tira evidências e notas', () => {
  assert.deepEqual(locais('SUBCELLULAR LOCATION: Cell membrane {ECO:0000269|PubMed:1}; Multi-pass membrane protein. Note=Algo.'), ['Cell membrane', 'Multi-pass membrane protein']);
});

test('singular casa com o rótulo da Cell Ontology', () => {
  assert.equal(singular('B-cells'), 'b cell');
  assert.equal(singular('Podocytes'), 'podocyte');
  assert.equal(singular('Hepatocytes'), 'hepatocyte');
});

test('receptoma.json publicado é coerente', () => {
  const r = JSON.parse(fs.readFileSync(SAIDA, 'utf8'));
  assert.equal(r.fontes.uniprot.licenca, 'CC BY 4.0');
  assert.equal(r.fontes.hpa.licenca, 'CC BY 4.0');
  assert.ok(r.itens.length > 1000);
  for (const c of r.celulas) { assert.ok(c.pt, `sem nome PT: ${c.en}`); if (c.cl) assert.match(c.cl, /^CL:\d{7}$/); }
  for (const t of r.tecidos) { assert.ok(t.pt, `sem nome PT: ${t.en}`); if (t.uberon) assert.match(t.uberon, /^UBERON:\d{7}$/); }
  const ids = new Set();
  for (const i of r.itens) {
    assert.match(i.u, /^[OPQ][0-9][A-Z0-9]{3}[0-9]$|^[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}$/);
    assert.ok(!ids.has(i.u)); ids.add(i.u);
    for (const [k, v] of i.ce || []) { assert.ok(r.celulas[k]); assert.ok(v > 0); }
    for (const [k, v] of i.te || []) { assert.ok(r.tecidos[k]); assert.ok(v > 0); }
  }
});
