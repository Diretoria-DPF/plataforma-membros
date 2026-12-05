/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Relações dos nervos (rascunho para o conselho): ids únicos, pai/filhos coerentes, sem ciclos, fontes abertas, sem palavras proibidas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ARQ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'docs', 'atlas-conteudo', 'nervos', 'relacoes.json');
const J = JSON.parse(fs.readFileSync(ARQ, 'utf8'));
const NOS = J.nos;
const POR_ID = new Map(NOS.map((n) => [n.id, n]));
const NIVEIS = new Set(['sistema', 'grupo', 'par craniano', 'plexo', 'raiz', 'tronco', 'divisão', 'fascículo', 'nervo', 'ramo', 'gânglio']);
const LICENCA_ABERTA = /^(CC0|CC BY 4\.0|Domínio público)/;
const PROIBIDAS = /revisad|planejad/i;

test('ids únicos e campos obrigatórios', () => {
  assert.equal(POR_ID.size, NOS.length, 'ids repetidos');
  for (const n of NOS) {
    assert.match(n.id, /^[a-z0-9-]+$/, `id inválido: ${n.id}`);
    assert.ok(n.nome_pt, `${n.id}: nome_pt vazio`);
    assert.ok(NIVEIS.has(n.nivel), `${n.id}: nível desconhecido ${n.nivel}`);
    assert.ok(Array.isArray(n.filhos), `${n.id}: filhos ausente`);
    assert.equal(n.revisao?.status, 'auto-draft', `${n.id}: revisão deve ser auto-draft`);
  }
});

test('pai existe, filhos coerentes com o pai, uma única raiz', () => {
  const raizes = NOS.filter((n) => n.pai === null);
  assert.equal(raizes.length, 1, 'deve haver uma única raiz');
  for (const n of NOS) {
    if (n.pai !== null) {
      const p = POR_ID.get(n.pai);
      assert.ok(p, `${n.id}: pai ${n.pai} inexistente`);
      assert.ok(p.filhos.includes(n.id), `${n.id}: não consta nos filhos de ${n.pai}`);
    }
    for (const f of n.filhos) {
      const c = POR_ID.get(f);
      assert.ok(c, `${n.id}: filho ${f} inexistente`);
      assert.equal(c.pai, n.id, `${f}: pai deveria ser ${n.id}`);
    }
    assert.equal(new Set(n.filhos).size, n.filhos.length, `${n.id}: filhos repetidos`);
  }
});

test('sem ciclos (pai e origens) e tudo alcança a raiz', () => {
  for (const n of NOS) {
    const visto = new Set();
    for (let a = n; a; a = a.pai ? POR_ID.get(a.pai) : null) {
      assert.ok(!visto.has(a.id), `ciclo de pai em ${n.id}`);
      visto.add(a.id);
    }
    assert.ok(visto.has(NOS.find((x) => x.pai === null).id), `${n.id}: não chega à raiz`);
  }
  // fluxo (origens): grafo acíclico
  const estado = new Map();
  const visita = (id) => {
    if (estado.get(id) === 2) return;
    assert.notEqual(estado.get(id), 1, `ciclo em origens passando por ${id}`);
    estado.set(id, 1);
    for (const o of POR_ID.get(id).origens || []) {
      assert.ok(POR_ID.has(o), `${id}: origem ${o} inexistente`);
      visita(o);
    }
    estado.set(id, 2);
  };
  NOS.forEach((n) => visita(n.id));
});

test('toda fonte tem nome, url https e licença aberta; trecho bruto presente', () => {
  for (const n of NOS) {
    for (const f of [n.fonte, n.fonte_nomes].filter(Boolean)) {
      assert.ok(f.nome, `${n.id}: fonte sem nome`);
      assert.match(f.url, /^https:\/\//, `${n.id}: fonte sem url https`);
      assert.match(f.licenca, LICENCA_ABERTA, `${n.id}: licença não aberta (${f.licenca})`);
    }
    assert.ok(n.fonte.trecho_bruto_curto && n.fonte.trecho_bruto_curto.length > 3, `${n.id}: sem trecho bruto`);
    assert.ok(n.fonte.trecho_bruto_curto.length <= 320, `${n.id}: trecho longo demais`);
    assert.doesNotMatch(n.fonte.url + n.fonte.licenca, /openstax|NC-SA/i, `${n.id}: fonte não comercial`);
  }
  for (const f of Object.values(J.fontes)) assert.match(f.licenca, LICENCA_ABERTA);
});

test('sem palavras proibidas nos campos de texto', () => {
  for (const n of NOS) {
    for (const campo of ['nome_pt', 'nome_en', 'nome_latim', 'funcao_pt', 'territorio_pt', 'origem_aparente_pt', 'forame_saida_pt']) {
      if (n[campo]) assert.doesNotMatch(n[campo], PROIBIDAS, `${n.id}.${campo}`);
    }
  }
});

test('pares cranianos: 12 pares com número, tipo e forame/ramos coerentes', () => {
  const pares = NOS.filter((n) => n.nivel === 'par craniano').sort((a, b) => a.numero - b.numero);
  assert.deepEqual(pares.map((p) => p.numero), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const p of pares) assert.ok(['sensitivo', 'motor', 'misto'].includes(p.tipo), `${p.id}: tipo`);
  const filhosDe = (id) => POR_ID.get(id).filhos.length;
  assert.equal(filhosDe('nc-05-trigemeo'), 3);
});

test('plexo braquial: 5 raízes, 3 troncos, 6 divisões, 3 fascículos, 5 nervos terminais', () => {
  const ids = new Set(NOS.map((n) => n.id));
  assert.equal(NOS.filter((n) => n.id.startsWith('pb-raiz-')).length, 5);
  assert.equal(NOS.filter((n) => n.nivel === 'tronco').length, 3);
  assert.equal(NOS.filter((n) => n.nivel === 'divisão').length, 6);
  assert.equal(NOS.filter((n) => n.nivel === 'fascículo').length, 3);
  for (const t of ['pb-musculocutaneo', 'pb-axilar', 'pb-radial', 'pb-mediano', 'pb-ulnar']) assert.ok(ids.has(t), t);
  assert.equal(POR_ID.get('pb-mediano').origens?.includes('pb-fasciculo-medial'), true);
});

test('espinais: 31 pares (8+12+5+5+1)', () => {
  const conta = (p) => NOS.filter((n) => new RegExp("^" + p + "[0-9]+$").test(n.id)).length;
  assert.deepEqual([conta('c'), conta('t'), conta('l'), conta('s')], [8, 12, 5, 5]);
  assert.ok(POR_ID.has('nervo-coccigeo'));
});
