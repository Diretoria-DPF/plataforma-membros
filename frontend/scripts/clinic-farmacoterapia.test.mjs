/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// OSCE farmacêutico na Clínica: Tabela PW (4 necessidades, 7 categorias) e Plano de cuidado por caixas, com devolutiva.
// Regras puras em clinic-farmacoterapia.js; tela em clinic-farmacoterapia-ui.js; gabarito no campo farmacoterapia dos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const PW = require('../modulos/clinica/clinic-farmacoterapia.js');
const HTML = read('frontend/modulos/clinica/index.html');
const UI_SRC = read('frontend/modulos/clinica/clinic-farmacoterapia-ui.js');

function casos() {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read('frontend/modulos/clinica/patients.js') + '\n' + read('frontend/modulos/clinica/patients-controlados.js') + '\n;window.__casos = clinicalCases;', sandbox);
  return sandbox.window.__casos;
}

const SIMV = { farmacoterapia: { prm: [{ classe: 'seguranca', categoria: 'PW-6', descricao: 'Interação com toxicidade por dose' }] } };

test('tabela: 4 necessidades e 7 categorias numeradas de 1 a 7, duas por necessidade (adesão tem uma)', () => {
  assert.deepEqual(PW.NECESSIDADES.map((n) => n.id), ['indicacao', 'efetividade', 'seguranca', 'adesao']);
  assert.deepEqual(PW.CATEGORIAS.map((c) => c.numero), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(PW.CATEGORIAS.map((c) => c.nome), ['Necessita de farmacoterapia adicional', 'Farmacoterapia desnecessária', 'Medicamento inefetivo', 'Dose baixa', 'Reação adversa', 'Dose alta', 'Não adesão']);
  assert.deepEqual(PW.categoriasDaNecessidade('adesao').map((c) => c.id), ['PW-7']);
  assert.match(PW.FONTE, /Cipolle RJ, Strand LM, Morley PC\. Pharmaceutical Care Practice.*3ª ed\. McGraw-Hill, 2012/);
  assert.match(PW.STATUS, /Rascunho/);
});

test('categoria do problema: explícita quando coerente com a classe; senão, derivada da descrição', () => {
  assert.equal(PW.categoriaDoPrm({ classe: 'seguranca', categoria: 'PW-6', descricao: 'x' }), 'PW-6');
  assert.equal(PW.categoriaDoPrm({ classe: 'seguranca', categoria: 'PW-1', descricao: 'tosse seca' }), 'PW-5', 'categoria de outra necessidade é ignorada');
  assert.equal(PW.categoriaDoPrm({ classe: 'efetividade', descricao: 'Dose baixa para a meta' }), 'PW-4');
  assert.equal(PW.categoriaDoPrm({ classe: 'efetividade', descricao: 'Não atinge a meta' }), 'PW-3');
  assert.equal(PW.categoriaDoPrm({ classe: 'necessidade', descricao: 'Duplicidade terapêutica' }), 'PW-2');
  assert.equal(PW.categoriaDoPrm({ classe: 'adesao', descricao: 'Esquece as doses' }), 'PW-7');
  assert.equal(PW.categoriaDoPrm({ classe: 'outra', descricao: 'x' }), null);
});

test('avaliarPw: acertou, faltou e marcou a mais, com percentual descontado e ids desconhecidos ignorados', () => {
  const caso = { farmacoterapia: { prm: [{ classe: 'seguranca', categoria: 'PW-6', descricao: 'a' }, { classe: 'necessidade', categoria: 'PW-1', descricao: 'b' }] } };
  assert.deepEqual(PW.gabaritoPw(caso), ['PW-1', 'PW-6']);
  const tudo = PW.avaliarPw(caso, ['PW-6', 'PW-1']);
  assert.equal(tudo.percentual, 100);
  assert.equal(tudo.completo, true);
  const parcial = PW.avaliarPw(caso, ['PW-6', 'PW-5', 'xpto']);
  assert.deepEqual(parcial.acertos.map((i) => i.id), ['PW-6']);
  assert.deepEqual(parcial.faltas.map((i) => i.id), ['PW-1']);
  assert.deepEqual(parcial.excessos.map((i) => i.id), ['PW-5']);
  assert.equal(parcial.percentual, 0);
  assert.equal(parcial.completo, false);
  assert.ok(parcial.faltas[0].explicacao.length > 20, 'cada item traz a explicação curta');
  assert.equal(PW.avaliarPw(caso, []).percentual, 0);
  assert.equal(PW.avaliarPw({}, ['PW-1']).completo, false, 'sem gabarito nunca é "completo"');
});

test('plano de cuidado: só educar, encaminhar ao prescritor, monitorar e urgência/192 (nunca prescrever ou mudar dose)', () => {
  assert.deepEqual(PW.INTERVENCOES.map((i) => i.id), ['educar', 'prescritor', 'monitorar', 'urgencia']);
  const textos = PW.INTERVENCOES.map((i) => i.nome).join(' | ');
  assert.doesNotMatch(textos, /prescrever|aumentar|reduzir|suspender/i);
  assert.match(PW.AVISO_PLANO, /Nunca prescrever, mudar dose ou suspender/);
  assert.deepEqual(PW.COLUNAS, ['objetivo', 'intervencao', 'monitoramento']);
});

test('avaliarPlano: uma linha por problema, devolutiva por coluna e objetivo sempre o da classe', () => {
  const caso = { farmacoterapia: { prm: [{ classe: 'seguranca', categoria: 'PW-6', descricao: 'a', objetivo: ['OBJ-adesao'], intervencao: ['prescritor', 'monitorar', 'urgencia'], monitoramento: ['sintomas', 'alarme'] }] } };
  const gab = PW.gabaritoPlano(caso);
  assert.deepEqual(gab[0].objetivo, ['OBJ-seguranca']);
  assert.deepEqual(gab[0].intervencao, ['prescritor', 'monitorar', 'urgencia']);
  const certo = PW.avaliarPlano(caso, [{ objetivo: ['OBJ-seguranca'], intervencao: ['urgencia', 'prescritor', 'monitorar'], monitoramento: ['sintomas', 'alarme'] }]);
  assert.equal(certo.percentual, 100);
  assert.equal(certo.completo, true);
  const errado = PW.avaliarPlano(caso, [{ objetivo: ['OBJ-seguranca'], intervencao: ['educar', 'monitorar'], monitoramento: ['sintomas', 'alarme', 'xpto'] }]);
  const col = errado.linhas[0].colunas.intervencao;
  assert.deepEqual(col.acertos.map((x) => x.id), ['monitorar']);
  assert.deepEqual(col.faltas.map((x) => x.id), ['prescritor', 'urgencia']);
  assert.deepEqual(col.excessos.map((x) => x.id), ['educar']);
  assert.equal(errado.completo, false);
  assert.ok(errado.percentual < 100 && errado.percentual >= 0);
});

test('plano derivado de forma conservadora quando o caso não traz as colunas', () => {
  const caso = { examesDisponiveis: [{ nome: 'Ureia e creatinina' }], farmacoterapia: { prm: [{ classe: 'adesao', descricao: 'Esquece as doses' }, { classe: 'seguranca', descricao: 'Reação' }] } };
  const [a, s] = PW.gabaritoPlano(caso);
  assert.deepEqual(a.intervencao, ['educar', 'monitorar']);
  assert.deepEqual(a.monitoramento, ['labs', 'adesao']);
  assert.deepEqual(s.intervencao, ['prescritor', 'monitorar', 'urgencia']);
  assert.deepEqual(s.monitoramento, ['sintomas', 'labs', 'alarme']);
});

test('casos da clínica: todo caso embutido tem gabarito em rascunho, com fonte, sem revisão e só com opções válidas', () => {
  const lista = casos();
  assert.ok(lista.length >= 8);
  const validos = { objetivo: PW.OBJETIVOS.map((o) => o.id), intervencao: PW.INTERVENCOES.map((o) => o.id), monitoramento: PW.PARAMETROS.map((o) => o.id) };
  for (const c of lista) {
    const f = c.farmacoterapia;
    assert.ok(f, `${c.id} tem farmacoterapia`);
    assert.equal(f.status, 'rascunho', `${c.id} em rascunho`);
    assert.equal(f.revisado_por, null, `${c.id} ainda sem revisão do farmacêutico`);
    assert.match(f.fonte, /Cipolle/);
    assert.ok(PW.temGabarito(c), `${c.id} tem gabarito`);
    assert.ok(PW.gabaritoPw(c).length >= 1);
    for (const p of f.prm) {
      assert.equal(PW.categoriaDoPrm(p), p.categoria, `${c.id}: categoria explícita coerente com a classe`);
      for (const col of PW.COLUNAS) for (const id of p[col]) assert.ok(validos[col].includes(id), `${c.id}: ${col}=${id} é opção válida`);
    }
    assert.equal(PW.avaliarPw(c, PW.gabaritoPw(c)).completo, true);
  }
  assert.deepEqual(PW.gabaritoPw(lista.find((c) => c.id === 'caso_clin_02')), ['PW-6'], 'sinvastatina + claritromicina: dose alta por interação');
  assert.equal(PW.temGabarito(SIMV), true);
  assert.equal(PW.temGabarito({ id: 'ia' }), false, 'caso gerado por IA não tem gabarito inventado');
});

test('tela: aba própria dentro da consulta, scripts na ordem e só DOM seguro', () => {
  assert.match(HTML, /data-tab="farmacoterapiaTab">💊 Farmacoterapia \(PW\)</);
  assert.match(HTML, /id="farmacoterapiaTab" class="clinic-tab-pane"/);
  assert.ok(HTML.indexOf('src="clinic-farmacoterapia.js"') < HTML.indexOf('src="clinic-farmacoterapia-ui.js"'));
  assert.ok(HTML.indexOf('src="clinic-farmacoterapia-ui.js"') < HTML.indexOf('src="clinic-engine.js"'));
  assert.match(HTML, /href="clinic-farmacoterapia\.css"/);
  assert.doesNotMatch(UI_SRC, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.match(read('frontend/modulos/clinica/clinic-engine.js'), /ClinicPwUI\.onCaseStart\(selected, !!snap\)/);
  assert.doesNotMatch(HTML + UI_SRC, /DPF Saúde/);
});
