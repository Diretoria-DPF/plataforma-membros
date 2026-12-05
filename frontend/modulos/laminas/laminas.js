/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tela de Lâminas e célula: quiz de leitura de lâminas desenhadas (visões macro, micro e zoom; devolutiva com as pistas
// do microscópio e a origem no órgão) e célula eucariótica interativa (camadas, organelas clicáveis e perfil de cada
// uma). Regras em laminas-core.js; desenhos SVG próprios em laminas-desenho.js e celula-desenho.js. O estado fica na tela;
// só o placar da rodada concluída vai para o desempenho da conta (apiLearnSubmitQuizAttempt, módulo 'laminas', migração
// 059), uma vez por rodada (chave de idempotência). Sem sessão, nada é enviado. Só DOM seguro (createElement e textContent).
(function (root) {
  'use strict';

  var doc = root.document;
  var L = root.LaiftLaminas;
  var M = root.LaiftModulo;
  var LD = root.LaiftLaminasDesenho;
  var CD = root.LaiftCelulaDesenho;
  if (!L || !M || !LD || !CD) return;
  var el = M.el;
  var app = doc.getElementById('lm-app');
  var ROTULO_VISAO = { foto: 'Foto real', macro: 'Macro (órgão)', micro: 'Esquema (campo todo)', zoom: 'Esquema (detalhe)' };
  var F = root.LaiftLaminasFotos; // fotos reais de microscopia (opcional)
  function fotoDe(l) { return F ? F.foto(l.id) : null; }
  function visoesDe(l) { return (fotoDe(l) ? ['foto'] : []).concat(L.VISOES); }
  function visaoAtual(l) { var v = estado.visao || (fotoDe(l) ? 'foto' : 'micro'); return visoesDe(l).indexOf(v) >= 0 ? v : 'micro'; }

  var estado = { aba: 'quiz', rodada: null, indice: 0, respostas: [], visao: 'micro', respondida: null, escolha: '', celulaSel: null, camadas: L.CAMADAS.slice() };

  function novaRodada() {
    estado.rodada = L.montarRodada(Date.now().toString(36), 6);
    estado.indice = 0;
    estado.respostas = [];
    estado.visao = null;
    estado.respondida = null;
    estado.escolha = '';
    estado.chave = novaChave();
    estado.enviada = false;
  }

  function novaChave() {
    try { return root.crypto && typeof root.crypto.randomUUID === 'function' ? root.crypto.randomUUID() : null; } catch (e) { return null; }
  }

  /** Placar da rodada para o desempenho da conta: uma vez por rodada; falha ou falta de sessão ficam só na tela. */
  function registrarRodada(p) {
    if (estado.enviada || !p.total || !root.LaiftApi || typeof root.LaiftApi.call !== 'function') return;
    estado.enviada = true;
    var orgaos = [];
    estado.respostas.forEach(function (r) {
      var o = L.lamina(r.questao.lamina).orgao;
      if (orgaos.indexOf(o) === -1) orgaos.push(o);
    });
    var envio = { module: 'laminas', mode: 'estudo', correct: p.acertos, total: p.total, topics: orgaos };
    if (estado.chave) envio.idempotencyKey = estado.chave;
    root.LaiftApi.call('apiLearnSubmitQuizAttempt', envio);
  }

  // ------------------------------------------------------------ quiz
  function quiz() {
    if (!estado.rodada) novaRodada();
    var sec = el('section', 'lm-secao la-quiz');
    sec.setAttribute('aria-labelledby', 'la-q-titulo');
    var titulo = el('h2', '', 'Quiz de lâminas');
    titulo.id = 'la-q-titulo';
    sec.appendChild(titulo);

    if (estado.indice >= estado.rodada.length) {
      var p = L.pontuar(estado.respostas);
      registrarRodada(p);
      sec.appendChild(el('h3', '', 'Resultado da rodada'));
      sec.appendChild(el('p', 'la-nota', 'Você acertou ' + p.acertos + ' de ' + p.total + ' (' + p.percentual + '%).'));
      var ul = el('ul', 'la-revisao');
      estado.respostas.forEach(function (r) {
        var l = L.lamina(r.questao.lamina);
        var certa = r.escolha === r.questao.lamina;
        ul.appendChild(el('li', certa ? 'la-certa' : 'la-errada', (certa ? 'Acertou' : 'Errou') + ': ' + l.nome + ' (' + l.orgao + ')'));
      });
      sec.appendChild(ul);
      sec.appendChild(M.botao('Nova rodada', 'lm-btn', function () { novaRodada(); atualizar('titulo'); }));
      return sec;
    }

    var q = estado.rodada[estado.indice];
    var l = L.lamina(q.lamina);
    var resp = estado.respondida;
    var placar = estado.respostas.filter(function (r) { return r.escolha === r.questao.lamina; }).length;
    sec.appendChild(el('p', 'la-progresso', 'Lâmina ' + (estado.indice + 1) + ' de ' + estado.rodada.length + ' · acertos: ' + placar));

    var palco = el('div', 'la-palco');
    var quadro = el('figure', 'la-quadro');
    var visao = visaoAtual(l);
    if (visao === 'foto') {
      // Foto real: antes da resposta o crédito não traz o link da página (o endereço entregaria o nome do tecido).
      quadro = F.figura(fotoDe(l), { semPagina: !resp, legenda: !!resp, alt: 'Foto real de uma lâmina histológica vista ao microscópio' });
      quadro.classList.add('la-quadro');
    } else {
      var alt = visao === 'macro' ? 'Silhueta desenhada do órgão de onde vem a lâmina, com a região marcada' : 'Lâmina histológica desenhada em esquema, vista ao microscópio';
      quadro.appendChild(LD.desenharLamina(l, visao, alt));
      quadro.appendChild(el('figcaption', 'lm-mini', resp ? l.nome + ' · ' + l.orgao + ' · ' + l.coloracao + ', ' + l.aumento : l.coloracao + ' · ' + ROTULO_VISAO[visao]));
    }
    var visoes = el('div', 'lm-grupo-botoes la-visoes');
    visoes.setAttribute('role', 'group');
    visoes.setAttribute('aria-label', 'Nível de visão');
    visoesDe(l).forEach(function (v) {
      var b = M.botao(ROTULO_VISAO[v], 'lm-btn-sec', function () { estado.visao = v; atualizar('visoes'); });
      b.setAttribute('aria-pressed', String(v === visao));
      visoes.appendChild(b);
    });
    var esquerda = el('div', 'la-coluna');
    esquerda.appendChild(quadro);
    esquerda.appendChild(visoes);
    esquerda.appendChild(el('p', 'lm-mini', fotoDe(l) ? 'Dica: a Foto real é a lâmina como no microscópio; o Esquema simplifica e destaca as estruturas; o Macro mostra de qual órgão ela vem.' : 'Dica: o nível Macro mostra de qual órgão vem a lâmina; o Zoom aproxima o detalhe.'));

    var direita = el('div', 'la-coluna');
    var campos = el('fieldset', 'la-opcoes');
    campos.appendChild(el('legend', '', 'Que tecido é este?'));
    var correcao = resp ? L.corrigirQuestao(q, resp) : null;
    q.opcoes.forEach(function (id) {
      var rot = el('label', 'la-opcao');
      var inp = el('input');
      inp.type = 'radio'; inp.name = 'la-op'; inp.value = id; inp.checked = (resp || estado.escolha) === id; inp.disabled = !!resp;
      inp.addEventListener('change', function () { estado.escolha = id; });
      var texto = el('span', '', L.lamina(id).nome);
      rot.appendChild(inp);
      rot.appendChild(texto);
      if (correcao) {
        if (id === correcao.correta) { rot.classList.add('la-res-ok'); texto.appendChild(doc.createTextNode(' ')); texto.appendChild(el('span', 'la-selo la-selo-ok', 'Correta')); }
        else if (id === correcao.escolhida) { rot.classList.add('la-res-extra'); texto.appendChild(doc.createTextNode(' ')); texto.appendChild(el('span', 'la-selo la-selo-extra', 'Sua resposta')); }
      }
      campos.appendChild(rot);
    });
    direita.appendChild(campos);

    var saida = el('div', 'la-devolutiva');
    saida.setAttribute('role', 'status');
    saida.setAttribute('aria-live', 'polite');
    var msg = el('p', 'lm-mini');
    saida.appendChild(msg);
    if (correcao) {
      saida.appendChild(el('h3', '', correcao.acertou ? 'Certo!' : 'Não foi desta vez. A lâmina é: ' + l.nome));
      saida.appendChild(el('h4', '', 'Como reconhecer no microscópio'));
      var pistas = el('ul');
      correcao.pistas.forEach(function (x) { pistas.appendChild(el('li', '', x)); });
      saida.appendChild(pistas);
      saida.appendChild(el('h4', '', 'Visão macro: ' + l.orgao));
      saida.appendChild(el('p', '', correcao.macro));
      // CON-01: aviso de erro sobre esta lâmina para a diretoria (feedback já existente, pela plataforma).
      if (root.LaiftReviewSeal) {
        saida.appendChild(M.botao('Reportar erro', 'lm-btn-sec lm-reportar', function () {
          root.LaiftReviewSeal.report({ kind: 'lâmina', module: 'laminas', id: q.lamina, topic: l.nome, excerpt: correcao.pistas[0] || l.nome });
        }));
      }
    }
    direita.appendChild(saida);
    var acao = M.botao(resp ? (estado.indice + 1 >= estado.rodada.length ? 'Ver o resultado' : 'Próxima lâmina') : 'Responder', 'lm-btn la-acao', function () {
      if (!resp) {
        if (!estado.escolha) { msg.textContent = 'Escolha uma opção antes de responder.'; return; }
        estado.respondida = estado.escolha;
        estado.respostas.push({ questao: q, escolha: estado.escolha });
        atualizar('saida');
      } else {
        estado.indice += 1; estado.respondida = null; estado.escolha = ''; estado.visao = null;
        atualizar('titulo');
      }
    });
    direita.appendChild(acao);
    palco.appendChild(esquerda);
    palco.appendChild(direita);
    sec.appendChild(palco);
    sec.appendChild(el('p', 'lm-mini', L.AVISO_LAMINAS));
    return sec;
  }

  // ------------------------------------------------------------ célula
  function celula() {
    var sec = el('section', 'lm-secao la-celula');
    sec.setAttribute('aria-labelledby', 'la-c-titulo');
    var titulo = el('h2', '', 'Célula interativa');
    titulo.id = 'la-c-titulo';
    var nomes = { __geral: 'Desenho esquemático de uma célula animal; cada organela é um botão' };
    L.ORGANELAS.forEach(function (o) { nomes[o.id] = o.nome; });
    var d = CD.desenharCelula({ nomes: nomes });
    var grupos = d.grupos;

    var perfil = el('article', 'la-perfil');
    perfil.setAttribute('aria-live', 'polite');
    var camadasBox = el('fieldset', 'la-camadas');
    camadasBox.appendChild(el('legend', '', 'Camadas visíveis'));
    var lista = el('div', 'lm-grupo-botoes la-lista');
    lista.setAttribute('role', 'group');
    lista.setAttribute('aria-label', 'Organelas');

    function bloco(rot, txt) {
      var b = el('div', 'la-perfil-bloco');
      b.appendChild(el('h4', '', rot));
      b.appendChild(el('p', '', txt));
      return b;
    }
    function aplicar() {
      Object.keys(grupos).forEach(function (id) {
        var o = L.organela(id);
        var gr = grupos[id];
        gr.classList.toggle('la-oculta', estado.camadas.indexOf(o.camada) < 0);
        gr.classList.toggle('la-selecionada', estado.celulaSel === id);
        gr.setAttribute('aria-pressed', String(estado.celulaSel === id));
      });
      Array.prototype.forEach.call(lista.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === estado.celulaSel)); });
      var o = L.organela(estado.celulaSel);
      if (!o) { M.substituir(perfil, [el('h3', '', 'Perfil da organela'), el('p', 'lm-mini', 'Toque numa organela para ver o perfil.')]); return; }
      M.substituir(perfil, [el('h3', '', o.nome), el('p', 'lm-etiqueta', L.NOMES_CAMADAS[o.camada]), bloco('Estrutura', o.estrutura), bloco('Função', o.funcao), bloco('Bioquímica e biofísica', o.bioquimica)]);
    }
    function selecionar(id) {
      estado.celulaSel = id;
      var o = L.organela(id);
      if (estado.camadas.indexOf(o.camada) < 0) {
        estado.camadas.push(o.camada);
        Array.prototype.forEach.call(camadasBox.querySelectorAll('input'), function (c) { c.checked = estado.camadas.indexOf(c.value) >= 0; });
      }
      aplicar();
    }
    Object.keys(grupos).forEach(function (id) {
      grupos[id].addEventListener('click', function () { selecionar(id); });
      grupos[id].addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selecionar(id); }
        else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var v = L.vizinha(id, e.key === 'ArrowRight' ? 1 : -1, L.visiveis(estado.camadas));
          if (v && grupos[v.id]) grupos[v.id].focus();
        }
      });
    });
    L.ORGANELAS.forEach(function (o) {
      var b = M.botao(o.nome, 'lm-btn-sec la-chip', function () { selecionar(o.id); });
      b.dataset.id = o.id;
      lista.appendChild(b);
    });
    L.CAMADAS.forEach(function (c) {
      var lab = el('label', 'la-camada');
      var i = el('input');
      i.type = 'checkbox'; i.value = c; i.checked = estado.camadas.indexOf(c) >= 0;
      i.addEventListener('change', function () {
        if (i.checked) { if (estado.camadas.indexOf(c) < 0) estado.camadas.push(c); }
        else estado.camadas = estado.camadas.filter(function (x) { return x !== c; });
        aplicar();
      });
      lab.appendChild(i);
      lab.appendChild(el('span', '', L.NOMES_CAMADAS[c]));
      camadasBox.appendChild(lab);
    });
    var palco = el('div', 'la-palco la-palco-celula');
    var fig = el('figure', 'la-figura');
    fig.appendChild(d.raiz);
    fig.appendChild(el('figcaption', 'lm-mini', L.AVISO_CELULA));
    palco.appendChild(fig);
    palco.appendChild(perfil);
    [titulo, el('p', '', 'Toque numa organela no desenho, ou escolha na lista, para ver a estrutura, a função e a bioquímica e biofísica resumidas. Ligue e desligue as camadas para ver cada parte.'),
      palco, camadasBox, el('h3', '', 'Organelas'), lista].forEach(function (n) { sec.appendChild(n); });
    aplicar();
    return sec;
  }

  // Mapa do corpo (C1): leva à ficha da célula do sangue ou à organela na célula interativa, com a seleção pronta.
  var navMapa = {
    abrirSangue: function (id) {
      if (root.LaiftLaminasSangue && root.LaiftLaminasSangue.selecionar) root.LaiftLaminasSangue.selecionar(id);
      estado.aba = 'sangue';
      atualizar();
    },
    abrirOrganela: function (id) {
      estado.celulaSel = id;
      estado.aba = 'celula';
      atualizar();
    },
  };

  function conteudoDaAba() {
    if (estado.aba === 'quiz') return quiz();
    if (estado.aba === 'sangue' && root.LaiftLaminasSangue) return root.LaiftLaminasSangue.render();
    if (estado.aba === 'mapa' && root.LaiftLaminasMapa) return root.LaiftLaminasMapa.render(navMapa);
    return celula();
  }

  // ------------------------------------------------------------ página
  function atualizar(foco) {
    var abas = el('div', 'lm-grupo-botoes la-abas');
    abas.setAttribute('role', 'group');
    abas.setAttribute('aria-label', 'Lâminas e célula');
    var abasDisp = [['quiz', 'Quiz de lâminas'], ['celula', 'Célula interativa']];
    if (root.LaiftLaminasSangue) abasDisp.push(['sangue', 'Células do sangue']);
    if (root.LaiftLaminasMapa) abasDisp.push(['mapa', 'Mapa do corpo']);
    abasDisp.forEach(function (a) {
      var b = M.botao(a[1], 'lm-btn-sec', function () { estado.aba = a[0]; atualizar(); });
      b.setAttribute('aria-pressed', String(estado.aba === a[0]));
      b.dataset.aba = a[0];
      abas.appendChild(b);
    });
    var voltar = el('a', 'lm-btn-sec la-voltar-micro', '← Microscópio');
    voltar.href = '../microscopio/index.html';
    M.substituir(app, [
      voltar,
      M.cabecalho('Lâminas e célula', 'Treine a leitura de lâminas de tecidos com fotos reais de microscopia e esquemas, e explore uma célula com suas organelas.', 'Conteúdo educativo — fotos com crédito e licença aberta; esquemas desenhados aqui'),
      abas,
      conteudoDaAba(),
    ]);
    var n;
    if (foco === 'visoes') { n = app.querySelector('.la-visoes [aria-pressed="true"]'); if (n) n.focus(); }
    else if (foco === 'saida') { n = app.querySelector('.la-devolutiva'); if (n && n.scrollIntoView) n.scrollIntoView({ block: 'nearest' }); var ac = app.querySelector('.la-acao'); if (ac) ac.focus({ preventScroll: true }); }
    else if (foco === 'titulo') { n = app.querySelector('#la-q-titulo'); if (n && n.scrollIntoView) n.scrollIntoView({ block: 'start' }); }
  }

  if (F) F.carregar().then(function () { atualizar(); }); else atualizar();
  doc.title = 'Lâminas e célula · LAIFT';
})(typeof window !== 'undefined' ? window : globalThis);
