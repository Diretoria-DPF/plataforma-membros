/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/* app.js — tela do aplicativo local do extrator (extrator/app.py). Sem innerHTML: tudo por createElement/textContent.
   O token da sessão vem no fragmento do endereço (#t=…), não vai ao servidor na URL e é mandado no cabeçalho X-Laift-Token. */
(function () {
  'use strict';
  var TOKEN = (new URLSearchParams(location.hash.slice(1))).get('t') || '';
  history.replaceState(null, '', location.pathname);
  var $ = function (id) { return document.getElementById(id); };
  var pedido = null;
  var estado = null;

  function el(tag, attrs, filhos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'text') e.textContent = v; else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    });
    (filhos || []).forEach(function (f) { if (f != null) e.appendChild(typeof f === 'string' ? document.createTextNode(f) : f); });
    return e;
  }
  function api(caminho, corpo) {
    return fetch(caminho, {
      method: corpo ? 'POST' : 'GET',
      headers: { 'X-Laift-Token': TOKEN, 'content-type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.erro || ('HTTP ' + r.status)); return j; }); });
  }
  var temporizador = null;
  function aviso(txt, erro) {
    var a = $('aviso');
    a.textContent = txt; a.hidden = false; a.dataset.tipo = erro ? 'erro' : 'ok';
    clearTimeout(temporizador); temporizador = setTimeout(function () { a.hidden = true; }, 5000);
  }
  function irPara(nome) {
    document.querySelectorAll('.etapa').forEach(function (s) { s.hidden = s.id !== nome; });
    document.querySelectorAll('.etapas button').forEach(function (b) { if (b.dataset.etapa === nome) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    var h = $(nome).querySelector('h2'); if (h) { h.tabIndex = -1; h.focus(); }
  }
  document.querySelectorAll('.etapas button').forEach(function (b) { b.addEventListener('click', function () { irPara(b.dataset.etapa); }); });

  // ---- 1. Chaves ----
  function cartaoServico(s) {
    var form = el('form', { class: 'cartao', 'data-pronto': s.pronto ? 'true' : 'false' });
    form.appendChild(el('h3', { text: s.nome }));
    form.appendChild(el('span', { class: 'selo', text: s.pronto ? 'Pronto' : (s.campos.some(function (c) { return c.ok; }) ? 'Incompleto' : 'Sem chave') }));
    if (s.ajuda) form.appendChild(el('p', { class: 'mudo', text: s.ajuda }));
    s.campos.forEach(function (c) {
      var id = 'f_' + c.env;
      form.appendChild(el('label', { for: id, text: c.rotulo + (c.ok ? ' (guardada: ' + c.mostra + ')' : '') }));
      form.appendChild(el('input', { id: id, name: c.env, type: c.mostra && c.mostra.indexOf('…') !== 0 ? 'text' : 'password', autocomplete: 'off', spellcheck: 'false', placeholder: c.ok ? 'deixe vazio para manter' : (c.padrao || ''), value: !c.ok && c.padrao ? c.padrao : null }));
    });
    var acoes = el('div', { class: 'acoes' }, [
      el('button', { type: 'submit', class: 'principal', text: 'Guardar' }),
      s.testavel ? el('button', { type: 'button', text: 'Testar conexão', onclick: function () {
        aviso('Testando ' + s.nome + '…');
        api('/api/testar', { servico: s.id }).then(function (r) { aviso(r.msg, !r.ok); }).catch(function (e) { aviso(e.message, true); });
      } }) : null,
      el('a', { href: s.cadastro, target: '_blank', rel: 'noopener noreferrer', text: 'Criar conta e chave' })
    ]);
    form.appendChild(acoes);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var envios = [];
      s.campos.forEach(function (c) { var v = form.elements[c.env].value; if (v) envios.push(api('/api/chave', { env: c.env, valor: v })); });
      if (!envios.length) { aviso('Nada novo para guardar.'); return; }
      Promise.all(envios).then(function () { aviso(s.nome + ': guardado no cofre do sistema.'); carregar(); }).catch(function (e) { aviso(e.message, true); });
    });
    return form;
  }

  // ---- 4. Painel ----
  function desenharPainel(p) {
    var g = $('listaColetas'); g.replaceChildren();
    var cols = (p.colecoes || []).filter(function (c) { return !c.erro; });
    if (!cols.length) g.appendChild(el('p', { class: 'mudo', text: 'Nenhuma coleta guardada nesta máquina ainda.' }));
    cols.forEach(function (c) {
      var linhas = Object.keys(c).filter(function (k) { return k !== 'colecao' && k !== 'nome'; }).map(function (k) { return el('li', { text: k + ': ' + (typeof c[k] === 'object' ? JSON.stringify(c[k]) : c[k]) }); });
      g.appendChild(el('div', { class: 'cartao' }, [el('h3', { text: c.colecao || c.nome || 'coleção' }), el('ul', {}, linhas)]));
    });
    $('ndPainel').textContent = String(cols.length);
    var sel = $('colecao');
    if (!sel.options.length) (p.disponiveis || []).forEach(function (n) { sel.appendChild(el('option', { value: n, text: n })); });
  }

  function carregar() {
    return api('/api/estado').then(function (e) {
      estado = e;
      var g = $('listaServicos'); g.replaceChildren();
      e.chaves.forEach(function (s) { g.appendChild(cartaoServico(s)); });
      var prontos = e.chaves.filter(function (s) { return s.pronto; }).length;
      $('ndChaves').textContent = prontos + '/' + e.chaves.length;
      desenharPainel(e.painel);
    }).catch(function (e) { aviso('Sem acesso ao aplicativo: ' + e.message + '. Feche e abra de novo.', true); });
  }

  // ---- 2. Pedido ----
  $('formPedido').addEventListener('submit', function (ev) {
    ev.preventDefault();
    pedido = {
      colecao: $('colecao').value,
      urls: $('urls').value.split(/\s+/).filter(function (u) { return /^https?:\/\//.test(u); }),
      limite: Number($('limite').value) || 20,
      agente: $('agente').checked
    };
    $('ndPedido').textContent = '✓';
    $('resumoPedido').textContent = 'Coleção ' + pedido.colecao + ' · ' + (pedido.urls.length ? pedido.urls.length + ' endereço(s)' : 'fontes da coleção') + ' · até ' + pedido.limite + ' página(s)' + (pedido.agente ? ' · com agente navegador' : '') + '.';
    irPara('rodar');
  });

  // ---- 3. Rodar ----
  function exigirPedido() { if (!pedido) { aviso('Primeiro monte o pedido (etapa 2).', true); irPara('pedido'); return false; } return true; }
  $('btAqui').addEventListener('click', function () {
    if (!exigirPedido()) return;
    $('progresso').hidden = false; $('log').textContent = ''; $('contagem').textContent = 'Começando…';
    api('/api/rodar', Object.assign({ onde: 'aqui' }, pedido)).then(function (r) { acompanhar(r.id); }).catch(function (e) { aviso(e.message, true); });
  });
  function acompanhar(id) {
    api('/api/execucao/' + id).then(function (r) {
      var feitos = r.ok + r.erros + r.bloqueados;
      var pct = r.fim ? 100 : Math.min(99, Math.round(feitos / Math.max(1, r.total) * 100));
      $('barraFill').style.width = pct + '%';
      document.querySelector('.barra').setAttribute('aria-valuenow', String(pct));
      $('contagem').textContent = (r.fim ? (r.codigo === 0 ? 'Concluído. ' : 'Terminou com erro. ') : 'Coletando… ') + r.ok + ' guardado(s), ' + r.erros + ' com erro, ' + r.bloqueados + ' bloqueado(s) pelo robots.txt, de ' + r.total + '.';
      $('log').textContent = r.linhas.join('\n');
      $('log').scrollTop = $('log').scrollHeight;
      $('ndRodar').textContent = r.fim ? (r.codigo === 0 ? '✓' : '!') : pct + '%';
      if (!r.fim) setTimeout(function () { acompanhar(id); }, 1500); else carregar();
    }).catch(function (e) { aviso(e.message, true); });
  }
  $('btNuvem').addEventListener('click', function () {
    if (!exigirPedido()) return;
    api('/api/rodar', Object.assign({ onde: 'nuvem' }, pedido)).then(function (r) { aviso(r.msg); setTimeout(nuvem, 4000); }).catch(function (e) { aviso(e.message, true); });
  });
  function nuvem() {
    api('/api/nuvem').then(function (r) {
      $('nuvem').hidden = false;
      var ul = $('listaNuvem'); ul.replaceChildren();
      r.execucoes.forEach(function (x) {
        var st = x.status === 'completed' ? (x.conclusao === 'success' ? 'concluída' : 'terminou: ' + x.conclusao) : (x.status === 'in_progress' ? 'rodando' : 'na fila');
        ul.appendChild(el('li', {}, [el('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer', text: (x.inicio || '').replace('T', ' ').slice(0, 16) }), ' · ' + st]));
      });
      if (r.execucoes.some(function (x) { return x.status !== 'completed'; })) setTimeout(nuvem, 10000);
    }).catch(function (e) { aviso(e.message, true); });
  }

  // ---- versão e atualização ----
  api('/api/versao').then(function (v) {
    var p = $('versao'); p.replaceChildren();
    if (!v.git) { p.textContent = 'Instalação sem Git: atualize baixando de novo.'; return; }
    p.appendChild(document.createTextNode('Versão ' + v.versao + ' (' + v.ramo + ')' + (v.atras ? ' · há ' + v.atras + ' atualização(ões) ' : ' · em dia')));
    if (v.atras) p.appendChild(el('button', { type: 'button', text: 'Atualizar agora', onclick: function () {
      api('/api/atualizar', {}).then(function (r) { aviso(r.ok ? 'Atualizado. Feche e abra o aplicativo para usar a versão nova.' : r.msg, !r.ok); }).catch(function (e) { aviso(e.message, true); });
    } }));
  }).catch(function () { $('versao').textContent = ''; });

  carregar();
})();
