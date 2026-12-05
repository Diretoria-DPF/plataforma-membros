/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Atlas celular por sistema (tools/atlas-content/atlas-celular.mjs): leitura do OBO, sistema pelo Uberon e os arquivos
// publicados (fonte e licença, ids no prefixo certo, nome em PT para tudo que aparece na tela, árvore sem ponta solta).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lerObo, ancestrais, SISTEMAS } from '../../tools/atlas-content/atlas-celular.mjs';
import { SAIDA } from '../../tools/atlas-content/receptoma.mjs';

const OBO = `format-version: 1.2

[Term]
id: CL:0000182
name: hepatocyte
subset: human_reference_atlas
is_a: CL:0000066 ! epithelial cell
relationship: BFO:0000050 UBERON:0002107 ! part of liver
relationship: RO:0002215 GO:0006699 ! capable of bile acid biosynthetic process
property_value: foaf:depiction "https://cdn.humanatlas.io/x.png" xsd:string {terms:licence="http://creativecommons.org/licenses/by/4.0/", xref="doi:10.1/x"}

[Term]
id: UBERON:0002107
name: liver
relationship: part_of UBERON:0001007 ! digestive system

[Term]
id: UBERON:0001007
name: digestive system
`;

test('lerObo pega is_a, relações, subconjunto e figura', () => {
  const T = lerObo(OBO);
  const h = T['CL:0000182'];
  assert.equal(h.name, 'hepatocyte');
  assert.deepEqual(h.is_a, ['CL:0000066']);
  assert.deepEqual(h.rel[0], ['BFO:0000050', 'UBERON:0002107', 'part of liver']);
  assert.ok(h.sub.includes('human_reference_atlas'));
  assert.equal(h.fig.url, 'https://cdn.humanatlas.io/x.png');
  assert.equal(h.fig.doi, 'doi:10.1/x');
});

test('ancestrais sobe por part_of até o sistema', () => {
  const sobe = ancestrais(lerObo(OBO));
  assert.ok(sobe('UBERON:0002107').has('UBERON:0001007'));
});

test('arquivos publicados de cada sistema', () => {
  const dir = path.join(path.dirname(SAIDA), 'celulas');
  for (const s of Object.keys(SISTEMAS)) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, `${s}.ontologia.json`), 'utf8'));
    assert.equal(d.fontes.cl.licenca, 'CC BY 4.0');
    assert.equal(d.fontes.uberon.licenca, 'CC BY 3.0');
    const ids = new Set(d.celulas.map((c) => c.cl));
    for (const c of d.celulas) {
      assert.match(c.cl, /^CL:\d{7}$/);
      assert.ok(c.pt, `${s}: ${c.cl} sem nome PT`);
      assert.ok(c.orgaos.length && c.orgaos.every((i) => d.orgaos[i]));
      if (c.pai) assert.ok(ids.has(c.pai), `${s}: pai fora do sistema`);
      if (c.figura) assert.match(c.figura.licenca, /licenses\/by\/4\.0/);
      for (const f of c.funcoes || []) assert.ok(d.go[f]?.pt, `${s}: função ${f} sem PT`);
    }
    for (const o of d.orgaos) { assert.match(o.uberon, /^UBERON:\d{7}$/); assert.ok(o.pt, `${s}: ${o.uberon} sem PT`); }
  }
});
