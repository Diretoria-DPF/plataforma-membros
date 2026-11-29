/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Regras PURAS de Lâminas e célula (sem DOM, sem rede): sorteio determinístico pela semente, questão com a lâmina certa
// e três distratores (preferindo o mesmo grupo de tecido), rodada, correção, placar, caixa de visão (macro, micro e
// zoom) e as organelas da célula (camadas visíveis, busca e vizinha para o teclado). Portado de dpf-saude-treino
// (src/motor/laminas.ts, celula.ts e texto.ts). Testado em frontend/scripts/laminas.test.mjs.
(function (root) {
  'use strict';

  var D = typeof module !== 'undefined' && module.exports ? require('./laminas-dados.js') : root.LaiftLaminasDados;
  var L = D.laminas, C = D.celula;
  var VISOES = ['macro', 'micro', 'zoom'];
  var OPCOES_POR_QUESTAO = 4;
  var CAMADAS = ['membrana', 'nucleo', 'organelas', 'citoesqueleto'];

  function semAcento(t) { return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/).filter(Boolean).join(' '); }

  /** Sorteio determinístico (FNV-1a na semente + mulberry32). */
  function criarSorteio(semente) {
    var h = 2166136261;
    var s0 = String(semente);
    for (var i = 0; i < s0.length; i++) { h ^= s0.charCodeAt(i); h = Math.imul(h, 16777619); }
    var s = h >>> 0;
    function proximo() {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function embaralhar(itens) {
      var a = itens.slice();
      for (var k = a.length - 1; k > 0; k--) {
        var j = Math.floor(proximo() * (k + 1));
        var x = a[k]; a[k] = a[j]; a[j] = x;
      }
      return a;
    }
    return { proximo: proximo, embaralhar: embaralhar };
  }

  function lamina(id) {
    for (var i = 0; i < L.laminas.length; i++) if (L.laminas[i].id === id) return L.laminas[i];
    return null;
  }

  /** A lâmina certa e três distratores, preferindo tecidos do mesmo grupo. Determinística pela semente. */
  function montarQuestao(semente, id) {
    var alvo = lamina(id);
    if (!alvo) throw new Error('lâmina desconhecida: ' + id);
    var rng = criarSorteio('lamina:' + semente + ':' + id);
    var outras = L.laminas.filter(function (l) { return l.id !== id; });
    var parecidas = rng.embaralhar(outras.filter(function (l) { return l.grupo === alvo.grupo; }));
    var diferentes = rng.embaralhar(outras.filter(function (l) { return l.grupo !== alvo.grupo; }));
    var distratores = parecidas.concat(diferentes).slice(0, OPCOES_POR_QUESTAO - 1).map(function (l) { return l.id; });
    return { lamina: id, opcoes: rng.embaralhar([id].concat(distratores)) };
  }

  /** Rodada com `n` lâminas diferentes, em ordem sorteada pela semente. */
  function montarRodada(semente, n) {
    var total = Math.max(1, Math.min(n || 6, L.laminas.length));
    return criarSorteio('rodada:' + semente).embaralhar(L.laminas.map(function (l) { return l.id; })).slice(0, total)
      .map(function (id) { return montarQuestao(semente, id); });
  }

  function corrigirQuestao(q, escolha) {
    if (q.opcoes.indexOf(escolha) < 0) throw new Error('opção fora da questão');
    var l = lamina(q.lamina);
    return { acertou: escolha === q.lamina, correta: q.lamina, escolhida: escolha, pistas: l.pistas, macro: l.macro };
  }

  function pontuar(respostas) {
    var acertos = respostas.filter(function (r) { return r.escolha !== null && r.escolha === r.questao.lamina; }).length;
    var total = respostas.length;
    return { acertos: acertos, total: total, percentual: total ? Math.round((acertos / total) * 100) : 0 };
  }

  /** viewBox de cada nível: macro e micro mostram tudo; zoom aproxima o ponto de foco da lâmina. */
  function caixaDaVisao(l, visao, largura, altura) {
    largura = largura || 400; altura = altura || 300;
    if (visao !== 'zoom') return [0, 0, largura, altura];
    var w = largura / l.foco.escala, h = altura / l.foco.escala;
    var x = Math.max(0, Math.min(largura - w, l.foco.x - w / 2));
    var y = Math.max(0, Math.min(altura - h, l.foco.y - h / 2));
    var r = function (v) { return Math.round(v * 10) / 10; };
    return [r(x), r(y), r(w), r(h)];
  }

  // ------------------------------------------------------------ célula
  function organela(id) {
    for (var i = 0; i < C.organelas.length; i++) if (C.organelas[i].id === id) return C.organelas[i];
    return null;
  }
  function visiveis(ligadas) {
    var s = Array.isArray(ligadas) ? ligadas : Array.from(ligadas || []);
    return C.organelas.filter(function (o) { return s.indexOf(o.camada) >= 0; });
  }
  function buscarOrganelas(consulta) {
    var q = semAcento(consulta);
    if (!q) return C.organelas.slice();
    return C.organelas.filter(function (o) { return semAcento(o.nome).indexOf(q) >= 0; });
  }
  function vizinha(id, passo, lista) {
    var l = lista || C.organelas;
    var i = -1;
    for (var k = 0; k < l.length; k++) if (l[k].id === id) i = k;
    if (i < 0) return passo === 1 ? l[0] : l[l.length - 1];
    return l[(i + passo + l.length) % l.length];
  }

  var api = {
    LAMINAS: L.laminas, GRUPOS: L.grupos, STATUS_LAMINAS: L.status, AVISO_LAMINAS: L.aviso, VISOES: VISOES,
    ORGANELAS: C.organelas, CAMADAS: CAMADAS, NOMES_CAMADAS: C.camadas, STATUS_CELULA: C.status, AVISO_CELULA: C.aviso,
    criarSorteio: criarSorteio, lamina: lamina, montarQuestao: montarQuestao, montarRodada: montarRodada, corrigirQuestao: corrigirQuestao,
    pontuar: pontuar, caixaDaVisao: caixaDaVisao, organela: organela, visiveis: visiveis, buscarOrganelas: buscarOrganelas, vizinha: vizinha,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftLaminas = api;
})(typeof window !== 'undefined' ? window : globalThis);
