/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Reconhecer um medicamento pelo nome escrito na caixa: nomes registrados na Anvisa, desenho da caixa de marca e da
// caixa de genérico (faixa amarela com G) e, quando houver, foto com licença em dados/fotos.json. Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el, svg = M.svg;
  var memoria = null;

  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  var SAIS = /\b(cloridrato|besilato|maleato|sulfato|fosfato|succinato|tartarato|hemifumarato|fumarato|propionato|dipropionato|potassic[oa]|sodic[oa]|de|da|do)\b/g;
  function chave(s) { return semAcento(s).replace(SAIS, ' ').replace(/\s+/g, ' ').trim(); }

  function ler(nome) {
    return root.fetch('dados/' + nome, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }
  function carregar() {
    memoria = memoria || Promise.all([ler('anvisa.json'), ler('fotos.json')]).then(function (r) { return { anvisa: r[0], fotos: r[1] || {} }; });
    return memoria;
  }

  // Nomes de caixa: produtos novos e similares cujo nome não é o da própria substância.
  function marcas(s) {
    var propria = chave(s.nome), vistas = {};
    return (s.novos || []).concat(s.similares || []).filter(function (n) {
      if (vistas[n] || chave(n).indexOf(propria) >= 0) return false;
      vistas[n] = true;
      return true;
    });
  }

  function achar(dados, principio) {
    var k = chave(principio);
    return ((dados.anvisa && dados.anvisa.substancias) || []).filter(function (s) { return chave(s.nome) === k; })[0] || null;
  }

  function titulo(t) { return String(t).toLowerCase().replace(/(^|[\s+-])(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }); }
  function curto(t, n) { return t.length > n ? t.slice(0, n - 1) + '…' : t; }

  function caixa(nome, substancia, generico) {
    var r = svg('svg', { class: 'bu-embalagem', viewBox: '0 0 220 150', role: 'img',
      'aria-label': 'Desenho de caixa ' + (generico ? 'de genérico de ' + substancia : 'com o nome ' + nome + ', substância ' + substancia) });
    r.appendChild(svg('rect', { x: 8, y: 18, width: 204, height: 114, rx: 8, fill: '#ffffff', stroke: '#8d99a1', 'stroke-width': 2 }));
    if (generico) {
      r.appendChild(M.textoSvg(110, 52, curto(substancia, 24), 'bu-rec-nome', { 'text-anchor': 'middle' }));
      r.appendChild(svg('rect', { x: 9, y: 82, width: 202, height: 32, fill: '#ffd400' }));
      r.appendChild(M.textoSvg(36, 107, 'G', 'bu-rec-g', { 'text-anchor': 'middle' }));
      r.appendChild(M.textoSvg(126, 102, 'Medicamento Genérico', 'bu-rec-faixa', { 'text-anchor': 'middle' }));
    } else {
      r.appendChild(svg('rect', { x: 9, y: 19, width: 202, height: 16, fill: '#24516e' }));
      r.appendChild(M.textoSvg(110, 72, curto(titulo(nome), 20), 'bu-rec-marca', { 'text-anchor': 'middle' }));
      r.appendChild(M.textoSvg(110, 94, curto(substancia, 32), 'bu-rec-sub', { 'text-anchor': 'middle' }));
    }
    r.appendChild(M.textoSvg(110, 126, 'desenho, não é a embalagem real', 'bu-rec-nota', { 'text-anchor': 'middle' }));
    return r;
  }

  function externo(url, texto) {
    var a = el('a', 'bu-link', texto);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }

  function figura(conteudo, legenda) {
    var f = el('figure', 'bu-rec-fig');
    f.appendChild(conteudo);
    f.appendChild(el('figcaption', 'lm-mini', legenda));
    return f;
  }

  function fotosDe(dados, s) {
    return (dados.fotos[chave(s.nome)] || []).filter(function (x) { return /^fotos\/[\w.-]+\.(jpe?g|png|webp)$/.test(x.arquivo || ''); }).map(function (x) {
      var img = el('img', 'bu-rec-foto');
      img.src = 'dados/' + x.arquivo; img.alt = x.legenda || ('Foto de ' + s.nome); img.loading = 'lazy';
      var f = figura(img, [x.legenda, 'Foto: ' + x.autor, x.licenca].filter(Boolean).join(' · '));
      if (/^https:\/\//.test(x.pagina || '')) f.appendChild(externo(x.pagina, 'Ver a origem da foto'));
      return f;
    });
  }

  function cartao(dados, s, termo) {
    var li = el('li', 'bu-item');
    var nomes = marcas(s);
    // Se a busca foi por um nome de caixa, ele vai na frente.
    var achado = termo ? nomes.filter(function (n) { return semAcento(n).indexOf(termo) >= 0; })[0] : null;
    var principal = achado || nomes[0];
    li.appendChild(el('h3', 'bu-nome', s.nome));
    var fotos = fotosDe(dados, s);
    fotos.forEach(function (f) { li.appendChild(f); });
    var par = el('div', 'bu-par');
    if (principal) par.appendChild(figura(caixa(principal, s.nome, false), 'Caixa com nome de marca'));
    if (s.genericos) par.appendChild(figura(caixa('', s.nome, true), 'Genérico: faixa amarela com G'));
    li.appendChild(par);
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', 'Nomes que podem estar na caixa: '));
    p.appendChild(doc.createTextNode(nomes.length ? nomes.slice(0, 20).map(titulo).join(', ') + (nomes.length > 20 ? ' e outros' : '') : 'só o nome da substância.'));
    li.appendChild(p);
    if ((s.condicoes || []).length) li.appendChild(el('p', 'lm-mini', 'Citada nos protocolos para: ' + s.condicoes.join(', ')));
    li.appendChild(externo('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent('caixa ' + (principal || '') + ' ' + s.nome), 'Ver fotos da embalagem (busca de imagens, fora da LAIFT)'));
    return li;
  }

  function filtrar(dados, consulta) {
    var q = semAcento(consulta).trim();
    var todas = (dados.anvisa && dados.anvisa.substancias) || [];
    if (!q) return todas;
    return todas.filter(function (s) { return [s.nome].concat(marcas(s)).some(function (n) { return semAcento(n).indexOf(q) >= 0; }); });
  }

  function abrir(app, voltar) {
    var busca = el('input');
    busca.type = 'search'; busca.id = 'bu-rec-busca'; busca.maxLength = 60; busca.autocomplete = 'off';
    busca.placeholder = 'Ex.: Cozaar, losartana';
    var status = el('p', 'lm-status', 'Carregando…');
    status.setAttribute('role', 'status');
    var grade = el('ul', 'bu-grade bu-rec-grade');
    var dados = null;
    function listar() {
      if (!dados) return;
      var lista = filtrar(dados, busca.value), termo = semAcento(busca.value).trim();
      M.limpar(grade);
      lista.slice(0, 24).forEach(function (s) { grade.appendChild(cartao(dados, s, termo)); });
      status.textContent = !lista.length ? 'Nada encontrado. Confira a grafia do nome na caixa.'
        : lista.length > 24 ? 'Mostrando 24 de ' + lista.length + '. Digite o nome para achar o seu.' : lista.length + ' encontrado(s).';
    }
    busca.addEventListener('input', listar);
    var form = el('form', 'bu-filtros');
    form.setAttribute('role', 'search');
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.appendChild(M.campo('Nome escrito na caixa ou substância', busca));
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-label', 'Reconhecer medicamento');
    sec.appendChild(form); sec.appendChild(status); sec.appendChild(grade);
    M.substituir(app, [
      M.cabecalho('Reconhecer um medicamento', 'Digite o nome que está na caixa. Veja a substância e os outros nomes com que ela é vendida.'),
      M.botao('← Voltar à biblioteca', 'lm-btn-sec bu-voltar', voltar),
      el('p', 'bu-aviso', 'Confira sempre o nome e a dose na caixa e na receita. Caixas parecidas podem ter remédios diferentes. Em dúvida, pergunte ao farmacêutico antes de tomar.'),
      sec,
    ]);
    doc.title = 'Reconhecer · Bulário · LAIFT';
    root.scrollTo(0, 0);
    carregar().then(function (d) {
      if (!d.anvisa) { status.textContent = 'Dados da Anvisa indisponíveis.'; return; }
      dados = d;
      listar();
    });
  }

  root.LaiftBularioReconhecer = {
    abrir: abrir, carregar: carregar,
    // Nomes de caixa das substâncias de uma ficha (uma só substância).
    nomesDeCaixa: function (dados, principios) {
      var s = principios.length === 1 ? achar(dados, principios[0]) : null;
      return s ? marcas(s).map(titulo) : [];
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
