/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const pasta = new URL('../modulos/bulario/dados/protocolos/', import.meta.url);
const ler = (n) => JSON.parse(fs.readFileSync(new URL(n + '.json', pasta), 'utf8'));
const IDS = ['hipertensao', 'dor-cronica', 'dislipidemia', 'depressao', 'diabetes-tipo-2', 'doenca-coronariana', 'asma',
  'dpoc', 'insuficiencia-cardiaca', 'doenca-renal-cronica', 'osteoporose', 'artrite-reumatoide', 'obesidade', 'tabagismo', 'epilepsia'];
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

test('guia: cada condição tem texto inicial, grupo, estudos lidos e referências verificadas', () => {
  const guia = (n) => JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/guia/' + n + '.json', import.meta.url), 'utf8'));
  const inicio = guia('comecar'), evid = guia('evidencias'), refs = guia('referencias-avaliadas'), h = guia('hierarquia');
  const agrupadas = h.grupos.flatMap((g) => g.categorias.map((c) => c.id));
  assert.deepEqual([...agrupadas].sort(), [...IDS].sort());
  for (const id of IDS) {
    assert.ok(inicio[id].o_que_e && inicio[id].como_se_trata.length, id);
    assert.doesNotMatch(JSON.stringify(inicio[id]), /\d\s?(mg|mcg|mL)\b/, id + ' tem dose no nível 1');
    assert.equal(evid[id].estudos.length, Number(evid[id].busca.incluidos), id);
    for (const x of evid[id].estudos) assert.ok(x.lido && https(x.url), id + ' ' + x.titulo);
    for (const x of refs[id]) assert.ok(x.verificada === true && https(x.url ?? null), id + ' ' + x.titulo);
  }
});

test('mapa por país: só país existente, links da web e nada além de título, link, data e origem', () => {
  const mapa = (n) => JSON.parse(fs.readFileSync(new URL('../modulos/mapa/dados/' + n + '.json', import.meta.url), 'utf8'));
  const isos = new Set(mapa('fronteiras').paises.map((p) => p.iso3));
  for (const [iso, p] of Object.entries(mapa('saude-por-pais').paises)) {
    assert.ok(isos.has(iso), iso);
    for (const x of [...p.artigos, ...p.noticias]) {
      assert.ok(x.url && https(x.url), iso + ' ' + x.url);
      assert.deepEqual(Object.keys(x).sort().filter((k) => !['data', 'origem', 'paises', 'titulo', 'url'].includes(k)), [], iso);
    }
    assert.ok(p.noticias.length <= 5 && p.artigos.length <= 6, iso);
  }
});

test('reconhecer: dados da Anvisa com nomes de caixa e fotos só com autor, licença e origem', () => {
  const dado = (n) => JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/' + n + '.json', import.meta.url), 'utf8'));
  const a = dado('anvisa');
  assert.ok(a.substancias.length > 80);
  const losartana = a.substancias.find((s) => s.nome === 'Losartana');
  assert.ok(losartana.novos.includes('COZAAR') && losartana.genericos > 0);
  for (const lista of Object.values(dado('fotos'))) {
    for (const f of lista) {
      assert.ok(f.autor && f.licenca && /^https:\/\//.test(f.pagina), f.arquivo);
      assert.ok(fs.existsSync(new URL('../modulos/bulario/dados/' + f.arquivo, import.meta.url)), f.arquivo);
    }
  }
});

test('fotos reais: só links https de página, sem imagem copiada nem rastreador', () => {
  const paginas = JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/embalagens.json', import.meta.url), 'utf8'));
  for (const [nome, lista] of Object.entries(paginas)) {
    for (const x of lista) {
      assert.ok(x.produto && /^https:\/\//.test(x.pagina), nome);
      assert.doesNotMatch(x.pagina, /utm_|gclid|\.(jpe?g|png|webp)(\?|$)/i, nome);
      assert.ok(['fabricante', 'farmacia'].includes(x.origem), nome);
    }
  }
});
