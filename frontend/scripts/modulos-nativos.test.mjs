/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Módulos nativos (Bulário, Saúde, Lâminas e célula, Mapa de saúde): regras puras de cada um e o padrão das páginas
// (CSP em <meta> antes de qualquer script, laift-identity.js como primeiro script, tokens da LAIFT, sem a marca de
// outro produto, sem innerHTML), além do catálogo, das artes e do _headers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(FRONT, rel), 'utf8');
const Bul = require('../modulos/bulario/bulario-core.js');
const Sau = require('../modulos/saude/saude-core.js');
const Lam = require('../modulos/laminas/laminas-core.js');
const Map_ = require('../modulos/mapa/mapa-core.js');
const IDS = ['bulario', 'saude', 'laminas', 'mapa'];
// Pastas das páginas: o item 'laminas' do catálogo abre o Microscópio, e Lâminas e célula é submódulo dele.
const PASTAS = ['bulario', 'saude', 'laminas', 'microscopio', 'mapa'];
const PASTA_DO_ITEM = { laminas: 'microscopio' };

// ------------------------------------------------------------ Bulário
test('bulário: 18 fichas em ordem alfabética, cada uma com classe, parte do corpo, condições e "como funciona"', () => {
  const itens = Bul.itens();
  assert.equal(itens.length, 18);
  assert.equal(Bul.TOTAL, 18);
  const nomes = itens.map((i) => i.nome);
  assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  for (const i of itens) {
    assert.ok(i.classe_nome && i.sistema_nome && i.como_funciona.length > 20, i.id);
    assert.ok(i.condicoes.length >= 1 && i.condicoes_nomes.every(Boolean), i.id);
  }
  assert.equal(Bul.SELO, 'Conteúdo educativo — não substitui a bula oficial nem o farmacêutico');
});

test('bulário: busca sem acento por nome, apelido ou classe; filtros combinados com E', () => {
  assert.deepEqual(Bul.filtrar({ busca: 'INSULINA' }).map((i) => i.id).sort(), ['insulina-nph', 'insulina-regular']);
  assert.equal(Bul.filtrar({ busca: '   ' }).length, 18);
  assert.equal(Bul.filtrar({ busca: 'zzz' }).length, 0);
  const op = Bul.opcoesFiltros();
  for (const chave of ['classes', 'sistemas', 'condicoes']) {
    assert.ok(op[chave].length >= 2, chave);
    assert.ok(op[chave].every((o) => o.total >= 1), `${chave}: só opções com ao menos uma ficha`);
  }
  const sistema = op.sistemas[0];
  const porSistema = Bul.filtrar({ sistema: sistema.id });
  assert.equal(porSistema.length, sistema.total);
  assert.ok(porSistema.every((i) => i.sistema === sistema.id));
  const cond = op.condicoes[0];
  const ambos = Bul.filtrar({ sistema: sistema.id, condicao: cond.id });
  assert.ok(ambos.every((i) => i.sistema === sistema.id && i.condicoes.includes(cond.id)), 'E entre os filtros');
  const classe = op.classes[0];
  assert.ok(Bul.filtrar({ classe: classe.id }).every((i) => i.classe === classe.id));
});

test('bulário: ficha com cinco seções nos dois níveis, termos explicáveis e fonte; rascunho sem revisão', () => {
  const f = Bul.ficha('enalapril');
  assert.ok(f);
  for (const s of Bul.SECOES) for (const n of ['simples', 'tecnico']) assert.ok(Bul.textoSecao(f, s, n).length > 10, `${s}/${n}`);
  assert.deepEqual(Bul.trechosDaBula('A [[ieca:IECA]] b'), [{ texto: 'A ' }, { texto: 'IECA', termo: 'ieca' }, { texto: ' b' }]);
  assert.doesNotMatch(Bul.textoSecao(f, 'serve', 'tecnico'), /\[\[/);
  for (const ficha of Bul.itens().map((i) => Bul.ficha(i.id))) {
    assert.match(ficha.status, /rascunho/);
    assert.equal(ficha.revisado_por, null);
    assert.ok(ficha.fonte && ficha.fonte.nome);
    for (const tr of Bul.SECOES.flatMap((s) => Bul.trechosDaBula(ficha.secoes[s].tecnico))) if (tr.termo) assert.ok(ficha.termos.some((t) => t.chave === tr.termo), `${ficha.id}: termo ${tr.termo} explicado`);
  }
  assert.equal(Bul.ficha('nao-existe'), null);
});

// ------------------------------------------------------------ Saúde e agenda
test('saúde: só atalhos oficiais (https gov.br) e telefones de serviço de 3 dígitos; 136, 192 e 188 presentes', () => {
  const a = Sau.atalhos();
  assert.deepEqual(a.map((x) => x.id), ['meu-sus', 'ans', 'disque-saude', 'samu', 'cvv']);
  assert.ok(a.every(Sau.atalhoSeguro));
  assert.deepEqual(a.filter((x) => x.tipo === 'tel').map(Sau.enderecoAtalho), ['tel:136', 'tel:192', 'tel:188']);
  assert.equal(Sau.atalhoSeguro({ tipo: 'link', url: 'http://www.gov.br/ans' }), false, 'http recusado');
  assert.equal(Sau.atalhoSeguro({ tipo: 'link', url: 'https://gov.br.exemplo.com' }), false, 'domínio parecido recusado');
  assert.equal(Sau.atalhoSeguro({ tipo: 'tel', telefone: '0800123' }), false);
  assert.ok(Sau.guia('consulta') && Sau.guia('exame'));
  assert.ok(Sau.guia('consulta').etapas.length >= 3);
});

test('agenda: valida título, data e hora; recusa dado pessoal; limite de 50', () => {
  assert.deepEqual(Sau.validarLembrete({ titulo: '  Consulta   na UBS ', data: '2026-12-01', hora: '08:30' }), { erros: [], limpo: { titulo: 'Consulta na UBS', data: '2026-12-01', hora: '08:30' } });
  assert.deepEqual(Sau.validarLembrete({ titulo: '', data: '2026-02-30', hora: '24:00' }).erros, ['titulo_vazio', 'data_invalida', 'hora_invalida']);
  assert.deepEqual(Sau.validarLembrete({ titulo: 'x'.repeat(61), data: '2026-12-01', hora: '08:30' }).erros, ['titulo_longo']);
  for (const t of ['Ligar 11 98765-4321', 'CPF 123.456.789-09', 'ana@exemplo.com', 'Sra. Maria', 'Dia 10/12/2026']) {
    assert.deepEqual(Sau.validarLembrete({ titulo: t, data: '2026-12-01', hora: '08:30' }).erros, ['titulo_dado_pessoal'], t);
  }
  let lista = [];
  for (let i = 0; i < 50; i++) lista = Sau.adicionarLembrete(lista, { titulo: 'Exame ' + i, data: '2026-12-01', hora: '08:30' }, 'id' + i).lista;
  assert.equal(lista.length, 50);
  assert.deepEqual(Sau.adicionarLembrete(lista, { titulo: 'Mais um', data: '2026-12-01', hora: '08:30' }, 'x').erros, ['limite']);
  assert.equal(Sau.removerLembrete(lista, 'id3').length, 49);
});

test('agenda: ordena, separa próximos e passados pelo relógio local e lê de volta só o que é válido', () => {
  const base = [
    { id: 'a', titulo: 'B', data: '2026-12-02', hora: '10:00' },
    { id: 'b', titulo: 'A', data: '2026-11-01', hora: '09:00' },
    { id: 'c', titulo: 'C', data: '2026-12-02', hora: '08:00' },
  ];
  assert.deepEqual(Sau.ordenarLembretes(base).map((l) => l.id), ['b', 'c', 'a']);
  const agora = Sau.agoraLocal(new Date(2026, 10, 29, 12, 5));
  assert.deepEqual(agora, { data: '2026-11-29', hora: '12:05' });
  const s = Sau.separarLembretes(base, agora);
  assert.deepEqual(s.proximos.map((l) => l.id), ['c', 'a']);
  assert.deepEqual(s.passados.map((l) => l.id), ['b']);
  const texto = Sau.serializarAgenda(base);
  assert.deepEqual(Sau.lerAgenda(texto).map((l) => l.id), ['b', 'c', 'a']);
  const sujo = JSON.stringify({ v: 1, lembretes: [base[0], base[0], { id: 'x', titulo: 'Sr. Pedro', data: '2026-12-01', hora: '08:00' }, null, { id: 9 }] });
  assert.deepEqual(Sau.lerAgenda(sujo).map((l) => l.id), ['a'], 'repetido, com dado pessoal e fora do formato são descartados');
  assert.deepEqual(Sau.lerAgenda('{quebrado'), []);
  assert.deepEqual(Sau.lerAgenda(null), []);
  assert.equal(Sau.CHAVE, 'laift_saude_agenda');
});

// ------------------------------------------------------------ Lâminas e célula
test('lâminas: 8 lâminas, rodada determinística pela semente, quatro opções com a certa', () => {
  assert.equal(Lam.LAMINAS.length, 8);
  const r1 = Lam.montarRodada('semente', 6), r2 = Lam.montarRodada('semente', 6);
  assert.deepEqual(r1, r2);
  assert.equal(r1.length, 6);
  assert.equal(new Set(r1.map((q) => q.lamina)).size, 6);
  for (const q of r1) {
    assert.equal(q.opcoes.length, 4);
    assert.ok(q.opcoes.includes(q.lamina));
    assert.equal(new Set(q.opcoes).size, 4);
  }
  const q = r1[0];
  const errada = q.opcoes.find((o) => o !== q.lamina);
  assert.equal(Lam.corrigirQuestao(q, q.lamina).acertou, true);
  assert.equal(Lam.corrigirQuestao(q, errada).acertou, false);
  assert.ok(Lam.corrigirQuestao(q, errada).pistas.length >= 2);
  assert.throws(() => Lam.corrigirQuestao(q, 'fora'));
  assert.deepEqual(Lam.pontuar([{ questao: q, escolha: q.lamina }, { questao: r1[1], escolha: null }]), { acertos: 1, total: 2, percentual: 50 });
  assert.equal(Lam.montarRodada('x', 99).length, 8);
});

test('lâminas: caixa de visão (macro e micro inteiras; zoom aproxima o foco sem sair do quadro)', () => {
  const l = Lam.LAMINAS[0];
  assert.deepEqual(Lam.caixaDaVisao(l, 'micro'), [0, 0, 400, 300]);
  assert.deepEqual(Lam.caixaDaVisao(l, 'macro'), [0, 0, 400, 300]);
  for (const x of Lam.LAMINAS) {
    const [vx, vy, w, h] = Lam.caixaDaVisao(x, 'zoom');
    assert.ok(w < 400 && h < 300 && vx >= 0 && vy >= 0 && vx + w <= 400.1 && vy + h <= 300.1, x.id);
  }
});

test('célula: 13 organelas e o citosol em 4 camadas; camadas visíveis, busca sem acento e vizinha circular', () => {
  assert.equal(Lam.ORGANELAS.length, 14);
  assert.deepEqual(Lam.CAMADAS, ['membrana', 'nucleo', 'organelas', 'citoesqueleto']);
  assert.ok(Lam.ORGANELAS.every((o) => Lam.CAMADAS.includes(o.camada) && o.estrutura && o.funcao && o.bioquimica));
  assert.deepEqual(Lam.visiveis(['nucleo']).map((o) => o.id), ['nucleo', 'nucleolo']);
  assert.deepEqual(Lam.buscarOrganelas('MITOCONDRIA').map((o) => o.id), ['mitocondria']);
  assert.equal(Lam.buscarOrganelas('').length, 14);
  assert.equal(Lam.vizinha(Lam.ORGANELAS[13].id, 1).id, Lam.ORGANELAS[0].id);
  assert.equal(Lam.vizinha(null, -1).id, Lam.ORGANELAS[13].id);
  assert.match(Lam.STATUS_LAMINAS + Lam.STATUS_CELULA, /rascunho.*rascunho/);
});

// ------------------------------------------------------------ Mapa
test('mapa: quantis, classes, faixas com os números reais, formatação pt-BR e busca de país', () => {
  const v = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const c = Map_.cortesQuantis(v, 5);
  assert.equal(c.length, 4);
  assert.deepEqual(c, [...c].sort((a, b) => a - b));
  assert.equal(Map_.classeDe(1, c), 0);
  assert.equal(Map_.classeDe(10, c), 4);
  assert.equal(Map_.classeDe(NaN, c), -1);
  const f = Map_.faixas(v, 5);
  assert.equal(f.length, 5);
  assert.equal(f[0].de, 1);
  assert.equal(f[4].ate, 10);
  assert.deepEqual(Map_.faixas([], 5), []);
  assert.equal(Map_.formatar(1234.5, 1), '1.234,5');
  assert.equal(Map_.formatar(undefined), '–');
  const paises = [{ nome: 'Brasil', iso3: 'BRA' }, { nome: 'Bósnia e Herzegovina', iso3: 'BIH' }, { nome: 'Índia', iso3: 'IND' }];
  assert.equal(Map_.buscarPais(paises, 'brasil').iso3, 'BRA');
  assert.equal(Map_.buscarPais(paises, 'bos').iso3, 'BIH');
  assert.equal(Map_.buscarPais(paises, 'india').iso3, 'IND');
  assert.equal(Map_.buscarPais(paises, 'xyz'), null);
  assert.equal(Map_.urlSegura('https://ghoapi.azureedge.net/api/x'), true);
  assert.equal(Map_.urlSegura('javascript:alert(1)'), false);
});

test('mapa: zoom por viewBox fica dentro do mundo, e os dados locais têm fonte, licença e ano', () => {
  const z = Map_.zoomar(Map_.VB0, 0.5);
  assert.deepEqual(z, { x: 250, y: 125, w: 500, h: 250 });
  assert.deepEqual(Map_.zoomar(Map_.VB0, 10), { x: 0, y: 0, w: 1000, h: 500 });
  assert.equal(Map_.zoomar(Map_.VB0, 0.001).w, 40);
  assert.deepEqual(Map_.limitar({ x: -50, y: 900, w: 500 }), { x: 0, y: 250, w: 500, h: 250 });
  const indice = JSON.parse(read('modulos/mapa/dados/indice.json'));
  assert.ok(indice.indicadores.length >= 6);
  for (const i of indice.indicadores) {
    const d = JSON.parse(read('modulos/mapa/dados/' + i.arquivo));
    assert.ok(d.fonte && d.licenca && d.baixadoEm, i.id);
    if (Map_.disponivel(d)) assert.ok(Object.values(d.valores).every((x) => Number.isFinite(x.valor) && x.ano >= 1990), i.id);
  }
  const fr = JSON.parse(read('modulos/mapa/dados/fronteiras.json'));
  assert.ok(fr.paises.length > 150 && fr.paises.every((p) => p.iso3 && p.nome && p.d));
});

// ------------------------------------------------------------ páginas, catálogo e cabeçalhos
test('páginas dos módulos nativos: CSP antes dos scripts, identidade primeiro, tokens e base comuns, sem outro produto', () => {
  for (const id of PASTAS) {
    const html = read(`modulos/${id}/index.html`);
    const csp = html.search(/<meta http-equiv="Content-Security-Policy"/);
    assert.ok(csp > 0 && csp < html.search(/<script\b/), `${id}: CSP antes do primeiro script`);
    assert.match(html, /content="default-src 'self'; script-src 'self';/);
    assert.ok(html.search(/<script\b/) === html.indexOf('<script src="../shared/laift-identity.js">'), `${id}: laift-identity.js é o primeiro script`);
    for (const f of ['../shared/laift-tokens.css', '../shared/laift-dialog.css', '../shared/laift-modulo.css', '../shared/laift-dialog.js', '../shared/laift-modulo.js']) assert.ok(html.includes(f), `${id}: usa ${f}`);
    assert.match(html, /<html lang="pt-BR">/);
    assert.match(html, /<title>[^<]+ · LAIFT<\/title>/);
    const fontes = fs.readdirSync(path.join(FRONT, 'modulos', id)).filter((f) => /\.(js|html|css)$/.test(f)).map((f) => read(`modulos/${id}/${f}`)).join('\n');
    assert.doesNotMatch(fontes, /DPF Saúde|Saúde &amp; Treino|Saúde & Treino|Treino OSCE/, `${id}: sem a marca de outro produto`);
    assert.doesNotMatch(fontes, /\.innerHTML\s*=|insertAdjacentHTML|document\.write/, `${id}: só DOM seguro`);
    assert.doesNotMatch(fontes, /https?:\/\/[^"'\s]*(hotmart|kiwify|eduzz|checkout|loja|comprar)/i, `${id}: sem link comercial`);
  }
  assert.equal(fs.existsSync(path.join(FRONT, 'modulos', 'treino')), false, 'a cópia do outro app saiu');
});

test('catálogo, artes, contexto da Guia e _headers: 9 módulos, os nativos com pasta própria e sem "osce"', () => {
  const C = require('../modulos/shared/catalogo.js');
  assert.equal(C.MODULES.length, 9);
  assert.equal(C.byId('osce'), null);
  for (const id of IDS) {
    const m = C.byId(id);
    assert.equal(m.path, `modulos/${PASTA_DO_ITEM[id] || id}/index.html`);
    assert.ok(fs.existsSync(path.join(FRONT, m.path)), `${id}: a página existe`);
    assert.doesNotMatch(m.path, /#/);
  }
  const headers = read('_headers');
  assert.doesNotMatch(headers, /modulos\/treino|DPF Saúde/);
  // A mesma regra de frame-ancestors dos módulos que já existem (a da Clínica), repetida em cada pasta nova.
  const regra = /\/modulos\/clinica\/\*\n(  ! Content-Security-Policy\n  Content-Security-Policy: frame-ancestors [^\n]+)/.exec(headers);
  assert.ok(regra, 'regra da Clínica encontrada');
  for (const id of PASTAS) assert.ok(headers.includes(`/modulos/${id}/*\n${regra[1]}\n`), `${id}: frame-ancestors como os outros módulos`);
  for (const f of ['home-v3.js', 'learn-v2.js', 'assistant-hints.js']) assert.doesNotMatch(read(f), /\bosce\b|clipboard/, `${f}: sem a entrada antiga`);
});
