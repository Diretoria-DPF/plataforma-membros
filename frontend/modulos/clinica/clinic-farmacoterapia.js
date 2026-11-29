/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * clinic-farmacoterapia.js
 * Regras PURAS do OSCE farmacêutico dentro da Clínica (sem DOM, sem rede, sem relógio):
 *  - Tabela PW (Pharmacotherapy Workup): 4 necessidades e 7 categorias de problemas da farmacoterapia;
 *  - Plano de cuidado (atenção farmacêutica): problema, objetivo terapêutico, intervenção e monitoramento.
 * O gabarito vem do campo `farmacoterapia` do caso (patients.js, patients-controlados.js; rascunho até revisão do
 * farmacêutico). Caso sem esse campo (gerado por IA, acervo) não tem gabarito: a tela avisa e não inventa nada.
 * Intervenção é sempre educar, encaminhar ao prescritor, monitorar ou orientar urgência/192: nunca prescrever, mudar
 * dose ou suspender. Portado de dpf-saude-treino (src/motor/pw.ts e atencao.ts). Testado em
 * frontend/scripts/clinic-farmacoterapia.test.mjs. A tela fica em clinic-farmacoterapia-ui.js.
 */
(function (root) {
  'use strict';

  var FONTE = "Cipolle RJ, Strand LM, Morley PC. Pharmaceutical Care Practice: The Patient-Centered Approach to Medication Management. 3ª ed. McGraw-Hill, 2012.";
  var FONTE_PLANO = "Cipolle RJ, Strand LM, Morley PC. Pharmaceutical Care Practice: The Patient-Centered Approach to Medication Management. 3ª ed. McGraw-Hill, 2012 (estrutura: problema, objetivo, intervenção, acompanhamento). Intervenções adaptadas ao escopo educativo deste ambiente.";
  var STATUS = 'Rascunho: revisar com farmacêutico';
  var AVISO_PLANO = "Intervenção aqui é sempre educar, encaminhar ou monitorar. Nunca prescrever, mudar dose ou suspender medicamento: isso é do prescritor.";
  var AVISO_EXERCICIO = 'Exercício educativo com caso fictício. Não é recomendação para pessoa real e não muda a nota do preceptor.';

  var NECESSIDADES = [
    {
      "id": "indicacao",
      "classe": "necessidade",
      "nome": "Indicação",
      "pergunta": "Cada problema de saúde tem o medicamento de que precisa, e cada medicamento tem um motivo?"
    },
    {
      "id": "efetividade",
      "classe": "efetividade",
      "nome": "Efetividade",
      "pergunta": "O tratamento está alcançando o resultado esperado?"
    },
    {
      "id": "seguranca",
      "classe": "seguranca",
      "nome": "Segurança",
      "pergunta": "O tratamento está causando, ou pode causar, algum dano?"
    },
    {
      "id": "adesao",
      "classe": "adesao",
      "nome": "Adesão",
      "pergunta": "A pessoa consegue e quer tomar o tratamento como combinado?"
    }
  ];

  var CATEGORIAS = [
    {
      "id": "PW-1",
      "numero": 1,
      "necessidade": "indicacao",
      "nome": "Necessita de farmacoterapia adicional",
      "explicacao": "Há um problema de saúde sem tratamento, ou que pede outro medicamento junto (sinergia ou prevenção)."
    },
    {
      "id": "PW-2",
      "numero": 2,
      "necessidade": "indicacao",
      "nome": "Farmacoterapia desnecessária",
      "explicacao": "O medicamento não tem indicação válida: duplicidade, outro tratamento melhor, ou meta excessivamente rígida."
    },
    {
      "id": "PW-3",
      "numero": 3,
      "necessidade": "efetividade",
      "nome": "Medicamento inefetivo",
      "explicacao": "O medicamento não produz o resultado esperado (por exemplo, perdeu a potência por guarda errada ou a meta não é atingida)."
    },
    {
      "id": "PW-4",
      "numero": 4,
      "necessidade": "efetividade",
      "nome": "Dose baixa",
      "explicacao": "O medicamento é adequado, mas a dose, a frequência ou a duração são insuficientes para o efeito."
    },
    {
      "id": "PW-5",
      "numero": 5,
      "necessidade": "seguranca",
      "nome": "Reação adversa",
      "explicacao": "O medicamento causa um efeito indesejado que não depende de dose alta (inclui interação e contraindicação)."
    },
    {
      "id": "PW-6",
      "numero": 6,
      "necessidade": "seguranca",
      "nome": "Dose alta",
      "explicacao": "A dose, a frequência ou o acúmulo de medicamentos é maior do que a pessoa tolera, e isso causa ou pode causar dano."
    },
    {
      "id": "PW-7",
      "numero": 7,
      "necessidade": "adesao",
      "nome": "Não adesão",
      "explicacao": "A pessoa não consegue ou não quer tomar o tratamento como combinado: esquece, não entende, acha caro ou tem dificuldade de uso."
    }
  ];

  /** Quando o caso não diz a categoria: a classe define a necessidade; palavras da descrição escolhem entre as duas. */
  var REFINAMENTOS = [
    {
      "classe": "necessidade",
      "categoria": "PW-2",
      "padrao": "duplic|desnecess|sem necessidade|excess|rigid|excessivamente"
    },
    {
      "classe": "necessidade",
      "categoria": "PW-1",
      "padrao": "nao tratad|sem tratamento|falta de|adicional|necessita"
    },
    {
      "classe": "efetividade",
      "categoria": "PW-4",
      "padrao": "dose baixa|subdose|dose insuficiente|dose menor"
    },
    {
      "classe": "seguranca",
      "categoria": "PW-6",
      "padrao": "duplic|dose alta|sobredose|excesso de (efeito|dose)|dose maior|toxicidade por dose"
    }
  ];
  var PADROES = {
    "necessidade": "PW-1",
    "efetividade": "PW-3",
    "seguranca": "PW-5",
    "adesao": "PW-7"
  };

  var OBJETIVOS = [
    {
      "id": "OBJ-necessidade",
      "classe": "necessidade",
      "nome": "Usar só o medicamento de que a pessoa precisa, sem faltar nem sobrar",
      "explicacao": "Objetivo de indicação: cada problema de saúde com o seu tratamento, e cada medicamento com um motivo."
    },
    {
      "id": "OBJ-efetividade",
      "classe": "efetividade",
      "nome": "Chegar à meta combinada com a equipe de saúde",
      "explicacao": "Objetivo de efetividade: o tratamento precisa dar o resultado esperado (pressão, glicemia ou outro)."
    },
    {
      "id": "OBJ-seguranca",
      "classe": "seguranca",
      "nome": "Evitar ou resolver o dano causado pelo tratamento",
      "explicacao": "Objetivo de segurança: reduzir o risco ou o efeito indesejado que o medicamento causa."
    },
    {
      "id": "OBJ-adesao",
      "classe": "adesao",
      "nome": "Conseguir tomar o tratamento como combinado",
      "explicacao": "Objetivo de adesão: remover a barreira (esquecimento, dúvida, custo ou rotina) que impede o uso correto."
    }
  ];
  var INTERVENCOES = [
    {
      "id": "educar",
      "nome": "Educar a pessoa",
      "explicacao": "Orientar em linguagem simples o que é o problema, como usar e o que não fazer (por exemplo, não suspender sozinho)."
    },
    {
      "id": "prescritor",
      "nome": "Encaminhar ao prescritor (via farmacêutico)",
      "explicacao": "Mudança de dose, troca ou suspensão é decisão do prescritor; o estudante comunica por meio do farmacêutico."
    },
    {
      "id": "monitorar",
      "nome": "Monitorar e combinar o retorno",
      "explicacao": "Todo plano combina o que acompanhar e quando voltar, para saber se o problema melhorou."
    },
    {
      "id": "urgencia",
      "nome": "Orientar a procurar urgência ou ligar 192",
      "explicacao": "Vale quando há sinal de alarme possível (dano ao paciente). Não é caminho de rotina para problema de uso ou de meta."
    }
  ];
  var PARAMETROS = [
    {
      "id": "sintomas",
      "nome": "Sintomas que a pessoa sente",
      "explicacao": "Relato da pessoa mostra se o efeito indesejado continua ou desapareceu."
    },
    {
      "id": "pa",
      "nome": "Pressão arterial",
      "explicacao": "Resultado de efetividade e segurança em quem usa anti-hipertensivo."
    },
    {
      "id": "glicemia",
      "nome": "Glicemia e HbA1c",
      "explicacao": "Mostra se o tratamento do diabetes está na meta e se houve hipoglicemia."
    },
    {
      "id": "labs",
      "nome": "Exames de laboratório pedidos pelo prescritor",
      "explicacao": "Função renal, potássio ou INR: o laboratório confirma riscos que a pessoa não sente."
    },
    {
      "id": "adesao",
      "nome": "Adesão: como e quando toma",
      "explicacao": "Organizador, calendário ou retirada na farmácia mostram se o uso está como combinado."
    },
    {
      "id": "alarme",
      "nome": "Sinais de alarme",
      "explicacao": "Combinar de antemão quais sinais pedem atendimento imediato."
    }
  ];

  var COLUNAS = ['objetivo', 'intervencao', 'monitoramento'];
  var ROTULO_COLUNA = { objetivo: 'Objetivo terapêutico', intervencao: 'Intervenção', monitoramento: 'Monitoramento' };
  var OPCOES = { objetivo: OBJETIVOS, intervencao: INTERVENCOES, monitoramento: PARAMETROS };
  var CLASSES = ['necessidade', 'efetividade', 'seguranca', 'adesao'];

  function fold(text) {
    return String(text == null ? '' : text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function idsDe(lista) { return lista.map(function (o) { return o.id; }); }
  function achar(lista, id) {
    for (var i = 0; i < lista.length; i++) if (lista[i].id === id) return lista[i];
    return null;
  }
  function categoria(id) { return achar(CATEGORIAS, id); }
  function categoriasDaNecessidade(necessidade) {
    return CATEGORIAS.filter(function (c) { return c.necessidade === necessidade; });
  }
  function necessidadeDaClasse(classe) {
    for (var i = 0; i < NECESSIDADES.length; i++) if (NECESSIDADES[i].classe === classe) return NECESSIDADES[i];
    return null;
  }

  /** Categoria PW de um problema do caso: a explícita, se válida; senão, derivada da classe e da descrição. */
  function categoriaDoPrm(prm) {
    if (!prm) return null;
    var nec = necessidadeDaClasse(prm.classe);
    var explicita = categoria(prm.categoria);
    if (explicita && (!nec || explicita.necessidade === nec.id)) return explicita.id;
    if (!nec) return null;
    var d = fold(prm.descricao);
    for (var i = 0; i < REFINAMENTOS.length; i++) {
      var r = REFINAMENTOS[i];
      if (r.classe === prm.classe && new RegExp(r.padrao).test(d)) return r.categoria;
    }
    return PADROES[prm.classe] || null;
  }

  /** Problemas válidos do caso (classe conhecida). Sem o campo farmacoterapia: lista vazia. */
  function problemas(caso) {
    var f = caso && caso.farmacoterapia;
    var lista = f && Array.isArray(f.prm) ? f.prm : [];
    return lista.filter(function (p) { return p && CLASSES.indexOf(p.classe) >= 0 && typeof p.descricao === 'string' && p.descricao.trim(); });
  }

  function temGabarito(caso) { return problemas(caso).length > 0; }

  /** Gabarito da tabela PW: ids das categorias (na ordem 1 a 7) que o caso exige marcar. */
  function gabaritoPw(caso) {
    var achadas = {};
    problemas(caso).forEach(function (p) { var c = categoriaDoPrm(p); if (c) achadas[c] = true; });
    return idsDe(CATEGORIAS).filter(function (id) { return achadas[id]; });
  }

  function itemPw(id) {
    var c = categoria(id);
    return { id: c.id, numero: c.numero, nome: c.nome, explicacao: c.explicacao };
  }

  function limitar(n) { return Math.max(0, Math.min(100, Math.round(n))); }

  /** Compara as caixas marcadas (ids desconhecidos são ignorados) com o gabarito. Acertos menos excessos, sobre o gabarito. */
  function avaliarPw(caso, marcadas) {
    var gab = gabaritoPw(caso);
    var marc = {};
    (Array.isArray(marcadas) ? marcadas : []).forEach(function (m) { if (categoria(m)) marc[m] = true; });
    var ordem = idsDe(CATEGORIAS);
    var acertos = ordem.filter(function (id) { return marc[id] && gab.indexOf(id) >= 0; });
    var faltas = ordem.filter(function (id) { return !marc[id] && gab.indexOf(id) >= 0; });
    var excessos = ordem.filter(function (id) { return marc[id] && gab.indexOf(id) < 0; });
    return {
      acertos: acertos.map(itemPw), faltas: faltas.map(itemPw), excessos: excessos.map(itemPw),
      percentual: gab.length ? limitar(((acertos.length - excessos.length) / gab.length) * 100) : 0,
      completo: gab.length > 0 && faltas.length === 0 && excessos.length === 0,
      fonte: FONTE, status: STATUS,
    };
  }

  function ordenar(col, conjunto) {
    return idsDe(OPCOES[col]).filter(function (id) { return conjunto[id]; });
  }

  function conjuntoValido(col, lista) {
    var validos = idsDe(OPCOES[col]);
    var s = {};
    (Array.isArray(lista) ? lista : []).forEach(function (x) { if (validos.indexOf(x) >= 0) s[x] = true; });
    return s;
  }

  /**
   * Linha do plano derivada de forma conservadora quando o caso não traz as colunas: objetivo pela classe; monitorar
   * sempre; educar em adesão; prescritor fora de adesão; urgência só em segurança; parâmetros pelos exames do caso.
   */
  function linhaDerivada(caso, p) {
    var exames = fold(((caso && caso.examesDisponiveis) || []).map(function (e) { return e && e.nome; }).join(' | '));
    var interv = { monitorar: true };
    if (p.classe === 'adesao') interv.educar = true; else interv.prescritor = true;
    if (p.classe === 'seguranca') interv.urgencia = true;
    var monit = {};
    if (p.classe === 'seguranca') { monit.sintomas = true; monit.alarme = true; }
    if (/pressao arterial|\bpa\b/.test(exames)) monit.pa = true;
    if (/glicemia|hba1c/.test(exames)) monit.glicemia = true;
    if (/creatinina|ureia|potassio|inr|transaminase|tgo|tgp|cpk|coagul|colinesterase/.test(exames)) monit.labs = true;
    if (p.classe === 'adesao') monit.adesao = true;
    var obj = {}; obj['OBJ-' + p.classe] = true;
    return { objetivo: obj, intervencao: interv, monitoramento: monit };
  }

  /** Gabarito do plano: uma linha por problema do caso (colunas explícitas do caso, ou derivadas). */
  function gabaritoPlano(caso) {
    return problemas(caso).map(function (p) {
      var der = linhaDerivada(caso, p);
      var linha = { problema: p.descricao, classe: p.classe, categoria: categoriaDoPrm(p) };
      COLUNAS.forEach(function (col) {
        var explicita = Array.isArray(p[col]) ? conjuntoValido(col, p[col]) : null;
        linha[col] = ordenar(col, explicita && Object.keys(explicita).length ? explicita : der[col]);
      });
      // Regra que não se negocia: o objetivo é sempre o da classe do problema.
      if (linha.objetivo.indexOf('OBJ-' + p.classe) < 0) linha.objetivo = ['OBJ-' + p.classe];
      return linha;
    });
  }

  function itemPlano(col, id) {
    var o = achar(OPCOES[col], id);
    return { id: o.id, nome: o.nome, explicacao: o.explicacao };
  }

  /** Compara as escolhas (uma entrada por linha, na ordem dos problemas do caso) com o gabarito do plano. */
  function avaliarPlano(caso, escolhas) {
    var gab = gabaritoPlano(caso);
    var lista = Array.isArray(escolhas) ? escolhas : [];
    var total = 0, liquido = 0, completo = gab.length > 0;
    var linhas = gab.map(function (g, i) {
      var colunas = {};
      COLUNAS.forEach(function (col) {
        var marc = conjuntoValido(col, lista[i] && lista[i][col]);
        var certo = g[col];
        var ids = idsDe(OPCOES[col]);
        var acertos = ids.filter(function (id) { return marc[id] && certo.indexOf(id) >= 0; });
        var faltas = ids.filter(function (id) { return !marc[id] && certo.indexOf(id) >= 0; });
        var excessos = ids.filter(function (id) { return marc[id] && certo.indexOf(id) < 0; });
        total += certo.length;
        liquido += acertos.length - excessos.length;
        if (faltas.length || excessos.length) completo = false;
        colunas[col] = {
          acertos: acertos.map(function (id) { return itemPlano(col, id); }),
          faltas: faltas.map(function (id) { return itemPlano(col, id); }),
          excessos: excessos.map(function (id) { return itemPlano(col, id); }),
        };
      });
      return { problema: g.problema, categoria: g.categoria, colunas: colunas };
    });
    return {
      linhas: linhas, percentual: total ? limitar((liquido / total) * 100) : 0, completo: completo,
      aviso: AVISO_PLANO, fonte: FONTE_PLANO, status: STATUS,
    };
  }

  var api = {
    FONTE: FONTE, FONTE_PLANO: FONTE_PLANO, STATUS: STATUS, AVISO_PLANO: AVISO_PLANO, AVISO_EXERCICIO: AVISO_EXERCICIO,
    NECESSIDADES: NECESSIDADES, CATEGORIAS: CATEGORIAS, OBJETIVOS: OBJETIVOS, INTERVENCOES: INTERVENCOES, PARAMETROS: PARAMETROS,
    COLUNAS: COLUNAS, ROTULO_COLUNA: ROTULO_COLUNA, OPCOES: OPCOES,
    categoria: categoria, categoriasDaNecessidade: categoriasDaNecessidade, categoriaDoPrm: categoriaDoPrm,
    problemas: problemas, temGabarito: temGabarito, gabaritoPw: gabaritoPw, avaliarPw: avaliarPw,
    gabaritoPlano: gabaritoPlano, avaliarPlano: avaliarPlano,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ClinicPW = api;
})(typeof window !== 'undefined' ? window : globalThis);
