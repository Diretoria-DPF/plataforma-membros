/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Árvore de ramos do sistema nervoso: dados publicados e regras puras (casar com o 3D, buscar, teclado).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { montar, validar } from '../../../tools/atlas-content/publicar-arvore-nervos.mjs';
import {
  chaveEn, indexarModelos, indexarArvore, filtrar, linhasVisiveis, acaoDaTecla, usaSistemaNervoso,
} from '../../modulos/anatomia-3d/js/ui/arvore-nervos-regras.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ler = (...p) => JSON.parse(fs.readFileSync(path.join(AQUI, '..', '..', ...p), 'utf8'));
const FONTE = ler('..', 'docs', 'atlas-conteudo', 'nervos', 'relacoes.json');
const PUB = ler('modulos', 'anatomia-3d', 'data', 'atlas', 'nervos', 'arvore.json');

const MINI = {
  raiz: 'r',
  nos: [
    { id: 'r', nome_pt: 'Sistema', nome_en: 'system', nivel: 'sistema', filhos: ['a', 'b'] },
    { id: 'a', nome_pt: 'Pares cranianos', nome_en: null, nivel: 'grupo', filhos: ['a1'] },
    { id: 'a1', nome_pt: 'Nervo coclear', nome_en: 'cochlear nerve', nivel: 'ramo', filhos: [] },
    { id: 'b', nome_pt: 'Nervo frênico', nome_en: 'phrenic nerve', nivel: 'nervo', filhos: [] },
  ],
};

test('arvore.json publicado está em dia com relacoes.json e não inventa nada', () => {
  assert.deepEqual(PUB, JSON.parse(JSON.stringify(montar(FONTE))), 'rode: node tools/atlas-content/publicar-arvore-nervos.mjs');
  assert.equal(PUB.raiz, 'snp');
  assert.equal(PUB.nos.length, FONTE.nos.length);
  const porId = new Map(FONTE.nos.map((n) => [n.id, n]));
  for (const n of PUB.nos) {
    assert.deepEqual(Object.keys(n), ['id', 'nome_pt', 'nome_en', 'nivel', 'filhos']);
    const o = porId.get(n.id);
    assert.deepEqual([n.nome_pt, n.nome_en, n.nivel, n.filhos], [o.nome_pt, o.nome_en || null, o.nivel, o.filhos]);
    assert.doesNotMatch(`${n.nome_pt} ${n.nome_en} ${n.nivel}`, /revisad|em revis|planejad|proposta|pendente/i);
  }
});

test('validar recusa filho inexistente, id repetido e raiz múltipla', () => {
  const no = (id, pai, filhos = []) => ({ id, pai, filhos, nome_pt: id, nivel: 'ramo' });
  assert.deepEqual(validar({ nos: [no('r', null, ['a']), no('a', 'r')] }), []);
  assert.ok(validar({ nos: [no('r', null, ['x'])] }).length);
  assert.ok(validar({ nos: [no('r', null), no('r', null)] }).length);
  assert.ok(validar({ nos: [] }).length);
});

test('chaveEn ignora lado, algarismo romano entre parênteses e o artigo "the"', () => {
  assert.equal(chaveEn('Abducens nerve (VI)'), chaveEn('abducens nerve'));
  assert.equal(chaveEn('Left phrenic nerve'), chaveEn('phrenic nerve'));
  assert.equal(chaveEn('Phrenic nerve (right)'), chaveEn('phrenic nerve'));
  assert.equal(chaveEn('Nerve to the piriformis'), chaveEn('nerve to piriformis'));
  assert.equal(chaveEn(null), '');
  assert.notEqual(chaveEn('Nucleus of abducens nerve'), chaveEn('abducens nerve'));
});

test('indexarModelos casa pelo nome em inglês, preferindo a estrutura sem lado', () => {
  const mapa = indexarModelos([
    { sid: 'za:x-l', side: 'l', names: { en: 'Phrenic nerve' } },
    { sid: 'za:x', side: '', names: { en: 'Phrenic nerve' } },
    { sid: 'za:cochlear-nerve', names: { en: 'Cochlear nerve' } },
    { sid: 'za:vazio', names: {} },
  ]);
  assert.equal(mapa.get(chaveEn('phrenic nerve')), 'za:x');
  assert.equal(mapa.get(chaveEn('cochlear nerve')), 'za:cochlear-nerve');
  assert.equal(mapa.has(''), false);
});

test('filtrar: sem acento, em português ou inglês, com os ancestrais abertos', () => {
  const arv = indexarArvore(MINI);
  assert.equal(filtrar(arv, '  '), null);
  const f = filtrar(arv, 'frenico');
  assert.deepEqual([...f.visiveis].sort(), ['b', 'r']);
  assert.deepEqual([...f.abertos], ['r']);
  assert.equal(f.achados, 1);
  assert.deepEqual([...filtrar(arv, 'cochlear').abertos].sort(), ['a', 'r']);
  // grupo encontrado: os filhos continuam acessíveis ao abrir
  assert.ok(filtrar(arv, 'pares').visiveis.has('a1'));
  assert.equal(filtrar(arv, 'zzz').achados, 0);
});

test('linhasVisiveis segue os nós abertos e o filtro', () => {
  const arv = indexarArvore(MINI);
  assert.deepEqual(linhasVisiveis(arv, new Set(), null), ['r']);
  assert.deepEqual(linhasVisiveis(arv, new Set(['r', 'a']), null), ['r', 'a', 'a1', 'b']);
  const f = filtrar(arv, 'coclear');
  assert.deepEqual(linhasVisiveis(arv, f.abertos, f.visiveis), ['r', 'a', 'a1']);
});

test('teclado do tree: setas, Home e End', () => {
  const arv = indexarArvore(MINI);
  const abertos = new Set(['r']);
  const linhas = linhasVisiveis(arv, abertos, null);
  const acao = (id, key) => acaoDaTecla(arv, linhas, abertos, id, key);
  assert.deepEqual(acao('r', 'ArrowDown'), { foco: 'a' });
  assert.deepEqual(acao('a', 'ArrowUp'), { foco: 'r' });
  assert.deepEqual(acao('a', 'ArrowRight'), { abrir: 'a' });
  assert.deepEqual(acao('r', 'ArrowRight'), { foco: 'a' });
  assert.deepEqual(acao('r', 'ArrowLeft'), { fechar: 'r' });
  assert.deepEqual(acao('b', 'ArrowLeft'), { foco: 'r' });
  assert.deepEqual(acao('b', 'Home'), { foco: 'r' });
  assert.deepEqual(acao('r', 'End'), { foco: 'b' });
  assert.equal(acao('b', 'ArrowRight'), null);
  assert.equal(acao('b', 'x'), null);
});

test('usaSistemaNervoso: camada Nervos ligada ou estrutura nervosa selecionada', () => {
  const entrada = (sid) => ({ system: sid === 'n' ? 'nervoso' : 'esqueletico' });
  assert.equal(usaSistemaNervoso({ layers: { nervos: { visible: false } }, selectedSid: null }, entrada), false);
  assert.equal(usaSistemaNervoso({ layers: { nervos: { visible: true } }, selectedSid: null }, entrada), true);
  assert.equal(usaSistemaNervoso({ layers: {}, selectedSid: 'n' }, entrada), true);
  assert.equal(usaSistemaNervoso({ layers: {}, selectedSid: 'o' }, entrada), false);
});
