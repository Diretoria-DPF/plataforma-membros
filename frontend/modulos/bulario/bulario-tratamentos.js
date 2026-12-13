/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Guia por condição, do simples ao abrangente: 1 Começar, 2 Tratamento, 3 Aprofundar, 4 Evidência. Lê dados/protocolos
// (linhas, doses como no documento, exames, países) e dados/guia (hierarquia, texto inicial, estudos). Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;

  // As sete primeiras vão da mais frequente na população adulta (PNS 2019) para a menos; as demais vieram depois.
  var CONDICOES = [
    ['hipertensao', 'Hipertensão arterial'], ['dor-cronica', 'Dor crônica e coluna'], ['dislipidemia', 'Colesterol e triglicerídeos'],
    ['depressao', 'Depressão'], ['diabetes-tipo-2', 'Diabetes tipo 2'], ['doenca-coronariana', 'Doenças do coração'], ['asma', 'Asma'],
    ['dpoc', 'DPOC (doença pulmonar crônica)'], ['insuficiencia-cardiaca', 'Insuficiência cardíaca'], ['doenca-renal-cronica', 'Doença renal crônica'], ['osteoporose', 'Osteoporose'],
    ['artrite-reumatoide', 'Artrite reumatoide'], ['obesidade', 'Sobrepeso e obesidade'], ['tabagismo', 'Tabagismo'], ['epilepsia', 'Epilepsia'],
  ];
  var TIPO = { base: 'Base de comparação', concorda: 'Concorda com a OMS', diverge: '⚠ Diverge da OMS', complementa: 'Complementa a OMS' };

  var NIVEIS = [[1, 'Começar'], [2, 'Tratamento'], [3, 'Aprofundar'], [4, 'Evidência']];

  function ler(nome, pasta) {
    return root.fetch('dados/' + (pasta || 'protocolos') + '/' + nome + '.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function link(url, texto) {
    if (!/^https?:\/\//.test(String(url || ''))) return el('span', '', texto);
    var a = el('a', 'bu-link', texto);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }

  function secao(titulo) {
    var s = el('section', 'bu-secao-ficha');
    s.appendChild(el('h3', '', titulo));
    return s;
  }

  function lista(itens, linha) {
    var ul = el('ul', 'bu-lista');
    itens.forEach(function (x) { ul.appendChild(linha(x)); });
    return ul;
  }

  function par(titulo, texto) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', titulo + ': '));
    p.appendChild(doc.createTextNode(texto || 'não informado'));
    return p;
  }

  function paragrafo(titulo, texto) {
    var s = secao(titulo);
    s.appendChild(el('p', 'bu-texto', texto));
    return s;
  }

  function topicos(titulo, itens, linha) {
    var s = secao(titulo);
    s.appendChild(lista(itens, linha || function (t) { return el('li', '', t); }));
    return s;
  }

  function nivelComecar(c, ini) {
    if (!ini) return c ? [paragrafo('O que é', c.resumo_simples || '')] : [];
    var saida = [paragrafo('O que é', ini.o_que_e)];
    if (ini.objetivo) saida.push(paragrafo('O que o tratamento busca', ini.objetivo));
    if ((ini.como_se_trata || []).length) saida.push(topicos('Como se trata', ini.como_se_trata));
    if ((ini.exames_em_palavras_simples || []).length) saida.push(topicos('Exames', ini.exames_em_palavras_simples));
    saida.push(paragrafo('Quando procurar ajuda', ini.quando_procurar_ajuda || 'Se piorar muito ou passar mal de repente, procure um serviço de saúde. Emergência: 192 (SAMU).'));
    if ((ini.palavras || []).length) {
      saida.push(topicos('Palavras para entender', ini.palavras, function (p) {
        var li = el('li');
        li.appendChild(el('strong', '', p.termo));
        li.appendChild(doc.createTextNode(': ' + p.significado));
        return li;
      }));
      saida.push(el('p', 'lm-mini', 'As explicações das palavras são redação própria, ainda sem revisão profissional.'));
    }
    return saida;
  }

  function nivelTratamento(c) {
    return (c.linhas || []).map(function (l) {
      var s = paragrafo(l.etapa, l.texto);
      if ((l.medicamentos || []).length) {
        s.appendChild(el('p', 'lm-mini', 'Remédios citados: ' + l.medicamentos.map(function (m) { return m.nome; }).join(' · ')));
      }
      return s;
    });
  }

  function doBrasil(c) {
    var fontes = {};
    (c.fontes || []).forEach(function (f) { fontes[f.id] = f; });
    function nomeFonte(id, local) {
      var f = fontes[id];
      return (f ? f.orgao + ' ' + f.ano : 'fonte não identificada') + (local ? ', ' + local : '');
    }
    var saida = [];
    (c.linhas || []).forEach(function (l) {
      if (!(l.medicamentos || []).length) return;
      saida.push(topicos('Doses escritas no documento · ' + l.etapa, l.medicamentos, function (m) {
        var li = el('li');
        li.appendChild(el('strong', '', m.nome));
        li.appendChild(doc.createTextNode(' · ' + (m.dose || 'dose não informada no levantamento')));
        li.appendChild(el('span', 'lm-mini bu-fonte', nomeFonte(m.fonte, m.local)));
        if (m.conferir) li.appendChild(el('span', 'bu-alerta', '⚠ a conferir'));
        return li;
      }));
    });
    [['Exames', c.exames, 'para_que'], ['Especialidades', c.especialidades, 'quando']].forEach(function (b) {
      if (!(b[1] || []).length) return;
      saida.push(topicos(b[0], b[1], function (x) {
        var li = el('li');
        li.appendChild(el('strong', '', x.nome));
        li.appendChild(doc.createTextNode(': ' + x[b[2]]));
        return li;
      }));
    });
    return saida;
  }

  function doExterior(e) {
    var s = secao(e.pais_ou_orgao + (e.ano ? ' · ' + e.ano : ''));
    s.appendChild(el('p', 'bu-chip', TIPO[e.tipo] || e.tipo || 'sem comparação'));
    s.appendChild(par('Primeira linha', e.primeira_linha));
    if (e.observacao) s.appendChild(par('Observação', e.observacao));
    s.appendChild(link(e.url, e.titulo || 'Abrir a fonte'));
    return [s];
  }

  function estudo(x) {
    var li = el('li');
    li.appendChild(link(x.url, x.titulo));
    li.appendChild(el('span', 'lm-mini bu-fonte', [x.autores, x.revista, x.ano, x.desenho].filter(Boolean).join(' · ')));
    if (x.achado) li.appendChild(par('O que achou', x.achado));
    li.appendChild(el('span', 'lm-mini bu-fonte', 'Certeza declarada: ' + (x.certeza || 'não informada') + ' · lido: ' + (x.lido || 'não informado')));
    if (x.limites) li.appendChild(el('span', 'lm-mini bu-fonte', '⚠ ' + x.limites));
    return li;
  }

  function referencia(x) {
    var li = el('li');
    li.appendChild(el('span', 'lm-etiqueta', x.tipo));
    li.appendChild(doc.createTextNode(' '));
    li.appendChild(link(x.url, x.abnt || x.titulo));
    li.appendChild(el('span', 'lm-mini bu-fonte', (x.abnt ? [x.desenho, x.nota] : [x.autores, x.onde, x.ano, x.nota]).filter(Boolean).join(' · ')));
    if (x.verificada === false || x.problema) li.appendChild(el('span', 'bu-alerta', '⚠ ' + (x.problema || 'não verificada')));
    return li;
  }

  function nivelEvidencia(c, ev, refs) {
    var saida = [paragrafo('Como escolhemos as fontes', 'Primeiro os protocolos oficiais, depois os estudos que juntam outros estudos e, por fim, material de apoio. ' +
      'É uma revisão rápida feita com apoio de inteligência artificial, sem dupla revisão humana e sem revisão farmacêutica.')];
    if (c) {
      saida.push(topicos('Documentos oficiais', c.fontes || [], function (x) {
        var li = el('li');
        li.appendChild(link(x.url, x.titulo));
        li.appendChild(doc.createTextNode(' · ' + x.orgao + ', ' + x.ano));
        return li;
      }));
    }
    if (ev && (ev.estudos || []).length) {
      var s = topicos('Estudos que juntam outros estudos', ev.estudos, estudo);
      var b = ev.busca || {};
      s.appendChild(el('p', 'lm-mini', 'Busca de ' + (b.data || 'data não informada') + ' em ' + (b.base || 'base não informada') + ': ' +
        (b.encontrados || '?') + ' encontrados, ' + (b.incluidos || ev.estudos.length) + ' incluídos. Revisão rápida, não é revisão sistemática.'));
      saida.push(s);
    }
    if (refs && refs.length) {
      var det = el('details', 'bu-termos');
      det.appendChild(el('summary', '', 'Para estudar: teses, livros, artigos e patentes (' + refs.length + ')'));
      det.appendChild(lista(refs, referencia));
      det.appendChild(el('p', 'lm-mini', 'Registro de patente não comprova que o medicamento funciona.'));
      saida.push(det);
    }
    if (c && (c.lacunas || []).length) saida.push(topicos('⚠ O que ainda falta conferir', c.lacunas));
    return saida;
  }

  function abrir(app, voltar) {
    var sCond = el('select');
    sCond.id = 'bu-trat-condicao';
    var sOrigem = el('select');
    sOrigem.id = 'bu-trat-origem';
    var campoOrigem = M.campo('Comparar o Brasil com', sOrigem);
    var barra = el('div', 'bu-niveis');
    barra.setAttribute('role', 'group');
    barra.setAttribute('aria-label', 'Profundidade');
    var corpo = el('div', 'bu-corpo');
    var status = el('p', 'lm-status');
    status.setAttribute('role', 'status');
    var inter = null, refs = null, inicio = null, evid = null, condicao = null, nivel = 1;

    function origens(id) { return (inter && inter[id]) || []; }

    var botoes = NIVEIS.map(function (n) {
      var b = M.botao(n[0] + ' · ' + n[1], 'lm-btn-sec', function () { nivel = n[0]; desenhar(); });
      barra.appendChild(b);
      return b;
    });

    function blocos(id) {
      if (nivel === 1) return nivelComecar(condicao, inicio && inicio[id]).concat(root.LaiftBularioPanorama ? [root.LaiftBularioPanorama.secao(id, true)] : []);
      if (nivel === 4) return nivelEvidencia(condicao, evid && evid[id], refs && refs[id]);
      if (nivel === 2) return condicao ? nivelTratamento(condicao) : [];
      var e = origens(id)[Number(sOrigem.value)];
      var fora = e ? doExterior(e) : [el('p', 'bu-texto bu-pendente', 'Comparação internacional ainda não concluída.')];
      return fora.concat(condicao ? doBrasil(condicao) : [], root.LaiftBularioReferencia ? [root.LaiftBularioReferencia.secao()] : []);
    }

    function desenhar() {
      botoes.forEach(function (b, i) { b.setAttribute('aria-pressed', String(NIVEIS[i][0] === nivel)); });
      campoOrigem.hidden = nivel !== 3;
      M.limpar(corpo);
      var lst = blocos(sCond.value);
      if (!lst.length) lst = [el('p', 'bu-texto bu-pendente', 'Levantamento desta condição ainda não concluído.')];
      lst.forEach(function (n) { corpo.appendChild(n); });
    }

    function carregar() {
      var id = sCond.value;
      status.textContent = 'Carregando…';
      return ler(id).then(function (c) {
        if (sCond.value !== id) return;
        condicao = c;
        M.limpar(sOrigem);
        var lst = origens(id);
        lst.forEach(function (e, i) { sOrigem.appendChild(M.opcao(String(i), e.pais_ou_orgao + (e.tipo === 'base' ? ' (base)' : ''))); });
        var base = lst.map(function (e) { return e.tipo; }).indexOf('base');
        sOrigem.value = String(base >= 0 ? base : 0);
        status.textContent = '';
        desenhar();
      });
    }

    // Grupos e ordem vêm de dados/guia/hierarquia.json; sem o arquivo, fica a lista fixa.
    function montarCondicoes(h) {
      var nomes = {};
      CONDICOES.forEach(function (c) { nomes[c[0]] = c[1]; });
      var postas = {};
      ((h && h.grupos) || []).forEach(function (g) {
        var grupo = el('optgroup');
        grupo.label = g.nome;
        (g.categorias || []).slice().sort(function (a, b) { return a.ordem - b.ordem; }).forEach(function (c) {
          if (!nomes[c.id] || postas[c.id]) return;
          postas[c.id] = true;
          grupo.appendChild(M.opcao(c.id, nomes[c.id]));
        });
        if (grupo.firstChild) sCond.appendChild(grupo);
      });
      CONDICOES.forEach(function (c) { if (!postas[c[0]]) sCond.appendChild(M.opcao(c[0], c[1])); });
    }

    sCond.addEventListener('change', carregar);
    sOrigem.addEventListener('change', desenhar);
    var form = el('form', 'bu-filtros');
    form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    form.appendChild(M.campo('Condição (por grupo do corpo)', sCond));
    form.appendChild(campoOrigem);
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-label', 'Tratamentos por condição');
    sec.appendChild(form);
    sec.appendChild(barra);
    sec.appendChild(status);
    sec.appendChild(corpo);
    M.substituir(app, [
      M.cabecalho('Tratamentos por condição', 'Do simples ao completo: comece pelo nível 1 e avance. No nível 3 dá para comparar países, com a OMS como referência.'),
      M.botao('← Voltar ao Bulário', 'lm-btn-sec bu-voltar', voltar),
      el('p', 'bu-aviso', 'Material de estudo, ainda sem revisão farmacêutica. As doses são as escritas nos documentos, não uma indicação para você. Não comece, troque nem pare remédio sem orientação de um profissional de saúde.'),
      sec,
    ]);
    doc.title = 'Tratamentos · Bulário · LAIFT';
    root.scrollTo(0, 0);
    Promise.all([ler('internacional'), ler('referencias-avaliadas', 'guia'), ler('comecar', 'guia'), ler('evidencias', 'guia'), ler('hierarquia', 'guia')])
      .then(function (r) {
        inter = r[0]; refs = r[1]; inicio = r[2]; evid = r[3];
        montarCondicoes(r[4]);
        return refs ? null : ler('referencias').then(function (x) { refs = x; });
      })
      .then(carregar);
  }

  root.LaiftBularioTratamentos = { abrir: abrir, CONDICOES: CONDICOES };
})(typeof window !== 'undefined' ? window : globalThis);
