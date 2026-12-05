/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * frontend/admin-extrator.js
 * Cartão "Extrator de dados" do painel admin de IA (docs/PLANO_EXTRATOR.md, X3; worker extratorService.js):
 *  - chaves de API por provedor (Groq, OpenRouter, Gemini, Workers AI): cadastrar, ligar/desligar, remover. A chave vai
 *    uma vez para o servidor, que a guarda cifrada; aqui só aparecem o provedor, os 4 últimos caracteres e o uso;
 *  - modelos gratuitos de cada provedor, como a última execução do extrator informou;
 *  - coletas: pedir (coleção, endereços opcionais e limite de páginas), acompanhar o status e cancelar o que está na fila.
 *
 * Pacote "admin" (lazy-bundles.js), chamado por admin-ai.js ao abrir o painel de IA (load) e no logout (reset). Nada de
 * innerHTML: todo nó nasce de App.h/App.text; todo dado do servidor entra como texto. A autorização real é do servidor
 * (só o papel admin); o cartão fica oculto para quem não tem a capacidade kb.reindex (só o admin).
 */
(function () {
  'use strict';

  var CARD_ID = 'admin-extrator-card';
  var STATUS_ID = 'msg-admin-extrator';
  var NOMES_PROVEDOR = { groq: 'Groq', openrouter: 'OpenRouter', gemini: 'Google Gemini', 'workers-ai': 'Cloudflare Workers AI' };
  var NOMES_COLECAO = { literatura: 'Literatura (artigos)', normas: 'Normas (gov.br, Anvisa, MS)', substancias: 'Substâncias (APIs científicas)' };
  var STATUS = { na_fila: 'Na fila', rodando: 'Coletando', concluido: 'Concluída', falhou: 'Falhou', cancelado: 'Cancelada' };

  var generation = 0;
  var appRef = null;
  var busy = false;

  // ---------- Funções puras (testadas em scripts/admin-extrator.test.mjs) ----------

  function num(v) {
    var n = Math.floor(Number(v));
    return isFinite(n) && n > 0 ? n : 0;
  }

  function plural(n, um, varios) {
    return n.toLocaleString('pt-BR') + ' ' + (n === 1 ? um : varios);
  }

  function nomeProvedor(p) { return NOMES_PROVEDOR[p] || String(p || ''); }

  function nomeColecao(c) { return NOMES_COLECAO[c] || String(c || ''); }

  function rotuloStatus(s) { return STATUS[s] || 'Desconhecido'; }

  /** "…WXYZ · 4 chamadas · 900 tokens · 1 erro" (sem a chave, que o servidor nunca devolve). */
  function linhaUso(c) {
    var partes = ['…' + String((c && c.final) || '').slice(-4)];
    partes.push(plural(num(c && c.chamadas), 'chamada', 'chamadas'));
    partes.push(plural(num(c && c.tokens), 'token', 'tokens'));
    if (num(c && c.erros)) partes.push(plural(num(c.erros), 'erro', 'erros'));
    return partes.join(' · ');
  }

  /** Resumo do resultado de uma coleta (contagens do Actions; a mensagem de falha é texto do servidor). */
  function resumoPedido(p) {
    var r = (p && p.resultado) || null;
    if (!r) return '';
    var partes = [plural(num(r.ok), 'item guardado', 'itens guardados')];
    if (num(r.pulados)) partes.push(plural(num(r.pulados), 'sem mudança', 'sem mudança'));
    if (num(r.bloqueados)) partes.push(plural(num(r.bloqueados), 'bloqueado', 'bloqueados'));
    if (num(r.erros)) partes.push(plural(num(r.erros), 'erro', 'erros'));
    return partes.join(' · ') + (r.mensagem ? ' (' + String(r.mensagem).slice(0, 300) + ')' : '');
  }

  /** Endereços do campo de texto: um por linha (ou separados por vírgula/espaço), sem repetidos. */
  function lerUrls(textoCampo) {
    var vistos = [];
    String(textoCampo || '').split(/[\s,]+/).forEach(function (u) {
      if (u && vistos.indexOf(u) === -1) vistos.push(u);
    });
    return vistos;
  }

  // ---------- DOM ----------

  function App() { return appRef || window.App; }
  function $(id) { return document.getElementById(id); }
  function token() {
    var s = App() && App().getState ? App().getState() : null;
    return s && s.sessionToken;
  }
  function allowed() {
    var roles = window.LaiftRoles;
    return !roles || roles.has('kb.reindex'); // capacidade só do admin, como no servidor
  }
  function status(msg, kind) { if (App()) App().setStatus(STATUS_ID, msg, kind); }

  function campo(rotulo, id, controle) {
    controle.id = id;
    var l = App().h('label', { for: id }, [rotulo]);
    l.appendChild(controle);
    return l;
  }

  function campoMarcar(rotulo, id, controle) {
    controle.id = id;
    return App().h('label', { for: id, className: 'extrator-marcar' }, [controle, ' ' + rotulo]);
  }

  function botao(texto, classe, onclick, extra) {
    var attrs = { type: 'button', className: classe, onclick: onclick };
    Object.keys(extra || {}).forEach(function (k) { attrs[k] = extra[k]; });
    return App().h('button', attrs, [texto]);
  }

  function secaoChaves(res) {
    var h = App().h;
    var text = App().text;
    var lista = h('ul', { className: 'extrator-lista' }, []);
    var porProvedor = {};
    (res.chaves || []).forEach(function (c) { (porProvedor[c.provedor] = porProvedor[c.provedor] || []).push(c); });
    (res.provedores || []).forEach(function (p) {
      (porProvedor[p] || []).forEach(function (c) {
        var acoes = h('div', { className: 'extrator-acoes' }, [
          botao(c.ativa ? 'Desligar' : 'Ligar', 'secondary', function () { alterar(c.id, c.ativa ? 'desligar' : 'ligar'); }, { 'aria-label': (c.ativa ? 'Desligar' : 'Ligar') + ' a chave ' + nomeProvedor(p) + ' terminada em ' + c.final }),
          botao('Remover', 'secondary', function () { confirmarRemocao(c); }, { 'aria-label': 'Remover a chave ' + nomeProvedor(p) + ' terminada em ' + c.final }),
        ]);
        lista.appendChild(h('li', { className: 'extrator-item' + (c.ativa ? '' : ' extrator-item-desligada') }, [
          h('div', {}, [
            text('strong', nomeProvedor(p)),
            text('span', ' ' + linhaUso(c) + (c.ativa ? '' : ' · desligada'), { className: 'muted' }),
          ]),
          acoes,
        ]));
      });
    });
    var corpo = [text('h3', 'Chaves de API')];
    if (!lista.childNodes.length) corpo.push(text('p', 'Nenhuma chave cadastrada aqui. O extrator usa as chaves dos segredos do GitHub.', { className: 'muted' }));
    else corpo.push(lista);
    if (res.cadastroLigado) {
      var sel = h('select', {}, (res.provedores || []).map(function (p) { return h('option', { value: p }, [nomeProvedor(p)]); }));
      var chave = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', maxlength: '400', placeholder: 'Cole a chave aqui' }, []);
      corpo.push(h('form', { className: 'extrator-form', novalidate: 'novalidate', onsubmit: function (e) { e.preventDefault(); adicionar(sel.value, chave); } }, [
        campo('Provedor', 'extrator-provedor', sel),
        campo('Chave', 'extrator-chave', chave),
        h('button', { type: 'submit', className: 'admin-btn' }, ['Adicionar chave']),
      ]));
      corpo.push(text('p', 'A chave fica cifrada no servidor; depois de salva, só os 4 últimos caracteres aparecem. As chaves entram em rodízio igual com as dos segredos do GitHub.', { className: 'muted' }));
    } else {
      corpo.push(text('p', 'O cadastro de chaves pelo painel começa a funcionar quando o segredo EXTRATOR_CHAVES_SEGREDO estiver configurado no servidor.', { className: 'muted' }));
    }
    return h('div', { className: 'extrator-secao' }, corpo);
  }

  function secaoModelos(res) {
    var h = App().h;
    var text = App().text;
    var m = res.modelos || {};
    var provs = Object.keys(m).filter(function (p) { return Array.isArray(m[p]) && m[p].length; });
    var corpo = [text('h3', 'Modelos gratuitos')];
    if (!provs.length) {
      corpo.push(text('p', 'A lista aparece depois da primeira coleta feita pelo extrator.', { className: 'muted' }));
    } else {
      provs.forEach(function (p) {
        corpo.push(h('details', { className: 'extrator-modelos' }, [
          text('summary', nomeProvedor(p) + ' (' + plural(m[p].length, 'modelo', 'modelos') + ')'),
          h('ul', {}, m[p].map(function (id) { return text('li', id); })),
        ]));
      });
      if (res.modelosEm) corpo.push(text('p', 'Atualizado em ' + App().formatDate(res.modelosEm) + '.', { className: 'muted' }));
    }
    return h('div', { className: 'extrator-secao' }, corpo);
  }

  function secaoColetas(res) {
    var h = App().h;
    var text = App().text;
    var sel = h('select', {}, (res.colecoes || []).map(function (c) { return h('option', { value: c }, [nomeColecao(c)]); }));
    var urls = h('textarea', { rows: '3', maxlength: '25000', placeholder: 'https://… (um por linha; vazio = fontes da coleção)' }, []);
    var limite = h('input', { type: 'number', min: '1', max: '500', step: '1', value: '50' }, []);
    var agente = h('input', { type: 'checkbox' }, []);
    var corpo = [
      text('h3', 'Coletas'),
      h('form', { className: 'extrator-form', novalidate: 'novalidate', onsubmit: function (e) { e.preventDefault(); pedir(sel.value, urls, limite, agente); } }, [
        campo('Coleção', 'extrator-colecao', sel),
        campo('Endereços (opcional)', 'extrator-urls', urls),
        campo('Limite de páginas', 'extrator-limite', limite),
        campoMarcar('Seguir os links das páginas (a IA escolhe os mais úteis, no mesmo site)', 'extrator-agente', agente),
        h('button', { type: 'submit', className: 'admin-btn' }, ['Pedir coleta']),
      ]),
      text('p', res.actionsLigado
        ? 'O extrator confere a fila a cada 3 horas, respeita os limites de cada site e guarda o resultado compacto. Texto escrito pela IA só vai para a plataforma depois da revisão da Diretoria.'
        : 'Os pedidos ficam guardados na fila; o extrator passa a buscá-los quando o token EXTRATOR_TOKEN estiver configurado no servidor e no GitHub.', { className: 'muted' }),
    ];
    var pedidos = res.pedidos || [];
    if (pedidos.length) {
      corpo.push(h('ul', { className: 'extrator-lista' }, pedidos.map(function (p) {
        var info = [text('strong', '#' + p.id + ' · ' + nomeColecao(p.colecao)), text('span', ' ' + rotuloStatus(p.status) + ' · ' + App().formatDate(p.criadoEm), { className: 'muted' })];
        var resumo = resumoPedido(p);
        if (resumo) info.push(text('p', resumo, { className: 'muted extrator-resumo' }));
        if (p.agente) info.push(text('p', 'Seguindo links (agente)', { className: 'muted extrator-resumo' }));
        if (p.urls && p.urls.length) info.push(text('p', plural(p.urls.length, 'endereço', 'endereços') + ' · até ' + plural(num(p.limite), 'página', 'páginas'), { className: 'muted extrator-resumo' }));
        var linha = [h('div', {}, info)];
        if (p.status === 'na_fila') linha.push(h('div', { className: 'extrator-acoes' }, [botao('Cancelar', 'secondary', function () { cancelar(p.id); }, { 'aria-label': 'Cancelar o pedido ' + p.id })]));
        return h('li', { className: 'extrator-item' }, linha);
      })));
    }
    return h('div', { className: 'extrator-secao' }, corpo);
  }

  /** Estilo do cartão: arquivo próprio, carregado uma vez (fora do shell; CSP: só 'self'). */
  function garantirCss() {
    if (document.querySelector('link[data-admin-extrator]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'admin-extrator.css';
    link.setAttribute('data-admin-extrator', '');
    document.head.appendChild(link);
  }

  function cartao() {
    var card = $(CARD_ID);
    if (card) return card;
    garantirCss();
    var panel = $('panel-admin-ai');
    if (!panel) return null;
    var h = App().h;
    card = h('div', { className: 'card', id: CARD_ID, 'data-cap': 'kb.reindex' }, [
      h('div', { className: 'ai-admin-head' }, [
        h('h2', { id: 'h-admin-extrator' }, ['Extrator de dados']),
        botao('Atualizar', 'secondary', function () { load(null); }),
      ]),
      App().text('p', 'Coleta informações de APIs científicas, sites públicos e artigos para as bases da plataforma, com rodízio entre as chaves de IA.', { className: 'muted' }),
      h('div', { id: STATUS_ID, className: 'status-msg', role: 'status', 'aria-live': 'polite' }, []),
      h('div', { id: 'admin-extrator' }, []),
    ]);
    panel.appendChild(card);
    return card;
  }

  function render(res) {
    var box = $('admin-extrator');
    if (!box) return;
    App().clearEl(box);
    box.appendChild(secaoChaves(res));
    box.appendChild(secaoModelos(res));
    box.appendChild(secaoColetas(res));
    box.removeAttribute('aria-busy');
  }

  function acao(nome, input, ok) {
    if (busy || !token()) return;
    busy = true;
    var mine = generation;
    App().callApi(nome, token(), input).then(function (res) {
      busy = false;
      if (mine !== generation) return;
      if (!res || res.success !== true) { status((res && res.message) || 'Não foi possível concluir agora. Tente de novo.', 'error'); return; }
      status(ok, 'success');
      load(null, true);
    });
  }

  function adicionar(provedor, campoChave) {
    var chave = String(campoChave.value || '').trim();
    if (!chave) { status('Cole a chave antes de adicionar.', 'error'); campoChave.focus(); return; }
    campoChave.value = ''; // a chave não fica na tela nem no campo depois do envio
    acao('apiAdminExtratorAdicionarChave', { provedor: provedor, chave: chave }, 'Chave adicionada.');
  }

  function alterar(id, acaoNome) {
    acao('apiAdminExtratorAlterarChave', { id: id, acao: acaoNome }, acaoNome === 'ligar' ? 'Chave ligada.' : 'Chave desligada.');
  }

  function confirmarRemocao(c) {
    App().openConfirm('Remover a chave ' + nomeProvedor(c.provedor) + ' terminada em ' + c.final + '? O extrator deixa de usá-la na próxima coleta.', function () {
      acao('apiAdminExtratorAlterarChave', { id: c.id, acao: 'remover' }, 'Chave removida.');
    });
  }

  function pedir(colecao, campoUrls, campoLimite, campoAgente) {
    acao('apiAdminExtratorPedir', { colecao: colecao, urls: lerUrls(campoUrls.value), limite: Number(campoLimite.value) || 50, agente: !!campoAgente.checked }, 'Coleta pedida: entra na próxima execução do extrator.');
  }

  function cancelar(id) {
    acao('apiAdminExtratorCancelar', { id: id }, 'Pedido cancelado.');
  }

  /** Abre o cartão no painel de IA (só para o admin) e busca o estado. manterStatus: não apaga a última mensagem. */
  function load(app, manterStatus) {
    if (app) appRef = app;
    if (!App() || !token()) return;
    var card = cartao();
    if (!card) return;
    card.classList.toggle('hidden', !allowed());
    if (!allowed()) return;
    var mine = ++generation;
    var box = $('admin-extrator');
    if (box) box.setAttribute('aria-busy', 'true');
    if (!manterStatus) status('', null);
    App().callApi('apiAdminExtratorPainel', token()).then(function (res) {
      if (mine !== generation) return;
      if (!res || res.success !== true) {
        if (box) box.removeAttribute('aria-busy');
        status((res && res.message) || 'Não foi possível carregar o extrator.', 'error');
        return;
      }
      render(res);
    });
  }

  function reset() {
    generation++;
    busy = false;
    var box = $('admin-extrator');
    if (box && App()) App().clearEl(box);
    status('', null);
    appRef = null;
  }

  var api = { load: load, reset: reset };
  var puras = { linhaUso: linhaUso, resumoPedido: resumoPedido, lerUrls: lerUrls, rotuloStatus: rotuloStatus, nomeProvedor: nomeProvedor, nomeColecao: nomeColecao };
  if (typeof module !== 'undefined' && module.exports) module.exports = Object.assign({}, api, puras);
  else window.LaiftAdminExtrator = api;
})();
