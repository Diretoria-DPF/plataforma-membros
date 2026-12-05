/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Lâminas: fotos reais de microscopia (fotos/fotos.json) — licença aberta aceita, crédito completo, arquivo presente e
// id de uma lâmina existente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dados = require('../modulos/laminas/laminas-dados.js');
const pasta = new URL('../modulos/laminas/fotos/', import.meta.url);
const j = JSON.parse(fs.readFileSync(new URL('fotos.json', pasta), 'utf8'));
const ids = new Set(dados.laminas.laminas.map((l) => l.id));

test('fotos das Lâminas: licença aceita, crédito completo, arquivo leve e lâmina existente', () => {
  assert.ok(j.fotos.length >= 8);
  const comFoto = new Set(j.fotos.map((f) => f.id));
  for (const id of ids) assert.ok(comFoto.has(id), `${id}: lâmina com foto real`);
  for (const f of j.fotos) {
    assert.ok(ids.has(f.id) || f.id.startsWith('sangue-'), `${f.id}: lâmina existe`);
    assert.match(f.licenca, /^(CC0|CC BY(-SA)? \d|Public domain)/, f.id);
    assert.doesNotMatch(f.licenca, /NC|ND/, f.id);
    assert.ok(f.autor && f.legenda && f.alteracoes && f.fonte, f.id);
    assert.match(f.pagina, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, f.id);
    assert.match(f.arquivoLocal, /^lamina-\d{2}\.webp$/, `${f.id}: nome neutro (não entrega a resposta do quiz)`);
    const st = fs.statSync(new URL(f.arquivoLocal, pasta));
    assert.ok(st.size > 20000 && st.size < 400000, `${f.id}: ${st.size} bytes`);
  }
});
