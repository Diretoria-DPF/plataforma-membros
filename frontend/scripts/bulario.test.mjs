/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Bulário v2: busca ampliada, ordenação, variações de embalagem, produtos relacionados e partes da bula.
import fs from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const Bul = createRequire(import.meta.url)('../modulos/bulario/bulario-core.js');
const ids = (filtros) => Bul.filtrar(filtros).map((i) => i.id);

test('busca por princípio ativo, condição e com uma letra errada', () => {
  assert.deepEqual(ids({ busca: 'hidroclorotiazida' }).sort(), ['hidroclorotiazida', 'losartana-hctz']);
  assert.ok(ids({ busca: 'trombose' }).includes('varfarina'));
  assert.ok(ids({ busca: 'enalaprl' }).includes('enalapril'), 'letra faltando');
  assert.ok(ids({ busca: 'varfraina' }).includes('varfarina'), 'letras invertidas');
  assert.equal(ids({ busca: 'xyzxyz' }).length, 0);
});

test('ordenação por nome, classe e parte do corpo', () => {
  for (const [ordem, chave] of [['nome', 'nome'], ['classe', 'classe_nome'], ['sistema', 'sistema_nome']]) {
    const v = Bul.filtrar({ ordem }).map((i) => i[chave]);
    assert.deepEqual(v, [...v].sort((a, b) => a.localeCompare(b, 'pt-BR')), ordem);
    assert.equal(v.length, Bul.TOTAL);
  }
});

test('toda ficha tem princípio ativo e tipos de embalagem com rótulo', () => {
  for (const i of Bul.itens()) {
    assert.ok(Bul.principios(i.id).length >= 1, i.id);
    for (const t of Bul.variacoes(Bul.ficha(i.id))) assert.ok(Bul.ROTULO_FORMA[t], `${i.id}: ${t}`);
  }
});

test('relacionados separam mesma substância de mesma classe', () => {
  const p = Bul.proximos('hidroclorotiazida');
  assert.deepEqual(p.mesmaSubstancia.map((i) => i.id), ['losartana-hctz']);
  assert.deepEqual(p.mesmaClasse.map((i) => i.id), ['clortalidona']);
});

test('partes da bula: as redigidas apontam para seções existentes; as demais ficam sem texto', () => {
  const redigidas = Bul.PARTES.filter((p) => p.de).map((p) => p.de);
  assert.deepEqual([...redigidas].sort(), [...Bul.SECOES].sort());
  assert.deepEqual(Bul.PARTES.filter((p) => !p.de).map((p) => p.id), ['composicao', 'contraindicacoes', 'reacoes', 'interacoes']);
});

test('favoritas e progresso: só no aparelho, só identificadores, apagáveis', () => {
  const guardado = {};
  globalThis.localStorage = {
    getItem: (k) => (k in guardado ? guardado[k] : null),
    setItem: (k, v) => { guardado[k] = String(v); },
    removeItem: (k) => { delete guardado[k]; },
  };
  const G = createRequire(import.meta.url)('../modulos/bulario/bulario-guardados.js');
  G.apagar();
  assert.equal(G.alternar('losartana'), true);
  G.marcarVista('losartana');
  G.marcarVista('losartana');
  G.marcarVista('<script>');
  assert.deepEqual(JSON.parse(guardado[G.CHAVE]), { favoritas: ['losartana'], vistas: ['losartana'] });
  assert.equal(G.quantas(['losartana', 'enalapril']), 1);
  assert.equal(G.alternar('losartana'), false);
  G.apagar();
  assert.equal(guardado[G.CHAVE], undefined);
  assert.equal(G.temDados(), false);
  delete globalThis.localStorage;
});

test('ficha: indicações saem dos protocolos, com fonte e sem dose própria', async () => {
  const gravado = JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/indicacoes.json', import.meta.url), 'utf8'));
  const { montar } = await import('../../tools/bulario/montar-indicacoes.mjs');
  assert.deepEqual(gravado, montar(), 'rode: node tools/bulario/montar-indicacoes.mjs');
  assert.ok(gravado.losartana.some((c) => c.condicao === 'hipertensao'));
  for (const lista of Object.values(gravado)) {
    for (const c of lista) assert.ok(c.etapas.length && c.primeiro.remedios.length && /^https:\/\//.test(c.fonte.url));
  }
});

test('fotos: tudo que não está na lista de isentos é tratado como venda sob prescrição', () => {
  const venda = JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/venda.json', import.meta.url), 'utf8'));
  assert.ok(['avisar', 'ocultar'].includes(venda.modoFotosComReceita));
  assert.ok(venda.isentos.paracetamol && /^https:\/\/www\.gov\.br\//.test(venda.fonte.url));
  for (const nome of ['losartana', 'clonazepam', 'fluoxetina']) assert.equal(venda.isentos[nome], undefined);
});

test('panorama: todo número tem fonte, ano e unidade; diabetes tipo 2 e dor crônica sem prevalência', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/panorama.json', import.meta.url), 'utf8'));
  for (const locais of Object.values(d.dados)) {
    for (const medidas of Object.values(locais)) {
      for (const v of Object.values(medidas)) {
        assert.ok(Number.isFinite(v[0]) && v[1] >= 2000 && d.textos[v[2]] && d.textos[v[5]]);
        assert.match(d.textos[v[6]], /^https:\/\//);
      }
    }
  }
  assert.equal(d.dados['diabetes-tipo-2'].BR.prevalencia, undefined);
  assert.equal(d.dados['dor-cronica']?.BR, undefined);
  assert.ok(d.motivos['diabetes-tipo-2']);
  assert.equal(d.dados.depressao.global?.mortalidade, undefined);
  assert.ok(d.motivosMundo.depressao.mortalidade);
});

test('cálculo e preparo: marcado como não revisado, exemplos conferidos e fontes existentes', () => {
  const d = JSON.parse(fs.readFileSync(new URL('../modulos/bulario/dados/calculo.json', import.meta.url), 'utf8'));
  const tela = fs.readFileSync(new URL('../modulos/bulario/bulario-calculo.js', import.meta.url), 'utf8');
  assert.match(tela, /NÃO revisado/);
  assert.equal(d.fontes.rdc45, undefined, 'RDC 45/2003 foi revogada pela RDC 916/2024');
  assert.ok(d.fontes.rdc916 && d.situacao_normas.normas.every((n) => n.norma && n.situacao));
  assert.equal(d.revisado, false, 'ao revisar, atualizar o aviso da tela');
  for (const t of d.blocos.flatMap((b) => b.topicos)) {
    assert.ok((t.exemplos || []).every((x) => x.conferido && x.resposta));
    assert.ok((t.fontes || []).every((f) => d.fontes[f]));
  }
});

