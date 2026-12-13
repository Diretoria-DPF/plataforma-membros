/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Regras PURAS do Bulário (sem DOM, sem rede): itens em ordem alfabética, busca sem acento (nome, apelidos e classe),
// filtros por classe, parte do corpo e condição (combinados com E), opções dos filtros com a contagem e trechos da bula
// com os termos técnicos explicáveis ([[chave:texto]]). Portado de dpf-saude-treino (src/motor/bulario.ts e
// medicamentos.ts). Testado em frontend/scripts/bulario.test.mjs. A tela fica em bulario.js.
(function (root) {
  'use strict';

  var D = typeof module !== 'undefined' && module.exports ? require('./bulario-dados.js') : root.LaiftBularioDados;
  var B = D.bulario, F = D.fichas;
  var SECOES = ['serve', 'usar', 'cuidados', 'guardar', 'descartar'];
  var ROTULO_SECAO = { serve: 'Para que serve', usar: 'Como usar', cuidados: 'Cuidados e sinais de alerta', guardar: 'Como guardar', descartar: 'Como descartar' };
  var CORES_COMPRIMIDO = ['branco', 'azul', 'amarelo', 'rosa', 'verde', 'laranja'];

  function semAcento(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function comparar(a, b) { return a.localeCompare(b, 'pt-BR'); }

  // Princípios ativos e tipos de embalagem de cada ficha (ilustrativos; não listam produtos nem marcas).
  var PRINCIPIOS = {
    enalapril: ['maleato de enalapril'], hidroclorotiazida: ['hidroclorotiazida'], clortalidona: ['clortalidona'],
    losartana: ['losartana potássica'], 'losartana-hctz': ['losartana potássica', 'hidroclorotiazida'], furosemida: ['furosemida'],
    espironolactona: ['espironolactona'], anlodipino: ['besilato de anlodipino'], ibuprofeno: ['ibuprofeno'],
    metformina: ['cloridrato de metformina'], glibenclamida: ['glibenclamida'], glimepirida: ['glimepirida'], sinvastatina: ['sinvastatina'],
    'insulina-nph': ['insulina humana NPH'], 'insulina-regular': ['insulina humana regular'], varfarina: ['varfarina sódica'],
    potassio: ['cloreto de potássio'], gengibre: ['Zingiber officinale (gengibre)'],
  };
  var VARIACOES = {
    ibuprofeno: ['caixa', 'blister', 'frasco'], furosemida: ['blister', 'ampola'], potassio: ['frasco', 'blister'],
    'insulina-nph': ['caneta', 'frasco_insulina'], 'insulina-regular': ['frasco_insulina', 'caneta'],
  };
  var ROTULO_FORMA = { caixa: 'Caixa', blister: 'Cartela', frasco: 'Frasco', caneta: 'Caneta', frasco_insulina: 'Frasco-ampola', ampola: 'Ampola', caixa_cha: 'Caixa de chá' };
  // Blocos didáticos da bula. `de` aponta para a seção já redigida; sem `de`, o bloco ainda não foi redigido.
  var PARTES = [
    { id: 'indicacoes', icone: '🎯', titulo: 'Indicações: para que serve', de: 'serve' },
    { id: 'composicao', icone: '🧪', titulo: 'Composição: princípio ativo' },
    { id: 'posologia', icone: '🕒', titulo: 'Como usar (orientação geral, sem dose)', de: 'usar' },
    { id: 'advertencias', icone: '⚠️', titulo: 'Advertências e sinais de alerta', de: 'cuidados' },
    { id: 'contraindicacoes', icone: '⛔', titulo: 'Contraindicações' },
    { id: 'reacoes', icone: '🤒', titulo: 'Reações adversas' },
    { id: 'interacoes', icone: '🔀', titulo: 'Interações' },
    { id: 'armazenamento', icone: '📦', titulo: 'Armazenamento', de: 'guardar' },
    { id: 'descarte', icone: '♻️', titulo: 'Descarte', de: 'descartar' },
  ];
  var DATA_TEXTO = '01/12/2026';
  var ORDENS = [{ id: 'nome', nome: 'Nome (A a Z)' }, { id: 'classe', nome: 'Classe farmacológica' }, { id: 'sistema', nome: 'Parte do corpo' }];

  function principios(id) { return (PRINCIPIOS[id] || []).slice(); }
  function variacoes(f) { return (VARIACOES[f.id] || [f.forma]).slice(); }

  /** Outras fichas com o mesmo princípio ativo e, à parte, outras da mesma classe. */
  function proximos(id) {
    var base = principios(id), f = ficha(id), todos = itens().filter(function (i) { return i.id !== id; });
    var mesma = todos.filter(function (i) { return i.principios.some(function (p) { return base.indexOf(p) >= 0; }); });
    var classe = todos.filter(function (i) { return f && i.classe === f.classe && mesma.indexOf(i) < 0; });
    return { mesmaSubstancia: mesma, mesmaClasse: classe };
  }

  /** Verdadeiro se as palavras diferem em no máximo uma letra (troca, falta, sobra ou duas vizinhas invertidas). */
  function quaseIgual(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
    if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
    return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function casa(q, textos) {
    var alvos = textos.map(semAcento);
    if (alvos.some(function (s) { return s.indexOf(q) >= 0; })) return true;
    if (q.length < 5 || q.indexOf(' ') >= 0) return false;
    return alvos.some(function (s) { return s.split(/[^a-z0-9]+/).some(function (p) { return quaseIgual(q, p); }); });
  }

  function ficha(id) {
    for (var i = 0; i < F.medicamentos.length; i++) if (F.medicamentos[i].id === id) return F.medicamentos[i];
    return null;
  }

  /** Todos os itens da biblioteca, em ordem alfabética pelo nome. */
  function itens() {
    return F.medicamentos.map(function (f) {
      var x = B.itens[f.id];
      return {
        id: f.id, nome: f.nome, classe: f.classe, classe_nome: B.classes[f.classe], sistema: x.sistema, sistema_nome: B.sistemas[x.sistema],
        condicoes: x.condicoes.slice(), condicoes_nomes: x.condicoes.map(function (c) { return B.condicoes[c]; }), como_funciona: x.como_funciona, aliases: f.aliases.slice(), principios: principios(f.id),
      };
    }).sort(function (a, b) { return comparar(a.nome, b.nome); });
  }

  /** Busca por nome, apelido, princípio ativo, classe ou condição (sem acento, tolera uma letra errada); filtros em E. */
  function filtrar(filtros) {
    var f = filtros || {};
    var q = semAcento(String(f.busca || '').trim()).replace(/\s+/g, ' ');
    var achados = itens().filter(function (i) {
      if (f.classe && i.classe !== f.classe) return false;
      if (f.sistema && i.sistema !== f.sistema) return false;
      if (f.condicao && i.condicoes.indexOf(f.condicao) < 0) return false;
      if (!q) return true;
      return casa(q, [i.nome, i.classe_nome].concat(i.aliases, i.principios, i.condicoes_nomes));
    });
    var chave = f.ordem === 'classe' ? 'classe_nome' : f.ordem === 'sistema' ? 'sistema_nome' : 'nome';
    return achados.sort(function (a, b) { return comparar(a[chave], b[chave]) || comparar(a.nome, b.nome); });
  }

  function opcoes(tabela, pegar) {
    var todos = itens();
    return Object.keys(tabela).map(function (id) {
      return { id: id, nome: tabela[id], total: todos.filter(function (i) { return pegar(i).indexOf(id) >= 0; }).length };
    }).filter(function (o) { return o.total > 0; }).sort(function (a, b) { return comparar(a.nome, b.nome); });
  }

  /** Opções dos três filtros (só as que têm ao menos um medicamento), com a quantidade de fichas. */
  function opcoesFiltros() {
    return {
      classes: opcoes(B.classes, function (i) { return [i.classe]; }),
      sistemas: opcoes(B.sistemas, function (i) { return [i.sistema]; }),
      condicoes: opcoes(B.condicoes, function (i) { return i.condicoes; }),
    };
  }

  /** Separa os marcadores [[chave:texto]] em trechos comuns e termos técnicos. */
  function trechosDaBula(s) {
    var saida = [], pos = 0, rx = /\[\[(\w+):([^\]]+)\]\]/g, m;
    var texto = String(s || '');
    while ((m = rx.exec(texto))) {
      if (m.index > pos) saida.push({ texto: texto.slice(pos, m.index) });
      saida.push({ texto: m[2], termo: m[1] });
      pos = m.index + m[0].length;
    }
    if (pos < texto.length) saida.push({ texto: texto.slice(pos) });
    return saida;
  }

  /** Texto corrido de uma seção (sem marcadores), no nível simples ou técnico. */
  function textoSecao(f, secao, nivel) {
    return trechosDaBula(f.secoes[secao][nivel === 'simples' ? 'simples' : 'tecnico']).map(function (t) { return t.texto; }).join('');
  }

  function analogiasDa(f) {
    return F.analogias.filter(function (a) { return f.analogias.indexOf(a.id) >= 0; });
  }

  var api = {
    TOTAL: F.medicamentos.length, SECOES: SECOES, ROTULO_SECAO: ROTULO_SECAO, CORES_COMPRIMIDO: CORES_COMPRIMIDO,
    STATUS: B.status, FONTE: B.fonte, AVISO_FICHA: F.aviso, ILUSTRACAO: F.ilustracao,
    SELO: 'Conteúdo educativo — não substitui a bula oficial nem o farmacêutico',
    ficha: ficha, itens: itens, filtrar: filtrar, opcoesFiltros: opcoesFiltros, trechosDaBula: trechosDaBula, textoSecao: textoSecao, analogiasDa: analogiasDa,
    PARTES: PARTES, ORDENS: ORDENS, DATA_TEXTO: DATA_TEXTO, ROTULO_FORMA: ROTULO_FORMA, principios: principios, variacoes: variacoes, proximos: proximos,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftBulario = api;
})(typeof window !== 'undefined' ? window : globalThis);
