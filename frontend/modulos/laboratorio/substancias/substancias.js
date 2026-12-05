/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * substancias.js — tela do catálogo de substâncias do Laboratório (E6 de docs/PLANO_CATALOGO_LAB.md).
 * Catálogo ilustrado: cartões com o desenho 2D (desenho2d.js, coordenadas do pipeline) e ícone da família; a ficha abre com a
 * estrutura 2D, o modelo 3D (visor3d.js, pacote local) e só o essencial. Todos os valores com fonte e referência e os
 * créditos ficam em seções próprias, abertas sob demanda. Texto da IA só com o selo da Diretoria. Texto por textContent.
 * ?id=<InChIKey> abre direto uma ficha; ?q=<termo> preenche a busca.
 */
(function () {
  'use strict';
  var C = window.LabCatalogo;
  var el = function (id) { return document.getElementById(id); };
  var termo = el('csTermo');
  var status = el('csStatus');
  var lista = el('csResultados');
  var painel = el('csFicha');
  if (!C || !termo || !lista || !painel) return;
  window.LAB_CATALOGO_BASE = window.LAB_CATALOGO_BASE || '../catalogo/';

  var estado = { itens: [], porId: {}, familia: '', exigir: '', ordem: '', limite: 30, atual: null, fontes: {}, visor: null, fotos: {} };

  // Chaves com alvo na ponte do Atlas (ponte.json: PDB; ponte-chembl.json: ChEMBL), lidas uma vez e só quando a ficha abre.
  var dadosPonte = null;
  function lerPonte() {
    if (!dadosPonte) {
      var base = '../../anatomia-3d/data/atlas/';
      var ler = function (arq) { return fetch(base + arq).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }); };
      dadosPonte = Promise.all([ler('ponte.json'), ler('ponte-chembl.json'), fetch(window.LAB_CATALOGO_BASE + 'atlas-molecular.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })]).then(function (d) {
        var nervoso = d[2] && d[2].nervoso && d[2].nervoso.uniprot;
        return {
          chaves: new Set(Object.keys((d[0] && d[0].pdb) || {}).concat(Object.keys((d[1] && d[1].mec) || {}))),
          alvos: (d[0] && d[0].alvos) || [], mec: (d[1] && d[1].mec) || {}, acoes: (d[1] && d[1].acoes) || {},
          nervoso: new Set(nervoso || []),
        };
      });
    }
    return dadosPonte;
  }
  function temAlvoNoCorpo(ik) { return lerPonte().then(function (p) { return p.chaves.has(ik); }); }

  function h(tag, attrs) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    function anexar(f) {
      if (f == null || f === false) return;
      if (Array.isArray(f)) { f.forEach(anexar); return; }
      e.appendChild(typeof f === 'string' || typeof f === 'number' ? document.createTextNode(String(f)) : f);
    }
    for (var i = 2; i < arguments.length; i++) anexar(arguments[i]);
    return e;
  }
  function limpar(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function num(v, casas) {
    var n = Number(v);
    if (!isFinite(n)) return String(v);
    return n.toLocaleString('pt-BR', { maximumFractionDigits: casas === undefined ? 2 : casas });
  }
  function nomeFonte(k) { return (estado.fontes[k] && estado.fontes[k].nome) || k; }

  // ---------- ilustração ----------
  var SVG = 'http://www.w3.org/2000/svg';
  // Ícones próprios (traço simples) por família: fármaco = cápsula, excipiente = pote, reagente = frasco, toxicologia = alerta.
  var ICONES = {
    farmaco: ['M7 17 17 7a3.5 3.5 0 0 0-5-5L2 12a3.5 3.5 0 0 0 5 5Z', 'M6.5 7.5l5 5'],
    excipiente: ['M5 7h14v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z', 'M4 4h16v3H4Z', 'M9 12h6'],
    reagente: ['M9 3h6', 'M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3', 'M7 15h10'],
    toxicologia: ['M12 3 2 20h20Z', 'M12 10v4', 'M12 17h.01'],
  };
  function icone(familia) {
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'cs-icone');
    svg.setAttribute('aria-hidden', 'true');
    (ICONES[familia] || ICONES.reagente).forEach(function (d) {
      var p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }
  // Os cartões desenham o 2D quando entram na tela (lista longa sem travar a busca).
  var observador = 'IntersectionObserver' in window ? new IntersectionObserver(function (ents) {
    ents.forEach(function (en) {
      if (!en.isIntersecting) return;
      observador.unobserve(en.target);
      desenharCartao(en.target);
    });
  }, { rootMargin: '200px' }) : null;
  function desenharCartao(canvas) {
    var it = estado.porId[canvas.getAttribute('data-id')];
    C.obterMol2d(it).then(function (m) {
      if (!m || !window.LabDesenho2d.desenhar(canvas, m)) canvas.classList.add('cs-sem-desenho');
      else canvas.setAttribute('data-desenhado', '1');
    }).catch(function () { canvas.classList.add('cs-sem-desenho'); });
  }
  function rotuloFonte(k) { return 'Fonte: ' + nomeFonte(k); }

  // ---------- resultados ----------
  function renderResultados() {
    var achados = C.buscar(estado.itens, termo.value, { familia: estado.familia || undefined, exigir: estado.exigir || undefined, ordem: estado.ordem || undefined, limite: estado.limite });
    limpar(lista);
    achados.forEach(function (it) {
      var foto = estado.fotos[it.id];
      var tela = foto ? null : h('canvas', { class: 'cs-item-2d', 'data-id': it.id, 'aria-hidden': 'true' });
      var figura = foto
        ? h('span', { class: 'cs-item-figura' }, h('img', { class: 'cs-item-foto', src: C.urlCatalogo(foto.arquivo), alt: '', loading: 'lazy', decoding: 'async' }))
        : h('span', { class: 'cs-item-figura' }, tela, h('span', { class: 'cs-item-formula', text: it.formula || '' }));
      var btn = h('button', { type: 'button', class: 'cs-item', 'data-id': it.id },
        figura,
        h('span', { class: 'cs-item-texto' },
          h('span', { class: 'cs-item-nome', text: C.nomeExibido(it) }),
          h('span', { class: 'cs-item-tags' }, h('span', { class: 'cs-etiqueta' }, icone(it.familia), C.ROTULO_FAMILIA[it.familia]),
            it.rename ? h('span', { class: 'cs-etiqueta', text: 'RENAME' }) : null),
          h('span', { class: 'cs-item-meta', text: [it.formula, it.nomePt && it.nomeEn ? it.nomeEn : ''].filter(Boolean).join(' · ') })));
      if (estado.atual === it.id) btn.setAttribute('aria-current', 'true');
      btn.addEventListener('click', function () { abrir(it.id, true); });
      lista.appendChild(h('li', null, btn));
      if (tela) { if (observador) observador.observe(tela); else desenharCartao(tela); }
    });
    var q = termo.value.trim();
    status.textContent = q
      ? (achados.total ? achados.total.toLocaleString('pt-BR') + ' resultado(s) para "' + q + '".' : 'Nada encontrado para "' + q + '".')
      : (estado.exigir || estado.familia ? achados.total.toLocaleString('pt-BR') + ' substância(s) com esses filtros.' : estado.itens.length.toLocaleString('pt-BR') + ' substâncias no catálogo. Digite para buscar.');
    var mais = el('csMais');
    if (mais) { mais.hidden = achados.length >= achados.total; mais.textContent = 'Mostrar mais (' + achados.length + ' de ' + achados.total.toLocaleString('pt-BR') + ')'; }
  }

  var espera = null;
  termo.addEventListener('input', function () { clearTimeout(espera); espera = setTimeout(renderResultados, 120); });
  Array.prototype.forEach.call(document.querySelectorAll('.cs-filtro'), function (b) {
    b.addEventListener('click', function () {
      estado.familia = b.getAttribute('data-familia');
      estado.limite = 30;
      Array.prototype.forEach.call(document.querySelectorAll('.cs-filtro'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      renderResultados();
    });
  });

  // Filtros por tipo de dado (letras das flags do índice), ordem e "mostrar mais".
  Array.prototype.forEach.call(document.querySelectorAll('.cs-flag'), function (b) {
    b.addEventListener('click', function () {
      var f = b.getAttribute('data-flag');
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      estado.exigir = estado.exigir.replace(f, '') + (on ? f : '');
      estado.limite = 30;
      renderResultados();
    });
  });
  var ordemSel = el('csOrdem');
  if (ordemSel) ordemSel.addEventListener('change', function () { estado.ordem = ordemSel.value; estado.limite = 30; renderResultados(); });
  var maisBtn = el('csMais');
  if (maisBtn) maisBtn.addEventListener('click', function () { estado.limite += 60; renderResultados(); });
  termo.addEventListener('input', function () { estado.limite = 30; });

  // ---------- ficha ----------
  function linha(rotulo, valor, fonte) {
    if (valor == null || valor === '') return null;
    return h('tr', null, h('th', { scope: 'row', text: rotulo }),
      h('td', null, String(valor), fonte ? h('span', { class: 'cs-fonte', text: ' (' + nomeFonte(fonte) + ')' }) : null));
  }
  function linhaSimples(rotulo, valor) {
    if (valor == null || valor === '') return null;
    return h('tr', null, h('th', { scope: 'row', text: rotulo }), h('td', { text: String(valor) }));
  }
  var ESSENCIAIS = [['ponto_fusao', 'Ponto de fusão', '°C'], ['ponto_ebulicao', 'Ponto de ebulição', '°C'], ['solubilidade', 'Solubilidade em água', 'mg/L'],
    ['logp', 'log P', ''], ['pka', 'pKa', ''], ['densidade', 'Densidade', 'g/cm³']];
  /**
   * Primeiro valor numérico normalizado (`v`, gravado pelo pipeline com as mesmas regras do banco físico-químico) na
   * unidade da coluna. Sem número confiável (desigualdade, texto qualitativo), a linha não aparece no Essencial; o texto
   * da fonte continua em "Todos os dados".
   */
  function primeiroValor(lista, unidade) {
    for (var i = 0; lista && i < lista.length; i++) {
      var v = lista[i].v;
      if (typeof v === 'number' && isFinite(v)) {
        var casas = Math.abs(v) >= 1000 ? 0 : Math.abs(v) >= 1 ? 2 : 4;
        return num(v, casas) + (unidade ? ' ' + unidade : '');
      }
    }
    return null;
  }
  function tabela(linhas) {
    var l = [].concat.apply([], linhas).filter(Boolean);
    return l.length ? h('table', { class: 'cs-tabela' }, h('tbody', null, l)) : null;
  }
  function valoresDeFonte(lista) {
    if (!lista || !lista.length) return null;
    return h('ul', { class: 'cs-lista' }, lista.map(function (x) {
      // Conjuntos externos trazem a referência primária da medição: aparece junto da fonte.
      return h('li', null, x.texto, h('span', { class: 'cs-fonte', text: ' (' + nomeFonte(x.fonte) + (x.ref ? '; referência: ' + x.ref : '') + ')' }));
    }));
  }
  function secao(titulo) {
    var filhos = Array.prototype.slice.call(arguments, 1).filter(Boolean);
    if (!filhos.length) return null;
    return h('section', null, h('h3', { text: titulo }), filhos);
  }

  var EXPERIMENTAIS = [['descricao', 'Descrição'], ['cor_forma', 'Cor e forma'], ['odor', 'Odor'], ['ponto_fusao', 'Ponto de fusão'],
    ['ponto_ebulicao', 'Ponto de ebulição'], ['ponto_fulgor', 'Ponto de fulgor'], ['solubilidade', 'Solubilidade'], ['densidade', 'Densidade'],
    ['pressao_vapor', 'Pressão de vapor'], ['logp', 'log P (experimental)'], ['pka', 'pKa'], ['indice_refracao', 'Índice de refração'],
    ['estabilidade', 'Estabilidade'], ['viscosidade', 'Viscosidade'], ['tensao_superficial', 'Tensão superficial'],
    ['calor_vaporizacao', 'Calor de vaporização'], ['calor_combustao', 'Calor de combustão'], ['autoignicao', 'Temperatura de autoignição'],
    ['decomposicao', 'Decomposição'], ['ph', 'pH'], ['henry', 'Constante da lei de Henry'], ['rotacao_optica', 'Rotação óptica']];
  var VIAS = { ORAL: 'Oral', TOPICAL: 'Tópica', INTRAVENOUS: 'Intravenosa', INTRAMUSCULAR: 'Intramuscular', SUBCUTANEOUS: 'Subcutânea',
    OPHTHALMIC: 'Oftálmica', NASAL: 'Nasal', RECTAL: 'Retal', VAGINAL: 'Vaginal', TRANSDERMAL: 'Transdérmica', BUCCAL: 'Bucal',
    SUBLINGUAL: 'Sublingual', 'RESPIRATORY (INHALATION)': 'Inalatória', INHALATION: 'Inalatória', DENTAL: 'Odontológica', CUTANEOUS: 'Cutânea',
    'AURICULAR (OTIC)': 'Otológica', ENDOSINUSIAL: 'Endossinusal', ENDOTRACHEAL: 'Endotraqueal', ENTERAL: 'Enteral', EPIDURAL: 'Epidural',
    EXTRACORPOREAL: 'Extracorpórea', INFILTRATION: 'Infiltração', INTERSTITIAL: 'Intersticial', 'INTRA-AMNIOTIC': 'Intra-amniótica',
    'INTRA-ARTERIAL': 'Intra-arterial', 'INTRA-ARTICULAR': 'Intra-articular', INTRABURSAL: 'Intrabursal', INTRACARDIAC: 'Intracardíaca',
    INTRACAUDAL: 'Intracaudal', INTRACAVERNOUS: 'Intracavernosa', INTRACAVITARY: 'Intracavitária', INTRADERMAL: 'Intradérmica',
    INTRADISCAL: 'Intradiscal', INTRALESIONAL: 'Intralesional', INTRAOCULAR: 'Intraocular', INTRAPERITONEAL: 'Intraperitoneal',
    INTRAPLEURAL: 'Intrapleural', INTRASPINAL: 'Intraespinhal', INTRASYNOVIAL: 'Intrassinovial', INTRATHECAL: 'Intratecal',
    INTRATUMOR: 'Intratumoral', INTRATYMPANIC: 'Intratimpânica', INTRAUTERINE: 'Intrauterina', INTRAVASCULAR: 'Intravascular',
    INTRAVESICAL: 'Intravesical', INTRAVITREAL: 'Intravítrea', IONTOPHORESIS: 'Iontoforese', IRRIGATION: 'Irrigação', PARENTERAL: 'Parenteral',
    PERCUTANEOUS: 'Percutânea', PERIDURAL: 'Peridural', PERINEURAL: 'Perineural', PERIODONTAL: 'Periodontal', RETROBULBAR: 'Retrobulbar',
    'SOFT TISSUE': 'Tecidos moles', SUBARACHNOID: 'Subaracnóidea', SUBCONJUNCTIVAL: 'Subconjuntival', SUBMUCOSAL: 'Submucosa',
    TRANSMUCOSAL: 'Transmucosa', URETERAL: 'Ureteral', URETHRAL: 'Uretral' };

  function montarFicha(f, chembl) {
    var nome = f.nome.pt || (C.textoVisivel(f) && C.textoVisivel(f).nome_pt) || f.nome.en;
    var texto = C.textoVisivel(f);
    var calc = f.calculadas || {};
    var exp = f.experimentais || {};
    var ghs = f.seguranca && f.seguranca.ghs;
    var tox = f.toxicologia || {};
    var farm = f.farmacologia || {};
    var nomeFontePt = f.nome.pt_fonte === 'dcb' ? 'DCB (Anvisa)' + (f.nome.dcb ? ', nº ' + f.nome.dcb : '') : f.nome.pt_fonte === 'wikidata' ? 'Wikidata' : null;

    var cabeca = h('header', null,
      h('h2', { id: 'csFichaTitulo', text: nome }),
      h('p', { class: 'cs-fonte', text: [C.ROTULO_FAMILIA[f.familia], f.rename ? 'RENAME 2024' : '', f.nome.en && f.nome.en !== nome ? 'em inglês: ' + f.nome.en : ''].filter(Boolean).join(' · ') }),
      nomeFontePt ? h('p', { class: 'cs-fonte', text: 'Nome em português: ' + nomeFontePt }) : null);

    var blocoTexto = texto ? h('section', null,
      h('span', { class: 'cs-selo', text: 'Texto conferido pela Diretoria' }),
      h('p', { text: texto.resumo }),
      texto.farmacologia ? h('p', { text: texto.farmacologia }) : null,
      texto.seguranca ? h('p', { text: texto.seguranca }) : null,
      texto.formulacao ? h('p', { text: texto.formulacao }) : null) : null;

    var ident = secao('Identificação', tabela([
      linha('Fórmula molecular', f.estrutura.formula, 'pubchem'),
      calc.massa_molar ? linha('Massa molar', num(calc.massa_molar.v) + ' g/mol', calc.massa_molar.fonte) : null,
      linha('CAS', f.ids.cas), linha('UNII (FDA)', f.ids.unii), linha('ChEBI', f.ids.chebi),
      farm.atc ? linha('ATC', farm.atc.v.join(', '), farm.atc.fonte) : null,
      linha('Nome IUPAC', f.nome.iupac, 'pubchem'), linha('SMILES', f.estrutura.smiles, 'pubchem'), linha('InChIKey', f.id),
      f.nome.sinonimos && f.nome.sinonimos.length ? linha('Sinônimos', f.nome.sinonimos.slice(0, 8).join('; '), 'pubchem') : null]));

    var calcRotulos = [['xlogp', 'XLogP3 (calculado)'], ['tpsa', 'Área polar (TPSA)'], ['doadores_h', 'Doadores de ligação H'],
      ['aceptores_h', 'Aceptores de ligação H'], ['ligacoes_rotaveis', 'Ligações rotáveis'], ['carga', 'Carga formal'], ['complexidade', 'Complexidade']];
    var fisico = secao('Propriedades físico-químicas',
      tabela(EXPERIMENTAIS.map(function (p) {
        var v = exp[p[0]];
        if (!v || !v.length) return null;
        return h('tr', null, h('th', { scope: 'row', text: p[1] }), h('td', null, valoresDeFonte(v)));
      }).concat(calcRotulos.map(function (p) {
        var v = calc[p[0]];
        return v ? linha(p[1], num(v.v) + (v.u ? ' ' + v.u : ''), v.fonte) : null;
      }))));

    var seguranca = secao('Segurança (GHS)',
      ghs ? tabela([
        linha('Palavra de advertência', ghs.palavra, ghs.fonte),
        ghs.pictogramas.length ? linha('Pictogramas', ghs.pictogramas.map(function (p) { return p + ' (' + (C.PICTOGRAMAS[p] || p) + ')'; }).join('; '), ghs.fonte) : null,
        ghs.frases_h.length ? linha('Frases de perigo (códigos H)', ghs.frases_h.join(', '), ghs.fonte) : null]) : null,
      tox.dl50 ? h('div', null, h('p', { class: 'cs-fonte', text: 'Valores de toxicidade (texto da fonte, em inglês):' }), valoresDeFonte(tox.dl50)) : null,
      tox.resumo ? h('div', null, h('p', { class: 'cs-fonte', text: 'Resumo toxicológico (texto da fonte, em inglês):' }), valoresDeFonte(tox.resumo)) : null,
      tox.antidoto ? h('div', null, h('p', { class: 'cs-fonte', text: 'Antídoto e tratamento de emergência (texto da fonte, em inglês):' }), valoresDeFonte(tox.antidoto)) : null);

    var farmaco = secao('Farmacologia',
      farm.classes_mesh && farm.classes_mesh.length ? h('p', null, 'Classes (MeSH): ' + farm.classes_mesh.join('; ')) : null,
      farm.classes_fda ? h('div', null, h('p', { class: 'cs-fonte', text: 'Classe farmacológica (FDA):' }), valoresDeFonte(farm.classes_fda)) : null,
      farm.mecanismo ? h('div', null, h('p', { class: 'cs-fonte', text: 'Mecanismo de ação (texto da fonte, em inglês):' }), valoresDeFonte(farm.mecanismo)) : null,
      chembl ? h('div', { class: 'cs-chembl' },
        h('p', { class: 'cs-fonte', text: 'ChEMBL (' + chembl.licenca + '):' }),
        h('ul', { class: 'cs-lista' },
          chembl.dados.fase_max != null ? h('li', { text: 'Fase máxima de desenvolvimento: ' + num(chembl.dados.fase_max, 1) }) : null,
          chembl.dados.primeira_aprovacao ? h('li', { text: 'Primeira aprovação: ' + chembl.dados.primeira_aprovacao }) : null,
          chembl.dados.mecanismos && chembl.dados.mecanismos.length ? h('li', { text: 'Mecanismos e alvos: na seção "Alvos", logo abaixo.' }) : null),
        h('p', { class: 'cs-fonte', text: chembl.atribuicao })) : null);

    // Alvos: cada mecanismo do ChEMBL com tipo de ação e, quando a ponte do Atlas traz, nome do alvo, gene e UniProt.
    var temMec = chembl && chembl.dados.mecanismos && chembl.dados.mecanismos.length;
    var blocoAlvos = temMec ? h('section', { class: 'cs-alvos', id: 'csAlvos', hidden: '' }) : null;
    if (blocoAlvos) lerPonte().then(function (p) {
      var itens = C.alvosDaFicha(chembl.dados.mecanismos, p.mec[f.id], p.alvos, p.acoes, p.nervoso).slice(0, 8);
      if (!itens.length || estado.atual !== f.id) return;
      blocoAlvos.appendChild(h('h3', { text: 'Alvos' }));
      blocoAlvos.appendChild(h('ul', { class: 'cs-lista cs-alvos-lista' }, itens.map(function (m) {
        return h('li', null,
          h('strong', { text: m.moa }), m.acao ? h('span', { class: 'cs-fonte', text: ' · ação: ' + m.acao }) : null,
          m.alvos.length ? h('ul', { class: 'cs-lista' }, m.alvos.map(function (a) {
            return h('li', null, [a.nome, a.gene ? 'gene ' + a.gene : '', 'UniProt ' + a.uniprot].filter(Boolean).join(' · '),
              a.noAtlas ? h('span', { class: 'cs-atlas', text: ' · Também no Atlas (sistema nervoso)' }) : null);
          })) : h('span', { class: 'cs-fonte', text: m.chembl ? ' · alvo ChEMBL ' + m.chembl : '' }));
      })));
      blocoAlvos.appendChild(h('p', { class: 'cs-fonte', text: 'Fonte: ChEMBL (' + chembl.licenca + '), com nomes e códigos de alvo do UniProt (CC BY 4.0). Conteúdo de referência automático, copiado das fontes: confira antes de usar.' }));
      blocoAlvos.hidden = false;
    });

    var faixas = C.faixasPorVia(f);
    var formulacao = faixas.length ? secao('Uso em formulação',
      h('p', null, 'Papel: ' + (f.formulacao.papel === 'excipiente' ? 'excipiente' : 'ativo') + '. Maior quantidade registrada em produtos aprovados nos EUA, por via:'),
      tabela(faixas.map(function (g) {
        return linha(VIAS[g.via] || g.via, g.itens.map(function (x) {
          return num(x.max, 4) + ' ' + x.unidade + (x.tipo === 'max_diaria' ? ' por dia' : '') + ' (' + x.forma.toLowerCase() + ')';
        }).join('; '));
      })),
      h('p', { class: 'cs-fonte', text: rotuloFonte(f.formulacao.faixa.fonte) })) : null;

    var usos = f.usos && f.usos.v && f.usos.v.length ? secao('Usos', h('p', null, f.usos.v.map(function (u) { return u.pt || u.en; }).join('; '),
      h('span', { class: 'cs-fonte', text: ' (' + nomeFonte(f.usos.fonte) + ')' }))) : null;

    var fontes = secao('Fontes desta ficha', h('ul', { class: 'cs-lista' }, (f.fontes || []).map(function (k) {
      var fo = estado.fontes[k] || {};
      // Cada fonte com o endereço oficial (abre fora da plataforma) e, nos conjuntos externos, a citação pedida pelos autores.
      var url = /^https:\/\//.test(fo.url || '') ? fo.url : null;
      return h('li', null,
        url ? h('a', { class: 'cs-link-fonte', href: url, target: '_blank', rel: 'noopener noreferrer', text: fo.nome || k }) : (fo.nome || k),
        fo.licenca ? ' — ' + fo.licenca : '',
        fo.citacao ? h('span', { class: 'cs-fonte', text: ' Citação: ' + fo.citacao }) : null);
    })), h('p', { class: 'cs-fonte', text: 'Coletado em ' + String(f.coletado_em || '').split('-').reverse().join('/') + '.' }));

    // "Onde age no corpo": abre o modo Substâncias do Atlas (#ponte=InChIKey) quando a substância tem alvo conhecido.
    var linkCorpo = h('a', { class: 'cs-btn', id: 'csCorpo', href: '../../anatomia-3d/index.html#ponte=' + encodeURIComponent(f.id), hidden: '', text: 'Onde age no corpo' });
    temAlvoNoCorpo(f.id).then(function (ok) { if (ok) linkCorpo.hidden = false; });
    var acoes = h('div', { class: 'cs-acoes' },
      h('a', { class: 'cs-btn cs-principal', id: 'csVer3d', href: '../studio/index.html?catalogo=' + encodeURIComponent(f.id), text: 'Abrir no Estúdio 3D' }), linkCorpo);

    // Topo ilustrado: estrutura 2D e modelo 3D lado a lado (empilhados no celular).
    var tela2d = h('canvas', { class: 'cs-2d', role: 'img', 'aria-label': 'Estrutura 2D de ' + nome });
    var tela3d = h('canvas', { class: 'cs-3d', tabindex: '0', role: 'img', 'aria-label': 'Modelo 3D de ' + nome + '. Arraste ou use as setas para girar.' });
    var botaoGiro = h('button', { type: 'button', class: 'cs-btn', id: 'csGirar', 'aria-pressed': 'false', text: 'Girar sozinho' });
    var fig3d = h('figure', { class: 'cs-fig', id: 'csFig3d', hidden: '' }, tela3d,
      h('figcaption', null, 'Modelo 3D: arraste para girar. ', botaoGiro));
    // Foto aberta do produto (Wikimedia Commons), com o crédito curto junto da imagem, como a licença pede.
    var foto = estado.fotos[f.id];
    var figFoto = foto ? h('figure', { class: 'cs-fig cs-fig-foto', id: 'csFoto' },
      h('img', { class: 'cs-foto', src: C.urlCatalogo(foto.arquivo), alt: 'Foto de uma amostra de ' + nome, decoding: 'async' }),
      h('figcaption', null, 'Foto: ' + (foto.autor || 'autor no Commons') + ' · ' + foto.licenca + ' · ',
        h('a', { class: 'cs-link-fonte', href: foto.pagina, target: '_blank', rel: 'noopener noreferrer', text: 'Wikimedia Commons' }))) : null;
    var visual = h('section', { class: 'cs-visual' + (foto ? ' cs-visual-3' : ''), 'aria-label': 'Estrutura e imagem' },
      figFoto, h('figure', { class: 'cs-fig' }, tela2d, h('figcaption', { text: 'Estrutura 2D · ' + (f.estrutura.formula || '') })), fig3d);

    // Essencial: o que se estuda primeiro. Um valor por propriedade, sem a lista de fontes (essa fica em "Todos os dados").
    var essencial = secao('Essencial', tabela([
      linhaSimples('Fórmula molecular', f.estrutura.formula),
      calc.massa_molar ? linhaSimples('Massa molar', num(calc.massa_molar.v) + ' g/mol') : null,
      ESSENCIAIS.map(function (p) { return linhaSimples(p[1], primeiroValor(exp[p[0]], p[2])); }),
      ghs && ghs.palavra ? linhaSimples('Advertência (GHS)', ghs.palavra) : null,
      ghs && ghs.pictogramas.length ? linhaSimples('Perigos (GHS)', ghs.pictogramas.map(function (p) { return C.PICTOGRAMAS[p] || p; }).join('; ')) : null]));

    var todos = h('details', { class: 'cs-mais', id: 'csTodos' }, h('summary', { text: 'Todos os dados, com fonte e referência' }),
      ident, fisico, seguranca, farmaco, blocoAlvos);
    var creditos = h('details', { class: 'cs-mais', id: 'csCreditos' }, h('summary', { text: 'Créditos e fontes desta ficha' }),
      fontes,
      h('section', null, h('h3', { text: 'Ilustrações' }), h('ul', { class: 'cs-lista' },
        h('li', { text: 'Estrutura 2D: coordenadas calculadas com o OpenChemLib (licença BSD-3) a partir do SMILES do PubChem (domínio público) e desenhadas pelo Laboratório.' }),
        h('li', { text: 'Modelo 3D: confôrmero do PubChem (domínio público), desenhado pelo visor do Laboratório.' }),
        foto ? h('li', null, 'Foto: ' + (foto.titulo || '').replace(/^File:/, '') + ', de ' + (foto.autor || 'autor indicado no Commons') + ', ' + foto.licenca +
          (foto.atribuicao ? ' (' + foto.atribuicao + ')' : '') + (foto.bysa ? '; reutilização pela mesma licença' : '') + '. ',
          h('a', { class: 'cs-link-fonte', href: foto.pagina, target: '_blank', rel: 'noopener noreferrer', text: 'Página do arquivo' }),
          foto.licenca_url ? ' · ' : '', foto.licenca_url ? h('a', { class: 'cs-link-fonte', href: foto.licenca_url, target: '_blank', rel: 'noopener noreferrer', text: 'Licença' }) : null) : null)));

    if (estado.visor) { estado.visor.destruir(); estado.visor = null; }
    limpar(painel);
    [cabeca, visual, blocoTexto, essencial, acoes, formulacao, usos, todos, creditos].forEach(function (b) { if (b) painel.appendChild(b); });
    C.obterMol2d(estado.porId[f.id]).then(function (m) {
      if (!m || !window.LabDesenho2d.desenhar(tela2d, m, { grande: true })) tela2d.classList.add('cs-sem-desenho');
    }).catch(function () { tela2d.classList.add('cs-sem-desenho'); });
    C.obterMol3d(f.id).then(function (mol) {
      if (!mol || estado.atual !== f.id) return;
      fig3d.hidden = false;
      estado.visor = window.LabVisor3d.criar(tela3d, mol, { aoMudar: function (ligado) { botaoGiro.setAttribute('aria-pressed', String(ligado)); } });
      botaoGiro.addEventListener('click', function () { botaoGiro.setAttribute('aria-pressed', String(estado.visor.alternarGiro())); });
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) botaoGiro.hidden = true;
    }).catch(function () { /* sem 3D local: fica o link do Estúdio */ });
    painel.setAttribute('aria-labelledby', 'csFichaTitulo');
    painel.hidden = false;
  }

  function abrir(id, focar) {
    estado.atual = id;
    status.textContent = 'Abrindo a ficha...';
    Promise.all([C.obterFicha(id), C.obterChembl(id).catch(function () { return null; })]).then(function (r) {
      if (!r[0]) { status.textContent = 'Substância não encontrada no catálogo.'; return; }
      montarFicha(r[0], r[1]);
      renderResultados();
      try { history.replaceState(null, '', '?id=' + encodeURIComponent(id)); } catch (e) {}
      if (focar) painel.focus();
    }).catch(function (e) {
      if (window.console) console.error('catalogo: ficha', e);
      status.textContent = 'Não foi possível abrir a ficha. Confira a conexão e tente de novo.';
    });
  }

  Promise.all([C.carregarIndice(), C.carregarFontes(), C.carregarFotos()]).then(function (r) {
    estado.fotos = r[2] || {};
    estado.itens = r[0].itens.map(C.item);
    estado.itens.forEach(function (it) { estado.porId[it.id] = it; });
    estado.fontes = r[1];
    var p = new URLSearchParams(location.search);
    if (p.get('q')) termo.value = p.get('q');
    renderResultados();
    if (p.get('id')) abrir(p.get('id'), false);
  }).catch(function () {
    status.textContent = 'Não foi possível carregar o catálogo. Confira a conexão e tente de novo.';
  });
})();
