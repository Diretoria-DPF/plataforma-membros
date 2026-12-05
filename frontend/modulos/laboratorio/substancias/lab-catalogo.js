/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * lab-catalogo.js — catálogo ampliado de substâncias do Laboratório (docs/PLANO_CATALOGO_LAB.md, E6).
 *
 * Lê os arquivos estáticos de modulos/laboratorio/catalogo/ (gerados por tools/lab/catalogo/compactar.mjs):
 * índice para a busca no aparelho, pacotes de fichas e de 3D sob demanda (o service worker guarda o que foi
 * aberto, rede primeiro), ChEMBL separado (CC BY-SA). Funções puras exportadas para teste em Node.
 *
 * Regras de exibição: texto da IA só aparece com status 'aprovado' (aprovado pela Diretoria); ingrediente de
 * formulação só com papel e faixa de uso documentados.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LabCatalogo = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var FAMILIAS = { f: 'farmaco', e: 'excipiente', r: 'reagente', t: 'toxicologia' };
  var ROTULO_FAMILIA = { farmaco: 'Fármaco', excipiente: 'Excipiente', reagente: 'Reagente e solvente', toxicologia: 'Toxicologia' };
  /** Pictogramas do GHS (nomes oficiais em português, ABNT NBR 14725 / ONU). */
  var PICTOGRAMAS = {
    GHS01: 'Explosivo', GHS02: 'Inflamável', GHS03: 'Oxidante', GHS04: 'Gás sob pressão', GHS05: 'Corrosivo',
    GHS06: 'Toxicidade aguda', GHS07: 'Irritante / nocivo', GHS08: 'Perigo à saúde', GHS09: 'Perigo ao meio ambiente',
  };

  /** Texto para busca: minúsculo, sem acento, só letras e números. */
  function normalizar(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /** Item do índice (array compacto) → objeto. */
  function item(linha) {
    return {
      id: linha[0], nomePt: linha[1], nomeEn: linha[2], sinonimos: linha[3] ? String(linha[3]).split('|') : [],
      familia: FAMILIAS[linha[4]] || linha[4], formula: linha[5], pacote: linha[6], flags: linha[7] || '',
      rename: String(linha[7] || '').indexOf('r') !== -1, tem3d: String(linha[7] || '').indexOf('3') !== -1,
    };
  }

  /** Nome para exibir: PT (DCB, Wikidata ou IA aprovada) ou o inglês. */
  function nomeExibido(it) { return it.nomePt || it.nomeEn || it.id; }

  /**
   * Busca no índice: pontua começo de nome PT > começo de nome EN > palavra > sinônimo > fórmula; RENAME desempata.
   * @param {Array} itens linhas do índice; @param {string} termo; @param {{familia?:string, limite?:number, exigir?:string, ordem?:string}} op (exigir: letras de flags que o item precisa ter; ordem: 'nome' ou relevância; o resultado traz .total)
   */
  function buscar(itens, termo, op) {
    op = op || {};
    var q = normalizar(termo);
    var limite = op.limite || 30;
    var out = [];
    for (var i = 0; i < itens.length; i++) {
      var it = Array.isArray(itens[i]) ? item(itens[i]) : itens[i];
      if (op.familia && it.familia !== op.familia) continue;
      if (op.exigir && !String(op.exigir).split('').every(function (f) { return it.flags.indexOf(f) !== -1; })) continue;
      var p = 0;
      if (!q) p = 1;
      else {
        var pt = normalizar(it.nomePt);
        var en = normalizar(it.nomeEn);
        if (pt === q || en === q) p = 100;
        else if (pt.indexOf(q) === 0) p = 80;
        else if (en.indexOf(q) === 0) p = 70;
        else if ((' ' + pt + ' ').indexOf(' ' + q) !== -1 || (' ' + en + ' ').indexOf(' ' + q) !== -1) p = 50;
        else if (it.sinonimos.some(function (s) { return normalizar(s).indexOf(q) === 0; })) p = 40;
        else if (pt.indexOf(q) !== -1 || en.indexOf(q) !== -1) p = 30;
        else if (it.formula && it.formula.toLowerCase() === String(termo).trim().toLowerCase()) p = 60;
        else if (it.id === String(termo).trim().toUpperCase()) p = 100;
      }
      if (p > 0) out.push({ p: p + (it.rename ? 5 : 0), i: i, it: it });
    }
    if (op.ordem === 'nome') out.sort(function (a, b) { return nomeExibido(a.it).localeCompare(nomeExibido(b.it), 'pt-BR') || a.i - b.i; });
    else out.sort(function (a, b) { return b.p - a.p || a.i - b.i; });
    var res = out.slice(0, limite).map(function (x) { return x.it; });
    res.total = out.length;
    return res;
  }

  /** Inverso do compactar3d do pipeline: {e:"CClNO", c:[delta ×100], b:[i,j,ordem]} → {e:[], x:[], b:[]}. */
  function expandir3d(m) {
    var elem = String(m.e).match(/[A-Z][a-z]?/g) || [];
    var x = [];
    var ac = [0, 0, 0];
    for (var i = 0; i < elem.length; i++) for (var k = 0; k < 3; k++) { ac[k] += m.c[3 * i + k]; x.push(ac[k] / 100); }
    return { e: elem, x: x, b: m.b };
  }

  function pad(s, n, esq) { s = String(s); while (s.length < n) s = esq ? ' ' + s : s + ' '; return s; }
  function coord(v) { return pad(v.toFixed(4), 10, true); }

  /** Molécula expandida → SDF V2000 (o formato que o Estúdio e o 3Dmol leem). */
  function paraSdf(mol, nome) {
    var n = mol.e.length;
    var nb = mol.b.length / 3;
    if (n > 999 || nb > 999) return null;
    var l = [String(nome || 'LAIFT').slice(0, 80), '  LAIFT-catalogo-3D', 'Confôrmero 3D do PubChem (domínio público)',
      pad(n, 3, true) + pad(nb, 3, true) + '  0  0  0  0  0  0  0  0999 V2000'];
    for (var i = 0; i < n; i++) {
      l.push(coord(mol.x[3 * i]) + coord(mol.x[3 * i + 1]) + coord(mol.x[3 * i + 2]) + ' ' + pad(mol.e[i], 3) + ' 0  0  0  0  0  0  0  0  0  0  0  0');
    }
    for (var j = 0; j < nb; j++) l.push(pad(mol.b[3 * j] + 1, 3, true) + pad(mol.b[3 * j + 1] + 1, 3, true) + pad(mol.b[3 * j + 2], 3, true) + '  0  0  0  0');
    l.push('M  END', '$$$$');
    return l.join('\n') + '\n';
  }

  /** Texto da IA para exibir: só o aprovado pela Diretoria. */
  function textoVisivel(ficha) {
    return ficha && ficha.texto && ficha.texto.status === 'aprovado' && ficha.texto.ia === true ? ficha.texto : null;
  }

  /** Ingrediente de formulação: só com papel e faixa de uso documentados. */
  function ingredienteFormulacao(ficha) {
    var f = ficha && ficha.formulacao;
    return !!(f && (f.papel === 'excipiente' || f.papel === 'ativo') && f.faixa && f.faixa.v && f.faixa.v.length && f.faixa.fonte);
  }

  /** Faixas da FDA IID agrupadas por via, para a tela ({via, itens:[{forma,max,unidade,tipo}]}). */
  function faixasPorVia(ficha) {
    if (!ingredienteFormulacao(ficha)) return [];
    var m = {};
    ficha.formulacao.faixa.v.forEach(function (x) { (m[x.via] = m[x.via] || []).push(x); });
    return Object.keys(m).sort().map(function (via) { return { via: via, itens: m[via] }; });
  }

  // ---------- rede (navegador) ----------
  var memo = {};
  function base() {
    if (root.LAB_CATALOGO_BASE) return root.LAB_CATALOGO_BASE;
    return '/modulos/laboratorio/catalogo/';
  }
  function obterJson(rel) {
    if (!memo[rel]) {
      memo[rel] = root.fetch(base() + rel).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + rel);
        return r.json();
      }).catch(function (e) { delete memo[rel]; throw e; });
    }
    return memo[rel];
  }
  function nn(p) { return (p < 10 ? '0' : '') + p; }
  function carregarIndice() { return obterJson('indice.json'); }
  function carregarFontes() { return obterJson('fontes.json'); }
  function acharNoIndice(id) {
    return carregarIndice().then(function (ind) {
      for (var i = 0; i < ind.itens.length; i++) if (ind.itens[i][0] === id) return item(ind.itens[i]);
      return null;
    });
  }
  /** Ficha completa (e o item do índice) pelo InChIKey. */
  function obterFicha(id) {
    return acharNoIndice(id).then(function (it) {
      if (!it) return null;
      return obterJson('p/' + nn(it.pacote) + '.json').then(function (p) {
        for (var i = 0; i < p.fichas.length; i++) if (p.fichas[i].id === id) return p.fichas[i];
        return null;
      });
    });
  }
  function obterChembl(id) {
    return acharNoIndice(id).then(function (it) {
      if (!it) return null;
      return obterJson('chembl/' + nn(it.pacote) + '.json').then(function (p) {
        return p.itens[id] ? { dados: p.itens[id], licenca: p.licenca, atribuicao: p.atribuicao } : null;
      });
    });
  }
  /** Fotos abertas (fotos.json: Wikimedia Commons, licença e autor por foto); sem o arquivo, nenhuma foto. */
  function carregarFotos() {
    return obterJson('fotos.json').then(function (d) { return d.itens || {}; }).catch(function () { return {}; });
  }
  /** Endereço de um arquivo do catálogo (fotos/...), relativo à base. */
  function urlCatalogo(rel) { return base() + rel; }
  /** Coordenadas 2D (pacote 2d/NN.json, calculadas no pipeline) de um item do índice, ou null. */
  function obterMol2d(it) {
    if (!it) return Promise.resolve(null);
    return obterJson('2d/' + nn(it.pacote) + '.json').then(function (p) { return p.mol[it.id] || null; });
  }
  /** Molécula 3D expandida ({e, x, b}) do pacote local, ou null; é o que o visor da ficha desenha. */
  function obterMol3d(id) {
    return acharNoIndice(id).then(function (it) {
      if (!it || !it.tem3d) return null;
      return obterJson('3d/' + nn(it.pacote) + '.json').then(function (p) { return p.mol[id] ? expandir3d(p.mol[id]) : null; });
    });
  }
  /** SDF 3D do PubChem guardado no catálogo, ou null (sem 3D: o Estúdio gera no aparelho). */
  function obterSdf3d(id, nome) {
    return acharNoIndice(id).then(function (it) {
      if (!it || !it.tem3d) return null;
      return obterJson('3d/' + nn(it.pacote) + '.json').then(function (p) {
        var m = p.mol[id];
        return m ? paraSdf(expandir3d(m), nome || nomeExibido(it)) : null;
      });
    });
  }

  /**
   * Alvos de uma substância: junta cada mecanismo do ChEMBL (moa, tipo de ação, alvo ChEMBL) aos alvos com UniProt/gene
   * da ponte do Atlas (ponte-chembl.json: [índice do alvo, tipo, alvo ChEMBL]; ponte.json: alvos[i] = {u, g, n, p}).
   * Sem dado, nada é inventado: o mecanismo sai só com o que a fonte trouxe. `uniprotAtlas` marca os que o Atlas já cobre.
   */
  function alvosDaFicha(mecanismos, ligacoes, alvosPonte, acoes, uniprotAtlas) {
    var noAtlas = uniprotAtlas instanceof Set ? uniprotAtlas : new Set(uniprotAtlas || []);
    var vistos = {};
    var saida = [];
    (Array.isArray(mecanismos) ? mecanismos : []).forEach(function (m) {
      if (!m || !m.moa) return;
      var chave = [m.moa, m.tipo || '', m.alvo || ''].join('|');
      if (vistos[chave]) return;
      vistos[chave] = true;
      var us = {};
      var alvos = [];
      (Array.isArray(ligacoes) ? ligacoes : []).forEach(function (x) {
        var a = alvosPonte && alvosPonte[x[0]];
        if (!a || !a.u || x[2] !== m.alvo || us[a.u]) return;
        us[a.u] = true;
        alvos.push({ uniprot: a.u, gene: a.g || '', nome: a.p || a.n || '', noAtlas: noAtlas.has(a.u) });
      });
      saida.push({ moa: m.moa, acao: m.tipo ? ((acoes && acoes[m.tipo]) || String(m.tipo).toLowerCase()) : '', chembl: m.alvo || '', alvos: alvos });
    });
    return saida;
  }

  return {
    alvosDaFicha: alvosDaFicha,
    FAMILIAS: FAMILIAS, ROTULO_FAMILIA: ROTULO_FAMILIA, PICTOGRAMAS: PICTOGRAMAS,
    normalizar: normalizar, item: item, nomeExibido: nomeExibido, buscar: buscar, expandir3d: expandir3d, paraSdf: paraSdf,
    textoVisivel: textoVisivel, ingredienteFormulacao: ingredienteFormulacao, faixasPorVia: faixasPorVia,
    carregarIndice: carregarIndice, carregarFontes: carregarFontes, obterFicha: obterFicha, obterChembl: obterChembl,
    obterSdf3d: obterSdf3d, acharNoIndice: acharNoIndice, obterMol2d: obterMol2d, obterMol3d: obterMol3d, carregarFotos: carregarFotos, urlCatalogo: urlCatalogo,
  };
});
