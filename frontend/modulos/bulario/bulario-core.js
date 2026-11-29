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
        condicoes: x.condicoes.slice(), condicoes_nomes: x.condicoes.map(function (c) { return B.condicoes[c]; }), como_funciona: x.como_funciona, aliases: f.aliases.slice(),
      };
    }).sort(function (a, b) { return comparar(a.nome, b.nome); });
  }

  /** Busca por nome, apelido ou classe (sem acento, sem diferenciar maiúsculas); os filtros se combinam (E). */
  function filtrar(filtros) {
    var f = filtros || {};
    var q = semAcento(String(f.busca || '').trim()).replace(/\s+/g, ' ');
    return itens().filter(function (i) {
      if (f.classe && i.classe !== f.classe) return false;
      if (f.sistema && i.sistema !== f.sistema) return false;
      if (f.condicao && i.condicoes.indexOf(f.condicao) < 0) return false;
      if (!q) return true;
      return [i.nome, i.classe_nome].concat(i.aliases).some(function (s) { return semAcento(s).indexOf(q) >= 0; });
    });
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
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftBulario = api;
})(typeof window !== 'undefined' ? window : globalThis);
