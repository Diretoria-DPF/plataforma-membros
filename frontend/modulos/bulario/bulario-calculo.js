/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Seção de aprendizado "Cálculo e preparo": princípios e exemplos resolvidos de dados/calculo.json. O conteúdo
// ainda não foi revisado por profissional e a tela diz isso em todo bloco. Só DOM seguro.
(function (root) {
  'use strict';

  var doc = root.document;
  var M = root.LaiftModulo;
  if (!M) return;
  var el = M.el;
  // Tópicos em que o levantamento registrou falta de referência conferida ou de norma brasileira.
  var SEM_REFERENCIA = /Diluição \(C1|Fator de diluição|Miliequivalente|Partir ou triturar/;

  function texto(rotulo, valor) {
    var p = el('p', 'bu-texto');
    p.appendChild(el('strong', '', rotulo + ': '));
    p.appendChild(doc.createTextNode(valor));
    return p;
  }

  function passos(lista) {
    var ol = el('ol', 'bu-lista');
    lista.forEach(function (x) { ol.appendChild(el('li', '', x)); });
    return ol;
  }

  function exemplo(x) {
    var d = el('details', 'bu-indicacao');
    d.appendChild(el('summary', '', 'Exemplo ' + x.id + ': ' + x.enunciado));
    d.appendChild(passos(x.passos));
    d.appendChild(texto('Resposta', x.resposta));
    return d;
  }

  function topico(t, fontes) {
    var s = el('section', 'bu-secao-ficha');
    s.appendChild(el('h3', '', t.titulo));
    if (SEM_REFERENCIA.test(t.titulo)) s.appendChild(el('p', 'bu-alerta', '⚠ Não validado: sem referência conferida ou norma brasileira.'));
    s.appendChild(el('p', 'bu-texto', t.principio));
    if ((t.passos || []).length) s.appendChild(passos(t.passos));
    (t.exemplos || []).forEach(function (x) { s.appendChild(exemplo(x)); });
    if (t.alerta) s.appendChild(el('p', 'bu-venda bu-venda-receita', t.alerta));
    (t.fontes || []).forEach(function (id) {
      var f = fontes[id];
      if (!f || !/^https?:\/\//.test(f.url)) return;
      var a = el('a', 'bu-link lm-mini bu-fonte', 'Fonte: ' + f.titulo + ' (' + f.ano + ')');
      a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      s.appendChild(a);
    });
    return s;
  }

  function abrir(app, voltar) {
    var sel = el('select');
    sel.id = 'bu-calc-bloco';
    var corpo = el('div', 'bu-corpo');
    var lugar = el('section', 'lm-secao');
    lugar.setAttribute('aria-label', 'Cálculo e preparo');
    lugar.appendChild(el('p', 'lm-mini', 'Carregando…'));
    M.substituir(app, [
      M.cabecalho('Cálculo e preparo', 'Para aprender o princípio de cada conta e de cada ato. Enfermagem, técnico de enfermagem e base de farmácia.'),
      M.botao('← Voltar ao Bulário', 'lm-btn-sec bu-voltar', voltar),
      el('p', 'bu-aviso', 'Material de estudo, NÃO revisado por enfermeiro nem farmacêutico. Não substitui a formação nem a conferência profissional, e não serve para preparar ou administrar medicamento. A dose real é individual e vem da prescrição.'),
      el('p', 'bu-chip', 'Aguarda revisão profissional'),
      lugar,
    ]);
    doc.title = 'Cálculo e preparo · Bulário · LAIFT';
    root.scrollTo(0, 0);
    root.fetch('dados/calculo.json', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (d) {
        if (!d) { M.substituir(lugar, [el('p', 'lm-mini', 'Não foi possível carregar o conteúdo agora.')]); return; }
        d.blocos.forEach(function (b, i) { sel.appendChild(M.opcao(String(i), b.n + '. ' + b.nome)); });
        function desenhar() { M.substituir(corpo, d.blocos[Number(sel.value)].topicos.map(function (t) { return topico(t, d.fontes); })); }
        sel.addEventListener('change', desenhar);
        var lac = el('details', 'bu-termos');
        lac.appendChild(el('summary', '', '⚠ O que este material ainda não tem ou não conferiu'));
        lac.appendChild(passos(d.lacunas.concat(['As contas tiveram só a aritmética conferida, não a adequação clínica.',
          'Os medicamentos dos exemplos são fictícios, exceto insulina, glicose, cloreto de sódio e cloreto de potássio.'])));
        var sn = d.situacao_normas || { normas: [] };
        var normas = el('details', 'bu-termos');
        normas.appendChild(el('summary', '', 'Situação das normas citadas (consulta em ' + String(sn.consultado_em || '').split('-').reverse().join('/') + ')'));
        var ul = el('ul', 'bu-lista');
        sn.normas.forEach(function (n) {
          var li = el('li');
          li.appendChild(el('strong', '', n.norma));
          li.appendChild(doc.createTextNode(': ' + n.situacao));
          li.appendChild(el('span', 'lm-mini bu-fonte', 'Conferido em: ' + n.conferido_em));
          ul.appendChild(li);
        });
        normas.appendChild(ul);
        M.substituir(lugar, [lac, normas, M.campo('Bloco', sel), corpo]);
        desenhar();
      });
  }

  root.LaiftBularioCalculo = { abrir: abrir };
})(typeof window !== 'undefined' ? window : globalThis);
