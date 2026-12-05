/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Cartão "Extrator de dados" do painel admin (admin-extrator.js; X3): textos de uso e de resultado, leitura dos
// endereços, pacote sob demanda e as regras fixas (sem innerHTML, sem estilo inline, sem termos de bastidor na tela).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const X = require('../admin-extrator.js');
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');

test('uso da chave: só o final, contagens no plural certo e erros só quando há', () => {
  assert.equal(X.linhaUso({ final: 'WXYZ', chamadas: 1, tokens: 900, erros: 0 }), '…WXYZ · 1 chamada · 900 tokens');
  assert.equal(X.linhaUso({ final: 'abcdWXYZ', chamadas: 4, tokens: 1, erros: 2 }), '…WXYZ · 4 chamadas · 1 token · 2 erros');
});

test('resultado da coleta e status em português', () => {
  assert.equal(X.resumoPedido({ resultado: null }), '');
  assert.equal(X.resumoPedido({ resultado: { ok: 3, pulados: 2, bloqueados: 0, erros: 1, mensagem: 'site fora' } }), '3 itens guardados · 2 sem mudança · 1 erro (site fora)');
  assert.deepEqual(['na_fila', 'rodando', 'concluido', 'falhou', 'cancelado', 'x'].map(X.rotuloStatus), ['Na fila', 'Coletando', 'Concluída', 'Falhou', 'Cancelada', 'Desconhecido']);
  assert.equal(X.nomeProvedor('workers-ai'), 'Cloudflare Workers AI');
});

test('endereços: um por linha, vírgula ou espaço, sem repetidos', () => {
  assert.deepEqual(X.lerUrls('https://a.org/1\nhttps://b.org/2, https://a.org/1  \n'), ['https://a.org/1', 'https://b.org/2']);
  assert.deepEqual(X.lerUrls(''), []);
});

test('pacote "admin" sob demanda (antes do admin-ai.js) e nada no index.html', () => {
  const lazy = ler('lazy-bundles.js');
  assert.match(lazy, /'admin-extrator\.js', 'admin-ai\.js'/);
  assert.ok(!ler('index.html').includes('admin-extrator'));
  assert.match(ler('admin-ai.js'), /LaiftAdminExtrator\.load\(window\.App\)/);
});

test('regras fixas: sem innerHTML nem estilo inline; cabeçalho; nada de bastidor na tela; a chave some do campo', () => {
  const js = ler('admin-extrator.js');
  const codigo = js.replace(/\/\*[^]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(codigo, /innerHTML|insertAdjacentHTML|document\.write|\.style\.|style=/);
  assert.ok(js.startsWith('/*\n * Plataforma de Membros LAIFT'));
  assert.ok(ler('admin-extrator.css').startsWith('/*\n * Plataforma de Membros LAIFT'));
  const textos = [...codigo.matchAll(/'([^'\n]{8,})'/g)].map((m) => m[1]).join('\n');
  assert.doesNotMatch(textos, /em revis[aã]o|planejad|proposta|pendente|rascunho/i);
  assert.match(codigo, /campoChave\.value = ''/);
  assert.match(codigo, /type: 'password', autocomplete: 'off'/);
});
