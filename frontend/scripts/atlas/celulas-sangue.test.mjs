/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Atlas celular, sangue (plano C5): árvore da hematopoese coerente, termos CL/GO no formato certo e só obras aprovadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'modulos', 'anatomia-3d', 'data', 'atlas');
const S = JSON.parse(fs.readFileSync(path.join(DIR, 'celulas', 'sangue.json'), 'utf8'));
const OBRAS = new Set(JSON.parse(fs.readFileSync(path.join(DIR, 'fontes.json'), 'utf8')).obras.map((o) => o.id));

test('ids únicos, uma raiz e todo pai existe (árvore sem ciclo)', () => {
  const porId = new Map(S.celulas.map((c) => [c.id, c]));
  assert.equal(porId.size, S.celulas.length);
  assert.deepEqual(S.celulas.filter((c) => c.pai === null).map((c) => c.id), ['celula_tronco']);
  for (const c of S.celulas) {
    const vistos = new Set();
    let at = c;
    while (at.pai) {
      assert.ok(porId.has(at.pai), `${c.id}: pai ${at.pai} inexistente`);
      assert.ok(!vistos.has(at.id), `${c.id}: ciclo`);
      vistos.add(at.id);
      at = porId.get(at.pai);
    }
    assert.equal(at.id, 'celula_tronco');
  }
});

test('termos CL e GO no formato da ontologia, sem repetição', () => {
  const cls = S.celulas.map((c) => c.cl);
  assert.equal(new Set(cls).size, cls.length);
  for (const c of S.celulas) assert.match(c.cl, /^CL:\d{7}$/, c.id);
  for (const o of S.organelas) assert.match(o.go, /^GO:\d{7}$/, o.id);
});

test('organelas citadas existem; obras citadas estão em fontes.json; textos em português', () => {
  const orgs = new Set(S.organelas.map((o) => o.id));
  for (const c of S.celulas) {
    assert.ok(c.nome && c.resumo && c.local, c.id);
    for (const o of c.organelas) assert.ok(orgs.has(o), `${c.id}: organela ${o}`);
    assert.ok(c.fontes.length >= 1, c.id);
    for (const f of c.fontes) assert.ok(OBRAS.has(f.obraId), `${c.id}: obra ${f.obraId} fora de fontes.json`);
  }
  assert.equal(S.revisao.status, 'rascunho');
});

test('as células maduras do sangue periférico estão todas presentes', () => {
  const maduras = new Set(S.celulas.filter((c) => c.madura).map((c) => c.id));
  for (const id of ['hemacia', 'plaqueta', 'neutrofilo', 'eosinofilo', 'basofilo', 'monocito', 'linfocito_b', 'linfocito_t', 'celula_nk']) {
    assert.ok(maduras.has(id), id);
  }
});

test('fotos do Human Protein Atlas: célula existe, arquivo leve e crédito completo pedido pelo HPA (CC BY 4.0)', () => {
  const F = JSON.parse(fs.readFileSync(path.join(DIR, 'celulas', 'sangue-fotos.json'), 'utf8'));
  const ids = new Set(S.celulas.map((c) => c.id));
  assert.ok(F.fotos.length >= 5);
  for (const f of F.fotos) {
    assert.ok(ids.has(f.celula), `${f.celula}: célula inexistente`);
    const arq = path.join(DIR, 'celulas', f.arquivo);
    assert.ok(fs.existsSync(arq), `${f.arquivo} ausente`);
    assert.ok(fs.statSync(arq).size <= 130 * 1024, `${f.arquivo}: acima de 130 KB`);
    assert.equal(f.licenca, 'CC BY 4.0');
    assert.match(f.licencaUrl, /^https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/$/);
    assert.match(f.pagina, /^https:\/\/v\d+\.proteinatlas\.org\/ENSG\d+-/, 'link direto com a versão do atlas, como pede o HPA');
    assert.ok(f.credito.startsWith('Crédito da imagem: Human Protein Atlas'), f.credito);
    assert.ok(f.credito.includes('Human Protein Atlas') && f.alteracoes && f.legenda && f.anticorpo, f.celula);
    assert.ok(OBRAS.has(f.obraMarcador), `${f.celula}: obra ${f.obraMarcador} não aprovada`);
  }
});

test('organelas ausentes (célula por dentro): ids do desenho da célula, com nota e obra aprovada', async () => {
  const L = (await import('../../modulos/laminas/laminas-core.js')).default;
  const desenho = new Set(L.ORGANELAS.map((o) => o.id));
  const com = S.celulas.filter((c) => c.ausentes);
  assert.deepEqual(com.map((c) => c.id).sort(), ['hemacia', 'plaqueta', 'reticulocito']);
  for (const c of com) {
    c.ausentes.forEach((id) => assert.ok(desenho.has(id), `${c.id}: ${id} não existe no desenho`));
    assert.ok(c.ausentesNota && OBRAS.has(c.ausentesFonte.obraId), c.id);
    c.organelas.forEach((id) => assert.ok(!c.ausentes.includes(id), `${c.id}: ${id} em destaque e ausente`));
  }
  assert.ok(S.celulas.find((c) => c.id === 'hemacia').ausentes.includes('nucleo'));
});
