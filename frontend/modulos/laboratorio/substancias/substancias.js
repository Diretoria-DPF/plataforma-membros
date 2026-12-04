/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * substancias.js — tela do catálogo de substâncias do Laboratório (E6 de docs/PLANO_CATALOGO_LAB.md).
 * Busca no índice (no aparelho), abre a ficha do pacote sob demanda e mostra cada valor com a fonte.
 * Texto da IA só com o selo da Diretoria. Todo texto entra por textContent.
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

  var estado = { itens: [], familia: '', atual: null, fontes: {} };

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
  function rotuloFonte(k) { return 'Fonte: ' + nomeFonte(k); }

  // ---------- resultados ----------
  function renderResultados() {
    var achados = C.buscar(estado.itens, termo.value, { familia: estado.familia || undefined, limite: 30 });
    limpar(lista);
    achados.forEach(function (it) {
      var btn = h('button', { type: 'button', class: 'cs-item', 'data-id': it.id },
        h('span', { class: 'cs-item-nome', text: C.nomeExibido(it) }),
        h('span', { class: 'cs-etiqueta', text: C.ROTULO_FAMILIA[it.familia] }),
        it.rename ? h('span', { class: 'cs-etiqueta', text: 'RENAME' }) : null,
        h('span', { class: 'cs-item-meta', text: [it.formula, it.nomePt && it.nomeEn ? it.nomeEn : ''].filter(Boolean).join(' · ') }));
      if (estado.atual === it.id) btn.setAttribute('aria-current', 'true');
      btn.addEventListener('click', function () { abrir(it.id, true); });
      lista.appendChild(h('li', null, btn));
    });
    var q = termo.value.trim();
    status.textContent = q
      ? (achados.length ? achados.length + (achados.length === 30 ? '+' : '') + ' resultado(s) para "' + q + '".' : 'Nada encontrado para "' + q + '".')
      : estado.itens.length.toLocaleString('pt-BR') + ' substâncias no catálogo. Digite para buscar.';
  }

  var espera = null;
  termo.addEventListener('input', function () { clearTimeout(espera); espera = setTimeout(renderResultados, 120); });
  Array.prototype.forEach.call(document.querySelectorAll('.cs-filtro'), function (b) {
    b.addEventListener('click', function () {
      estado.familia = b.getAttribute('data-familia');
      Array.prototype.forEach.call(document.querySelectorAll('.cs-filtro'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      renderResultados();
    });
  });

  // ---------- ficha ----------
  function linha(rotulo, valor, fonte) {
    if (valor == null || valor === '') return null;
    return h('tr', null, h('th', { scope: 'row', text: rotulo }),
      h('td', null, String(valor), fonte ? h('span', { class: 'cs-fonte', text: ' (' + nomeFonte(fonte) + ')' }) : null));
  }
  function tabela(linhas) {
    var l = linhas.filter(Boolean);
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
          (chembl.dados.mecanismos || []).slice(0, 5).map(function (m) { return h('li', { text: m.moa + (m.tipo ? ' (' + m.tipo.toLowerCase() + ')' : '') }); })),
        h('p', { class: 'cs-fonte', text: chembl.atribuicao })) : null);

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

    var acoes = h('div', { class: 'cs-acoes' },
      h('a', { class: 'cs-btn cs-principal', id: 'csVer3d', href: '../studio/index.html?catalogo=' + encodeURIComponent(f.id), text: 'Ver em 3D no Estúdio' }));

    limpar(painel);
    [cabeca, blocoTexto, acoes, ident, fisico, seguranca, farmaco, formulacao, usos, fontes].forEach(function (b) { if (b) painel.appendChild(b); });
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

  Promise.all([C.carregarIndice(), C.carregarFontes()]).then(function (r) {
    estado.itens = r[0].itens.map(C.item);
    estado.fontes = r[1];
    var p = new URLSearchParams(location.search);
    if (p.get('q')) termo.value = p.get('q');
    renderResultados();
    if (p.get('id')) abrir(p.get('id'), false);
  }).catch(function () {
    status.textContent = 'Não foi possível carregar o catálogo. Confira a conexão e tente de novo.';
  });
})();
