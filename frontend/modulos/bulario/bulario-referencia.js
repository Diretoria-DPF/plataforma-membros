/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Nota "Para quem a dose é pensada": o adulto de referência (convenção) e, só para comparação, medidas da população.
// Dados em dados/referencia.json. Sem número, a tela diz "sem dado". Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  var memoria = null;
  var TEXTO = 'As doses usuais de adulto partem de estudos e de um adulto de referência. A média da população abaixo é só para comparação. A dose real depende de peso, idade e função dos rins e do fígado, e quem ajusta é o profissional de saúde.';

  function carregar() {
    memoria = memoria || root.fetch('dados/referencia.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return memoria;
  }

  function num(v) { return v === null || v === undefined ? 'sem dado' : String(v).replace('.', ','); }

  function link(fonte, ano) {
    var a = el('a', 'bu-link lm-mini', 'Fonte: ' + fonte.titulo + ' (' + ano + ')');
    if (/^https:\/\//.test(fonte.url)) { a.href = fonte.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }

  function linha(rotulo, v, unidade, d) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', rotulo + ': '));
    if (!v) { p.appendChild(doc.createTextNode('sem dado')); return p; }
    p.appendChild(doc.createTextNode(num(v[0]) + ' ' + unidade + ' '));
    p.appendChild(link(d.fontes[v[2]], v[1]));
    return p;
  }

  // Dado sem licença confirmada para republicar: só o link para a fonte, sem o número.
  function soLink(rotulo, titulo, url) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', rotulo + ': '));
    p.appendChild(doc.createTextNode('a confirmar licença. '));
    var a = el('a', 'bu-link lm-mini', 'Ver na fonte: ' + titulo);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    p.appendChild(a);
    return p;
  }

  function tabela(titulo, linhas) {
    var t = el('table', 'bu-tabela');
    t.appendChild(el('caption', '', titulo));
    var cab = el('tr');
    ['Idade', 'Peso mediano', 'Altura mediana'].forEach(function (x) { var th = el('th', '', x); th.scope = 'col'; cab.appendChild(th); });
    t.appendChild(cab);
    linhas.forEach(function (l) {
      var tr = el('tr');
      var th = el('th', '', l[0]); th.scope = 'row';
      tr.appendChild(th);
      tr.appendChild(el('td', '', l[1] === null ? 'sem dado' : num(l[1]) + ' kg'));
      tr.appendChild(el('td', '', l[2] === null ? 'sem dado' : num(l[2]) + ' cm'));
      t.appendChild(tr);
    });
    return t;
  }

  function doLocal(d, id) {
    var l = d.locais[id] || { imc: {}, faixas: {} };
    var nos = [el('h4', '', id === 'global' ? 'Mundo' : (l.nome || id))];
    nos.push(id === 'global'
      ? soLink('Idade mediana', 'ONU, World Population Prospects 2024', 'https://population.un.org/wpp/')
      : linha('Idade mediana', l.idade, 'anos', d));
    nos.push(linha('IMC médio, homens', l.imc.homens, 'kg/m²', d));
    nos.push(linha('IMC médio, mulheres', l.imc.mulheres, 'kg/m²', d));
    if (l.imc.homens || l.imc.mulheres) nos.push(el('p', 'lm-mini', 'IMC médio: dados da OMS, licença CC BY 4.0. O uso não significa que a OMS aprove este material.'));
    nos.push(soLink('Altura média', 'NCD-RisC, altura adulta', 'https://www.ncdrisc.org/'));
    nos.push(el('p', 'bu-texto', 'Peso médio: sem dado.'));
    var fonte = null;
    [['homens', 'Homens'], ['mulheres', 'Mulheres']].forEach(function (s) {
      var linhas = l.faixas[s[0]];
      if (!linhas) return;
      fonte = linhas[0];
      nos.push(tabela(s[1], linhas));
    });
    if (fonte) {
      nos.push(el('p', 'lm-mini', 'Medianas (metade das pessoas está abaixo, metade acima), medidas no domicílio. Não são médias.'));
      nos.push(link(d.fontes[fonte[4]], fonte[3]));
    } else nos.push(el('p', 'bu-texto', 'Peso e altura por faixa de idade: sem dado.'));
    return nos;
  }

  function conteudo(d, lugar) {
    var i = d.icrp89;
    var ref = el('p', 'bu-texto');
    ref.appendChild(el('strong', '', 'Adulto de referência (ICRP 89): '));
    ref.appendChild(doc.createTextNode('homem ' + i.homem.peso_kg + ' kg e ' + i.homem.altura_cm + ' cm; mulher ' + i.mulher.peso_kg + ' kg e ' + i.mulher.altura_cm + ' cm. '));
    ref.appendChild(link(i.fonte, i.ano));
    var sel = el('select');
    Object.keys(d.locais).filter(function (k) { return k !== 'global'; })
      .sort(function (a, b) { return a === 'BR' ? -1 : b === 'BR' ? 1 : a < b ? -1 : 1; })
      .forEach(function (k) { sel.appendChild(M.opcao(k, k === 'BR' ? 'Brasil' : k)); });
    var br = el('div');
    function desenhar() { M.substituir(br, doLocal(d, sel.value)); }
    sel.addEventListener('change', desenhar);
    M.substituir(lugar, [
      ref,
      el('p', 'lm-mini', 'É uma convenção, criada para proteção radiológica. Não é a média da população. Em farmacologia também se usa 70 kg como valor arredondado.'),
      M.campo('Comparar com o Brasil ou um estado', sel), br,
    ].concat(doLocal(d, 'global')));
    desenhar();
  }

  function secao() {
    var s = el('details', 'bu-termos bu-referencia');
    s.appendChild(el('summary', '', 'Para quem a dose é pensada: o adulto de referência'));
    s.appendChild(el('p', 'bu-aviso', TEXTO));
    var lugar = el('div');
    lugar.appendChild(el('p', 'lm-mini', 'Carregando…'));
    s.appendChild(lugar);
    carregar().then(function (d) {
      if (d) conteudo(d, lugar);
      else M.substituir(lugar, [el('p', 'lm-mini', 'Não foi possível carregar os números agora.')]);
    });
    return s;
  }

  root.LaiftBularioReferencia = { secao: secao };
})(typeof window !== 'undefined' ? window : globalThis);
