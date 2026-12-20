/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Entrada v2 (flag entrada_v2_enabled): tela de abertura para quem ainda não entrou: frase, Entrar,
// Criar conta, bancada ilustrada (bancada.js) cujos objetos abrem uma atividade curta (entrada-atividades.js) e uma folha
// com as abas Entrar e Criar conta. A folha NÃO tem formulários próprios: ela recebe os MESMOS elementos do index.html
// (#form-login, #form-login-mfa, #form-register, mensagens, caixas de senha e de termos), então app.js,
// mfa.js, entrada.js e resend-confirmation.js seguem funcionando sem mudança. Ao desligar a flag, tudo
// volta ao lugar de origem. Pacote sob demanda (lazy-bundles.js, "entradaV2"): só baixa com a flag ligada
// e sem sessão. Sem HTML montado por texto nem script inline (CSP). Expõe window.LaiftEntradaV2 { mount, reset }.
(function (root) {
  'use strict';

  var FLAG_ATTR = 'data-flag-entrada-v2-enabled';
  var CSS_HREF = 'entrada-v2.css';
  var ANIM_MS = 300;
  var FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
  var ABAS = ['entrar', 'criar'];
  var TEXTOS_ABA = {
    entrar: { titulo: 'Entrar', apoio: '' },
    criar: { titulo: 'Criar conta', apoio: 'Sua conta começa como visitante. Confirme o e-mail para entrar.' },
  };
  var CHAVE_ORDEM = 'laift-bancada-entrada';
  var CHAVE_FOLHAS = 'laift-folhas-paradas';
  // Bancada (opção B escolhida pelo dono, 2026-12-20): cada objeto abre uma atividade que funciona sem conta.
  var OBJETOS = [
    { id: 'questoes', rotulo: 'Questões', titulo: 'Teste o que você sabe', texto: '240 questões de farmacologia e 240 de toxicologia, com explicação em cada uma.' },
    { id: 'casos', rotulo: 'Casos', titulo: 'Decida como no plantão', texto: 'Casos clínicos simulados para treinar raciocínio e conduta.' },
    { id: 'laboratorio', rotulo: 'Laboratório', titulo: 'Mexa e veja o que acontece', texto: 'Bancada virtual com ensaios, reagentes e missões guiadas.' },
    { id: 'moleculas', rotulo: 'Moléculas', titulo: 'Gire e explore', texto: 'Moléculas e anatomia em 3D, com as vias e os alvos dos fármacos.' },
  ];
  var OBJETO_INICIAL = 'laboratorio';
  var EXPLORAR = [['Blog', '/blog'], ['Biblioteca', '/biblioteca'], ['Processo seletivo', '/processo-seletivo']];
  var LINKS = [['Termos', '/termos'], ['Privacidade', '/privacidade'], ['Créditos e licenças', '/licencas']];

  // ---------------------------------------------------------------------------
  // Lógica pura (testada em Node)
  // ---------------------------------------------------------------------------

  /** Índice da aba depois de uma tecla (setas, Home, End); -1 se a tecla não move a seleção. */
  function abaPorTecla(tecla, atual, total) {
    if (!total) return -1;
    if (tecla === 'ArrowRight') return (atual + 1) % total;
    if (tecla === 'ArrowLeft') return (atual - 1 + total) % total;
    if (tecla === 'Home') return 0;
    if (tecla === 'End') return total - 1;
    return -1;
  }

  /** Foco preso na folha: índice a focar quando Tab sairia dela (ou -1 para deixar o navegador seguir). */
  function armadilha(total, atual, voltar) {
    if (!total) return -1;
    if (atual < 0) return voltar ? total - 1 : 0;
    if (!voltar && atual === total - 1) return 0;
    if (voltar && atual === 0) return total - 1;
    return -1;
  }

  /** Aba pedida pelo endereço (#entrar, #inscricao, #cadastro); null se não for um deles. */
  function abaDaHash(hash) {
    if (hash === '#entrar' || hash === '#inscricao') return 'entrar';
    if (hash === '#cadastro') return 'criar';
    return null;
  }

  // ---------------------------------------------------------------------------
  // Construção da tela (createElement + textContent)
  // ---------------------------------------------------------------------------

  function no(doc, tag, classe, texto) {
    var el = doc.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined && texto !== null) el.textContent = texto;
    return el;
  }

  function botao(doc, classe, texto, aba) {
    var b = no(doc, 'button', classe, texto);
    b.type = 'button';
    if (aba) b.setAttribute('data-ev2-abrir', aba);
    return b;
  }

  function construirHeroi(doc) {
    var heroi = no(doc, 'header', 'ev2-heroi');
    var wrap = no(doc, 'div', 'ev2-wrap');
    var topo = no(doc, 'div', 'ev2-topo');
    var logo = no(doc, 'img', 'ev2-logo');
    logo.src = 'modulos/cracha/laift-marca-200.webp';
    logo.alt = ''; // decorativo: a marca está ao lado
    logo.width = 44;
    logo.height = 44;
    topo.appendChild(logo);
    topo.appendChild(no(doc, 'span', 'ev2-marca', 'LAIFT'));
    topo.appendChild(botao(doc, 'ev2-btn ev2-btn--sec', 'Entrar', 'entrar'));
    wrap.appendChild(topo);
    var h1 = no(doc, 'h1', null, 'LAIFT · Estudo e prática em farmacologia e toxicologia.');
    h1.id = 'ev2-h1';
    wrap.appendChild(h1);
    // Texto visível com a marca por extenso: a entrada v2 esconde o bloco "O que é a LAIFT" da entrada comum.
    wrap.appendChild(no(doc, 'p', 'ev2-sobre', 'A LAIFT é a Liga Acadêmica Interdisciplinar de Farmacologia e Toxicologia da UNINASSAU Salvador, para estudantes da saúde.'));
    var ctas = no(doc, 'div', 'ev2-ctas');
    ctas.appendChild(botao(doc, 'ev2-btn ev2-btn--pri', 'Criar conta', 'criar'));
    var liga = no(doc, 'a', 'ev2-btn ev2-btn--sec', 'Conheça a LAIFT');
    liga.href = '/liga';
    ctas.appendChild(liga);
    wrap.appendChild(ctas);
    heroi.appendChild(wrap);
    return heroi;
  }

  function construirAtividade(doc) {
    var secao = no(doc, 'section', 'ev2-wrap ev2-atividade');
    secao.setAttribute('aria-label', 'Experimente sem conta');
    var fala = no(doc, 'div', 'ev2-fala');
    fala.appendChild(no(doc, 'p', 'ev2-fala__titulo'));
    fala.appendChild(no(doc, 'p', 'ev2-fala__texto'));
    secao.appendChild(fala);
    secao.appendChild(no(doc, 'div', 'ev2-jogo'));
    secao.appendChild(botao(doc, 'ev2-btn ev2-btn--mais', 'Criar conta para continuar', 'criar'));
    return secao;
  }

  function mostrarAtividade(doc, secao, id) {
    var objeto = OBJETOS.filter(function (o) { return o.id === id; })[0];
    secao.setAttribute('data-objeto', id);
    secao.querySelector('.ev2-fala__titulo').textContent = objeto.titulo;
    secao.querySelector('.ev2-fala__texto').textContent = objeto.texto;
    root.LaiftAtividades.mostrar(doc, secao.querySelector('.ev2-jogo'), id);
  }

  function construirBancada(doc, secao) {
    var pronta = false;
    var bancada = root.LaiftBancada.criar(doc, {
      chave: CHAVE_ORDEM,
      rotulo: 'Bancada: escolha um objeto para experimentar',
      itens: OBJETOS.map(function (o) { return { id: o.id, rotulo: o.rotulo, arte: 'icons/bancada-' + o.id + '.svg' }; }),
      aoEscolher: function (id) {
        mostrarAtividade(doc, secao, id);
        if (pronta) secao.querySelector('.ev2-jogo').scrollIntoView({ block: 'nearest', behavior: reduzMovimento(doc.defaultView || root) ? 'auto' : 'smooth' });
      },
    });
    bancada.escolher(OBJETO_INICIAL);
    pronta = true;
    return bancada.el;
  }

  /** Botão de parar as folhas: movimento contínuo precisa de um controle visível (WCAG 2.2.2). */
  function construirPararFolhas(doc) {
    var win = doc.defaultView || root;
    var html = doc.documentElement;
    var b = botao(doc, 'ev2-folhas', '');
    function aplicar(paradas) {
      html.classList.toggle('folhas-paradas', paradas);
      b.textContent = paradas ? 'Mostrar folhas' : 'Parar folhas';
    }
    var salvo = false;
    try { salvo = win.localStorage.getItem(CHAVE_FOLHAS) === '1'; } catch (e) { /* sem armazenamento */ }
    aplicar(salvo);
    b.addEventListener('click', function () {
      var paradas = !html.classList.contains('folhas-paradas');
      aplicar(paradas);
      try { win.localStorage.setItem(CHAVE_FOLHAS, paradas ? '1' : '0'); } catch (e) { /* vale só nesta visita */ }
    });
    return b;
  }

  function construirRodape(doc) {
    var rodape = no(doc, 'footer', 'ev2-wrap ev2-rodape');
    var nav = no(doc, 'nav');
    nav.setAttribute('aria-label', 'Blog, Biblioteca, processo seletivo, termos e licenças');
    EXPLORAR.concat(LINKS).forEach(function (par) {
      var a = no(doc, 'a', null, par[0]);
      a.href = par[1];
      nav.appendChild(a);
    });
    if (!reduzMovimento(doc.defaultView || root)) nav.appendChild(construirPararFolhas(doc));
    rodape.appendChild(nav);
    return rodape;
  }

  function construirPagina(doc) {
    var pagina = no(doc, 'div', 'ev2');
    var aviso = no(doc, 'p', 'ev2-aviso');
    aviso.setAttribute('role', 'status');
    aviso.hidden = true;
    pagina.appendChild(aviso);
    var heroi = construirHeroi(doc);
    var secao = construirAtividade(doc);
    heroi.appendChild(construirBancada(doc, secao));
    pagina.appendChild(heroi);
    pagina.appendChild(secao);
    pagina.appendChild(construirRodape(doc));
    return pagina;
  }

  function construirAbas(doc) {
    var lista = no(doc, 'div', 'ev2-abas');
    lista.setAttribute('role', 'tablist');
    lista.setAttribute('aria-label', 'Entrar ou criar conta');
    ABAS.forEach(function (aba) {
      var b = no(doc, 'button', null, aba === 'entrar' ? 'Entrar' : 'Criar conta');
      b.type = 'button';
      b.id = 'ev2-aba-' + aba;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'ev2-painel-' + aba);
      b.setAttribute('data-ev2-aba', aba);
      lista.appendChild(b);
    });
    return lista;
  }

  function construirFolha(doc) {
    var folha = no(doc, 'section', 'ev2-folha');
    folha.id = 'ev2-folha';
    folha.hidden = true;
    folha.tabIndex = -1;
    folha.setAttribute('role', 'dialog');
    folha.setAttribute('aria-modal', 'true');
    folha.setAttribute('aria-labelledby', 'ev2-titulo');
    folha.appendChild(no(doc, 'div', 'ev2-alca')).setAttribute('aria-hidden', 'true');
    var cab = no(doc, 'div', 'ev2-folha-cab');
    var titulo = no(doc, 'h2', null, TEXTOS_ABA.entrar.titulo);
    titulo.id = 'ev2-titulo';
    cab.appendChild(titulo);
    var fechar = botao(doc, 'ev2-fechar', '×');
    fechar.setAttribute('aria-label', 'Fechar');
    fechar.setAttribute('data-ev2-fechar', '1');
    cab.appendChild(fechar);
    folha.appendChild(cab);
    folha.appendChild(no(doc, 'p', 'ev2-apoio')).hidden = true;
    folha.appendChild(construirAbas(doc));
    ABAS.forEach(function (aba) {
      var painel = no(doc, 'div', 'ev2-painel');
      painel.id = 'ev2-painel-' + aba;
      painel.setAttribute('role', 'tabpanel');
      painel.setAttribute('aria-labelledby', 'ev2-aba-' + aba);
      painel.hidden = aba !== 'entrar';
      folha.appendChild(painel);
    });
    var agora = botao(doc, 'ev2-agora-nao', 'Agora não, continuar navegando');
    agora.setAttribute('data-ev2-fechar', '1');
    folha.appendChild(agora);
    return folha;
  }

  // ---------------------------------------------------------------------------
  // Montagem: move os elementos de autenticação para a folha e devolve ao desligar
  // ---------------------------------------------------------------------------

  var IDS_ENTRAR = ['login-inscricao-aviso', 'form-login', 'form-login-mfa', 'msg-login'];
  var IDS_CRIAR = ['form-register', 'msg-register'];

  function localizar(doc) {
    var tela = doc.getElementById('screen-welcome');
    var casca = doc.getElementById('public-shell');
    if (!tela || !casca) return null;
    var ids = IDS_ENTRAR.concat(IDS_CRIAR);
    for (var i = 0; i < ids.length; i++) if (!doc.getElementById(ids[i])) return null;
    return { tela: tela, casca: casca, registro: doc.getElementById('screen-register') };
  }

  function mover(doc, ids, destino, movidos) {
    ids.forEach(function (id) {
      var el = doc.getElementById(id);
      movidos.push({ el: el, pai: el.parentNode, proximo: el.nextSibling });
      destino.appendChild(el);
    });
  }

  function devolver(movidos) {
    for (var i = movidos.length - 1; i >= 0; i--) movidos[i].pai.insertBefore(movidos[i].el, movidos[i].proximo);
  }

  function garantirEstilos(doc) {
    if (doc.querySelector('link[data-entrada-v2-css]')) return;
    var link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = CSS_HREF;
    link.setAttribute('data-entrada-v2-css', '1');
    doc.head.appendChild(link);
  }

  function reduzMovimento(win) {
    return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function visiveis(folha) {
    return Array.prototype.filter.call(folha.querySelectorAll(FOCAVEIS), function (el) {
      return el.getClientRects().length > 0;
    });
  }

  function criar(doc, partes) {
    var win = doc.defaultView || root;
    var movidos = [];
    var html = doc.documentElement;
    var pagina = construirPagina(doc);
    var folha = construirFolha(doc);
    var veu = no(doc, 'div', 'ev2-veu');
    var aberta = false;
    var gatilho = null;
    var abaAtual = 'entrar';
    var timer = null;
    var vivo = true;
    var observadores = [];

    function aba(nome) { return doc.getElementById('ev2-aba-' + nome); }

    function selecionar(nome) {
      abaAtual = nome;
      ABAS.forEach(function (n) {
        var ativa = n === nome;
        aba(n).setAttribute('aria-selected', String(ativa));
        aba(n).tabIndex = ativa ? 0 : -1;
        doc.getElementById('ev2-painel-' + n).hidden = !ativa;
      });
      doc.getElementById('ev2-titulo').textContent = TEXTOS_ABA[nome].titulo;
      var apoio = folha.querySelector('.ev2-apoio');
      apoio.textContent = TEXTOS_ABA[nome].apoio;
      apoio.hidden = !TEXTOS_ABA[nome].apoio;
    }

    function travar(sim) {
      html.classList.toggle('ev2-travado', sim);
      if (sim) pagina.setAttribute('inert', ''); else pagina.removeAttribute('inert');
    }

    function abrir(nome, origem) {
      if (!vivo) return;
      selecionar(ABAS.indexOf(nome) >= 0 ? nome : 'entrar');
      if (aberta) return;
      aberta = true;
      gatilho = origem || doc.activeElement;
      win.clearTimeout(timer);
      folha.hidden = false;
      veu.hidden = false;
      travar(true);
      sincronizarAviso();
      win.requestAnimationFrame(function () {
        folha.classList.add('ev2-on');
        veu.classList.add('ev2-on');
      });
      aba(abaAtual).focus({ preventScroll: true });
    }

    function fechar(devolverFoco) {
      if (!aberta) return;
      aberta = false;
      folha.classList.remove('ev2-on');
      veu.classList.remove('ev2-on');
      travar(false);
      var concluir = function () { if (!aberta) { folha.hidden = true; veu.hidden = true; } };
      if (reduzMovimento(win)) concluir(); else timer = win.setTimeout(concluir, ANIM_MS);
      if (devolverFoco !== false && gatilho && gatilho.isConnected && gatilho.getClientRects().length) gatilho.focus({ preventScroll: true });
      gatilho = null;
      sincronizarAviso();
    }

    /** Mensagens de #msg-login (confirmação de e-mail, sessão salva etc.) aparecem na página quando a folha está fechada. */
    function sincronizarAviso() {
      var msg = doc.getElementById('msg-login');
      var banner = pagina.querySelector('.ev2-aviso');
      var texto = msg ? (msg.textContent || '').trim() : '';
      banner.textContent = texto;
      banner.hidden = !texto || aberta;
    }

    function aoNavegarDaFolha(ev) {
      if (ev.target.closest && ev.target.closest('[data-nav]')) fechar(false);
    }

    function aoTeclar(ev) {
      if (!aberta) return;
      if (ev.key === 'Escape') { ev.preventDefault(); fechar(); return; }
      if (ev.key !== 'Tab') return;
      var lista = visiveis(folha);
      var alvo = armadilha(lista.length, lista.indexOf(doc.activeElement), ev.shiftKey);
      if (alvo >= 0) { ev.preventDefault(); lista[alvo].focus(); }
    }

    function aoTeclarAba(ev) {
      var destino = abaPorTecla(ev.key, ABAS.indexOf(abaAtual), ABAS.length);
      if (destino < 0) return;
      ev.preventDefault();
      selecionar(ABAS[destino]);
      aba(ABAS[destino]).focus();
    }

    function aoClicarPagina(ev) {
      var gatilhoAbrir = ev.target.closest('[data-ev2-abrir]');
      if (gatilhoAbrir) { abrir(gatilhoAbrir.getAttribute('data-ev2-abrir'), gatilhoAbrir); return; }
    }

    function observar(alvo, opcoes, fn) {
      if (!alvo || !win.MutationObserver) return;
      var obs = new win.MutationObserver(fn);
      obs.observe(alvo, opcoes);
      observadores.push(obs);
    }

    /** O app pede "Criar conta" (hash #cadastro, botão do aviso do processo seletivo): a folha assume. */
    function interceptarCadastro() {
      if (!partes.registro || partes.registro.classList.contains('hidden')) return;
      partes.registro.classList.add('hidden');
      partes.tela.classList.remove('hidden');
      abrir('criar');
    }

    function aoMudarHash() {
      var nome = abaDaHash(win.location.hash);
      if (nome) abrir(nome);
    }

    function iniciarEntrada() {
      var nomeHash = abaDaHash(win.APP_PUBLIC_HASH || '');
      win.APP_PUBLIC_HASH = ''; // o pedido vale uma vez só
      var avisoInscricao = doc.getElementById('login-inscricao-aviso');
      if (nomeHash) abrir(nomeHash);
      else if (win.APP_DEEP_LINK_MODE === 'confirm' || (avisoInscricao && !avisoInscricao.hidden)) abrir('entrar');
      interceptarCadastro();
    }

    function ligar() {
      garantirEstilos(doc);
      mover(doc, IDS_ENTRAR, doc.getElementById('ev2-painel-entrar'), movidos);
      mover(doc, IDS_CRIAR, doc.getElementById('ev2-painel-criar'), movidos);
      partes.tela.classList.add('ev2-ativo');
      partes.casca.classList.add('ev2-ativo');
      selecionar('entrar');
      sincronizarAviso();
      pagina.addEventListener('click', aoClicarPagina);
      folha.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-ev2-fechar]')) fechar();
        else aoNavegarDaFolha(ev);
      });
      veu.addEventListener('click', function () { fechar(); });
      folha.querySelector('.ev2-abas').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-ev2-aba]');
        if (b) selecionar(b.getAttribute('data-ev2-aba'));
      });
      folha.querySelector('.ev2-abas').addEventListener('keydown', aoTeclarAba);
      doc.addEventListener('keydown', aoTeclar);
      win.addEventListener('hashchange', aoMudarHash);
      observar(doc.getElementById('msg-login'), { childList: true, characterData: true, subtree: true }, sincronizarAviso);
      observar(partes.registro, { attributes: true, attributeFilter: ['class'] }, interceptarCadastro);
      observar(partes.casca, { attributes: true, attributeFilter: ['class'] }, function () {
        if (partes.casca.classList.contains('hidden')) fechar(false); // entrou no app: a folha sai de cena
      });
      iniciarEntrada();
    }

    function desmontar() {
      vivo = false;
      win.clearTimeout(timer);
      if (aberta) { aberta = false; travar(false); }
      observadores.forEach(function (o) { o.disconnect(); });
      doc.removeEventListener('keydown', aoTeclar);
      win.removeEventListener('hashchange', aoMudarHash);
      devolver(movidos);
      partes.tela.classList.remove('ev2-ativo');
      partes.casca.classList.remove('ev2-ativo');
      [pagina, folha, veu].forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      html.classList.remove('ev2-travado', 'folhas-paradas');
    }

    partes.tela.insertBefore(pagina, partes.tela.firstChild);
    veu.hidden = true;
    veu.className = 'ev2-veu';
    partes.casca.appendChild(veu);
    partes.casca.appendChild(folha);
    ligar();
    return { abrir: abrir, fechar: fechar, desmontar: desmontar };
  }

  // ---------------------------------------------------------------------------
  // API pública
  // ---------------------------------------------------------------------------

  var ativo = null;

  /** Liga a entrada v2 (idempotente). Só age com a flag no <html> e a tela pública no DOM. */
  function mount(app, doc) {
    var d = doc || root.document;
    if (ativo || !d.documentElement.hasAttribute(FLAG_ATTR)) return false;
    var partes = localizar(d);
    if (!partes) return false;
    ativo = criar(d, partes);
    return true;
  }

  /** Desliga e devolve os formulários ao lugar original (flag desligada ou pessoa logada). */
  function reset() {
    if (!ativo) return;
    ativo.desmontar();
    ativo = null;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      FLAG_ATTR: FLAG_ATTR, abaPorTecla: abaPorTecla, armadilha: armadilha, abaDaHash: abaDaHash, LINKS: LINKS, EXPLORAR: EXPLORAR, OBJETOS: OBJETOS,
    };
    return;
  }
  root.LaiftEntradaV2 = { mount: mount, reset: reset };
})(typeof self !== 'undefined' ? self : this);
