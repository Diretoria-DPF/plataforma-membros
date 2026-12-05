/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// C1, mapa em níveis (modulos/laminas/mapa-dados.js): árvore íntegra do corpo até o tipo celular, níveis na ordem,
// e toda ligação aponta para algo que existe (lâmina do quiz, célula do sangue, organela da célula interativa, área
// do Microscópio).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MD = require('../modulos/laminas/mapa-dados.js');
const LD = require('../modulos/laminas/laminas-dados.js');
const AR = require('../modulos/microscopio/jogo-dados-areas.js');
const sangue = JSON.parse(fs.readFileSync(new URL('../modulos/anatomia-3d/data/atlas/celulas/sangue.json', import.meta.url), 'utf8'));

const ORDEM = ['corpo', 'sistema', 'orgao', 'tecido', 'celula'];
const laminas = new Set(LD.laminas.laminas.map((l) => l.id));
const organelas = new Set(LD.celula.organelas.map((o) => o.id));
const celulasSangue = new Set(sangue.celulas.map((c) => c.id));
const areas = new Set(['hematologia'].concat(AR.AREAS.map((a) => a.id)));
const sidsAtlas = new Set(JSON.parse(fs.readFileSync(new URL('../modulos/anatomia-3d/data/atlas/generated/structures.boot.json', import.meta.url), 'utf8')).map((e) => e.sid));

test('mapa: a raiz é o corpo, cada filho existe e fica exatamente um nível abaixo', () => {
  assert.equal(MD.NOS[MD.RAIZ].nivel, 'corpo');
  for (const [id, n] of Object.entries(MD.NOS)) {
    assert.ok(ORDEM.includes(n.nivel), id);
    assert.ok(n.nome && n.texto && n.texto.length > 30, `${id}: nome e texto`);
    for (const f of n.filhos || []) {
      assert.ok(MD.NOS[f], `${id}: filho ${f} não existe`);
      assert.equal(ORDEM.indexOf(MD.NOS[f].nivel), ORDEM.indexOf(n.nivel) + 1, `${id} → ${f}: um nível abaixo`);
    }
    if (n.nivel === 'celula') assert.ok(!n.filhos, `${id}: o tipo celular é a folha`);
    else assert.ok(n.filhos && n.filhos.length, `${id}: tem nível de baixo`);
  }
});

test('mapa: todo nó é alcançável a partir do corpo', () => {
  const vistos = new Set();
  const fila = [MD.RAIZ];
  while (fila.length) { const id = fila.shift(); if (vistos.has(id)) continue; vistos.add(id); fila.push(...(MD.NOS[id].filhos || [])); }
  assert.deepEqual([...vistos].sort(), Object.keys(MD.NOS).sort());
});

test('mapa: ligações apontam para lâmina, célula do sangue, organela e área que existem', () => {
  let comLamina = 0;
  for (const [id, n] of Object.entries(MD.NOS)) {
    if (n.lamina) { comLamina++; assert.ok(laminas.has(n.lamina), `${id}: lâmina ${n.lamina}`); }
    if (n.sangue) assert.ok(celulasSangue.has(n.sangue), `${id}: célula ${n.sangue}`);
    for (const o of n.organelas || []) assert.ok(organelas.has(o), `${id}: organela ${o}`);
    if (n.micro) assert.ok(areas.has(n.micro), `${id}: área ${n.micro}`);
    if (n.atlas) assert.ok(sidsAtlas.has(n.atlas.sid) && n.atlas.rotulo, `${id}: estrutura ${n.atlas.sid} no Atlas 3D`);
    if (n.nivel === 'celula') assert.ok((n.organelas || []).length >= 1, `${id}: ao menos uma organela`);
  }
  // As 8 lâminas do quiz aparecem no mapa.
  const usadas = new Set(Object.values(MD.NOS).map((n) => n.lamina).filter(Boolean));
  for (const l of laminas) assert.ok(usadas.has(l), `lâmina ${l} fora do mapa`);
  assert.ok(comLamina >= 8);
  assert.ok(Object.values(MD.NOS).filter((n) => n.atlas).length >= 10, 'ao menos 10 órgãos ligados ao Atlas 3D');
});
