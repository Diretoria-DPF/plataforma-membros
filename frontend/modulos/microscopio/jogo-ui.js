/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Microscópio: telas do jogo (plano docs/planos/MICROSCOPIO-JOGO.md). Tela inicial com a Guia (mentora e protagonista),
// nível, missão da semana, inventário e conquistas; quatro modalidades: uma célula por vez, campo do microscópio
// (arrastar a lâmina, trocar a objetiva, tocar e marcar), contagem diferencial com o contador e caso clínico. Progresso
// salvo no aparelho e rodada registrada no desempenho da conta (módulo "laminas", o mesmo do quiz de lâminas). Só
// textContent; desenhos em SVG próprio (jogo-desenho.js).
(function (raiz) {
  'use strict';

  var doc = raiz.document;
  var M = raiz.LaiftModulo;
  var D = raiz.MicroscopioDados;
  var J = raiz.MicroscopioMotor;
  var DS = raiz.MicroscopioDesenho;
  var AR = raiz.MicroscopioAreas;
  var DA = raiz.MicroscopioDesenhoAreas;
  if (!M || !D || !J || !DS) return;
  var CONQUISTAS = D.CONQUISTAS.concat(AR ? AR.CONQUISTAS_AREAS : []);
  var el = M.el;
  var app = doc.getElementById('lm-app');
  var CHAVE = 'laift_microscopio_perfil_v1';
  var NOMES = {};
  D.ENTIDADES.forEach(function (e) { NOMES[e.id] = e.nome; });
  if (AR) AR.ESTRUTURAS.forEach(function (e) { NOMES[e.id] = e.nome; });
  // Fotos de imuno-histoquímica do HPA que já existem no Atlas (técnica desbloqueável na rodada de uma por vez).
  var IMUNO = { neutrofilo: 'neutrofilo', linfocito: 'linfocito_t', monocito: null, eosinofilo: null, basofilo: null };

  // Fotos reais das células (acervo PBC: analisador digital CellaVision DM96, CC BY 4.0; fotos/sangue/fotos.json).
  var FOTOS = null;
  var cargaFotos = raiz.fetch ? raiz.fetch('fotos/sangue/fotos.json', { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { FOTOS = j && j.fotos && j.fotos.length ? j : null; })
    .catch(function () { FOTOS = null; }) : null;
  function fotosDe(tipo) { return FOTOS ? FOTOS.fotos.filter(function (f) { return f.tipo === tipo; }) : []; }

  // Fotos reais das áreas M2 a M4 (fase de desafio; licença aberta conferida por arquivo; fotos/areas/fotos.json).
  var FOTOS_AREAS = {};
  var cargaFotosAreas = raiz.fetch ? raiz.fetch('fotos/areas/fotos.json', { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) { ((j && j.fotos) || []).forEach(function (f) { (FOTOS_AREAS[f.id] = FOTOS_AREAS[f.id] || []).push(f); }); })
    .catch(function () { /* sem fotos: só os desenhos */ }) : null;

  /** Crédito da foto de área; antes da resposta sem o link da página (o nome do arquivo entregaria a resposta). */
  function creditoFotoArea(alvo, f, e, comPagina) {
    M.limpar(alvo);
    alvo.appendChild(doc.createTextNode('Foto real (' + (f.tecnica || e.tecnica) + '): ' + f.autor + ' · '));
    if (comPagina && f.pagina) {
      var p = el('a', '', 'página do arquivo');
      p.href = f.pagina; p.target = '_blank'; p.rel = 'noopener noreferrer';
      alvo.appendChild(p);
      alvo.appendChild(doc.createTextNode(' · '));
    }
    alvo.appendChild(doc.createTextNode('Licença '));
    var l = el('a', '', f.licenca);
    l.href = f.licencaUrl; l.target = '_blank'; l.rel = 'noopener noreferrer';
    alvo.appendChild(l);
    alvo.appendChild(doc.createTextNode(' · ' + f.alteracoes + '.'));
  }

  var perfil = carregar();
  var estado = { tela: 'inicio', cronometrado: false, area: 'hematologia' };
  var guia = null;

  // ------------------------------------------------------------------ persistência e desempenho
  function carregar() {
    try {
      var p = JSON.parse(raiz.localStorage.getItem(CHAVE) || 'null');
      if (p && p.versao === 1) return p;
    } catch (e) { /* sem armazenamento: começa do zero */ }
    return J.perfilNovo();
  }
  function salvar() {
    try { raiz.localStorage.setItem(CHAVE, JSON.stringify(perfil)); } catch (e) { /* segue sem salvar */ }
  }
  function novaChave() {
    try { return raiz.crypto && raiz.crypto.randomUUID ? raiz.crypto.randomUUID() : null; } catch (e) { return null; }
  }
  function registrarRodada(acertos, total, modo) {
    if (!total || !raiz.LaiftApi || typeof raiz.LaiftApi.call !== 'function') return;
    var envio = { module: 'laminas', mode: estado.cronometrado ? 'prova' : 'estudo', correct: acertos, total: total, topics: ['Hematologia', modo] };
    var k = novaChave();
    if (k) envio.idempotencyKey = k;
    raiz.LaiftApi.call('apiLearnSubmitQuizAttempt', envio);
  }

  // ------------------------------------------------------------------ a Guia
  function painelGuia(texto) {
    var box = el('aside', 'mc-guia');
    box.setAttribute('aria-label', 'A Guia');
    var arte = el('div', 'mc-guia-arte');
    box.appendChild(arte);
    var fala = el('p', 'mc-guia-fala', texto || '');
    fala.setAttribute('aria-live', 'polite');
    box.appendChild(fala);
    guia = { fala: fala, lia: null };
    if (raiz.Lia && typeof raiz.Lia.mount === 'function') {
      try { guia.lia = raiz.Lia.mount(arte, { size: 96, label: 'A Guia' }); } catch (e) { guia.lia = null; }
    }
    return box;
  }
  function falar(texto, humor) {
    if (!guia) return;
    guia.fala.textContent = texto;
    var l = guia.lia;
    if (!l) return;
    try {
      if (humor === 'acerto') l.celebrate();
      else if (humor === 'erro') { l.setEmotion('worried'); l.say(); }
      else if (humor === 'pensa') l.think();
      else l.say();
    } catch (e) { /* arte indisponível: segue só com o texto */ }
  }

  /** Crédito das fotos reais (legenda da ocular): equipamento, coloração, autoria, licença e link do acervo. */
  function creditoFoto(alvo) {
    M.limpar(alvo);
    alvo.appendChild(doc.createTextNode('Foto real: analisador digital CellaVision DM96, coloração ' + FOTOS.coloracao + ', 1000x. Acevedo et al., Hospital Clínic de Barcelona (Data in Brief, 2020) · '));
    var a = el('a', '', 'acervo PBC');
    a.href = FOTOS.conjunto;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    alvo.appendChild(a);
    alvo.appendChild(doc.createTextNode(' · Licença '));
    var l = el('a', '', FOTOS.licenca);
    l.href = FOTOS.licencaUrl;
    l.target = '_blank';
    l.rel = 'noopener noreferrer';
    alvo.appendChild(l);
    alvo.appendChild(doc.createTextNode(' · ' + FOTOS.alteracoes + '.'));
  }

  // ------------------------------------------------------------------ peças comuns
  function barraNivel() {
    var pr = J.progresso(perfil.xp);
    var box = el('div', 'mc-nivel');
    box.appendChild(el('strong', '', 'Nível ' + pr.nivel));
    var barra = el('progress', 'mc-xp');
    barra.max = pr.proximo || 1;
    barra.value = pr.proximo ? pr.atual : 1;
    barra.setAttribute('aria-label', pr.proximo ? pr.atual + ' de ' + pr.proximo + ' XP para o próximo nível' : 'Nível máximo');
    box.appendChild(barra);
    box.appendChild(el('span', 'lm-mini', perfil.xp + ' XP' + (pr.proximo ? ' · faltam ' + pr.falta : '')));
    return box;
  }
  function voltar() {
    return M.botao('← Voltar ao Microscópio', 'lm-btn-sec mc-voltar', function () { irPara('inicio'); });
  }
  function notificarConquistas(res) {
    var txt = [];
    if (res.subiuNivel) txt.push('Você subiu para o nível ' + J.nivelDe(perfil.xp) + '!');
    res.conquistas.forEach(function (id) {
      var c = CONQUISTAS.filter(function (x) { return x.id === id; })[0];
      if (c) txt.push('Conquista: ' + c.nome + '.');
    });
    return txt.join(' ');
  }
  function embaralhar(lista, rnd) {
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pistas(tipo) {
    return J.entidade(tipo).pistas.join(' ');
  }

  // ------------------------------------------------------------------ cronômetro
  var relogio = null;
  function iniciarRelogio(segundos, aoFim, alvo) {
    pararRelogio();
    if (!estado.cronometrado) return;
    var fim = Date.now() + segundos * 1000;
    function tique() {
      var resta = Math.max(0, Math.round((fim - Date.now()) / 1000));
      alvo.textContent = '⏱ ' + Math.floor(resta / 60) + ':' + String(resta % 60).padStart(2, '0');
      if (resta <= 0) { pararRelogio(); aoFim(); }
    }
    tique();
    relogio = raiz.setInterval(tique, 1000);
  }
  function pararRelogio() { if (relogio) { raiz.clearInterval(relogio); relogio = null; } }

  // ------------------------------------------------------------------ tela inicial
  function inicio() {
    var sec = el('section', 'mc-inicio');
    var topo = el('div', 'mc-topo');
    topo.appendChild(painelGuia('Olá! Sou a Guia e hoje sou a analista do laboratório. Escolha como quer treinar: eu vou junto, com dicas e explicações.'));
    var status = el('div', 'mc-status');
    status.appendChild(barraNivel());
    status.appendChild(el('p', 'lm-mini', perfil.acertos + ' acertos · melhor sequência ' + perfil.melhorSequencia + ' · ' + perfil.conquistas.length + ' de ' + CONQUISTAS.length + ' conquistas'));
    var ritmo = el('fieldset', 'mc-ritmo');
    ritmo.appendChild(el('legend', '', 'Ritmo'));
    [['livre', 'Sem tempo (estudo)'], ['tempo', 'Cronometrado (mais XP)']].forEach(function (o) {
      var lab = el('label', 'mc-opcao-ritmo');
      var i = el('input');
      i.type = 'radio'; i.name = 'mc-ritmo'; i.value = o[0]; i.checked = (o[0] === 'tempo') === estado.cronometrado;
      i.addEventListener('change', function () { estado.cronometrado = o[0] === 'tempo'; });
      lab.appendChild(i);
      lab.appendChild(el('span', '', o[1]));
      ritmo.appendChild(lab);
    });
    status.appendChild(ritmo);
    topo.appendChild(status);
    sec.appendChild(topo);

    var caso = J.casoDaSemana(new Date());
    var missao = el('article', 'mc-missao');
    missao.appendChild(el('h2', '', 'Missão da semana'));
    missao.appendChild(el('p', '', caso.titulo + ': ' + caso.historia));
    missao.appendChild(M.botao('Aceitar a missão', 'lm-btn', function () { irPara('caso', caso.id); }));
    sec.appendChild(missao);

    sec.appendChild(seletorArea());
    if (estado.area !== 'hematologia' && AR) { sec.appendChild(modosArea(estado.area)); return fimInicio(sec); }
    sec.appendChild(el('h2', '', 'Hematologia · esfregaço de sangue'));
    var modos = el('div', 'mc-modos');
    [
      ['uma', 'Uma célula por vez', '10 células em fotos reais de microscópio digital. Escolha o nome certo; a Guia explica cada uma.'],
      ['campo', 'Campo do microscópio', 'Arraste a lâmina, troque a objetiva e marque cada leucócito do campo.'],
      ['fotos', 'Campo com fotos reais', '8 leucócitos fotografados no microscópio digital, lado a lado. Toque em cada um e marque o tipo.'],
      ['contagem', 'Contagem diferencial', 'Conte 100 leucócitos com o contador e compare a fórmula com a referência.'],
      ['casos', 'Casos clínicos', 'Examine o sangue do paciente e ache o achado que explica o quadro.'],
    ].filter(function (m) { return m[0] !== 'fotos' || !!FOTOS; }).forEach(function (m) {
      var c = el('article', 'mc-modo');
      c.appendChild(el('h3', '', m[1]));
      c.appendChild(el('p', 'lm-mini', m[2]));
      var b = M.botao(m[0] === 'casos' ? 'Ver os casos' : 'Jogar', 'lm-btn', function () { irPara(m[0]); });
      b.dataset.modo = m[0];
      c.appendChild(b);
      modos.appendChild(c);
    });
    sec.appendChild(modos);
    return fimInicio(sec);
  }

  /** Inventário, conquistas e o link das Lâminas: o fim da tela inicial, igual em todas as áreas. */
  function fimInicio(sec) {
    var inv = el('section', 'mc-inventario');
    inv.appendChild(el('h2', '', 'Inventário da Guia'));
    var ul = el('ul', 'mc-itens');
    D.ARTEFATOS.forEach(function (a) {
      var livre = J.desbloqueado(perfil, a.id);
      var li = el('li', 'mc-item' + (livre ? '' : ' mc-bloqueado'));
      li.appendChild(el('span', 'mc-item-icone', a.icone));
      var t = el('div');
      t.appendChild(el('strong', '', a.nome));
      t.appendChild(el('p', 'lm-mini', livre ? a.descricao : '🔒 Desbloqueia no nível ' + a.nivel + '. ' + a.descricao));
      li.appendChild(t);
      ul.appendChild(li);
    });
    inv.appendChild(ul);
    sec.appendChild(inv);

    var conq = el('section', 'mc-conquistas');
    conq.appendChild(el('h2', '', 'Conquistas'));
    var uc = el('ul', 'mc-itens');
    CONQUISTAS.forEach(function (c) {
      var tem = perfil.conquistas.indexOf(c.id) >= 0;
      var li = el('li', 'mc-item' + (tem ? ' mc-ganha' : ' mc-bloqueado'));
      li.appendChild(el('span', 'mc-item-icone', tem ? '🏅' : '○'));
      var t = el('div');
      t.appendChild(el('strong', '', c.nome));
      t.appendChild(el('p', 'lm-mini', c.descricao));
      li.appendChild(t);
      uc.appendChild(li);
    });
    conq.appendChild(uc);
    sec.appendChild(conq);

    var est = el('section', 'mc-estudo');
    est.appendChild(el('h2', '', 'Estudo'));
    var a = el('a', 'lm-btn-sec mc-link-laminas', 'Lâminas e célula: quiz de tecidos, célula interativa e células do sangue');
    a.href = '../laminas/index.html';
    est.appendChild(a);
    sec.appendChild(est);
    return sec;
  }

  // ------------------------------------------------------------------ uma célula por vez
  function umaPorVez() {
    var rnd = J.sorteador(Date.now() & 0xffffffff);
    // Com as fotos reais, a rodada é dos tipos fotografados (a hemácia aparece no fundo de todas); sem elas, desenhos.
    var comFoto = !!FOTOS;
    var tipos = J.LEUCOCITOS.concat(comFoto ? ['plaqueta'] : ['hemacia', 'plaqueta']);
    var fila = [];
    for (var i = 0; i < 10; i++) fila.push(i < tipos.length ? tipos[i] : J.sortearTipo(rnd));
    fila = embaralhar(fila, rnd);
    var r = { i: 0, acertos: 0, erros: 0, atlas: 3, imuno: false, desenho: false, usadas: {} };
    var sec = el('section', 'mc-jogo');
    var cab = el('div', 'mc-jogo-topo');
    cab.appendChild(voltar());
    var prog = el('span', 'mc-progresso');
    var tempo = el('span', 'mc-tempo');
    cab.appendChild(prog);
    cab.appendChild(tempo);
    sec.appendChild(cab);
    var palco = el('div', 'mc-palco');
    var quadro = el('figure', 'mc-quadro mc-quadro-uma');
    var ocular = el('div', 'mc-ocular');
    quadro.appendChild(ocular);
    var leg = el('figcaption', 'lm-mini', 'Esfregaço corado (Giemsa), 1000x. Desenho científico em escala.');
    quadro.appendChild(leg);
    palco.appendChild(quadro);
    var lado = el('div', 'mc-lado');
    lado.appendChild(painelGuia('Que célula é esta? Olhe o núcleo, o citoplasma e o tamanho perto das hemácias.'));
    var ferr = el('div', 'mc-ferramentas');
    lado.appendChild(ferr);
    var opcoes = el('div', 'mc-opcoes');
    opcoes.setAttribute('role', 'group');
    opcoes.setAttribute('aria-label', 'Alternativas');
    lado.appendChild(opcoes);
    palco.appendChild(lado);
    sec.appendChild(palco);

    function ferramentas() {
      M.limpar(ferr);
      if (J.desbloqueado(perfil, 'atlas')) {
        var ba = M.botao('📘 Atlas de bolso (' + r.atlas + ')', 'lm-btn-sec', function () {
          if (r.atlas <= 0) return;
          r.atlas--; r.dica = true;
          falar('Do atlas: ' + pistas(fila[r.i]), 'pensa');
          ferramentas();
        });
        ba.disabled = r.atlas <= 0;
        ferr.appendChild(ba);
      }
      if (comFoto) {
        var bd = M.botao(r.desenho ? '📷 Voltar à foto' : '✏️ Comparar com o desenho', 'lm-btn-sec', function () { r.desenho = !r.desenho; r.imuno = false; desenhar(); ferramentas(); });
        bd.setAttribute('aria-pressed', String(r.desenho));
        ferr.appendChild(bd);
      }
      if (J.desbloqueado(perfil, 'imuno')) {
        var bi = M.botao(r.imuno ? '💡 Voltar ao Giemsa' : '🧬 Imuno-histoquímica', 'lm-btn-sec', function () { r.imuno = !r.imuno; r.desenho = false; desenhar(); ferramentas(); });
        bi.setAttribute('aria-pressed', String(r.imuno));
        ferr.appendChild(bi);
      }
    }
    function desenhar() {
      M.limpar(ocular);
      var tipo = fila[r.i];
      var foto = r.imuno && IMUNO[tipo];
      if (foto) {
        var img = el('img', 'mc-foto');
        img.src = '../anatomia-3d/data/atlas/celulas/fotos/' + foto + '.webp';
        img.alt = 'Imuno-histoquímica: a proteína típica desta célula marcada em marrom';
        ocular.appendChild(img);
        leg.textContent = 'Imuno-histoquímica (foto real): Human Protein Atlas, CC BY 4.0.';
      } else if (comFoto && !r.desenho && fotosDe(tipo).length) {
        var f = fotoDaVez(tipo);
        var im = el('img', 'mc-foto');
        im.src = 'fotos/sangue/' + f.arquivo;
        im.alt = 'Foto real de uma célula do sangue para identificar, cercada de hemácias';
        im.width = 360;
        im.height = 363;
        ocular.appendChild(im);
        creditoFoto(leg);
      } else {
        var sv = DS.retrato(tipo, Math.floor(rnd() * 1e9), 320);
        sv.setAttribute('aria-label', 'Célula para identificar, cercada de hemácias');
        ocular.appendChild(sv);
        leg.textContent = (r.imuno ? 'Sem foto de imuno-histoquímica para esta célula; ' : '') + 'Esfregaço corado (Giemsa), 1000x. Desenho científico em escala.';
      }
    }
    // A mesma foto fica na tela enquanto a célula é a da vez (trocar de técnica e voltar não sorteia outra).
    function fotoDaVez(tipo) {
      if (r.usadas[r.i]) return r.usadas[r.i];
      var lista = fotosDe(tipo);
      var f = lista[Math.floor(rnd() * lista.length)];
      r.usadas[r.i] = f;
      return f;
    }
    function pergunta() {
      r.desenho = false;
      prog.textContent = 'Célula ' + (r.i + 1) + ' de ' + fila.length + ' · ' + r.acertos + ' acertos';
      var certo = fila[r.i];
      r.dica = false;
      desenhar();
      ferramentas();
      var alts = embaralhar([certo].concat(embaralhar(tipos.filter(function (t) { return t !== certo; }), rnd).slice(0, 3)), rnd);
      M.limpar(opcoes);
      alts.forEach(function (t) {
        var b = M.botao(NOMES[t], 'lm-btn-sec mc-alt', function () { responder(t, b); });
        b.dataset.tipo = t;
        opcoes.appendChild(b);
      });
    }
    function responder(t, botao) {
      var certo = fila[r.i];
      var ok = t === certo;
      Array.prototype.forEach.call(opcoes.querySelectorAll('button'), function (b) { b.disabled = true; if (b.dataset.tipo === certo) b.classList.add('mc-certa'); });
      if (!ok) botao.classList.add('mc-errada');
      var res = J.registrar(perfil, certo, ok, { cronometrado: estado.cronometrado, dica: r.dica });
      if (ok) r.acertos++; else r.erros++;
      salvar();
      var extra = notificarConquistas(res);
      falar((ok ? 'Isso! ' + NOMES[certo] + '. ' : 'Quase. Esta é: ' + NOMES[certo] + '. ') + pistas(certo) + (extra ? ' ' + extra : ''), ok ? 'acerto' : 'erro');
      var prox = M.botao(r.i + 1 >= fila.length ? 'Ver o resultado' : 'Próxima célula', 'lm-btn mc-proxima', function () {
        r.i++;
        if (r.i >= fila.length) fim(); else pergunta();
      });
      opcoes.appendChild(prox);
      prox.focus();
    }
    function fim() {
      pararRelogio();
      var total = r.acertos + r.erros;
      registrarRodada(r.acertos, total, 'Uma célula por vez');
      var b = { xp: 0, conquistas: [], subiuNivel: false };
      if (estado.cronometrado && r.erros === 0 && total === 10) b = J.bonus(perfil, 'relampago', 30);
      salvar();
      resultado('Uma célula por vez', r.acertos, total, notificarConquistas(b), 'uma');
    }
    iniciarRelogio(180, function () { fila.length = r.i + 1; fim(); }, tempo);
    pergunta();
    return sec;
  }

  // ------------------------------------------------------------------ campo do microscópio
  /**
   * Visor do microscópio sobre um campo gerado: objetivas, arrastar, setas, régua. aoTocar(celula) é chamado quando
   * o jogador toca num leucócito (ou em qualquer célula, com a régua ligada).
   */
  function visor(campo, opcoes) {
    var v = { obj: opcoes.objetivaInicial || 'obj40', x: campo.largura / 2, y: campo.altura / 2, regua: false, marcas: {} };
    var box = el('div', 'mc-visor');
    var ocular = el('div', 'mc-ocular mc-ocular-campo');
    ocular.setAttribute('role', 'application');
    ocular.setAttribute('aria-label', 'Campo do microscópio: arraste para mover a lâmina; toque num leucócito para marcar');
    box.appendChild(ocular);
    var barra = el('div', 'mc-barra');
    barra.setAttribute('role', 'toolbar');
    barra.setAttribute('aria-label', 'Microscópio');
    var objs = el('div', 'mc-objetivas');
    objs.setAttribute('role', 'group');
    objs.setAttribute('aria-label', 'Objetiva');
    D.OBJETIVAS.forEach(function (o) {
      var b = M.botao(o.nome, 'lm-btn-sec mc-obj', function () { v.obj = o.id; desenhar(); atualizarBarra(); if (opcoes.aoTrocar) opcoes.aoTrocar(o); });
      b.dataset.obj = o.id;
      objs.appendChild(b);
    });
    barra.appendChild(objs);
    var setas = el('div', 'mc-setas');
    setas.setAttribute('role', 'group');
    setas.setAttribute('aria-label', 'Mover a lâmina');
    [['←', -1, 0, 'Mover para a esquerda'], ['↑', 0, -1, 'Mover para cima'], ['↓', 0, 1, 'Mover para baixo'], ['→', 1, 0, 'Mover para a direita']].forEach(function (s) {
      var b = M.botao(s[0], 'lm-btn-sec mc-seta', function () { var p = obj().campoVisivel * 0.3; mover(s[1] * p, s[2] * p); });
      b.setAttribute('aria-label', s[3]);
      setas.appendChild(b);
    });
    barra.appendChild(setas);
    var regua = M.botao('📏 Régua', 'lm-btn-sec mc-regua', function () { v.regua = !v.regua; atualizarBarra(); });
    barra.appendChild(regua);
    box.appendChild(barra);

    var svg = null;
    function obj() { return D.OBJETIVAS.filter(function (o) { return o.id === v.obj; })[0]; }
    function atualizarBarra() {
      Array.prototype.forEach.call(objs.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.obj === v.obj)); });
      regua.setAttribute('aria-pressed', String(v.regua));
    }
    function tamanhoOcular() { return ocular.clientWidth || 320; }
    function escala() { return tamanhoOcular() / obj().campoVisivel; }
    function posicionar() {
      if (!svg) return;
      var e = escala();
      var t = tamanhoOcular();
      var meia = t / 2 / e;
      v.x = Math.min(Math.max(v.x, Math.min(meia, campo.largura / 2)), Math.max(campo.largura - meia, campo.largura / 2));
      v.y = Math.min(Math.max(v.y, Math.min(meia, campo.altura / 2)), Math.max(campo.altura - meia, campo.altura / 2));
      svg.style.transform = 'translate(' + Math.round(t / 2 - v.x * e) + 'px, ' + Math.round(t / 2 - v.y * e) + 'px)';
    }
    function mover(dx, dy) { v.x += dx; v.y += dy; posicionar(); }
    function desenhar() {
      M.limpar(ocular);
      var e = escala();
      var detalhe = v.obj === 'obj100';
      svg = DS.s('svg', { width: Math.round(campo.largura * e), height: Math.round(campo.altura * e), viewBox: '0 0 ' + Math.round(campo.largura * e) + ' ' + Math.round(campo.altura * e), class: 'mc-campo', focusable: 'false' });
      DS.defs(svg);
      svg.appendChild(DS.s('rect', { width: Math.round(campo.largura * e), height: Math.round(campo.altura * e), fill: 'url(#mc-fundo)' }));
      var ordem = campo.celulas.slice().sort(function (a, b) { return (a.tipo === 'hemacia' ? 0 : a.tipo === 'plaqueta' ? 1 : 2) - (b.tipo === 'hemacia' ? 0 : b.tipo === 'plaqueta' ? 1 : 2); });
      ordem.forEach(function (c) {
        var g = DS.celula(c.tipo, c.d * e, c.semente, detalhe);
        g.setAttribute('transform', 'translate(' + Math.round(c.x * e * 10) / 10 + ' ' + Math.round(c.y * e * 10) / 10 + ')');
        g.dataset.n = c.n;
        if (J.entidade(c.tipo).leucocito) {
          g.setAttribute('role', 'button');
          g.setAttribute('tabindex', '0');
          var marca = v.marcas[c.n];
          g.setAttribute('aria-label', marca ? 'Leucócito marcado como ' + NOMES[marca] : 'Leucócito sem marcação');
          g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tocar(c); } });
        }
        svg.appendChild(g);
        if (v.marcas[c.n]) {
          var t = DS.s('text', { x: Math.round(c.x * e), y: Math.round((c.y - c.d / 2) * e - 4), 'text-anchor': 'middle', class: 'mc-etiqueta' });
          t.textContent = NOMES[v.marcas[c.n]];
          svg.appendChild(t);
        }
      });
      ocular.appendChild(svg);
      posicionar();
    }
    function tocar(c) {
      if (v.regua) { opcoes.aoMedir(c); return; }
      opcoes.aoTocar(c, obj());
    }
    // arrastar e tocar (ponteiro): arrasto pequeno = toque
    var arrasto = null;
    ocular.addEventListener('pointerdown', function (ev) {
      arrasto = { x0: ev.clientX, y0: ev.clientY, vx: v.x, vy: v.y, moveu: false };
      try { ocular.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ }
    });
    ocular.addEventListener('pointermove', function (ev) {
      if (!arrasto) return;
      var dx = ev.clientX - arrasto.x0;
      var dy = ev.clientY - arrasto.y0;
      if (Math.abs(dx) + Math.abs(dy) > 6) arrasto.moveu = true;
      if (!arrasto.moveu) return;
      var e = escala();
      v.x = arrasto.vx - dx / e;
      v.y = arrasto.vy - dy / e;
      posicionar();
    });
    ocular.addEventListener('pointerup', function (ev) {
      if (!arrasto) return;
      var a = arrasto;
      arrasto = null;
      if (a.moveu) return;
      var alvo = ev.target && ev.target.closest ? ev.target.closest('g[data-n]') : null;
      var n = alvo ? Number(alvo.dataset.n) : null;
      var c = n == null ? null : campo.celulas.filter(function (x) { return x.n === n; })[0];
      if (c) tocar(c);
    });
    var largura = 0;
    function aoRedimensionar() {
      if (!box.isConnected) { raiz.removeEventListener('resize', aoRedimensionar); return; }
      if (ocular.clientWidth === largura) return;
      largura = ocular.clientWidth;
      desenhar();
    }
    raiz.addEventListener('resize', aoRedimensionar);
    v.redesenhar = desenhar;
    v.elemento = box;
    v.iniciar = function () { desenhar(); atualizarBarra(); };
    v.objetiva = obj;
    return v;
  }

  function campoDoMicroscopio() {
    var semente = Date.now() & 0xffffffff;
    var campo = J.gerarCampo(semente, { largura: 160, altura: 160, leucocitos: 8 });
    var leuco = campo.celulas.filter(function (c) { return J.entidade(c.tipo).leucocito; });
    var r = { acertos: 0, erros: 0, sel: null };
    var sec = el('section', 'mc-jogo');
    var cab = el('div', 'mc-jogo-topo');
    cab.appendChild(voltar());
    var prog = el('span', 'mc-progresso');
    var tempo = el('span', 'mc-tempo');
    cab.appendChild(prog);
    cab.appendChild(tempo);
    sec.appendChild(cab);
    var palco = el('div', 'mc-palco');
    var lado = el('div', 'mc-lado');
    lado.appendChild(painelGuia('Este campo tem ' + leuco.length + ' leucócitos. Comece no 10x para achar a área boa, depois aumente e toque em cada leucócito para marcar o tipo.'));
    var opcoesBox = el('div', 'mc-opcoes');
    opcoesBox.setAttribute('role', 'group');
    opcoesBox.setAttribute('aria-label', 'Tipo do leucócito tocado');
    lado.appendChild(opcoesBox);
    var v = visor(campo, {
      objetivaInicial: 'obj10',
      aoTrocar: function (o) { falar(o.dica, 'pensa'); },
      aoMedir: function (c) { falar('Régua: ' + NOMES[c.tipo].toLowerCase() + ' com cerca de ' + c.d.toFixed(1).replace('.', ',') + ' µm de diâmetro.', 'pensa'); },
      aoTocar: function (c, o) {
        if (!o.identifica) { falar('Com 10x os leucócitos são só pontinhos. Aumente para 40x ou 100x para identificar.', 'pensa'); return; }
        if (v.marcas[c.n]) { falar('Este você já marcou como ' + NOMES[v.marcas[c.n]] + '.', 'pensa'); return; }
        r.sel = c;
        falar('Que leucócito é este?', 'pensa');
        M.limpar(opcoesBox);
        J.LEUCOCITOS.forEach(function (t) {
          opcoesBox.appendChild(M.botao(NOMES[t], 'lm-btn-sec mc-alt', function () { marcar(t); }));
        });
        var primeiro = opcoesBox.querySelector('button');
        if (primeiro) primeiro.focus();
      },
    });
    palco.appendChild(v.elemento);
    palco.appendChild(lado);
    sec.appendChild(palco);

    function atualizar() { prog.textContent = Object.keys(v.marcas).length + ' de ' + leuco.length + ' marcados · ' + r.acertos + ' acertos'; }
    function marcar(t) {
      var c = r.sel;
      if (!c) return;
      var ok = t === c.tipo;
      v.marcas[c.n] = c.tipo;
      var res = J.registrar(perfil, c.tipo, ok, { cronometrado: estado.cronometrado });
      if (ok) r.acertos++; else r.erros++;
      salvar();
      var extra = notificarConquistas(res);
      falar((ok ? 'Certo: ' : 'Era ' + NOMES[c.tipo].toLowerCase() + ', não ' + NOMES[t].toLowerCase() + '. ') + pistas(c.tipo) + (extra ? ' ' + extra : ''), ok ? 'acerto' : 'erro');
      M.limpar(opcoesBox);
      r.sel = null;
      v.redesenhar();
      atualizar();
      if (Object.keys(v.marcas).length >= leuco.length) {
        opcoesBox.appendChild(M.botao('Ver o resultado', 'lm-btn mc-proxima', fim));
      }
    }
    function fim() {
      pararRelogio();
      var total = r.acertos + r.erros;
      registrarRodada(r.acertos, total, 'Campo do microscópio');
      var b = { xp: 0, conquistas: [], subiuNivel: false };
      if (estado.cronometrado && r.erros === 0 && total === leuco.length) b = J.bonus(perfil, 'relampago', 30);
      salvar();
      resultado('Campo do microscópio', r.acertos, total, notificarConquistas(b), 'campo');
    }
    sec.iniciar = function () { v.iniciar(); atualizar(); iniciarRelogio(240, fim, tempo); };
    return sec;
  }

  // ------------------------------------------------------------------ áreas M2 a M4
  /** Escolha da área (etapas do plano): botões de alternância com aria-pressed. */
  function seletorArea() {
    var box = el('div', 'mc-areas');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Área do microscópio');
    var lista = [{ id: 'hematologia', nome: 'Hematologia' }].concat(AR ? AR.AREAS : []);
    lista.forEach(function (a) {
      var b = M.botao(a.nome, 'lm-btn-sec mc-area', function () { estado.area = a.id; irPara('inicio'); });
      b.dataset.area = a.id;
      b.setAttribute('aria-pressed', String(estado.area === a.id));
      box.appendChild(b);
    });
    return box;
  }

  function areaDe(id) { return AR.AREAS.filter(function (a) { return a.id === id; })[0]; }
  function estruturasDe(areaId) { return AR.ESTRUTURAS.filter(function (e) { return e.area === areaId && (!DA || DA.temDesenho(e.id)); }); }

  function modosArea(areaId) {
    var a = areaDe(areaId);
    var box = el('section', 'mc-area-modos');
    box.appendChild(el('h2', '', a.nome + ' · ' + a.amostra));
    box.appendChild(el('p', 'lm-mini', a.descricao + ' ' + estruturasDe(areaId).length + ' estruturas, desenhadas em escala, com a régua.'));
    var modos = el('div', 'mc-modos');
    [
      ['area-uma', 'Uma estrutura por vez', '10 imagens desta área. Escolha o nome certo; a Guia explica as pistas de cada uma.'],
      ['area-casos', 'Casos clínicos', 'A história do paciente e a imagem do exame: ache o que ela mostra.'],
    ].forEach(function (m) {
      var c = el('article', 'mc-modo');
      c.appendChild(el('h3', '', m[1]));
      c.appendChild(el('p', 'lm-mini', m[2]));
      var b = M.botao(m[0] === 'area-casos' ? 'Ver os casos' : 'Jogar', 'lm-btn', function () { irPara(m[0], areaId); });
      b.dataset.modo = m[0];
      c.appendChild(b);
      modos.appendChild(c);
    });
    box.appendChild(modos);
    return box;
  }

  function legendaArea(alvo, e) {
    alvo.textContent = e.tecnica + ' · Desenho científico em escala (barra de escala no canto). Referência: ' + AR.OBRAS[e.fontes[0].obraId] + ' (' + e.fontes[0].tema + ').';
  }

  function umaPorVezArea(areaId) {
    var rnd = J.sorteador(Date.now() & 0xffffffff);
    var tipos = estruturasDe(areaId).map(function (e) { return e.id; });
    var fila = embaralhar(tipos, rnd).slice(0, Math.min(10, tipos.length));
    var r = { i: 0, acertos: 0, erros: 0 };
    var a = areaDe(areaId);
    var sec = el('section', 'mc-jogo');
    var cab = el('div', 'mc-jogo-topo');
    cab.appendChild(voltar());
    var prog = el('span', 'mc-progresso');
    var tempo = el('span', 'mc-tempo');
    cab.appendChild(prog);
    cab.appendChild(tempo);
    sec.appendChild(cab);
    var palco = el('div', 'mc-palco');
    var quadro = el('figure', 'mc-quadro mc-quadro-uma');
    var ocular = el('div', 'mc-ocular');
    quadro.appendChild(ocular);
    var leg = el('figcaption', 'lm-mini');
    quadro.appendChild(leg);
    palco.appendChild(quadro);
    var lado = el('div', 'mc-lado');
    lado.appendChild(painelGuia(a.nome + ': o que é isto? Use a barra de escala para estimar o tamanho e olhe a forma, a casca ou a parede e o que há dentro.'));
    var opcoes = el('div', 'mc-opcoes');
    opcoes.setAttribute('role', 'group');
    opcoes.setAttribute('aria-label', 'Alternativas');
    lado.appendChild(opcoes);
    palco.appendChild(lado);
    sec.appendChild(palco);

    var ferr = el('div', 'mc-ferramentas');
    lado.insertBefore(ferr, opcoes);
    function mostrar(respondida) {
      var certo = fila[r.i];
      var e = AR.ESTRUTURAS.filter(function (x) { return x.id === certo; })[0];
      var fotos = FOTOS_AREAS[certo] || [];
      M.limpar(ocular);
      M.limpar(ferr);
      if (fotos.length && !r.desenho) {
        var f = r.fotoDaVez || (r.fotoDaVez = fotos[Math.floor(rnd() * fotos.length)]);
        var im = el('img', 'mc-foto mc-foto-inteira');
        im.src = 'fotos/areas/' + f.arquivo;
        im.alt = 'Foto real de microscopia para identificar: ' + e.tecnica;
        ocular.appendChild(im);
        creditoFotoArea(leg, f, e, respondida);
      } else {
        var sv = DA.retrato(certo, r.semente, 320);
        sv.setAttribute('aria-label', 'Imagem de microscopia para identificar: ' + e.tecnica);
        ocular.appendChild(sv);
        legendaArea(leg, e);
      }
      if (fotos.length) {
        var bd = M.botao(r.desenho ? '📷 Voltar à foto' : '✏️ Comparar com o desenho', 'lm-btn-sec', function () { r.desenho = !r.desenho; mostrar(r.respondida); });
        bd.setAttribute('aria-pressed', String(!!r.desenho));
        ferr.appendChild(bd);
      }
    }
    function pergunta() {
      var certo = fila[r.i];
      prog.textContent = 'Imagem ' + (r.i + 1) + ' de ' + fila.length + ' · ' + r.acertos + ' acertos';
      r.desenho = false; r.fotoDaVez = null; r.respondida = false; r.semente = Math.floor(rnd() * 1e9);
      mostrar(false);
      var alts = embaralhar([certo].concat(embaralhar(tipos.filter(function (t) { return t !== certo; }), rnd).slice(0, 3)), rnd);
      M.limpar(opcoes);
      alts.forEach(function (t) {
        var b = M.botao(NOMES[t], 'lm-btn-sec mc-alt', function () { responder(t, b); });
        b.dataset.tipo = t;
        opcoes.appendChild(b);
      });
    }
    function responder(t, botao) {
      var certo = fila[r.i];
      var e = AR.ESTRUTURAS.filter(function (x) { return x.id === certo; })[0];
      var ok = t === certo;
      Array.prototype.forEach.call(opcoes.querySelectorAll('button'), function (b) { b.disabled = true; if (b.dataset.tipo === certo) b.classList.add('mc-certa'); });
      if (!ok) botao.classList.add('mc-errada');
      var res = J.registrar(perfil, certo, ok, { cronometrado: estado.cronometrado });
      if (ok) r.acertos++; else r.erros++;
      salvar();
      r.respondida = true;
      if (FOTOS_AREAS[certo] && !r.desenho) mostrar(true);
      var extra = notificarConquistas(res);
      falar((ok ? 'Isso! ' + e.nome + '. ' : 'Quase. Esta é: ' + e.nome + '. ') + e.pistas.join(' ') + (extra ? ' ' + extra : ''), ok ? 'acerto' : 'erro');
      var prox = M.botao(r.i + 1 >= fila.length ? 'Ver o resultado' : 'Próxima imagem', 'lm-btn mc-proxima', function () {
        r.i++;
        if (r.i >= fila.length) fim(); else pergunta();
      });
      opcoes.appendChild(prox);
      prox.focus();
    }
    function fim() {
      pararRelogio();
      var total = r.acertos + r.erros;
      registrarRodadaArea(r.acertos, total, a.nome);
      var b = { xp: 0, conquistas: [], subiuNivel: false };
      if (r.acertos >= 8) b = J.bonus(perfil, 'area-' + areaId, 20);
      if (estado.cronometrado && r.erros === 0 && total === fila.length) {
        var b2 = J.bonus(perfil, 'relampago', 30);
        b.conquistas = b.conquistas.concat(b2.conquistas); b.subiuNivel = b.subiuNivel || b2.subiuNivel;
      }
      salvar();
      resultado(a.nome + ': uma estrutura por vez', r.acertos, total, notificarConquistas(b), 'area-uma', areaId);
    }
    sec.iniciar = function () { pergunta(); iniciarRelogio(180, function () { fila.length = r.i + 1; fim(); }, tempo); };
    return sec;
  }

  function casosArea(areaId) {
    var a = areaDe(areaId);
    var sec = el('section', 'mc-casos');
    sec.appendChild(voltar());
    sec.appendChild(el('h2', '', 'Casos clínicos · ' + a.nome));
    AR.CASOS_AREAS.filter(function (c) { return c.area === areaId; }).forEach(function (c) {
      var art = el('article', 'mc-modo');
      art.appendChild(el('h3', '', c.titulo));
      art.appendChild(el('p', '', c.historia));
      var b = M.botao('Examinar a amostra', 'lm-btn', function () { irPara('area-caso', c.id); });
      b.dataset.caso = c.id;
      art.appendChild(b);
      sec.appendChild(art);
    });
    return sec;
  }

  function casoArea(casoId) {
    var caso = AR.CASOS_AREAS.filter(function (c) { return c.id === casoId; })[0];
    var e = AR.ESTRUTURAS.filter(function (x) { return x.id === caso.achado; })[0];
    var rnd = J.sorteador(Date.now() & 0xffffffff);
    var sec = el('section', 'mc-jogo');
    var cab = el('div', 'mc-jogo-topo');
    cab.appendChild(M.botao('← Casos de ' + areaDe(caso.area).nome.toLowerCase(), 'lm-btn-sec mc-voltar', function () { irPara('area-casos', caso.area); }));
    sec.appendChild(cab);
    var hist = el('article', 'mc-caso');
    hist.appendChild(el('h2', '', caso.titulo));
    hist.appendChild(el('p', '', caso.historia));
    sec.appendChild(hist);
    var palco = el('div', 'mc-palco');
    var quadro = el('figure', 'mc-quadro mc-quadro-uma');
    var ocular = el('div', 'mc-ocular');
    var sv = DA.retrato(e.id, Math.floor(rnd() * 1e9), 320);
    sv.setAttribute('aria-label', 'Imagem do exame do paciente: ' + e.tecnica);
    ocular.appendChild(sv);
    quadro.appendChild(ocular);
    var leg = el('figcaption', 'lm-mini');
    legendaArea(leg, e);
    quadro.appendChild(leg);
    palco.appendChild(quadro);
    var lado = el('div', 'mc-lado');
    lado.appendChild(painelGuia('Olhe a imagem do exame com a história em mente. O que ela mostra?'));
    var ops = el('div', 'mc-opcoes');
    ops.setAttribute('role', 'group');
    ops.setAttribute('aria-label', 'Alternativas');
    var outros = embaralhar(estruturasDe(caso.area).map(function (x) { return x.id; }).filter(function (id) { return id !== e.id; }), rnd).slice(0, 3);
    embaralhar([e.id].concat(outros), rnd).forEach(function (t) {
      var b = M.botao(NOMES[t], 'lm-btn-sec mc-alt', function () {
        var ok = t === e.id;
        Array.prototype.forEach.call(ops.querySelectorAll('button'), function (x) { x.disabled = true; if (x.dataset.tipo === e.id) x.classList.add('mc-certa'); });
        if (!ok) b.classList.add('mc-errada');
        var res = J.registrar(perfil, e.id, ok, { cronometrado: false });
        var bb = ok ? J.bonus(perfil, 'caso', 50) : { xp: 0, conquistas: [], subiuNivel: false };
        res.conquistas = res.conquistas.concat(bb.conquistas); res.subiuNivel = res.subiuNivel || bb.subiuNivel;
        salvar();
        registrarRodadaArea(ok ? 1 : 0, 1, areaDe(caso.area).nome);
        var extra = notificarConquistas(res);
        falar((ok ? 'Laudo certo! ' : 'Não é isso: é ' + e.nome.toLowerCase() + '. ') + caso.explicacao + (extra ? ' ' + extra : ''), ok ? 'acerto' : 'erro');
        ops.appendChild(M.botao('Voltar aos casos', 'lm-btn mc-proxima', function () { irPara('area-casos', caso.area); }));
      });
      b.dataset.tipo = t;
      ops.appendChild(b);
    });
    lado.appendChild(ops);
    palco.appendChild(lado);
    sec.appendChild(palco);
    return sec;
  }

  function registrarRodadaArea(acertos, total, nomeArea) {
    if (!total || !raiz.LaiftApi || typeof raiz.LaiftApi.call !== 'function') return;
    var envio = { module: 'laminas', mode: estado.cronometrado ? 'prova' : 'estudo', correct: acertos, total: total, topics: [nomeArea] };
    var k = novaChave();
    if (k) envio.idempotencyKey = k;
    raiz.LaiftApi.call('apiLearnSubmitQuizAttempt', envio);
  }

  // ------------------------------------------------------------------ campo com fotos reais
  /**
   * Mosaico de 8 leucócitos em fotos reais (acervo PBC), sorteados pela composição normal: tocar numa foto e marcar o
   * tipo. Cada foto aparece uma vez; o nome do arquivo é neutro, então o endereço não entrega a resposta.
   */
  function campoFotos() {
    var rnd = J.sorteador(Date.now() & 0xffffffff);
    var N = 8;
    var usadas = {};
    var celulas = [];
    for (var t = 0; celulas.length < N && t < 200; t++) {
      var tipo = J.sortearTipo(rnd);
      var lista = fotosDe(tipo).filter(function (f) { return !usadas[f.arquivo]; });
      if (!lista.length) continue;
      var f = lista[Math.floor(rnd() * lista.length)];
      usadas[f.arquivo] = true;
      celulas.push({ n: celulas.length, tipo: tipo, foto: f, marca: null });
    }
    var r = { acertos: 0, erros: 0, sel: null };
    var sec = el('section', 'mc-jogo');
    var cab = el('div', 'mc-jogo-topo');
    cab.appendChild(voltar());
    var prog = el('span', 'mc-progresso');
    var tempo = el('span', 'mc-tempo');
    cab.appendChild(prog);
    cab.appendChild(tempo);
    sec.appendChild(cab);
    var palco = el('div', 'mc-palco');
    var quadro = el('figure', 'mc-quadro mc-quadro-fotos');
    var grade = el('div', 'mc-mosaico');
    grade.setAttribute('role', 'group');
    grade.setAttribute('aria-label', 'Leucócitos do campo');
    quadro.appendChild(grade);
    var leg = el('figcaption', 'lm-mini');
    creditoFoto(leg);
    quadro.appendChild(leg);
    palco.appendChild(quadro);
    var lado = el('div', 'mc-lado');
    lado.appendChild(painelGuia('Este campo tem ' + celulas.length + ' leucócitos em fotos reais, a 1000x. Toque em cada um e marque o tipo: olhe o núcleo, os grânulos e o tamanho perto das hemácias.'));
    var opcoesBox = el('div', 'mc-opcoes');
    opcoesBox.setAttribute('role', 'group');
    opcoesBox.setAttribute('aria-label', 'Tipo do leucócito escolhido');
    lado.appendChild(opcoesBox);
    palco.appendChild(lado);
    sec.appendChild(palco);

    function marcados() { return celulas.filter(function (c) { return c.marca; }).length; }
    function atualizar() { prog.textContent = marcados() + ' de ' + celulas.length + ' marcados · ' + r.acertos + ' acertos'; }
    function desenhar() {
      M.limpar(grade);
      celulas.forEach(function (c) {
        var b = el('button', 'mc-tile' + (c.marca ? (c.marca === c.tipo ? ' mc-certa' : ' mc-errada') : '') + (r.sel === c ? ' mc-sel' : ''));
        b.type = 'button';
        b.dataset.n = c.n;
        b.setAttribute('aria-label', 'Leucócito ' + (c.n + 1) + (c.marca ? ': ' + NOMES[c.tipo] : ', sem marcação'));
        if (r.sel === c) b.setAttribute('aria-pressed', 'true');
        var img = el('img', 'mc-foto');
        img.src = 'fotos/sangue/' + c.foto.arquivo;
        img.alt = '';
        img.width = 360;
        img.height = 363;
        img.decoding = 'async';
        b.appendChild(img);
        if (c.marca) b.appendChild(el('span', 'mc-tile-nome', NOMES[c.tipo]));
        b.addEventListener('click', function () { escolher(c); });
        grade.appendChild(b);
      });
    }
    function escolher(c) {
      if (c.marca) { falar('Este você já marcou: ' + NOMES[c.tipo] + '.', 'pensa'); return; }
      r.sel = c;
      desenhar();
      falar('Que leucócito é o ' + (c.n + 1) + '?', 'pensa');
      M.limpar(opcoesBox);
      J.LEUCOCITOS.forEach(function (t) {
        opcoesBox.appendChild(M.botao(NOMES[t], 'lm-btn-sec mc-alt', function () { marcar(t); }));
      });
      var primeiro = opcoesBox.querySelector('button');
      if (primeiro) primeiro.focus();
    }
    function marcar(t) {
      var c = r.sel;
      if (!c) return;
      var ok = t === c.tipo;
      c.marca = t;
      var res = J.registrar(perfil, c.tipo, ok, { cronometrado: estado.cronometrado });
      if (ok) r.acertos++; else r.erros++;
      salvar();
      var extra = notificarConquistas(res);
      falar((ok ? 'Certo: ' : 'Era ' + NOMES[c.tipo].toLowerCase() + ', não ' + NOMES[t].toLowerCase() + '. ') + pistas(c.tipo) + (extra ? ' ' + extra : ''), ok ? 'acerto' : 'erro');
      r.sel = null;
      M.limpar(opcoesBox);
      desenhar();
      atualizar();
      if (marcados() >= celulas.length) opcoesBox.appendChild(M.botao('Ver o resultado', 'lm-btn mc-proxima', fim));
    }
    function fim() {
      pararRelogio();
      var total = r.acertos + r.erros;
      registrarRodada(r.acertos, total, 'Campo com fotos reais');
      var b = { xp: 0, conquistas: [], subiuNivel: false };
      if (estado.cronometrado && r.erros === 0 && total === celulas.length) b = J.bonus(perfil, 'relampago', 30);
      salvar();
      resultado('Campo com fotos reais', r.acertos, total, notificarConquistas(b), 'fotos');
    }
    sec.iniciar = function () { desenhar(); atualizar(); iniciarRelogio(180, fim, tempo); };
    return sec;
  }

  // ------------------------------------------------------------------ contagem diferencial (e casos clínicos)
  function contagem(caso) {
    var alvo = caso ? 50 : 100;
    var semente = Date.now() & 0xffffffff;
    var nCampo = 0;
    var campo = null;
    var r = { contagem: {}, real: {}, acertos: 0, erros: 0, sel: null, contados: 0 };
    J.LEUCOCITOS.forEach(function (t) { r.contagem[t] = 0; r.real[t] = 0; });
    var sec = el('section', 'mc-jogo');
    var cab = el('div', 'mc-jogo-topo');
    cab.appendChild(voltar());
    var prog = el('span', 'mc-progresso');
    cab.appendChild(prog);
    sec.appendChild(cab);
    if (caso) {
      var hist = el('article', 'mc-caso');
      hist.appendChild(el('h2', '', caso.titulo));
      hist.appendChild(el('p', '', caso.historia));
      hist.appendChild(el('p', 'lm-mini', 'Conte 50 leucócitos e depois responda à pergunta do caso.'));
      sec.appendChild(hist);
    }
    var palco = el('div', 'mc-palco');
    var lado = el('div', 'mc-lado');
    lado.appendChild(painelGuia('Toque num leucócito e aperte a tecla do contador com o tipo. Cada campo tem 10; ao terminar um, a lâmina anda sozinha.'));
    var teclas = el('div', 'mc-contador');
    teclas.setAttribute('role', 'group');
    teclas.setAttribute('aria-label', 'Contador manual');
    J.LEUCOCITOS.forEach(function (t) {
      var b = M.botao(NOMES[t] + ' · 0', 'lm-btn-sec mc-tecla', function () { contar(t); });
      b.dataset.tipo = t;
      teclas.appendChild(b);
    });
    lado.appendChild(teclas);
    var vagas = el('div', 'mc-visor-vaga');
    palco.appendChild(vagas);
    palco.appendChild(lado);
    sec.appendChild(palco);
    var v = null;

    function novoCampo() {
      nCampo++;
      campo = J.gerarCampo(semente + nCampo * 977, { largura: 160, altura: 160, leucocitos: 10, composicao: caso ? caso.composicao : null });
      v = visor(campo, {
        objetivaInicial: 'obj40',
        aoTrocar: function (o) { falar(o.dica, 'pensa'); },
        aoMedir: function (c) { falar('Régua: cerca de ' + c.d.toFixed(1).replace('.', ',') + ' µm.', 'pensa'); },
        aoTocar: function (c, o) {
          if (!o.identifica) { falar('Aumente para 40x ou 100x para identificar.', 'pensa'); return; }
          if (v.marcas[c.n]) { falar('Esta célula já foi contada.', 'pensa'); return; }
          r.sel = c;
          falar('Agora aperte a tecla do contador com o tipo desta célula.', 'pensa');
        },
      });
      M.limpar(vagas);
      vagas.appendChild(v.elemento);
      v.iniciar();
    }
    function atualizar() {
      prog.textContent = r.contados + ' de ' + alvo + ' leucócitos contados · campo ' + nCampo;
      Array.prototype.forEach.call(teclas.querySelectorAll('button'), function (b) { b.textContent = NOMES[b.dataset.tipo] + ' · ' + r.contagem[b.dataset.tipo]; });
    }
    function contar(t) {
      var c = r.sel;
      if (!c) { falar('Primeiro toque num leucócito do campo.', 'pensa'); return; }
      r.sel = null;
      v.marcas[c.n] = c.tipo;
      r.contagem[t]++;
      r.real[c.tipo]++;
      r.contados++;
      var ok = t === c.tipo;
      var res = J.registrar(perfil, c.tipo, ok, { cronometrado: estado.cronometrado });
      if (ok) r.acertos++; else r.erros++;
      salvar();
      var extra = notificarConquistas(res);
      falar(ok ? 'Contado.' + (extra ? ' ' + extra : '') : 'Atenção: era ' + NOMES[c.tipo].toLowerCase() + '. ' + pistas(c.tipo), ok ? 'acerto' : 'erro');
      v.redesenhar();
      atualizar();
      if (r.contados >= alvo) { fim(); return; }
      var restam = campo.celulas.filter(function (x) { return J.entidade(x.tipo).leucocito && !v.marcas[x.n]; }).length;
      if (!restam) { falar('Campo terminado. A lâmina andou para o próximo campo.', 'pensa'); novoCampo(); }
    }
    function fim() {
      var av = J.avaliarDiferencial(r.contagem, r.real);
      registrarRodada(r.acertos, r.acertos + r.erros, caso ? 'Caso clínico' : 'Contagem diferencial');
      var b = { xp: 0, conquistas: [], subiuNivel: false };
      if (!caso) {
        b = J.bonus(perfil, 'diferencial', 40);
        if (av.exata) { var b2 = J.bonus(perfil, 'diferencial-exato', 20); b.conquistas = b.conquistas.concat(b2.conquistas); b.subiuNivel = b.subiuNivel || b2.subiuNivel; }
      }
      salvar();
      if (caso) perguntaDoCaso(av, b);
      else telaDiferencial(av, notificarConquistas(b));
    }
    function perguntaDoCaso(av) {
      M.limpar(lado);
      lado.appendChild(painelGuia('Contagem fechada. Olhe a fórmula e responda: ' + caso.pergunta));
      lado.appendChild(tabelaDiferencial(av));
      var ops = el('div', 'mc-opcoes');
      caso.opcoes.forEach(function (o) {
        var b = M.botao(o[1], 'lm-btn-sec mc-alt', function () {
          var ok = o[0] === caso.correta;
          Array.prototype.forEach.call(ops.querySelectorAll('button'), function (x) { x.disabled = true; });
          b.classList.add(ok ? 'mc-certa' : 'mc-errada');
          var bb = ok ? J.bonus(perfil, 'caso', 50) : { xp: 0, conquistas: [], subiuNivel: false };
          salvar();
          var extra = notificarConquistas(bb);
          falar((ok ? 'Laudo certo! ' : 'Não é isso. ') + caso.explicacao + (extra ? ' ' + extra : ''), ok ? 'acerto' : 'erro');
          ops.appendChild(M.botao('Voltar ao Microscópio', 'lm-btn mc-proxima', function () { irPara('inicio'); }));
        });
        ops.appendChild(b);
      });
      lado.appendChild(ops);
      var ref = el('p', 'lm-mini', 'Referência: Hoffbrand AV, Moss PAH — Fundamentos em Hematologia de Hoffbrand, 7ª ed. Tema: ' + caso.fontes[0].tema + '.');
      lado.appendChild(ref);
    }
    function telaDiferencial(av, extra) {
      M.limpar(lado);
      lado.appendChild(painelGuia('Contagem de 100 fechada! Compare sua fórmula com o que havia de fato nos campos e com a referência. ' + (extra || '')));
      lado.appendChild(tabelaDiferencial(av));
      if (J.desbloqueado(perfil, 'automacao')) {
        var maq = el('div', 'mc-maquina');
        maq.appendChild(el('h3', '', '🤖 Contador automático'));
        var rnd = J.sorteador(semente);
        var ul = el('ul', 'lm-mini');
        av.linhas.forEach(function (l) {
          var m = Math.max(0, l.pctReal + (rnd() - 0.5) * 4);
          ul.appendChild(el('li', '', NOMES[l.tipo] + ': ' + m.toFixed(1).replace('.', ',') + ' %' + (l.dentroDaFaixa ? '' : ' — sinalizado para revisão')));
        });
        maq.appendChild(ul);
        maq.appendChild(el('p', 'lm-mini', 'A máquina conta milhares de células, mas sinaliza o que foge do esperado; quem confirma é o analista, no microscópio.'));
        lado.appendChild(maq);
      }
      lado.appendChild(M.botao('Voltar ao Microscópio', 'lm-btn mc-proxima', function () { irPara('inicio'); }));
    }
    sec.iniciar = function () { novoCampo(); atualizar(); };
    return sec;
  }

  function tabelaDiferencial(av) {
    var t = el('table', 'mc-tabela');
    var cap = el('caption', '', 'Fórmula leucocitária (%)');
    t.appendChild(cap);
    var th = el('tr');
    ['Tipo', 'Sua contagem', 'No campo', 'Referência'].forEach(function (x) { var c = el('th', '', x); c.scope = 'col'; th.appendChild(c); });
    var thead = el('thead');
    thead.appendChild(th);
    t.appendChild(thead);
    var tb = el('tbody');
    av.linhas.forEach(function (l) {
      var tr = el('tr');
      var nome = el('th', '', NOMES[l.tipo]);
      nome.scope = 'row';
      tr.appendChild(nome);
      tr.appendChild(el('td', '', l.pctContado.toFixed(1).replace('.', ',')));
      tr.appendChild(el('td', '', l.pctReal.toFixed(1).replace('.', ',')));
      tr.appendChild(el('td', l.dentroDaFaixa ? '' : 'mc-fora', l.faixa[0] + ' a ' + l.faixa[1] + (l.dentroDaFaixa ? '' : ' (fora)')));
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    var box = el('div', 'mc-tabela-box');
    box.appendChild(t);
    box.appendChild(el('p', 'lm-mini', 'Referência do adulto: Zago, Falcão e Pasquini — Tratado de Hematologia.'));
    return box;
  }

  function casos() {
    var sec = el('section', 'mc-casos');
    sec.appendChild(voltar());
    sec.appendChild(el('h2', '', 'Casos clínicos'));
    D.CASOS.forEach(function (c) {
      var a = el('article', 'mc-modo');
      a.appendChild(el('h3', '', c.titulo));
      a.appendChild(el('p', '', c.historia));
      a.appendChild(M.botao('Examinar o sangue', 'lm-btn', function () { irPara('caso', c.id); }));
      sec.appendChild(a);
    });
    return sec;
  }

  function resultado(modo, acertos, total, extra, refazer, arg) {
    var sec = el('section', 'mc-resultado');
    sec.appendChild(painelGuia((acertos === total ? 'Perfeito! ' : 'Boa! ') + 'Você acertou ' + acertos + ' de ' + total + '. ' + (extra || '')));
    sec.appendChild(el('h2', '', modo + ': resultado'));
    sec.appendChild(barraNivel());
    var acoes = el('div', 'lm-grupo-botoes');
    acoes.appendChild(M.botao('Jogar de novo', 'lm-btn', function () { irPara(refazer, arg); }));
    acoes.appendChild(voltar());
    sec.appendChild(acoes);
    M.substituir(app, [cabecalho(), sec]);
    if (guia && guia.lia && acertos === total) { try { guia.lia.celebrate(); } catch (e) { /* sem arte */ } }
  }

  function cabecalho() {
    return M.cabecalho('Microscópio', 'Identifique células no microscópio com a Guia: fotos reais, objetivas, régua, contador e casos clínicos.', 'Conteúdo educativo — fotos reais e desenhos científicos, com crédito');
  }

  function irPara(tela, arg) {
    pararRelogio();
    estado.tela = tela;
    var corpo;
    if (tela === 'uma') corpo = umaPorVez();
    else if (tela === 'campo') corpo = campoDoMicroscopio();
    else if (tela === 'fotos' && FOTOS) corpo = campoFotos();
    else if (tela === 'area-uma' && AR && DA) corpo = umaPorVezArea(arg);
    else if (tela === 'area-casos' && AR) corpo = casosArea(arg);
    else if (tela === 'area-caso' && AR && DA) corpo = casoArea(arg);
    else if (tela === 'contagem') corpo = contagem(null);
    else if (tela === 'casos') corpo = casos();
    else if (tela === 'caso') corpo = contagem(D.CASOS.filter(function (c) { return c.id === arg; })[0] || D.CASOS[0]);
    else corpo = inicio();
    M.substituir(app, [cabecalho(), corpo]);
    if (corpo.iniciar) corpo.iniciar();
    var h = app.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    raiz.scrollTo(0, 0);
  }

  raiz.MicroscopioJogo = { irPara: irPara, perfil: function () { return perfil; } };
  // Link direto para uma área (ex.: o Mapa do corpo manda para #area=urinalise).
  try {
    var pedida = /(?:^|[#&])area=([a-z]+)/.exec(raiz.location.hash || '');
    if (pedida && (pedida[1] === 'hematologia' || (AR && AR.AREAS.some(function (a) { return a.id === pedida[1]; })))) estado.area = pedida[1];
  } catch (e) { /* sem hash: começa na hematologia */ }
  Promise.all([cargaFotos, cargaFotosAreas]).then(function () { irPara('inicio'); });
  doc.title = 'Microscópio · LAIFT';
})(typeof window !== 'undefined' ? window : globalThis);
