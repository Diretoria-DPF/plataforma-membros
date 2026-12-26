/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Login rápido com Google e Apple (sql/063; worker/src/services/socialAuthService.js; flag social_login_enabled).
// Pacote sob demanda (lazy-bundles.js, "loginRapido"): app.js só o baixa com a flag ligada ou na volta do provedor.
// Sem script de terceiros e sem mudar a CSP: o botão leva à página do Google/Apple; o provedor devolve ao Worker, que
// confere tudo e manda de volta para cá com um ticket de uso único (#login-rapido=…). Este arquivo nunca decide quem
// é a pessoa; só troca o ticket (apiSocialRedeem) com a chave que ESTE navegador sorteou ao começar (sessionStorage).
// Primeira entrada: um passo curto (nome de usuário, telefone e aceite dos termos). Quem tem verificação em duas
// etapas segue para o código, como no login por senha (mfa.js).
(function (root) {
  'use strict';

  var CSS_HREF = 'login-rapido.css';
  var CHAVE_ARMAZENADA = 'laift.loginRapido.chave';
  var USUARIO_RE = /^[a-zA-Z0-9_.]{3,30}$/;
  var TICKET_RE = /^[A-Za-z0-9_-]{16,200}$/;
  var DESTINOS = ['https://accounts.google.com/', 'https://appleid.apple.com/'];
  // Logotipos OFICIAIS, baixados dos kits do Google e da Apple (docs/login-rapido-e-niveis.md). Sem o arquivo,
  // o botão fica só com o texto (a imagem some sozinha).
  var LOGO = { google: 'icons/login/google.svg', apple: 'icons/login/apple-branco.svg' };
  var ROTULO = { google: 'Continuar com o Google', apple: 'Continuar com a Apple' };
  var ERROS = {
    cancelado: 'Login cancelado. Quando quiser, é só tocar de novo.',
    expirado: 'O tempo para entrar acabou. Toque de novo em Google ou Apple.',
    conta: 'Não foi possível confirmar a sua conta. Tente de novo.',
    indisponivel: 'O login com Google e Apple ainda não está disponível. Entre com e-mail e senha.',
    limite: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
  };

  // ---------------------------------------------------------------------------
  // Lógica pura (testada em scripts/login-rapido.test.mjs)
  // ---------------------------------------------------------------------------

  /** Provedores a mostrar, na ordem do servidor; ignora o que vier torto. */
  function provedoresVisiveis(config) {
    if (!config || config.success !== true || config.enabled !== true || !Array.isArray(config.providers)) return [];
    return config.providers.filter(function (p) { return p && (p.provider === 'google' || p.provider === 'apple'); });
  }

  /** Lê o fragmento da volta: { ticket } ou { erro, mensagem } ou null. */
  function lerVolta(hash) {
    var h = String(hash || '').replace(/^#/, '');
    var m = /^login-rapido=([A-Za-z0-9_-]{16,200})$/.exec(h);
    if (m) return { ticket: m[1] };
    var e = /^login-rapido-erro=([a-z]{1,20})$/.exec(h);
    if (e) return { erro: ERROS[e[1]] ? e[1] : 'conta', mensagem: ERROS[e[1]] || ERROS.conta };
    return null;
  }

  /** Só segue para o próprio provedor (o endereço vem do servidor, mas confere de novo). */
  function destinoSeguro(url) {
    return typeof url === 'string' && DESTINOS.some(function (d) { return url.indexOf(d) === 0; });
  }

  /** Chave aleatória deste navegador (base64url de 32 bytes). */
  function novaChave(cryptoObj, btoaFn) {
    var bytes = new Uint8Array(32);
    cryptoObj.getRandomValues(bytes);
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return (btoaFn || root.btoa)(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /** O que fazer com a resposta de apiSocialRedeem / apiSocialSignup. */
  function proximoPasso(res) {
    if (!res || res.success !== true) return { tipo: 'erro', mensagem: (res && res.message) || 'Não foi possível entrar. Tente de novo.' };
    if (res.mfaRequired && res.mfaToken) return { tipo: 'mfa', mfaToken: res.mfaToken };
    if (res.signupRequired && res.signupToken) {
      return { tipo: 'cadastro', signupToken: res.signupToken, email: res.email || '', nome: res.suggestedName || '' };
    }
    if (res.sessionToken) return { tipo: 'entrar' };
    return { tipo: 'erro', mensagem: 'Não foi possível entrar. Tente de novo.' };
  }

  /** Confere o passo de cadastro antes de enviar (o servidor confere de novo). Devolve a mensagem ou ''. */
  function validarCadastro(c) {
    var nome = String((c && c.fullName) || '').trim();
    if (nome.length < 3) return 'Informe o seu nome completo.';
    if (!USUARIO_RE.test(String((c && c.username) || '').trim())) return 'Nome de usuário: de 3 a 30 letras, números, "_" ou ".".';
    if (String((c && c.phone) || '').trim().length < 8) return 'Informe um telefone válido.';
    if (!(c && c.termsAccepted === true)) return 'Para continuar, aceite os Termos de Uso.';
    if (!(c && c.privacyAccepted === true)) return 'Para continuar, aceite a Política de Privacidade.';
    return '';
  }

  // ---------------------------------------------------------------------------
  // Navegador
  // ---------------------------------------------------------------------------

  function el(doc, tag, attrs, filhos) {
    var n = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'className') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { if (f) n.appendChild(f); });
    return n;
  }

  function campo(doc, id, rotulo, attrs) {
    return el(doc, 'label', { for: id }, [doc.createTextNode(rotulo), el(doc, 'input', Object.assign({ id: id, required: '' }, attrs))]);
  }

  function aceite(doc, id, antes, href, link, depois) {
    return el(doc, 'label', { className: 'checkbox-row', for: id }, [
      el(doc, 'input', { type: 'checkbox', id: id, required: '' }),
      el(doc, 'span', {}, [doc.createTextNode(antes), el(doc, 'a', { href: href, target: '_blank', rel: 'noopener', text: link }), doc.createTextNode(depois)]),
    ]);
  }

  function construirCadastro(doc) {
    // As versões dos documentos acompanham o cadastro por e-mail (index.html) e LEGAL_VERSIONS (worker/src/constants.js).
    return el(doc, 'form', { id: 'form-login-rapido-cadastro', className: 'login-rapido__cadastro hidden', novalidate: '', 'aria-labelledby': 'lr-titulo' }, [
      el(doc, 'h3', { id: 'lr-titulo', className: 'login-rapido__titulo', text: 'Complete o seu cadastro' }),
      el(doc, 'p', { className: 'muted login-rapido__conta' }, [doc.createTextNode('Conta confirmada: '), el(doc, 'strong', { id: 'lr-email' })]),
      campo(doc, 'lr-nome', 'Nome completo', { type: 'text', autocomplete: 'name', minlength: '3', maxlength: '150' }),
      campo(doc, 'lr-usuario', 'Nome de usuário', { type: 'text', autocomplete: 'username', minlength: '3', maxlength: '30', pattern: '[a-zA-Z0-9_.]+' }),
      campo(doc, 'lr-telefone', 'Telefone', { type: 'tel', autocomplete: 'tel', minlength: '8', maxlength: '30' }),
      aceite(doc, 'lr-termos', 'Li e aceito os ', '/termos', 'Termos de Uso e o Código de Conduta', ' (versão 2026-09-25).'),
      aceite(doc, 'lr-privacidade', 'Li e aceito a ', '/privacidade', 'Política de Privacidade', ' (versão 2026-10-08).'),
      el(doc, 'button', { type: 'submit', text: 'Concluir e entrar' }),
      el(doc, 'button', { type: 'button', className: 'link-btn', id: 'lr-cancelar', text: 'Voltar' }),
    ]);
  }

  function botao(doc, provedor) {
    var img = el(doc, 'img', { className: 'login-rapido__logo', src: LOGO[provedor], alt: '', width: '18', height: '18', 'aria-hidden': 'true' });
    img.addEventListener('error', function () { if (img.parentNode) img.parentNode.removeChild(img); });
    return el(doc, 'button', { type: 'button', className: 'login-rapido__botao login-rapido__botao--' + provedor, 'data-provedor': provedor }, [
      img, el(doc, 'span', { text: ROTULO[provedor] }),
    ]);
  }

  var montado = false;

  function mount(app, doc) {
    var win = doc.defaultView || root;
    var caixa = doc.getElementById('login-rapido');
    var formLogin = doc.getElementById('form-login');
    if (!app || !caixa || !formLogin || montado) return;
    montado = true;

    if (!doc.querySelector('link[data-login-rapido-css]')) {
      doc.head.appendChild(el(doc, 'link', { rel: 'stylesheet', href: CSS_HREF, 'data-login-rapido-css': '1' }));
    }
    var botoes = el(doc, 'div', { className: 'login-rapido__botoes' });
    caixa.appendChild(botoes);
    caixa.appendChild(el(doc, 'p', { className: 'login-rapido__ou', 'aria-hidden': 'true' }, [el(doc, 'span', { text: 'ou entre com e-mail' })]));
    var cadastro = construirCadastro(doc);
    formLogin.parentNode.insertBefore(cadastro, formLogin);
    var pendente = null;

    function status(texto, tipo) {
      var m = doc.getElementById('msg-login');
      if (!m) return;
      m.textContent = texto || '';
      if (tipo) m.setAttribute('data-kind', tipo); else m.removeAttribute('data-kind');
    }

    function mostrarLogin() {
      pendente = null;
      cadastro.classList.add('hidden');
      formLogin.classList.remove('hidden');
      if (botoes.childNodes.length) caixa.hidden = false;
    }

    function abrirCadastro(passo) {
      pendente = { signupToken: passo.signupToken };
      doc.getElementById('lr-email').textContent = passo.email;
      var nome = doc.getElementById('lr-nome');
      if (!nome.value) nome.value = passo.nome || '';
      formLogin.classList.add('hidden');
      caixa.hidden = true;
      cadastro.classList.remove('hidden');
      status('Falta pouco: escolha um nome de usuário e informe o seu telefone.', 'info');
      (nome.value ? doc.getElementById('lr-usuario') : nome).focus();
    }

    function tratar(res) {
      var passo = proximoPasso(res);
      if (passo.tipo === 'erro') { mostrarLogin(); status(passo.mensagem, 'error'); return; }
      if (passo.tipo === 'mfa') {
        if (win.LaiftMfa) win.LaiftMfa.startLoginStep(app, passo.mfaToken);
        else status('Não foi possível carregar a verificação em duas etapas. Recarregue a página.', 'error');
        return;
      }
      if (passo.tipo === 'cadastro') { abrirCadastro(passo); return; }
      mostrarLogin();
      status('', null);
      app.finishLogin(res);
    }

    function comecar(provedor, alvo) {
      var chave;
      try {
        chave = novaChave(win.crypto, win.btoa.bind(win));
        win.sessionStorage.setItem(CHAVE_ARMAZENADA, chave);
      } catch (err) {
        status('Este navegador bloqueou o armazenamento da página. Entre com e-mail e senha.', 'error');
        return;
      }
      alvo.disabled = true;
      status('Abrindo ' + (provedor === 'google' ? 'o Google' : 'a Apple') + '...', 'info');
      Promise.resolve(app.callApi('apiSocialStart', { provider: provedor, browserKey: chave })).then(function (res) {
        if (res && res.success === true && destinoSeguro(res.authorizeUrl)) { win.location.assign(res.authorizeUrl); return; }
        alvo.disabled = false;
        status((res && res.message) || 'Não foi possível abrir o login. Tente de novo.', 'error');
      });
    }

    botoes.addEventListener('click', function (evt) {
      var alvo = evt.target && evt.target.closest ? evt.target.closest('button[data-provedor]') : null;
      if (alvo && !alvo.disabled) comecar(alvo.getAttribute('data-provedor'), alvo);
    });

    cadastro.addEventListener('submit', function (evt) {
      evt.preventDefault();
      if (!pendente) { mostrarLogin(); return; }
      var campos = {
        signupToken: pendente.signupToken,
        fullName: doc.getElementById('lr-nome').value,
        username: doc.getElementById('lr-usuario').value,
        phone: doc.getElementById('lr-telefone').value,
        termsAccepted: doc.getElementById('lr-termos').checked,
        privacyAccepted: doc.getElementById('lr-privacidade').checked,
      };
      var erro = validarCadastro(campos);
      if (erro) { status(erro, 'error'); return; }
      var enviar = cadastro.querySelector('button[type="submit"]');
      enviar.disabled = true;
      status('Concluindo o cadastro...', 'info');
      Promise.resolve(app.callApi('apiSocialSignup', campos)).then(function (res) {
        enviar.disabled = false;
        var passo = proximoPasso(res);
        if (passo.tipo === 'entrar') { mostrarLogin(); status('', null); app.finishLogin(res); return; }
        status(passo.mensagem || 'Não foi possível concluir o cadastro.', 'error');
        if (/expirou/.test(passo.mensagem || '')) mostrarLogin();
      });
    });
    doc.getElementById('lr-cancelar').addEventListener('click', function () { mostrarLogin(); status('', null); });

    // Volta do Google/Apple: tira o ticket da barra de endereço na hora e troca pela entrada.
    var volta = lerVolta(win.location.hash);
    if (volta) {
      win.history.replaceState(win.history.state, '', win.location.pathname + win.location.search);
      var chave = null;
      try { chave = win.sessionStorage.getItem(CHAVE_ARMAZENADA); win.sessionStorage.removeItem(CHAVE_ARMAZENADA); } catch (err) { chave = null; }
      if (volta.erro) status(volta.mensagem, volta.erro === 'cancelado' ? 'info' : 'error');
      else if (!chave || !TICKET_RE.test(volta.ticket)) status(ERROS.expirado, 'error');
      else {
        status('Validando acesso...', 'info');
        Promise.resolve(app.callApi('apiSocialRedeem', { ticket: volta.ticket, browserKey: chave })).then(tratar);
      }
    }

    Promise.resolve(app.callApi('apiSocialConfig')).then(function (res) {
      var lista = provedoresVisiveis(res);
      if (!lista.length) return;
      lista.forEach(function (p) { botoes.appendChild(botao(doc, p.provider)); });
      if (!pendente) caixa.hidden = false;
    });
  }

  var api = {
    mount: mount, provedoresVisiveis: provedoresVisiveis, lerVolta: lerVolta, destinoSeguro: destinoSeguro, novaChave: novaChave,
    proximoPasso: proximoPasso, validarCadastro: validarCadastro,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftLoginRapido = api;
})(typeof window !== 'undefined' ? window : this);
