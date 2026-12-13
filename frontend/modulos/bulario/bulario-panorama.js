/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Bloco "Panorama na população": prevalência e mortalidade por condição, sempre com fonte e ano. Dados em
// dados/panorama.json. Sem número, a tela diz "sem dado" e não estima. Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  var memoria = null;
  var UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO'];
  var INDICADORES = [['prevalencia', 'Prevalência (quantas pessoas têm)'], ['mortalidade', 'Mortalidade']];
  var CUIDADO = {
    prevalencia: '',
    mortalidade: 'Taxa bruta pela causa básica do óbito, sem padronização por idade: lugares com mais idosos tendem a ter taxas maiores.',
  };

  var CUIDADO_MUNDO = 'Não compare direto com o Brasil: a OMS redistribui as causas de óbito mal definidas, e o número brasileiro é a contagem do SIM. A taxa mundial é cálculo da LAIFT (óbitos estimados em 183 países divididos pela população), não um total publicado pela OMS.';

  function carregar() {
    memoria = memoria || root.fetch('dados/panorama.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return memoria;
  }

  function nomeLocal(l) { return l === 'BR' ? 'Brasil' : l === 'global' ? 'Mundo' : l; }

  function medida(d, id, local, chave, rotulo) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', rotulo + ' · ' + nomeLocal(local) + ': '));
    var v = (((d.dados[id] || {})[local]) || {})[chave];
    if (!v) { p.appendChild(doc.createTextNode('sem dado')); return p; }
    var x = d.textos;
    var unidade = x[v[2]];
    p.appendChild(doc.createTextNode(String(v[0]).replace('.', ',') + (unidade.charAt(0) === '%' ? '' : ' ') + unidade + ' (' + v[1] + ')'));
    p.appendChild(el('span', 'lm-mini bu-fonte', x[v[3]] + ' · idade: ' + x[v[4]]));
    var url = x[v[6]];
    if (/^https:\/\//.test(url)) {
      var a = el('a', 'bu-link lm-mini', 'Fonte: ' + x[v[5]]);
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      p.appendChild(a);
    }
    return p;
  }

  function medidas(d, id, local) {
    var nos = [];
    var motivo = false;
    INDICADORES.forEach(function (i) {
      var tem = (((d.dados[id] || {})[local]) || {})[i[0]];
      nos.push(medida(d, id, local, i[0], i[1]));
      if (tem && CUIDADO[i[0]] && local !== 'global') nos.push(el('p', 'lm-mini', CUIDADO[i[0]]));
      if (tem && i[0] === 'mortalidade' && local === 'global') nos.push(el('p', 'bu-venda bu-venda-receita', CUIDADO_MUNDO));
      var porque = !tem && local === 'global' && ((d.motivosMundo || {})[id] || {})[i[0]];
      if (porque) nos.push(el('p', 'lm-mini', 'Por que falta: ' + porque + '.'));
      if (!tem) motivo = true;
    });
    if (motivo && local !== 'global' && d.motivos[id]) nos.push(el('p', 'lm-mini', 'Por que falta dado: ' + d.motivos[id] + '.'));
    return nos;
  }

  // completo: com escolha de estado e o número do mundo; resumido (ficha): só Brasil.
  function secao(id, completo) {
    var s = el(completo ? 'section' : 'div', completo ? 'bu-secao-ficha bu-panorama' : 'bu-panorama');
    s.appendChild(el(completo ? 'h3' : 'h4', '', 'Panorama na população'));
    var lugar = el('div');
    lugar.appendChild(el('p', 'lm-mini', 'Carregando…'));
    s.appendChild(lugar);
    carregar().then(function (d) {
      if (!d) { M.substituir(lugar, [el('p', 'lm-mini', 'Não foi possível carregar os números agora.')]); return; }
      if (!completo) { M.substituir(lugar, medidas(d, id, 'BR')); return; }
      var sel = el('select');
      sel.id = 'bu-panorama-local';
      ['BR'].concat(UFS).forEach(function (l) { sel.appendChild(M.opcao(l, nomeLocal(l))); });
      var numeros = el('div');
      function desenhar() { M.substituir(numeros, medidas(d, id, sel.value)); }
      sel.addEventListener('change', desenhar);
      desenhar();
      M.substituir(lugar, [M.campo('Brasil ou estado', sel), numeros].concat(medidas(d, id, 'global')));
    });
    return s;
  }

  root.LaiftBularioPanorama = { secao: secao };
})(typeof window !== 'undefined' ? window : globalThis);
