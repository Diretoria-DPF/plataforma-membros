/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Ponte substância → alvo → célula → tecido → 3D (tools/atlas-content/ponte.mjs): o ChEMBL (BY-SA) fica só no arquivo
// separado, toda substância é do catálogo, todo índice aponta para algo, todo sid existe no 3D e tudo na tela tem nome PT.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SAIDA, SAIDA_CHEMBL, ACAO } from '../../tools/atlas-content/ponte.mjs';

const ler = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const DIR = path.dirname(SAIDA);

test('ponte.json não carrega nada do ChEMBL e aponta só para o que existe', () => {
  const p = ler(SAIDA);
  assert.ok(!JSON.stringify(p.fontes).includes('ChEMBL'));
  assert.ok(!('mec' in p));
  const cat = new Set(ler(path.resolve(DIR, '..', '..', '..', 'laboratorio', 'catalogo', 'indice.json')).itens.map((l) => l[0]));
  const s3d = ler(path.join(DIR, 'generated', 'structures.json'));
  const sids = new Set((Array.isArray(s3d) ? s3d : s3d.structures || Object.values(s3d)).map((e) => e.sid));
  for (const t of p.tecidos) { for (const s of t.sids) assert.ok(sids.has(s), `sid inexistente: ${s}`); }
  for (const [ik, l] of Object.entries(p.pdb)) { assert.ok(cat.has(ik)); for (const a of l) assert.ok(p.alvos[a]); }
  const semPt = p.alvos.filter((a) => a.n && !a.p).length;
  assert.ok(semPt / p.alvos.length < 0.02, `alvos sem nome em PT: ${semPt}`);
  for (const a of p.alvos) {
    for (const [c] of a.ce || []) assert.ok(p.celulas[c]?.pt, `célula sem PT: ${p.celulas[c]?.en}`);
    for (const [t] of a.te || []) assert.ok(p.tecidos[t]?.pt, `tecido sem PT: ${p.tecidos[t]?.en}`);
  }
});

test('ponte-chembl.json declara BY-SA e usa só ações conhecidas', () => {
  const p = ler(SAIDA);
  const c = ler(SAIDA_CHEMBL);
  assert.equal(c.licenca, 'CC BY-SA 3.0');
  assert.match(c.atribuicao, /ChEMBL/);
  for (const l of Object.values(c.mec)) for (const [a, tipo] of l) { assert.ok(p.alvos[a]); assert.ok(ACAO[tipo], `ação sem PT: ${tipo}`); }
});
