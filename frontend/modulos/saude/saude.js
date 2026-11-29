/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Tela da Saúde: atalhos oficiais (Meu SUS Digital, ANS, 136, 192, 188), guias de preparo da consulta e do exame e a
// agenda de lembretes guardada SÓ neste aparelho (localStorage, com "Apagar toda a agenda"). Regras em saude-core.js.
// Nada é enviado. Só DOM seguro (createElement e textContent).
(function (root) {
  'use strict';

  var doc = root.document;
  var S = root.LaiftSaude;
  var M = root.LaiftModulo;
  if (!S || !M) return;
  var el = M.el;
  var app = doc.getElementById('lm-app');
  var guiaAtual = 'consulta';
  var memoria = null; // reserva quando o navegador não deixa gravar

  // ------------------------------------------------------------ armazenamento (só no aparelho)
  function carregar() {
    try { return S.lerAgenda(root.localStorage.getItem(S.CHAVE)); } catch (e) { return memoria || []; }
  }
  function gravar(lista) {
    memoria = lista;
    try { root.localStorage.setItem(S.CHAVE, S.serializarAgenda(lista)); return true; } catch (e) { return false; }
  }
  function apagarTudo() {
    memoria = null;
    try { root.localStorage.removeItem(S.CHAVE); } catch (e) { /* sem armazenamento: nada a apagar */ }
  }
  function novoId() { return 'l' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

  // ------------------------------------------------------------ atalhos
  function secaoAtalhos() {
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-labelledby', 'sa-atalhos');
    var h = el('h2', '', 'Atalhos oficiais');
    h.id = 'sa-atalhos';
    var ul = el('ul', 'sa-atalhos');
    S.atalhos().forEach(function (a) {
      var li = el('li', 'sa-atalho' + (a.emergencia ? ' sa-atalho-emergencia' : ''));
      var link = el('a', 'sa-atalho-link', a.nome);
      link.href = S.enderecoAtalho(a);
      if (a.tipo === 'link') {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', a.nome + ' (abre em nova aba)');
      } else {
        link.setAttribute('aria-label', 'Ligar para ' + a.nome);
      }
      li.appendChild(link);
      li.appendChild(el('p', 'sa-atalho-desc', a.descricao));
      li.appendChild(el('span', 'lm-etiqueta', a.tipo === 'link' ? 'Site oficial' : 'Telefone'));
      ul.appendChild(li);
    });
    sec.appendChild(h);
    sec.appendChild(ul);
    return sec;
  }

  // ------------------------------------------------------------ guias
  function secaoGuias() {
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-labelledby', 'sa-guias');
    var h = el('h2', '', 'Guias de preparo');
    h.id = 'sa-guias';
    var seletor = el('div', 'lm-grupo-botoes');
    seletor.setAttribute('role', 'group');
    seletor.setAttribute('aria-label', 'Escolha o guia');
    var corpo = el('article', 'sa-guia');
    var rotulos = { consulta: 'Para a consulta', exame: 'Para o exame' };

    function desenhar() {
      var g = S.guia(guiaAtual);
      Array.prototype.forEach.call(seletor.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.guia === guiaAtual)); });
      M.limpar(corpo);
      corpo.appendChild(el('h3', '', g.titulo));
      corpo.appendChild(el('p', '', g.resumo));
      corpo.appendChild(el('h4', '', 'Etapas'));
      var ol = el('ol', 'sa-etapas');
      g.etapas.forEach(function (e) {
        var li = el('li');
        li.appendChild(el('strong', '', e.passo));
        li.appendChild(el('span', 'sa-porque', 'Por quê: ' + e.porque));
        ol.appendChild(li);
      });
      corpo.appendChild(ol);
      var colunas = el('div', 'sa-colunas');
      var levar = el('div');
      levar.appendChild(el('h4', '', 'O que levar'));
      var ul1 = el('ul', 'sa-levar');
      g.levar.forEach(function (x) { ul1.appendChild(el('li', '', x)); });
      levar.appendChild(ul1);
      var boas = el('div');
      boas.appendChild(el('h4', '', 'Boas práticas'));
      var ul2 = el('ul');
      g.boas_praticas.forEach(function (x) { ul2.appendChild(el('li', '', x)); });
      boas.appendChild(ul2);
      colunas.appendChild(levar);
      colunas.appendChild(boas);
      corpo.appendChild(colunas);
    }
    S.GUIAS.forEach(function (g) {
      var b = M.botao(rotulos[g.id] || g.titulo, 'lm-btn-sec', function () { guiaAtual = g.id; desenhar(); });
      b.dataset.guia = g.id;
      seletor.appendChild(b);
    });
    sec.appendChild(h);
    sec.appendChild(seletor);
    sec.appendChild(corpo);
    desenhar();
    return sec;
  }

  // ------------------------------------------------------------ agenda
  function secaoAgenda() {
    var sec = el('section', 'lm-secao');
    sec.setAttribute('aria-labelledby', 'sa-agenda');
    var h = el('h2', '', 'Agenda de lembretes');
    h.id = 'sa-agenda';
    var lista = carregar();
    var fmtData = function (iso) {
      try { return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')); } catch (e) { return iso; }
    };

    var form = el('form', 'sa-form');
    var titulo = el('input');
    titulo.type = 'text'; titulo.id = 'sa-titulo'; titulo.maxLength = S.MAX_TITULO; titulo.autocomplete = 'off'; titulo.placeholder = 'Ex.: Consulta na UBS';
    var data = el('input'); data.type = 'date'; data.id = 'sa-data';
    var hora = el('input'); hora.type = 'time'; hora.id = 'sa-hora';
    var enviar = el('button', 'lm-btn', 'Adicionar lembrete');
    enviar.type = 'submit';
    form.appendChild(M.campo('Título', titulo));
    form.appendChild(M.campo('Data', data));
    form.appendChild(M.campo('Hora', hora));
    form.appendChild(enviar);
    var msg = el('p', 'lm-status sa-msg');
    msg.setAttribute('role', 'status');
    msg.setAttribute('aria-live', 'polite');

    var hProx = el('h3', '', 'Próximos');
    var proximos = el('ul', 'sa-lembretes');
    var hPass = el('h3', '', 'Já passaram');
    var passados = el('ul', 'sa-lembretes sa-passados');
    var vazio = el('p', 'lm-mini', 'Nenhum lembrete ainda.');
    var apagar = M.botao('Apagar toda a agenda', 'lm-btn-perigo', function () {
      var D = root.LaiftDialog;
      var perguntar = D ? D.confirm('Apagar todos os lembretes deste aparelho? Não dá para desfazer.', { title: 'Apagar a agenda', okLabel: 'Sim, apagar tudo', cancelLabel: 'Cancelar' })
        : Promise.resolve(root.confirm('Apagar todos os lembretes deste aparelho? Não dá para desfazer.'));
      perguntar.then(function (sim) {
        if (!sim) { apagar.focus(); return; }
        apagarTudo();
        lista = [];
        msg.textContent = 'Agenda apagada deste aparelho.';
        desenhar();
        titulo.focus();
      });
    });
    apagar.id = 'sa-apagar';

    function item(l) {
      var li = el('li', 'sa-lembrete');
      var bloco = el('div', 'sa-lembrete-texto');
      bloco.appendChild(el('strong', '', l.titulo));
      bloco.appendChild(el('span', 'lm-mini', fmtData(l.data) + ' · ' + l.hora));
      var b = M.botao('Remover', 'lm-btn-sec', function () {
        lista = S.removerLembrete(lista, l.id);
        gravar(lista);
        msg.textContent = 'Lembrete removido.';
        desenhar();
      });
      b.setAttribute('aria-label', 'Remover: ' + l.titulo + ', ' + l.data + ' ' + l.hora);
      li.appendChild(bloco);
      li.appendChild(b);
      return li;
    }

    function desenhar() {
      var s = S.separarLembretes(lista, S.agoraLocal(new Date()));
      M.substituir(proximos, s.proximos.map(item));
      M.substituir(passados, s.passados.map(item));
      hProx.hidden = proximos.hidden = !s.proximos.length;
      hPass.hidden = passados.hidden = !s.passados.length;
      vazio.hidden = lista.length > 0;
      apagar.hidden = lista.length === 0;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = S.adicionarLembrete(lista, { titulo: titulo.value, data: data.value, hora: hora.value }, novoId());
      if (r.erros.length) { msg.textContent = r.erros.map(function (x) { return S.MENSAGEM_ERRO[x]; }).join(' '); return; }
      lista = r.lista;
      msg.textContent = gravar(lista) ? 'Lembrete guardado neste aparelho.' : 'Este navegador não deixou guardar: o lembrete vale só enquanto a página estiver aberta.';
      titulo.value = '';
      titulo.focus();
      desenhar();
    });

    [h, el('p', '', 'Anote o dia e a hora de uma consulta ou exame para não esquecer.'),
      el('p', 'sa-privacidade', 'Fica só neste aparelho, guardada no navegador; nada é enviado. Escreva apenas um título curto (por exemplo, Consulta na UBS), sem dados de saúde, nomes ou números de documento.'),
      form, msg, hProx, proximos, hPass, passados, vazio, apagar].forEach(function (n) { sec.appendChild(n); });
    desenhar();
    return sec;
  }

  M.substituir(app, [
    M.cabecalho('Saúde', 'Atalhos oficiais, guias para se preparar para a consulta e para o exame, e uma agenda de lembretes que fica só no seu aparelho.', 'Informação de organização, sem recomendação clínica'),
    el('p', 'sa-emergencia', 'Risco à vida? Ligue 192 (SAMU) agora. Não espere para abrir esta página.'),
    secaoAtalhos(),
    secaoGuias(),
    secaoAgenda(),
    el('p', 'lm-rodape', S.AVISO + ' Rascunho: revisar com farmacêutico.'),
  ]);
  doc.title = 'Saúde · LAIFT';
})(typeof window !== 'undefined' ? window : globalThis);
