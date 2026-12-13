import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const pasta = new URL('../modulos/bulario/dados/protocolos/', import.meta.url);
const ler = (n) => JSON.parse(fs.readFileSync(new URL(n + '.json', pasta), 'utf8'));
const IDS = ['hipertensao', 'dor-cronica', 'dislipidemia', 'depressao', 'diabetes-tipo-2', 'doenca-coronariana', 'asma'];
const https = (u) => u === null || /^https?:\/\//.test(u);

test('cada condição tem fontes, etapas e medicamentos ligados a uma fonte', () => {
  for (const id of IDS) {
    const c = ler(id);
    const fontes = new Set(c.fontes.map((f) => f.id));
    assert.ok(c.linhas.length, id);
    for (const f of c.fontes) assert.ok(https(f.url), id + ' ' + f.url);
    for (const l of c.linhas) for (const m of l.medicamentos || []) assert.ok(fontes.has(m.fonte), `${id}: ${m.nome} sem fonte`);
  }
});

test('comparação internacional e referências cobrem as condições, só com links da web', () => {
  const inter = ler('internacional'), refs = ler('referencias');
  for (const id of IDS) {
    assert.ok(inter[id].length >= 5, id);
    assert.ok(refs[id].length, id);
    for (const x of [...inter[id], ...refs[id]]) assert.ok(https(x.url ?? null), id + ' ' + x.url);
  }
});
