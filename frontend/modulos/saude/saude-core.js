/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Regras PURAS da Saúde (sem DOM, sem rede, sem relógio próprio): atalhos oficiais (só https de gov.br e telefones de
// serviço de 3 dígitos), guias de preparo e a agenda de lembretes (validar, ordenar, separar próximos e passados,
// serializar e ler de volta descartando o que estiver fora do formato). A agenda guarda só título, data e hora, e
// recusa título com dado pessoal (CPF, telefone, e-mail, CNS, data completa, nome próprio). Portado de dpf-saude-treino
// (src/motor/saude.ts, agenda.ts e protecao-dados.ts). Testado em frontend/scripts/saude-agenda.test.mjs.
(function (root) {
  'use strict';

  var D = typeof module !== 'undefined' && module.exports ? require('./saude-dados.js') : root.LaiftSaudeDados;
  var MAX_TITULO = 60;
  var MAX_LEMBRETES = 50;
  var VERSAO_AGENDA = 1;
  var CHAVE = 'laift_saude_agenda';

  var REGRAS = [
    ['CPF', /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/],
    ['telefone', /(?<!\d)(?:\+?55\s?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}(?!\d)/],
    ['e-mail', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/],
    ['CNS', /(?<!\d)\d{15}(?!\d)/],
    ['data completa', /(?<!\d)\d{1,2}\/\d{1,2}\/\d{4}(?!\d)/],
    ['nome próprio', /\b(?:[Pp][Aa][Cc][Ii][Ee][Nn][Tt][Ee]|[Ss][Rr]\.?|[Ss][Rr][Aa]\.?)\s+[A-ZÀ-Ý][a-zà-ÿ]+/],
  ];

  /** Motivos de dado pessoal encontrados no texto (vazio = ok). */
  function dadosPessoais(texto) {
    var t = String(texto == null ? '' : texto);
    return REGRAS.filter(function (r) { return r[1].test(t); }).map(function (r) { return r[0]; });
  }

  // ------------------------------------------------------------ atalhos e guias
  var HTTPS_OFICIAL = /^https:\/\/([a-z0-9-]+\.)*(saude\.gov\.br|gov\.br)(\/|$)/;
  function enderecoAtalho(a) { return a.tipo === 'tel' ? 'tel:' + a.telefone : a.url; }
  function atalhoSeguro(a) {
    if (!a) return false;
    if (a.tipo === 'tel') return /^\d{3}$/.test(a.telefone || '');
    return a.tipo === 'link' && HTTPS_OFICIAL.test(a.url || '');
  }
  /** Só os atalhos que passam na regra de segurança chegam à tela. */
  function atalhos() { return D.atalhos.filter(atalhoSeguro); }
  function guia(id) {
    for (var i = 0; i < D.guias.length; i++) if (D.guias[i].id === id) return D.guias[i];
    return null;
  }

  // ------------------------------------------------------------ agenda
  var RX_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
  var RX_HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;

  function dataValida(s) {
    if (typeof s !== 'string') return false;
    var m = RX_DATA.exec(s);
    if (!m) return false;
    var a = Number(m[1]), me = Number(m[2]), d = Number(m[3]);
    var x = new Date(Date.UTC(a, me - 1, d));
    return a >= 2000 && a <= 2100 && x.getUTCFullYear() === a && x.getUTCMonth() === me - 1 && x.getUTCDate() === d;
  }
  function horaValida(s) { return typeof s === 'string' && RX_HORA.test(s); }

  /** Valida a entrada: { erros, limpo } (limpo sem id; nulo quando há erro). */
  function validarLembrete(e) {
    var erros = [];
    var x = e || {};
    var titulo = typeof x.titulo === 'string' ? x.titulo.replace(/\s+/g, ' ').trim() : '';
    if (!titulo) erros.push('titulo_vazio');
    else if (titulo.length > MAX_TITULO) erros.push('titulo_longo');
    else if (dadosPessoais(titulo).length) erros.push('titulo_dado_pessoal');
    if (!dataValida(x.data)) erros.push('data_invalida');
    if (!horaValida(x.hora)) erros.push('hora_invalida');
    return erros.length ? { erros: erros, limpo: null } : { erros: erros, limpo: { titulo: titulo, data: x.data, hora: x.hora } };
  }

  function ordenarLembretes(lista) {
    return lista.slice().sort(function (a, b) {
      return (a.data + a.hora).localeCompare(b.data + b.hora) || a.titulo.localeCompare(b.titulo, 'pt-BR');
    });
  }

  function adicionarLembrete(lista, entrada, id) {
    var v = validarLembrete(entrada);
    if (!v.limpo) return { lista: lista.slice(), erros: v.erros };
    if (lista.length >= MAX_LEMBRETES) return { lista: lista.slice(), erros: ['limite'] };
    return { lista: ordenarLembretes(lista.concat([{ id: id, titulo: v.limpo.titulo, data: v.limpo.data, hora: v.limpo.hora }])), erros: [] };
  }

  function removerLembrete(lista, id) { return lista.filter(function (l) { return l.id !== id; }); }

  /** "Agora" no relógio local da pessoa (AAAA-MM-DD e HH:MM), para comparar sem fuso. */
  function agoraLocal(d) {
    function p(n) { return String(n).padStart(2, '0'); }
    return { data: d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()), hora: p(d.getHours()) + ':' + p(d.getMinutes()) };
  }
  function jaPassou(l, agora) { return (l.data + l.hora).localeCompare(agora.data + agora.hora) < 0; }

  /** Próximos (de agora em diante) e passados (do mais recente para o mais antigo). */
  function separarLembretes(lista, agora) {
    var o = ordenarLembretes(lista);
    return {
      proximos: o.filter(function (l) { return !jaPassou(l, agora); }),
      passados: o.filter(function (l) { return jaPassou(l, agora); }).reverse(),
    };
  }

  function serializarAgenda(lista) { return JSON.stringify({ v: VERSAO_AGENDA, lembretes: lista }); }

  /** Lê o texto guardado; item fora do formato, repetido ou excedente é descartado. */
  function lerAgenda(bruto) {
    if (!bruto) return [];
    var o;
    try { o = JSON.parse(bruto); } catch (e) { return []; }
    var itens = o && o.lembretes;
    if (!Array.isArray(itens)) return [];
    var vistos = {}, saida = [];
    itens.forEach(function (x) {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || vistos[x.id]) return;
      var v = validarLembrete(x);
      if (!v.limpo) return;
      vistos[x.id] = true;
      saida.push({ id: x.id, titulo: v.limpo.titulo, data: v.limpo.data, hora: v.limpo.hora });
    });
    return ordenarLembretes(saida).slice(0, MAX_LEMBRETES);
  }

  var MENSAGEM_ERRO = {
    titulo_vazio: 'Escreva um título.',
    titulo_longo: 'O título passou de 60 letras.',
    titulo_dado_pessoal: 'Não escreva nome, telefone, e-mail, CPF ou data completa no título.',
    data_invalida: 'Escolha uma data válida.',
    hora_invalida: 'Escolha uma hora válida.',
    limite: 'Limite de 50 lembretes atingido. Remova algum para adicionar outro.',
  };

  var api = {
    STATUS: D.status, AVISO: D.aviso, GUIAS: D.guias, MAX_TITULO: MAX_TITULO, MAX_LEMBRETES: MAX_LEMBRETES, CHAVE: CHAVE, MENSAGEM_ERRO: MENSAGEM_ERRO,
    dadosPessoais: dadosPessoais, enderecoAtalho: enderecoAtalho, atalhoSeguro: atalhoSeguro, atalhos: atalhos, guia: guia,
    dataValida: dataValida, horaValida: horaValida, validarLembrete: validarLembrete, ordenarLembretes: ordenarLembretes,
    adicionarLembrete: adicionarLembrete, removerLembrete: removerLembrete, agoraLocal: agoraLocal, jaPassou: jaPassou,
    separarLembretes: separarLembretes, serializarAgenda: serializarAgenda, lerAgenda: lerAgenda,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftSaude = api;
})(typeof window !== 'undefined' ? window : globalThis);
