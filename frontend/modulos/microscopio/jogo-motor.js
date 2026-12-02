/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Microscópio: motor do jogo (lógica pura, sem DOM; testado em frontend/scripts/microscopio-motor.test.mjs).
 * Sorteio reproduzível, campo do esfregaço gerado, XP, níveis, desbloqueios, conquistas e avaliação da contagem
 * diferencial contra a composição real do campo e contra a faixa de referência.
 */
(function (raiz) {
  'use strict';

  var D = typeof module !== 'undefined' && module.exports ? require('./jogo-dados.js') : raiz.MicroscopioDados;

  /** Gerador pseudoaleatório reproduzível (mulberry32). */
  function sorteador(semente) {
    var a = semente >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function entidade(id) {
    for (var i = 0; i < D.ENTIDADES.length; i++) if (D.ENTIDADES[i].id === id) return D.ENTIDADES[i];
    return null;
  }
  var LEUCOCITOS = D.ENTIDADES.filter(function (e) { return e.leucocito; }).map(function (e) { return e.id; });

  /** Sorteia um tipo de leucócito pelos pesos (composição normal ou a de um caso clínico). */
  function sortearTipo(rnd, composicao) {
    var pesos = LEUCOCITOS.map(function (id) { return composicao ? composicao[id] || 0 : entidade(id).peso; });
    var total = pesos.reduce(function (s, p) { return s + p; }, 0);
    var x = rnd() * total;
    for (var i = 0; i < pesos.length; i++) { x -= pesos[i]; if (x < 0) return LEUCOCITOS[i]; }
    return LEUCOCITOS[LEUCOCITOS.length - 1];
  }

  function diametroDe(rnd, id) {
    var d = entidade(id).diametro;
    return d[0] + rnd() * (d[1] - d[0]);
  }

  /**
   * Campo do esfregaço em µm: hemácias de fundo (sem sobrepor muito, como na área boa da lâmina), plaquetas soltas e
   * `leucocitos` leucócitos sorteados pela composição. Cada célula: { n, tipo, x, y, d, semente }.
   */
  function gerarCampo(semente, opcoes) {
    opcoes = opcoes || {};
    var rnd = sorteador(semente);
    var largura = opcoes.largura || 160;
    var altura = opcoes.altura || 120;
    var nLeuco = opcoes.leucocitos == null ? 6 : opcoes.leucocitos;
    var celulas = [];
    var n = 0;
    function cabe(x, y, r, folga) {
      for (var i = 0; i < celulas.length; i++) {
        var c = celulas[i];
        var dx = c.x - x;
        var dy = c.y - y;
        if (Math.sqrt(dx * dx + dy * dy) < (c.d / 2 + r) * folga) return false;
      }
      return x - r > 0 && y - r > 0 && x + r < largura && y + r < altura;
    }
    // leucócitos primeiro (sem sobreposição)
    for (var k = 0, tent = 0; k < nLeuco && tent < 4000; tent++) {
      var tipo = opcoes.tipos ? opcoes.tipos[k % opcoes.tipos.length] : sortearTipo(rnd, opcoes.composicao);
      var d = diametroDe(rnd, tipo);
      var x = rnd() * largura;
      var y = rnd() * altura;
      if (!cabe(x, y, d / 2 + 2, 1.05)) continue;
      celulas.push({ n: n++, tipo: tipo, x: x, y: y, d: d, semente: Math.floor(rnd() * 1e9) });
      k++;
    }
    // hemácias de fundo
    var alvoHem = Math.round(largura * altura / 70);
    for (var h = 0, th = 0; h < alvoHem && th < alvoHem * 12; th++) {
      var dh = diametroDe(rnd, 'hemacia');
      var xh = rnd() * largura;
      var yh = rnd() * altura;
      if (!cabe(xh, yh, dh / 2, 0.86)) continue;
      celulas.push({ n: n++, tipo: 'hemacia', x: xh, y: yh, d: dh, semente: Math.floor(rnd() * 1e9) });
      h++;
    }
    // plaquetas soltas
    var nPlaq = Math.round(largura * altura / 900);
    for (var p = 0, tp = 0; p < nPlaq && tp < 600; tp++) {
      var dp = diametroDe(rnd, 'plaqueta');
      var xp = rnd() * largura;
      var yp = rnd() * altura;
      if (!cabe(xp, yp, dp / 2, 1)) continue;
      celulas.push({ n: n++, tipo: 'plaqueta', x: xp, y: yp, d: dp, semente: Math.floor(rnd() * 1e9) });
      p++;
    }
    return { largura: largura, altura: altura, celulas: celulas };
  }

  // ------------------------------------------------------------------ progressão
  function perfilNovo() {
    return { versao: 1, xp: 0, sequencia: 0, melhorSequencia: 0, acertos: 0, erros: 0, conquistas: [], porTipo: {} };
  }

  function nivelDe(xp) {
    var n = 1;
    for (var i = 0; i < D.NIVEIS.length; i++) if (xp >= D.NIVEIS[i]) n = i + 1;
    return n;
  }

  /** XP do nível atual até o próximo: { nivel, atual, falta, proximo } (proximo null no último nível). */
  function progresso(xp) {
    var nivel = nivelDe(xp);
    var base = D.NIVEIS[nivel - 1];
    var prox = D.NIVEIS[nivel] == null ? null : D.NIVEIS[nivel];
    return { nivel: nivel, atual: xp - base, falta: prox == null ? 0 : prox - xp, proximo: prox == null ? null : prox - base };
  }

  function desbloqueado(perfil, artefatoId) {
    var a = D.ARTEFATOS.filter(function (x) { return x.id === artefatoId; })[0];
    return !!a && nivelDe(perfil.xp) >= a.nivel;
  }

  function ganhar(perfil, id, novas) {
    if (perfil.conquistas.indexOf(id) >= 0) return;
    perfil.conquistas.push(id);
    novas.push(id);
  }

  /**
   * Registra uma identificação. opcoes: { cronometrado, dica }. Devolve { xp, conquistas: [novas], subiuNivel }.
   * XP: 10 por acerto (15 cronometrado), menos 4 se usou o atlas; erro zera a sequência e não tira XP.
   */
  function registrar(perfil, tipo, acerto, opcoes) {
    opcoes = opcoes || {};
    var antes = nivelDe(perfil.xp);
    var novas = [];
    var t = perfil.porTipo[tipo] || (perfil.porTipo[tipo] = { acertos: 0, erros: 0 });
    var ganho = 0;
    if (acerto) {
      ganho = (opcoes.cronometrado ? 15 : 10) - (opcoes.dica ? 4 : 0);
      perfil.xp += ganho;
      perfil.acertos++;
      t.acertos++;
      perfil.sequencia++;
      perfil.melhorSequencia = Math.max(perfil.melhorSequencia, perfil.sequencia);
      ganhar(perfil, 'primeira', novas);
      if (perfil.sequencia >= 10) ganhar(perfil, 'sequencia10', novas);
      if (tipo === 'basofilo') ganhar(perfil, 'basofilo', novas);
    } else {
      perfil.erros++;
      t.erros++;
      perfil.sequencia = 0;
    }
    return { xp: ganho, conquistas: novas, subiuNivel: nivelDe(perfil.xp) > antes };
  }

  /** XP extra e conquistas de fim de rodada. evento: 'diferencial' | 'diferencial-exato' | 'caso' | 'relampago'. */
  function bonus(perfil, evento, xp) {
    var antes = nivelDe(perfil.xp);
    var novas = [];
    perfil.xp += xp || 0;
    ganhar(perfil, evento, novas);
    return { xp: xp || 0, conquistas: novas, subiuNivel: nivelDe(perfil.xp) > antes };
  }

  // ------------------------------------------------------------------ contagem diferencial
  /**
   * contagem e real: { tipo: número }. Devolve por tipo { contado, real, pctContado, pctReal, diferenca, faixa,
   * dentroDaFaixa } e o total. Percentuais arredondados a 1 casa.
   */
  function avaliarDiferencial(contagem, real) {
    var totC = 0;
    var totR = 0;
    LEUCOCITOS.forEach(function (id) { totC += contagem[id] || 0; totR += real[id] || 0; });
    var linhas = LEUCOCITOS.map(function (id) {
      var pc = totC ? Math.round(1000 * (contagem[id] || 0) / totC) / 10 : 0;
      var pr = totR ? Math.round(1000 * (real[id] || 0) / totR) / 10 : 0;
      var faixa = D.REFERENCIA_LEUCOCITARIA.faixas[id];
      return { tipo: id, contado: contagem[id] || 0, real: real[id] || 0, pctContado: pc, pctReal: pr, diferenca: Math.round(10 * (pc - pr)) / 10, faixa: faixa, dentroDaFaixa: pc >= faixa[0] && pc <= faixa[1] };
    });
    return { total: totC, linhas: linhas, exata: linhas.every(function (l) { return Math.abs(l.diferenca) <= 3; }) };
  }

  /** Caso clínico da semana (missão semanal): o mesmo para todos na mesma semana ISO. */
  function casoDaSemana(data) {
    var d = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate()));
    var dia = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dia);
    var inicio = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    var semana = Math.ceil(((d - inicio) / 86400000 + 1) / 7);
    return D.CASOS[(d.getUTCFullYear() * 53 + semana) % D.CASOS.length];
  }

  var API = {
    sorteador: sorteador, entidade: entidade, LEUCOCITOS: LEUCOCITOS, sortearTipo: sortearTipo, gerarCampo: gerarCampo,
    perfilNovo: perfilNovo, nivelDe: nivelDe, progresso: progresso, desbloqueado: desbloqueado,
    registrar: registrar, bonus: bonus, avaliarDiferencial: avaliarDiferencial, casoDaSemana: casoDaSemana,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (raiz) raiz.MicroscopioMotor = API;
})(typeof window !== 'undefined' ? window : null);
