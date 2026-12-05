/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Fotos reais de microscopia (esfregaço de sangue e cortes histológicos) do módulo Lâminas, com crédito. Os arquivos e
// os metadados (fotos/fotos.json) vêm de tools/atlas-content/baixar-fotos-commons.mjs, que só aceita licença aberta
// conferida na API do Wikimedia Commons. Sem o arquivo, o módulo segue só com os esquemas desenhados. Só textContent.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  var porId = {};
  var carga = null;

  function carregar() {
    if (carga) return carga;
    carga = root.fetch('fotos/fotos.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : { fotos: [] }; })
      .catch(function () { return { fotos: [] }; })
      .then(function (j) { (j.fotos || []).forEach(function (f) { porId[f.id] = f; }); return porId; });
    return carga;
  }

  function link(texto, href) {
    var a = el('a', '', texto);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  /**
   * Figura com a foto, a legenda e o crédito. opcoes.semPagina: no quiz, antes da resposta, o crédito mostra autor e
   * licença, sem o link da página do arquivo (o endereço traz o nome do tecido e entregaria a resposta).
   */
  function figura(f, opcoes) {
    opcoes = opcoes || {};
    var fig = el('figure', 'lf-foto');
    var img = el('img');
    img.src = 'fotos/' + f.arquivoLocal;
    img.alt = opcoes.alt || f.alt || f.legenda || 'Foto de microscopia';
    img.decoding = 'async';
    fig.appendChild(img);
    var cap = el('figcaption');
    if (opcoes.legenda !== false && f.legenda) cap.appendChild(el('p', 'lf-legenda', f.legenda));
    if (f.coloracao || f.aumento) cap.appendChild(el('p', 'lm-mini', [f.coloracao, f.aumento].filter(Boolean).join(' · ')));
    var cr = el('p', 'lm-mini lf-credito');
    cr.appendChild(doc.createTextNode('Foto: ' + f.autor + ' · '));
    if (opcoes.semPagina) cr.appendChild(doc.createTextNode(f.fonte));
    else cr.appendChild(link(f.fonte, f.pagina));
    cr.appendChild(doc.createTextNode(' · Licença '));
    if (f.licencaUrl) cr.appendChild(link(f.licenca, f.licencaUrl));
    else cr.appendChild(doc.createTextNode(f.licenca));
    cr.appendChild(doc.createTextNode(' · ' + f.alteracoes.charAt(0).toUpperCase() + f.alteracoes.slice(1) + '.'));
    cap.appendChild(cr);
    fig.appendChild(cap);
    return fig;
  }

  root.LaiftLaminasFotos = { carregar: carregar, foto: function (id) { return porId[id] || null; }, figura: figura };
})(typeof window !== 'undefined' ? window : globalThis);
