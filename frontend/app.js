/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
(function () {
  'use strict';

  // ===========================================================================
  // URL da API (backend em Cloudflare Workers — ver worker/). Não é segredo —
  // é o mesmo endereço público documentado no README; nenhuma credencial
  // trafega aqui, só o token de sessão opaco que o próprio backend emite
  // após login.
  // ===========================================================================
  // A mesma build serve as duas origens durante a migração (docs/
  // MIGRACAO_CLOUDFLARE.md): em laift.com.br fala com api.laift.com.br; no
  // GitHub Pages e em localhost segue no endereço *.workers.dev. É o mesmo
  // Worker respondendo nos dois — só muda o nome pelo qual ele é alcançado.
  var API_BASE_URL = (function () {
    var host = window.location.hostname;
    if (host === 'laift.com.br' || host === 'www.laift.com.br') return 'https://api.laift.com.br';
    // Homologação: front e API próprios, com banco separado (docs/DEPLOYMENT.md).
    if (host === 'staging.laift.com.br') return 'https://staging-api.laift.com.br';
    return 'https://plataforma-membros-api.diretoria-dpf.workers.dev';
  })();

  // ===========================================================================
  // Desestímulo cosmético a clique-direito / atalhos de DevTools.
  //
  // IMPORTANTE: isto NÃO é segurança e não deve ser tratado como tal. Não
  // existe forma de impedir de verdade a inspeção de uma página no
  // navegador do próprio usuário (desativar JS, outro navegador, ferramentas
  // de rede como o próprio "curl" continuam funcionando). Como não há nenhum
  // segredo no código do cliente — senha, hash, credencial de banco, tudo
  // fica só no servidor (Worker + Neon) — não há o que "vazar" mesmo com o
  // DevTools aberto. Isto existe apenas por pedido explícito, como
  // decoração/atrito leve, e pode ser removido a qualquer momento sem
  // qualquer impacto de segurança real.
  // ===========================================================================
  document.addEventListener('contextmenu', function (evt) { evt.preventDefault(); });
  document.addEventListener('keydown', function (evt) {
    var key = (evt.key || '').toUpperCase();
    var blocked =
      key === 'F12' ||
      (evt.ctrlKey && evt.shiftKey && (key === 'I' || key === 'J' || key === 'C')) ||
      (evt.metaKey && evt.altKey && (key === 'I' || key === 'J' || key === 'C')) ||
      (evt.ctrlKey && key === 'U');
    if (blocked) evt.preventDefault();
  });

  // ===========================================================================
  // Estado do cliente + cache de sessão
  //
  // Decisão de produto (revisitada em 2026-09-25): o token de sessão agora é
  // espelhado em localStorage com expiração própria de 30 minutos (mesmo TTL
  // que o servidor já aplica à sessão), para a pessoa continuar logada ao
  // atualizar a página ou fechar e voltar ao navegador. Isso troca uma
  // mitigação de profundidade contra XSS persistente (token só em memória)
  // por conveniência de uso — decisão consciente, não um descuido: o
  // servidor CONTINUA revalidando a sessão a cada chamada (nunca confia só
  // no que está salvo aqui), e o valor salvo nunca é a senha nem nada além
  // do token opaco + o horário em que expira. Ver docs/SECURITY.md.
  // ===========================================================================
  var SESSION_CACHE_KEY = 'pm_session';
  var SESSION_TTL_MS = 30 * 60 * 1000;
  var sessionExpiryTimer = null;

  var state = {
    sessionToken: null,
    profile: null, // { id, fullName, role } (+ email e username depois de apiGetMyProfile)
  };

  // SEC-10: o que sai por window.App.getState() não tem o token (frontend/session-view.js).
  var publicSession = window.LaiftSessionView.create(
    function () { return state.sessionToken; },
    function () { return state.profile; }
  );

  // >>> profile-id (puro)
  // O id do PRÓPRIO perfil (UUID) chega em apiLogin, apiLoginMfa e apiGetMyProfile e serve ao onboarding.
  // O cache de sessão (localStorage) continua guardando só o token e a validade: ao restaurar, o perfil
  // (e o id) vem de apiGetMyProfile, então nenhum dado novo é gravado no navegador.
  var PROFILE_ID_FORMAT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /** Id do perfil: só vale texto em formato UUID; qualquer outra coisa vira undefined. */
  function profileIdOf(value) {
    return typeof value === 'string' && PROFILE_ID_FORMAT.test(value) ? String(value) : undefined;
  }

  /** Perfil do estado a partir da resposta do login: cópia (nunca o objeto cru da API) com o id validado. */
  function profileFromResponse(raw) {
    var profile = Object.assign({}, raw);
    profile.id = profileIdOf(raw && raw.id);
    return profile;
  }

  /** Perfil já no estado + id da resposta. Resposta sem id válido (servidor antigo) mantém o id que já havia. */
  function mergeProfileId(profile, raw) {
    var id = profileIdOf(raw && raw.id);
    return id ? Object.assign({}, profile, { id: id }) : profile;
  }
  // <<< profile-id (puro)

  // >>> role-info (puro)
  // Cargos funcionais e capacidades (ADR 0010) chegam em apiGetMyProfile. A interface (roles-ui.js, data-cap) só
  // decide o que mostrar: nada é liberado por eles aqui, e o servidor confere de novo a cada chamada.
  var ROLE_INFO_ITEM = /^[a-z][a-z0-9_.]{0,63}$/;

  function roleInfoList(value) {
    return Array.isArray(value) ? value.filter(function (v) { return typeof v === 'string' && ROLE_INFO_ITEM.test(v); }) : [];
  }

  /** Perfil + cargos e capacidades da resposta (cópia nova; resposta sem os campos deixa listas vazias). */
  function withRoleInfo(profile, raw) {
    return Object.assign({}, profile, {
      functionalRoles: roleInfoList(raw && raw.functionalRoles),
      capabilities: roleInfoList(raw && raw.capabilities),
      roleMfaPending: !!(raw && raw.roleMfaPending === true),
    });
  }
  // <<< role-info (puro)

  function saveSessionCache(token) {
    try {
      localStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({ token: token, expiresAt: Date.now() + SESSION_TTL_MS }));
    } catch (err) {
      // localStorage indisponível (modo privado, cookies bloqueados etc.) —
      // a plataforma continua funcionando, só sem persistir entre recargas.
    }
  }

  function readSessionCache() {
    try {
      var raw = localStorage.getItem(SESSION_CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.token || !parsed.expiresAt || parsed.expiresAt <= Date.now()) {
        localStorage.removeItem(SESSION_CACHE_KEY);
        return null;
      }
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function clearSessionCache() {
    try { localStorage.removeItem(SESSION_CACHE_KEY); } catch (err) { /* ignora */ }
    if (sessionExpiryTimer) { clearTimeout(sessionExpiryTimer); sessionExpiryTimer = null; }
    if (window.LaiftOnboarding) window.LaiftOnboarding.reset(); // fecha o diálogo ao sair ou expirar a sessão
  }

  /** Agenda o retorno automático à tela de login exatamente quando o cache expira, mesmo com a aba aberta o tempo todo. */
  function scheduleSessionExpiry(expiresAt) {
    if (sessionExpiryTimer) clearTimeout(sessionExpiryTimer);
    var msLeft = Math.max(0, expiresAt - Date.now());
    sessionExpiryTimer = setTimeout(function () {
      clearSessionCache();
      state.sessionToken = null;
      state.profile = null;
      // A chave de mensageria (e a frase-secreta derivada dela) só vive em
      // memória desta aba — nunca deve sobreviver ao fim da sessão. Ver
      // DP-9 do plano e o cabeçalho de segurança de frontend/messaging.js.
      if (window.LaiftMessaging) window.LaiftMessaging.resetMessagingState();
      if (window.LaiftLearning) window.LaiftLearning.reset();
      // Fase 3 — painel admin de IA: descarta respostas pendentes e dados exibidos.
      if (window.LaiftAdminAi) window.LaiftAdminAi.reset();
      if (window.LaiftAdminModeration) window.LaiftAdminModeration.reset(); // moderação da Guia: some da tela com a sessão
      if (window.LaiftAdminRoles) window.LaiftAdminRoles.reset();
      if (window.LaiftSelectionAdmin) window.LaiftSelectionAdmin.reset();
      if (window.LaiftPrivacy) window.LaiftPrivacy.reset();
      if (window.LaiftPrivacyAdmin) window.LaiftPrivacyAdmin.reset();
      if (window.LaiftRoles) window.LaiftRoles.apply(document, null); // menu Gestão e telas por cargo somem com a sessão
    if (window.LaiftAdminUsage) window.LaiftAdminUsage.reset(); // uso da plataforma (DAT-01): idem
      resetLibraryModules();
      resetAgentCards();
      resetAdminDashboardChart();
      if (window.LaiftHome && window.LaiftHome.reset) window.LaiftHome.reset(); // solta gráficos e observers do Início
      if (window.LaiftHighlights) window.LaiftHighlights.reset(document); // esconde o bloco Na Liga
      if (window.LaiftMentoring) window.LaiftMentoring.reset(); // solta o resumo de progresso na tela
      resetHomeV2(); // solta a Início v3
      document.getElementById('app-root').classList.add('hidden');
      document.getElementById('public-shell').classList.remove('hidden');
      showPublicScreen('screen-welcome');
      // Guia: a conversa da conta que expirou não pode ficar à vista na tela de login.
      if (window.LaiftAssistant) window.LaiftAssistant.refresh();
      setStatus('msg-login', 'Sua sessão expirou. Faça login novamente.', 'info');
    }, msLeft);
  }

  // ===========================================================================
  // Expiração por INATIVIDADE (revisitado em 2026-09-25): os 30min deixam de
  // contar a partir só do login e passam a contar a partir da última
  // atividade real — clique, tecla ou toque em qualquer lugar da tela.
  // Quem está de fato usando a plataforma nunca é derrubado no meio do uso;
  // quem deixa a aba aberta e parada é desconectado 30min depois da última
  // interação, não 30min depois do login. Sem esses eventos, o timer nunca é
  // adiado e o comportamento antigo (30min fixos) permanece intacto.
  //
  // O throttle evita gravar no localStorage a cada clique — só atualiza o
  // horário de expiração (e reagenda o timer) no máximo 1x a cada 30s de
  // atividade contínua, o que já é bem mais frequente do que qualquer
  // sessão real precisaria.
  // ===========================================================================
  var ACTIVITY_RESET_THROTTLE_MS = 30 * 1000;
  var lastActivityResetAt = 0;

  function resetSessionExpiryOnActivity() {
    if (!state.sessionToken) return;
    var now = Date.now();
    if (now - lastActivityResetAt < ACTIVITY_RESET_THROTTLE_MS) return;
    lastActivityResetAt = now;
    saveSessionCache(state.sessionToken);
    scheduleSessionExpiry(now + SESSION_TTL_MS);
    callApi('apiTouchSession', state.sessionToken);
  }

  ['click', 'keydown', 'touchstart'].forEach(function (evtName) {
    document.addEventListener(evtName, resetSessionExpiryOnActivity, { passive: true });
  });

  // ===========================================================================
  // Utilitários de DOM seguros (nunca innerHTML com dado dinâmico)
  // ===========================================================================
  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value === null || value === undefined) return;
        if (key === 'className') el.className = value;
        else if (key.indexOf('on') === 0 && typeof value === 'function') el.addEventListener(key.slice(2), value);
        else el.setAttribute(key, value);
      });
    }
    (children || []).forEach(function (child) {
      if (child === null || child === undefined) return;
      if (typeof child === 'string' || typeof child === 'number') {
        el.appendChild(document.createTextNode(String(child)));
      } else {
        el.appendChild(child);
      }
    });
    return el;
  }

  function text(tag, value, attrs) {
    return h(tag, attrs, [String(value === null || value === undefined ? '' : value)]);
  }

  function setStatus(elId, message, kind) {
    var el = document.getElementById(elId);
    if (!el) return;
    el.textContent = message || '';
    if (kind) el.setAttribute('data-kind', kind);
    else el.removeAttribute('data-kind');
  }

  // Listas assíncronas: esqueleto enquanto carrega (showSkeleton), erro com
  // "Tentar de novo" em falha. resetListForLoading limpa a lista e marca aria-busy;
  // renderList e showListError removem a marcação ao terminar.
  function resetListForLoading(containerId) {
    var container = document.getElementById(containerId);
    if (!container) return;
    clearEl(container);
    if (window.LaiftStates) window.LaiftStates.setBusy(container, true);
  }

  function showListError(containerId, res, retry) {
    var container = document.getElementById(containerId);
    if (!container) return;
    clearEl(container);
    var states = window.LaiftStates;
    if (!states) {
      container.appendChild(h('p', { className: 'empty-state' }, [(res && res.message) || 'Tente novamente em instantes.']));
      return;
    }
    states.setBusy(container, false);
    container.appendChild(states.createStateNode(document, 'error', {
      message: states.errorMessageFor(res),
      actionLabel: 'Tentar de novo',
      onAction: retry,
    }));
  }

  function renderAsyncList(containerId, res, items, renderItem, emptyMessage, retry) {
    var states = window.LaiftStates;
    var verdict = states ? states.resolveListState(res, items) : { kind: res && res.success ? 'ready' : 'error' };
    if (verdict.kind === 'error') showListError(containerId, res, retry);
    else renderList(containerId, items, renderItem, emptyMessage);
  }

  function renderList(containerId, items, renderItem, emptyMessage) {
    var container = document.getElementById(containerId);
    if (!container) return;
    clearEl(container);
    if (window.LaiftStates) window.LaiftStates.setBusy(container, false);
    if (!items || !items.length) {
      // Estado vazio padronizado (shared-states.js); sem ele, o parágrafo antigo.
      if (window.LaiftStates) container.appendChild(window.LaiftStates.createStateNode(document, 'empty', { title: emptyMessage }));
      else container.appendChild(h('p', { className: 'empty-state' }, [emptyMessage]));
      return;
    }
    items.forEach(function (item) {
      container.appendChild(renderItem(item));
    });
  }

  function formatDate(iso) {
    if (!iso) return 'Não informado';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('pt-BR');
  }

  // ===========================================================================
  // Correção de bug real: um <input type="datetime-local"> devolve uma string
  // SEM fuso horário (ex.: "2026-09-25T14:30"). Enviar essa string crua para
  // o servidor é ambíguo — o motor JS do Worker interpreta "sem fuso" como
  // UTC, mas a pessoa escolheu esse horário no fuso LOCAL dela no navegador.
  // Isso fazia `new Date(valorCru)` no servidor gravar um horário até 3h
  // diferente do pretendido, fazendo votações/eventos/tarefas parecerem
  // fechados ou abertos na hora errada. `new Date(valorCru)` AQUI, no
  // navegador, interpreta corretamente como hora local (é o navegador que
  // sabe o fuso do usuário) — daí convertemos para ISO com fuso explícito
  // antes de mandar, o que remove a ambiguidade em qualquer lugar que leia.
  // ===========================================================================
  function localDateTimeToIso(value) {
    if (!value) return '';
    var d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return d.toISOString();
  }

  // ===========================================================================
  // Upload de imagem (avatar / capa de evento): lê o arquivo como data URL e
  // separa o prefixo "data:image/png;base64," do payload puro, que é o que o
  // backend espera (ver worker/src/services/mediaService.js). O limite de
  // 2MB/5MB aqui é só conveniência de UX — o servidor sempre revalida o
  // tamanho real nos bytes decodificados antes de gravar no R2.
  // ===========================================================================
  var MAX_AVATAR_FILE_BYTES = 2 * 1024 * 1024;
  var MAX_EVENT_IMAGE_FILE_BYTES = 5 * 1024 * 1024;

  function readFileAsBase64(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || '');
        var comma = result.indexOf(',');
        resolve(comma === -1 ? '' : result.slice(comma + 1));
      };
      reader.onerror = function () { reject(new Error('Não foi possível ler o arquivo.')); };
      reader.readAsDataURL(file);
    });
  }

  function setAvatarPreview(imgId, placeholderId, src) {
    var img = document.getElementById(imgId);
    var placeholder = document.getElementById(placeholderId);
    if (!img) return;
    if (src) {
      img.src = src;
      img.classList.remove('hidden');
      if (placeholder) placeholder.classList.add('hidden');
    } else {
      img.removeAttribute('src');
      img.classList.add('hidden');
      if (placeholder) placeholder.classList.remove('hidden');
    }
  }

  // ===========================================================================
  // Ponte com o servidor — API HTTP/JSON do Worker (worker/src/index.js).
  //
  // O Worker responde preflight CORS de verdade, então aqui já dá pra usar
  // "application/json" normalmente — o navegador dispara um OPTIONS antes,
  // e o Worker responde com os cabeçalhos corretos restritos à origem
  // permitida (ver ALLOWED_ORIGINS em worker/wrangler.toml).
  // ===========================================================================
  // >>> api-fetch (puro)
  // Toda chamada tem tempo limite: sem ele, uma requisição presa deixava
  // "Carregando…" para sempre. A Guia e a reindexação da base podem demorar
  // mais (IA), por isso têm um limite maior. Os erros saem em português.
  var API_TIMEOUT_MS = 20000;
  var API_LONG_TIMEOUT_MS = 90000;
  var API_LONG_ACTIONS = /^(apiAssistantChat|apiAdminReindexKb)$/;
  var API_MESSAGES = {
    timeout: 'O servidor demorou demais para responder. Confira sua conexão e tente de novo.',
    network: 'Sem conexão com o servidor. Confira sua internet e tente de novo.',
    http: 'O servidor não conseguiu responder agora. Tente de novo em instantes.',
    rate: 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.',
    offline: 'Você está sem internet. Reconecte-se e tente de novo.',
  };
  // OPS-06: o Worker só devolve status HTTP real (400/401/403/404/409/429/5xx) a quem pedir com este cabeçalho.
  // O corpo {success:false,message} é o mesmo de antes; sem o cabeçalho tudo segue HTTP 200.
  var API_STATUS_HEADER = 'X-Laift-Status';
  var API_RETRY_DELAY_MS = 700;
  // Só leituras idempotentes (sem efeito colateral) podem ser repetidas, 1 vez, em falha de rede ou 5xx.
  // Escrita nunca: repetir um voto, envio ou cadastro poderia duplicar o efeito.
  var API_RETRYABLE_READS = [
    'apiGetMyProfile', 'apiGetMyMetrics', 'apiGetMyTimeseries', 'apiGetMyDashboardSeries', 'apiGetHomeSummary',
    'apiGetFeatureFlags', 'apiListEvents', 'apiListRecentCompletedEvents', 'apiListMyProposals',
    'apiListOpenProposalsForVoting', 'apiGetProposalResults', 'apiListTasks', 'apiListTaskComments',
    'apiGetMemberProfile', 'apiGetOrgChart', 'apiListIncomingConnectionRequests', 'apiListMyConnections',
    'apiListMyBlocks', 'apiListConversations', 'apiLearnGetMyStats', 'apiLearnLibraryListFavorites',
    'apiLearnLibraryListCollections', 'apiLearnLibraryGetCollection', 'apiLearnLibraryPublicCatalog', 'apiLearnLibrarySearch',
  ];

  function isRetryableRead(fnName) {
    return API_RETRYABLE_READS.indexOf(String(fnName || '')) !== -1;
  }

  function apiTimeoutFor(fnName) {
    return API_LONG_ACTIONS.test(String(fnName || '')) ? API_LONG_TIMEOUT_MS : API_TIMEOUT_MS;
  }

  /**
   * fetch + JSON com tempo limite. Resolve { status, data }: com a resposta da API (inclusive {success:false} em HTTP 4xx/5xx,
   * tratada igual à de HTTP 200). Rejeita com Error (mensagem em português), err.kind = timeout | network | rate | http e err.status.
   */
  function fetchEnvelope(fetchFn, url, init, timeoutMs, AbortCtor) {
    var controller = typeof AbortCtor === 'function' ? new AbortCtor() : null;
    var timer = null;
    function fail(kind, status) {
      var offline = kind === 'network' && typeof navigator !== 'undefined' && navigator && navigator.onLine === false;
      var e = new Error(API_MESSAGES[offline ? 'offline' : kind]);
      e.kind = kind;
      if (status) e.status = status;
      return e;
    }
    var timeout = new Promise(function (resolve, reject) {
      timer = setTimeout(function () {
        if (controller) controller.abort();
        reject(fail('timeout'));
      }, timeoutMs);
    });
    var request = Promise.resolve()
      .then(function () { return fetchFn(url, Object.assign({}, init, controller ? { signal: controller.signal } : {})); })
      .then(function (res) {
        var status = typeof res.status === 'number' ? res.status : (res.ok ? 200 : 500);
        return res.json().then(function (data) { return { status: status, data: data }; }, function () { return { status: status, data: undefined }; });
      }, function () { throw fail('network'); })
      .then(function (out) {
        var isEnvelope = out.data && typeof out.data === 'object' && !Array.isArray(out.data);
        if (out.status >= 200 && out.status < 300) {
          if (!isEnvelope && out.data === undefined) throw fail('http', out.status);
          return out;
        }
        if (isEnvelope && out.data.success === false) return out;
        throw fail(out.status === 429 ? 'rate' : 'http', out.status);
      });
    return Promise.race([request, timeout]).then(function (out) {
      clearTimeout(timer);
      return out;
    }, function (err) {
      clearTimeout(timer);
      throw err && err.kind ? err : fail('network');
    });
  }

  function fetchJsonWithTimeout(fetchFn, url, init, timeoutMs, AbortCtor) {
    return fetchEnvelope(fetchFn, url, init, timeoutMs, AbortCtor).then(function (out) { return out.data; });
  }

  /** Como fetchJsonWithTimeout, mas leitura idempotente (isRetryableRead) é repetida UMA vez em falha de rede ou 5xx. */
  function fetchJsonWithRetry(fnName, fetchFn, url, init, timeoutMs, AbortCtor, sleepFn) {
    var canRetry = isRetryableRead(fnName);
    var AGAIN = {};
    var sleep = sleepFn || function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
    function attempt(isLast) {
      return fetchEnvelope(fetchFn, url, init, timeoutMs, AbortCtor).then(function (out) {
        if (out.status >= 500 && !isLast) return AGAIN;
        return out.data;
      }, function (err) {
        if (!isLast && (err.kind === 'network' || (err.kind === 'http' && err.status >= 500))) return AGAIN;
        throw err;
      });
    }
    return attempt(!canRetry).then(function (data) {
      if (data !== AGAIN) return data;
      return sleep(API_RETRY_DELAY_MS).then(function () { return attempt(true); });
    });
  }

  var RESTORE_RETRY_MS = 8000;

  /** Recarga com sessão salva: entra (ok), tenta de novo sem apagar a sessão (rede) ou volta ao login (sessão recusada). */
  function restoreOutcome(res) {
    if (res && res.success) return 'ok';
    if (res && res.networkUnavailable) return 'retry';
    return 'logout';
  }
  // <<< api-fetch (puro)

  function api(fnName) {
    var args = Array.prototype.slice.call(arguments, 1);
    var headers = { 'Content-Type': 'application/json' };
    headers[API_STATUS_HEADER] = '1';
    return fetchJsonWithRetry(fnName, fetch.bind(window), API_BASE_URL, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ action: fnName, args: args }),
      credentials: 'include', // cookie de sessão HttpOnly (SEC-08); sem a flag, o navegador não envia nada
    }, apiTimeoutFor(fnName), typeof AbortController === 'function' ? AbortController : null);
  }

  var systemUnavailableState = false;

  function showSystemUnavailable(show) {
    if (show === systemUnavailableState) return;
    systemUnavailableState = show;

    if (!state.sessionToken) {
      // Na tela de login, mostrar a mensagem no area de status normal
      var msgEl = document.getElementById('msg-login');
      if (msgEl) {
        if (show) {
          setStatus('msg-login', 'Sistema temporariamente indisponível. Por favor, tente novamente em alguns instantes.', 'error');
        }
      }
    } else {
      // Na app autenticada, mostrar um banner fixo no topo do main
      var appMain = document.querySelector('.app-main');
      if (!appMain) return;

      var existingBanner = document.getElementById('api-unavailable-banner');
      if (show && !existingBanner) {
        var banner = h('div', { id: 'api-unavailable-banner', style: 'margin-bottom: 16px; padding: 16px; background: var(--danger-soft); border: 1px solid var(--danger); border-radius: var(--radius-md); color: var(--text);' }, [
          h('div', {}, [
            text('h3', 'Sistema indisponível', { style: 'margin: 0 0 6px; color: var(--danger);' }),
            text('p', 'Estamos tendo dificuldades de comunicação com o servidor. Tente novamente em alguns instantes.', { style: 'margin: 0; color: var(--muted); font-size: 14px;' }),
          ]),
        ]);
        appMain.insertBefore(banner, appMain.firstChild);
      } else if (!show && existingBanner) {
        existingBanner.remove();
      }
    }
  }

  function callApi(fnName) {
    var args = Array.prototype.slice.call(arguments, 1);
    return api.apply(null, [fnName].concat(args)).then(function (res) {
      // Uma chamada que chegou e voltou (mesmo com success:false por regra de
      // negócio, ex.: validação) prova que a comunicação com o servidor está
      // OK — sem isto, um único soluço de rede deixava o banner "Sistema
      // indisponível" preso na tela pelo resto da sessão, mesmo com tudo
      // voltando a funcionar normalmente logo em seguida.
      showSystemUnavailable(false);
      if (res && res.mfaSetupRequired) requireMfaSetup();
      return res;
    }, function (err) {
      showSystemUnavailable(true);
      return { success: false, message: (err && err.message) || 'Falha de comunicação com o servidor.', networkUnavailable: true };
    });
  }

  // ===========================================================================
  // Fase 2 — ponte dos módulos de aprendizagem com a Worker
  // (docs/PLANO_FASES_2_3_4.md, Contrato 3). Os módulos chamam
  // window.LaiftApi.call(action, input) (modulos/shared/laift-identity.js),
  // que encaminha para cá. Regras:
  //  - allowlist FECHADA por prefixo: um módulo só alcança endpoints de
  //    aprendizagem/presença/IA — nunca apiAdminBanUser, apiSendMessage etc.
  //    A autorização real continua no servidor (papel checado na Worker);
  //    isto só reduz o que um módulo comprometido consegue sequer tentar;
  //  - o token de sessão é prefixado AQUI e nunca é devolvido ao módulo;
  //  - timeout de 60 s (a IA da Equipe 3 pode demorar) e qualquer falha vira
  //    { success:false, message } — o módulo nunca recebe exceção.
  // Não usa callApi() de propósito: uma falha num módulo não deve acender o
  // banner "Sistema indisponível" da plataforma inteira.
  // ===========================================================================
  var LEARNING_API_ALLOWLIST = /^api(Learn|AdminAttendance|AdminAi|AdminLearn)[A-Z][A-Za-z]*$/;
  var LEARNING_API_TIMEOUT_MS = 60000;

  function callLearningApi(action, input) {
    if (typeof action !== 'string' || !LEARNING_API_ALLOWLIST.test(action)) {
      return Promise.resolve({ success: false, message: 'Ação não permitida para os módulos.' });
    }
    if (!state.sessionToken) {
      return Promise.resolve({ success: false, message: 'Sessão indisponível. Faça login novamente.' });
    }
    var body;
    try {
      // Serializa já aqui: o input vem de outro "realm" (o iframe do módulo)
      // e qualquer coisa não serializável falha cedo, com mensagem clara.
      body = JSON.stringify({ action: action, args: [state.sessionToken, input === undefined ? {} : input] });
    } catch (err) {
      return Promise.resolve({ success: false, message: 'Dados inválidos para envio.' });
    }
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, LEARNING_API_TIMEOUT_MS);
    var learningHeaders = { 'Content-Type': 'application/json' };
    learningHeaders[API_STATUS_HEADER] = '1';
    return fetch(API_BASE_URL, {
      method: 'POST',
      headers: learningHeaders,
      body: body,
      signal: controller ? controller.signal : undefined,
      credentials: 'include', // cookie de sessão HttpOnly (SEC-08)
      // Telemetria do atlas enviada ao esconder/fechar a aba precisa sobreviver à navegação.
      keepalive: action === 'apiLearnAtlasTelemetry',
    }).then(function (res) {
      // Com status HTTP real (OPS-06), o erro da API vem em 4xx/5xx com o mesmo corpo {success:false,message}.
      return res.json().catch(function () { throw new Error(res.status === 429 ? 'rate' : 'http'); });
    }).then(function (data) {
      clearTimeout(timer);
      if (!data || typeof data !== 'object' || Array.isArray(data)) return { success: false, message: 'Resposta inválida do servidor.' };
      return data;
    }, function (err) {
      clearTimeout(timer);
      var timedOut = err && err.name === 'AbortError';
      var message = 'Falha de comunicação com o servidor.';
      if (timedOut) message = 'O servidor demorou demais para responder. Tente novamente.';
      else if (err && err.message === 'rate') message = API_MESSAGES.rate;
      else if (typeof navigator !== 'undefined' && navigator && navigator.onLine === false) message = API_MESSAGES.offline;
      return { success: false, message: message };
    });
  }

  // ===========================================================================
  // Navegação entre telas públicas
  // ===========================================================================
  function showPublicScreen(id) {
    ['screen-welcome', 'screen-register', 'screen-forgot', 'screen-reset'].forEach(function (screenId) {
      var el = document.getElementById(screenId);
      if (el) el.classList.toggle('hidden', screenId !== id);
    });
    refreshUiFlags();
    mountEntradaV2();
    signalReady();
  }

  // Entrada v2 (flag entrada_v2_enabled; entrada-v2.js, sob demanda): só para quem não está logado.
  // Com a flag desligada (ou depois do login) o script, se já carregado, devolve os formulários ao lugar original.
  function mountEntradaV2() {
    var on = document.documentElement.hasAttribute('data-flag-entrada-v2-enabled') && !state.sessionToken;
    // data-ev2-aguardando (ux-v2.js) esconde a entrada antiga enquanto a nova não monta; sai em qualquer desfecho.
    var liberar = function () { document.documentElement.removeAttribute('data-ev2-aguardando'); };
    if (!on) {
      if (window.LaiftEntradaV2) window.LaiftEntradaV2.reset();
      liberar();
      return;
    }
    withBundle('entradaV2', function () {
      if (window.LaiftEntradaV2 && !state.sessionToken) window.LaiftEntradaV2.mount(window.App, document);
      liberar();
    });
  }

  // Flags públicas -> atributos data-flag-* no <html> (ux-v2.js; docs/FEATURE_FLAGS.md).
  // O CSS do visual v2 se condiciona a data-flag-ux-v2-enabled; sem a flag vale a UI anterior.
  // Memoizado por token: o login/logout pede de novo, a navegação entre telas não.
  var uiFlagsKey = null;
  var uiFlagsPending = null; // promessa da última leitura das flags (as Novidades esperam por ela)
  function refreshUiFlags() {
    var key = state.sessionToken || '';
    if (!window.LaiftUx || uiFlagsKey === key) return;
    uiFlagsKey = key;
    uiFlagsPending = callApi('apiGetFeatureFlags', key).then(function (res) {
      if (res && res.success === true) {
        window.LaiftUx.applyAndRememberFlags(document.documentElement, res.flags, window.localStorage);
        mountEntradaV2(); // a flag chega depois do primeiro desenho da tela pública
        if (res.flags && res.flags.highlights_enabled === true && currentPanelId === 'panel-home' && state.sessionToken) mountHighlights(); // a flag chega depois do primeiro desenho da Início
        if (res.flags && res.flags.home_v2_enabled === true) enableHomeV2(); // Início v3 e navegação responsiva
        if (res.flags && res.flags.library_v2_enabled === true && currentPanelId === 'panel-library') mountLibraryV2(); // a flag chega depois da abertura da Biblioteca
        if (res.flags && res.flags.learn_v2_enabled === true && currentPanelId === 'panel-learn' && window.LaiftLearning) window.LaiftLearning.loadPanel(); // Aprender v2: a flag chega depois do primeiro desenho do hub
        if (res.flags && res.flags.events_v2_enabled === true && currentPanelId === 'panel-events') loadEvents(); // a flag chega depois do primeiro desenho de Eventos
        if (res.flags && res.flags.profile_v2_enabled === true && currentPanelId === 'panel-profile') mountProfileV2(); // a flag chega depois da abertura do Perfil
        if (res.flags && res.flags.admin_v2_enabled === true) syncAdminV2(currentPanelId); // a flag chega depois da abertura de um painel administrativo
        if (res.flags && res.flags.messages_v2_enabled === true && currentPanelId === 'panel-messages') mountMessagesV2(); // idem, Mensagens
        if (res.flags && res.flags.team_v2_enabled === true && currentPanelId === 'panel-orgchart') mountTeamV2(); // idem, Equipe
        if (res.flags && res.flags.proposals_v2_enabled === true && currentPanelId === 'panel-proposals') mountProposalsV2(); // idem, Propostas
        if (res.flags && res.flags.tasks_v2_enabled === true && currentPanelId === 'panel-tasks') mountTasksV2(); // idem, Tarefas
      }
      else if (uiFlagsKey === key) uiFlagsKey = null; // falhou: tenta de novo na próxima troca de tela
    }).catch(function () { /* sem rede: segue sem flags novas */ });
  }

  // Avisa a splash (splash.js) e quem mais precisar de que a primeira tela está pronta.
  function signalReady() {
    if (window.__laiftReady === true) return;
    window.__laiftReady = true;
    document.dispatchEvent(new Event('laift:ready'));
  }

  // Esqueleto pulsante (classe .skeleton, ux.css) enquanto a lista carrega; só quando está vazia.
  function showSkeleton(containerId, rows) {
    var container = document.getElementById(containerId);
    if (!container || container.childElementCount > 0 || !window.LaiftStates) return;
    container.appendChild(window.LaiftStates.createSkeleton(document, rows));
  }
  function clearSkeleton(containerId) {
    var container = document.getElementById(containerId);
    var skeleton = container && container.querySelector('.skeleton');
    if (skeleton) container.removeChild(skeleton);
  }

  document.querySelectorAll('[data-nav]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showPublicScreen(btn.getAttribute('data-nav'));
    });
  });

  // ===========================================================================
  // Folhas decorativas (respeita prefers-reduced-motion)
  // ===========================================================================
  (function initLeaves() {
    var field = document.getElementById('leaf-field');
    if (!field) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var symbols = ['🍃', '🍂', '🌿'];
    var isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var total = isTouch ? 6 : 14;
    for (var i = 0; i < total; i++) {
      var leaf = document.createElement('span');
      leaf.className = 'leaf';
      leaf.textContent = symbols[i % symbols.length];
      leaf.style.left = Math.random() * 100 + '%';
      leaf.style.animationDuration = 12 + Math.random() * 10 + 's';
      leaf.style.animationDelay = Math.random() * 10 + 's';
      leaf.style.fontSize = 16 + Math.random() * 14 + 'px';
      field.appendChild(leaf);
    }
  })();

  // ===========================================================================
  // Preferências visuais (tema)
  // ===========================================================================
  function applyPreferences(prefs) {
    var root = document.documentElement;
    if (prefs && prefs.theme) root.setAttribute('data-theme', prefs.theme);
    // Fase 2 — os módulos (iframes da mesma origem) acompanham o tema.
    if (prefs && prefs.theme) {
      themePreference = prefs.theme;
      broadcastThemeToModules();
    }
  }

  // ===========================================================================
  // Fase 2 — tema para os módulos de aprendizagem (docs/PLANO_FASES_2_3_4.md,
  // Contrato 3). A plataforma guarda a PREFERÊNCIA ('light'|'dark'|'system');
  // os módulos precisam do tema EFETIVO, com "sistema" já resolvido, porque
  // cada um tem o próprio CSS e só entende <html data-theme="light|dark">.
  // A aplicação no módulo é feita por modulos/shared/laift-identity.js
  // (LaiftIdentity.applyTheme); aqui só avisamos todos os iframes abertos.
  // ===========================================================================
  var themePreference = 'system';
  var systemDarkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function getEffectiveTheme() {
    if (themePreference === 'light' || themePreference === 'dark') return themePreference;
    return systemDarkQuery && systemDarkQuery.matches ? 'dark' : 'light';
  }

  function broadcastThemeToModules() {
    var theme = getEffectiveTheme();
    document.querySelectorAll('iframe').forEach(function (frame) {
      try {
        var w = frame.contentWindow;
        if (w && w.LaiftIdentity && typeof w.LaiftIdentity.applyTheme === 'function') w.LaiftIdentity.applyTheme(theme);
      } catch (err) {
        // iframe de outra origem (não é módulo LAIFT) — ignora.
      }
    });
  }

  // Preferência "sistema": acompanha a troca de tema do sistema operacional
  // sem recarregar nada (os módulos abertos também).
  if (systemDarkQuery) {
    var onSystemThemeChange = function () { if (themePreference === 'system') broadcastThemeToModules(); };
    if (systemDarkQuery.addEventListener) systemDarkQuery.addEventListener('change', onSystemThemeChange);
    else if (systemDarkQuery.addListener) systemDarkQuery.addListener(onSystemThemeChange);
  }

  // ===========================================================================
  // Modal genérico de confirmação
  // ===========================================================================
  // >>> confirm-dialog (puro)
  /**
   * Diálogo de confirmação acessível (WCAG 2.1.2, 2.4.3, 4.1.2). Devolve open(mensagem, aoConfirmar):
   * foco inicial em Cancelar (o botão seguro), foco preso entre Cancelar e Confirmar, Esc cancela,
   * Enter só age no botão que está focado (e a repetição da tecla é ignorada, para não confirmar
   * sem querer) e o foco volta a quem abriu. Abrir de novo com um diálogo aberto descarta o anterior.
   * As teclas são ouvidas no documento (captura) enquanto o diálogo está aberto: se o foco cair no <body>
   * (clique no texto do modal), Esc e Tab continuam valendo. O fundo (#app-root) fica inert até fechar;
   * o inert sai em qualquer saída (Cancelar, Confirmar, Esc, troca de diálogo e erro na abertura).
   */
  function createConfirmDialog(doc) {
    var current = null;

    function elements() {
      return {
        overlay: doc.getElementById('modal-confirm'),
        message: doc.getElementById('modal-confirm-message'),
        ok: doc.getElementById('modal-confirm-ok'),
        cancel: doc.getElementById('modal-confirm-cancel'),
        background: doc.getElementById('app-root'),
      };
    }

    function setInert(node, on) {
      if (!node) return;
      if (on) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    }

    /** Quem abriu: se ainda havia um diálogo aberto, o foco atual está dentro dele e vale o opener original. */
    function openerFor(els) {
      var active = doc.activeElement;
      var insideOld = !!current && !!active && typeof els.overlay.contains === 'function' && els.overlay.contains(active);
      return insideOld ? current.opener : active;
    }

    /** Tab e Shift+Tab giram entre Cancelar e Confirmar; foco fora dos dois volta para Cancelar. */
    function trapTab(els, evt) {
      var items = [els.cancel, els.ok];
      var index = items.indexOf(doc.activeElement);
      if (index === -1) { evt.preventDefault(); items[0].focus(); return; }
      var next = index + (evt.shiftKey ? -1 : 1);
      if (next < 0 || next >= items.length) {
        evt.preventDefault();
        items[(next + items.length) % items.length].focus();
      }
    }

    /** Enter fora de um dos dois botões (ou repetido por tecla segurada) não faz nada. */
    function guardEnter(els, evt) {
      var onButton = evt.target === els.ok || evt.target === els.cancel;
      if (!onButton || evt.repeat) evt.preventDefault();
    }

    function restoreFocus(opener) {
      if (opener && opener !== doc.body && opener.isConnected !== false && typeof opener.focus === 'function') opener.focus();
    }

    return function open(message, onConfirm) {
      var els = elements();
      var opener = openerFor(els);
      if (current) current.dispose();

      function dispose() {
        setInert(els.background, false);
        doc.removeEventListener('keydown', onKeydown, true);
        els.overlay.classList.add('hidden');
        els.ok.removeEventListener('click', onOk);
        els.cancel.removeEventListener('click', onCancel);
        current = null;
      }
      function finish(confirmed) {
        dispose();
        restoreFocus(opener);
        if (confirmed && typeof onConfirm === 'function') onConfirm();
      }
      function onOk() { finish(true); }
      function onCancel() { finish(false); }
      function onKeydown(evt) {
        if (evt.key === 'Escape') { evt.preventDefault(); evt.stopPropagation(); finish(false); }
        else if (evt.key === 'Tab') trapTab(els, evt);
        else if (evt.key === 'Enter') guardEnter(els, evt);
      }

      current = { opener: opener, dispose: dispose };
      try {
        els.message.textContent = message;
        els.overlay.classList.remove('hidden');
        setInert(els.background, true);
        doc.addEventListener('keydown', onKeydown, true);
        els.ok.addEventListener('click', onOk);
        els.cancel.addEventListener('click', onCancel);
        els.cancel.focus();
      } catch (err) {
        dispose(); // erro na abertura: nunca deixa o fundo inert nem o ouvinte para trás
        throw err;
      }
    };
  }
  // <<< confirm-dialog (puro)

  var confirmDialog = createConfirmDialog(document);

  /** Mantém a assinatura (mensagem, aoConfirmar): há ~10 chamadores em app.js, admin-ai.js e messaging.js. */
  function openConfirm(message, onConfirm) {
    confirmDialog(message, onConfirm);
  }

  // Visualizador de imagem: abre com o foco no "Fechar", fecha com Esc e
  // devolve o foco ao botão da foto que o abriu (como o diálogo de confirmação).
  var lightboxOpener = null;

  function onLightboxKeydown(evt) {
    if (evt.key === 'Escape') { evt.preventDefault(); evt.stopPropagation(); closeImageLightbox(); }
    else if (evt.key === 'Tab') { evt.preventDefault(); document.getElementById('lightbox-close').focus(); }
  }

  function openImageLightbox(src, alt) {
    var overlay = document.getElementById('modal-image-lightbox');
    var img = document.getElementById('lightbox-image');
    lightboxOpener = document.activeElement;
    img.src = src;
    img.alt = alt || '';
    overlay.classList.remove('hidden');
    document.addEventListener('keydown', onLightboxKeydown, true);
    document.getElementById('lightbox-close').focus();
  }

  function closeImageLightbox() {
    document.removeEventListener('keydown', onLightboxKeydown, true);
    document.getElementById('modal-image-lightbox').classList.add('hidden');
    document.getElementById('lightbox-image').removeAttribute('src');
    var opener = lightboxOpener;
    lightboxOpener = null;
    if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus();
  }

  /** Foto de evento: um botão (teclado e leitor de tela) que abre o visualizador. */
  function eventImageButton(src, title) {
    return h('button', {
      type: 'button', className: 'event-image-btn', 'aria-label': 'Ampliar a foto: ' + (title || 'evento'),
      onclick: function () { openImageLightbox(src, title); },
    }, [h('img', { className: 'event-image', src: src, alt: '' })]);
  }

  document.getElementById('lightbox-close').addEventListener('click', closeImageLightbox);
  document.getElementById('modal-image-lightbox').addEventListener('click', function (evt) {
    if (evt.target.id === 'modal-image-lightbox') closeImageLightbox();
  });

  function openVoteComplementModal(onSubmit) {
    var overlay = document.getElementById('modal-vote-complement');
    var form = document.getElementById('form-vote-complement');
    var textarea = document.getElementById('vote-complement-text');
    var cancelBtn = document.getElementById('modal-vote-cancel');

    textarea.value = '';
    overlay.classList.remove('hidden');

    function cleanup() {
      overlay.classList.add('hidden');
      form.removeEventListener('submit', onFormSubmit);
      cancelBtn.removeEventListener('click', onCancel);
    }
    function onFormSubmit(evt) {
      evt.preventDefault();
      var value = textarea.value.trim();
      cleanup();
      onSubmit(value);
    }
    function onCancel() { cleanup(); }

    form.addEventListener('submit', onFormSubmit);
    cancelBtn.addEventListener('click', onCancel);
  }

  // Reautenticação (senha e, com a verificação em duas etapas ativa, o código) para ações administrativas sensíveis.
  // run({ password, code }) devolve a resposta da API: com erro, a janela fica aberta mostrando a mensagem para tentar de novo.
  function openStepUp(message, run) {
    var overlay = document.getElementById('modal-stepup');
    var form = document.getElementById('form-stepup');
    var password = document.getElementById('stepup-password');
    var code = document.getElementById('stepup-code');
    var cancelBtn = document.getElementById('modal-stepup-cancel');
    var submitBtn = document.getElementById('modal-stepup-ok');

    document.getElementById('modal-stepup-message').textContent = message;
    setStatus('msg-stepup', '');
    password.value = '';
    code.value = '';
    overlay.classList.remove('hidden');
    password.focus();

    function cleanup() {
      overlay.classList.add('hidden');
      submitBtn.disabled = false;
      password.value = '';
      code.value = '';
      form.removeEventListener('submit', onFormSubmit);
      cancelBtn.removeEventListener('click', cleanup);
    }
    function onFormSubmit(evt) {
      evt.preventDefault();
      submitBtn.disabled = true;
      run({ password: password.value, code: code.value.replace(/\s+/g, '') }).catch(function () {
        return { success: false };
      }).then(function (res) {
        submitBtn.disabled = false;
        if (res && res.success) { cleanup(); return; }
        setStatus('msg-stepup', (res && res.message) || 'Não foi possível confirmar.', 'error');
      });
    }

    form.addEventListener('submit', onFormSubmit);
    cancelBtn.addEventListener('click', cleanup);
  }

  // ===========================================================================
  // Autenticação
  // ===========================================================================
  document.getElementById('form-login').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var email = document.getElementById('login-email').value;
    var password = document.getElementById('login-password').value;
    setStatus('msg-login', 'Validando acesso...', 'info');

    callApi('apiLogin', email, password).then(function (res) {
      if (!res.success) { setStatus('msg-login', res.message, 'error'); return; }
      // Verificação em duas etapas ativa: ainda não há sessão, só um desafio.
      if (res.mfaRequired) {
        if (window.LaiftMfa) window.LaiftMfa.startLoginStep(window.App, res.mfaToken);
        else setStatus('msg-login', 'Não foi possível carregar a verificação em duas etapas. Recarregue a página.', 'error');
        return;
      }
      finishLogin(res);
    });
  });

  // Conclui o login (senha, ou senha + segundo fator via mfa.js).
  function finishLogin(res) {
    showSystemUnavailable(false);
    state.sessionToken = res.sessionToken;
    state.profile = profileFromResponse(res.profile); // vale também para o login com MFA (mfa.js chama finishLogin)
    saveSessionCache(res.sessionToken);
    scheduleSessionExpiry(Date.now() + SESSION_TTL_MS);
    setStatus('msg-login', '', null);
    enterApp();
    if (res.mfaSetupRequired) requireMfaSetup();
  }

  // Admin sem autenticador com a obrigatoriedade ligada: leva ao cartão de cadastro.
  function requireMfaSetup() {
    if (!state.sessionToken) return;
    var profilePanel = document.getElementById('panel-profile');
    if (profilePanel && !profilePanel.classList.contains('hidden')) return;
    showPanel('panel-profile');
  }

  var regAvatarPayload = null; // { base64, mimeType } — preenchido ao escolher um arquivo válido

  document.getElementById('reg-avatar-input').addEventListener('change', function (evt) {
    var file = evt.target.files && evt.target.files[0];
    regAvatarPayload = null;
    setAvatarPreview('reg-avatar-preview', 'reg-avatar-placeholder', null);
    setStatus('msg-reg-avatar', '', null);
    if (!file) return;

    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(file.type) === -1) {
      setStatus('msg-reg-avatar', 'Formato não suportado. Use JPEG, PNG, WEBP ou GIF.', 'error');
      evt.target.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_FILE_BYTES) {
      setStatus('msg-reg-avatar', 'Imagem muito grande (máximo 2MB).', 'error');
      evt.target.value = '';
      return;
    }

    readFileAsBase64(file).then(function (base64) {
      regAvatarPayload = { base64: base64, mimeType: file.type };
      setAvatarPreview('reg-avatar-preview', 'reg-avatar-placeholder', 'data:' + file.type + ';base64,' + base64);
    }).catch(function (err) {
      setStatus('msg-reg-avatar', err.message, 'error');
    });
  });

  document.getElementById('form-register').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var payload = {
      fullName: document.getElementById('reg-name').value,
      username: document.getElementById('reg-username').value,
      email: document.getElementById('reg-email').value,
      phone: document.getElementById('reg-phone').value,
      linkedinUrl: document.getElementById('reg-linkedin').value,
      instagramHandle: document.getElementById('reg-instagram').value,
      education: document.getElementById('reg-education').value,
      interests: document.getElementById('reg-interests').value,
      password: document.getElementById('reg-password').value,
      validationPreference: document.getElementById('reg-validation').value,
      termsAccepted: document.getElementById('reg-terms').checked,
      privacyAccepted: document.getElementById('reg-privacy').checked,
    };
    if (regAvatarPayload) {
      payload.avatarBase64 = regAvatarPayload.base64;
      payload.avatarMimeType = regAvatarPayload.mimeType;
    }
    setStatus('msg-register', 'Enviando cadastro...', 'info');

    callApi('apiRegister', payload).then(function (res) {
      setStatus('msg-register', res.message, res.success ? 'success' : 'error');
      if (res.success) {
        document.getElementById('form-register').reset();
        regAvatarPayload = null;
        setAvatarPreview('reg-avatar-preview', 'reg-avatar-placeholder', null);
      }
    });
  });

  document.getElementById('form-forgot').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var email = document.getElementById('forgot-email').value;
    setStatus('msg-forgot', 'Enviando...', 'info');

    callApi('apiRequestPasswordReset', email).then(function (res) {
      setStatus('msg-forgot', res.message, res.success ? 'success' : 'error');
      if (res.success) document.getElementById('form-forgot').reset();
    });
  });

  document.getElementById('form-reset').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var pwd = document.getElementById('reset-password').value;
    var confirmPwd = document.getElementById('reset-password-confirm').value;

    if (pwd !== confirmPwd) {
      setStatus('msg-reset', 'As senhas não coincidem.', 'error');
      return;
    }

    setStatus('msg-reset', 'Salvando nova senha...', 'info');
    callApi('apiConfirmPasswordReset', window.APP_DEEP_LINK_TOKEN, pwd).then(function (res) {
      setStatus('msg-reset', res.message, res.success ? 'success' : 'error');
      if (res.success) {
        setTimeout(function () { showPublicScreen('screen-welcome'); }, 1500);
      }
    });
  });

  document.getElementById('btn-logout').addEventListener('click', function () {
    var token = state.sessionToken;
    state.sessionToken = null;
    state.profile = null;
    if (window.LaiftPanelHistory) window.LaiftPanelHistory.reset();
    if (window.LaiftMessaging) window.LaiftMessaging.resetMessagingState();
    if (window.LaiftLearning) window.LaiftLearning.reset();
    // Fase 3 — painel admin de IA
    if (window.LaiftAdminAi) window.LaiftAdminAi.reset();
    if (window.LaiftAdminModeration) window.LaiftAdminModeration.reset(); // moderação da Guia: some da tela com a sessão
    if (window.LaiftAdminRoles) window.LaiftAdminRoles.reset();
    if (window.LaiftSelectionAdmin) window.LaiftSelectionAdmin.reset();
    if (window.LaiftPrivacy) window.LaiftPrivacy.reset();
    if (window.LaiftPrivacyAdmin) window.LaiftPrivacyAdmin.reset();
    if (window.LaiftRoles) window.LaiftRoles.apply(document, null); // menu Gestão e telas por cargo somem com a sessão
    if (window.LaiftAdminUsage) window.LaiftAdminUsage.reset(); // uso da plataforma (DAT-01): idem
    resetLibraryModules();
    resetAgentCards();
    resetAdminDashboardChart();
    if (window.LaiftHome && window.LaiftHome.reset) window.LaiftHome.reset(); // solta gráficos e observers do Início
    if (window.LaiftHighlights) window.LaiftHighlights.reset(document); // esconde o bloco Na Liga
    if (window.LaiftMentoring) window.LaiftMentoring.reset(); // solta o resumo de progresso na tela
    resetHomeV2(); // solta a Início v3
    clearSessionCache();
    document.getElementById('app-root').classList.add('hidden');
    document.getElementById('public-shell').classList.remove('hidden');
    document.getElementById('form-login').reset();
    showPublicScreen('screen-welcome');
    if (window.LaiftAssistant) window.LaiftAssistant.refresh();
    if (token) callApi('apiLogout', token);
  });

  // ===========================================================================
  // Entrada no aplicativo autenticado
  // ===========================================================================
  var SHORTCUT_PANELS = { aprender: 'panel-learn', eventos: 'panel-events', mensagens: 'panel-messages', biblioteca: 'panel-library' };

  function enterApp() {
    document.getElementById('public-shell').classList.add('hidden');
    document.getElementById('app-root').classList.remove('hidden');
    refreshUiFlags();
    signalReady();

    document.getElementById('header-user-name').textContent = state.profile.fullName || '';
    var badge = document.getElementById('header-role-badge');
    var roleLabels = { visitor: 'Visitante', member: 'Membro', admin: 'Administrador' };
    badge.textContent = roleLabels[state.profile.role] || state.profile.role;
    badge.classList.remove('hidden', 'admin');
    if (state.profile.role === 'admin') badge.classList.add('admin');

    setupNavigationForRole(state.profile.role);
    // Sempre entra em modo membro, mesmo que uma sessão anterior nesta mesma
    // aba (outra pessoa, ou a mesma) tenha ficado em modo admin dedicado.
    document.getElementById('nav-group-member').classList.remove('hidden');
    document.getElementById('nav-group-admin').classList.add('hidden');
    document.getElementById('header-scope-label').textContent = 'Área do membro';
    showPanel('panel-home');
    // Processo seletivo: #inscricao (já logado) ou a intenção guardada antes do login abre a jornada.
    var wantsSelection = window.location.hash === '#inscricao';
    if (takeGotoIntent() === 'panel-selection') wantsSelection = true;
    if (wantsSelection && state.profile.role === 'visitor') {
      showPanel('panel-selection');
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignora */ }
    }
    // Link compartilhado do Atlas (#atlas=<sid>): abre o módulo na estrutura e limpa o hash.
    var atlasLink = /^#atlas=([A-Za-z0-9:_.-]{1,120})$/.exec(window.location.hash || '');
    if (atlasLink && window.LaiftLearning && typeof window.LaiftLearning.openAtlasLink === 'function') {
      showPanel('panel-learn');
      window.LaiftLearning.openAtlasLink(atlasLink[1]);
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignora */ }
    }
    // Link compartilhado de ficha do Bulário (#bula=<id>): abre a ficha e limpa o hash.
    var bulaLink = /^#bula=([a-z0-9_-]{1,60})$/.exec(window.location.hash || '');
    if (bulaLink && window.LaiftLearning && typeof window.LaiftLearning.openBulaLink === 'function') {
      showPanel('panel-learn');
      window.LaiftLearning.openBulaLink(bulaLink[1]);
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignora */ }
    }
    // Atalhos do PWA (MOB-08): #tela=<nome> abre a tela visível ao papel e limpa o hash.
    var telaLink = /^#tela=([a-z]{1,20})$/.exec(window.location.hash || '');
    if (telaLink) {
      var telaPainel = SHORTCUT_PANELS[telaLink[1]];
      if (telaPainel && getVisiblePanelOrder().indexOf(telaPainel) !== -1) showPanel(telaPainel);
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignora */ }
    }
    loadProfileAndPreferences();
    refreshNavBadges();
    // Contador de mensagens precisa atualizar sozinho mesmo sem o usuário
    // nunca ter aberto a aba "Mensagens" (pedido: "sem precisar alterar de
    // tela") — por isso começa aqui, não só dentro do painel de mensagens.
    if (window.LaiftMessaging) window.LaiftMessaging.startBackgroundSync();
    // Guia: relê a flag e zera a conversa da conta anterior. Se o pacote acabou de chegar, o start()
    // da própria Guia já leu a flag com a sessão nova (não repetir a chamada).
    var liaJaCarregada = !!window.LaiftAssistant;
    var perfilEntrada = state.profile;
    withBundle('lia', function () {
      if (!state.profile) return; // saiu da conta enquanto o pacote chegava
      if (liaJaCarregada && window.LaiftAssistant) window.LaiftAssistant.refresh();
      // Primeira entrada da pessoa: apresentação curta por papel (a Guia e o crachá); depois da Guia, que ela cita.
      openOnboarding(perfilEntrada);
    });
  }

  // Onboarding: só quem ainda não viu consulta a memória de estudo (mesma chamada do Perfil, no máximo 1,5 s de espera);
  // sem cartão disponível, o passo da memória não aparece e o resto segue igual.
  var ONBOARDING_MEMORY_WAIT_MS = 1500;
  function openOnboarding(perfilEntrada) {
    var onboarding = window.LaiftOnboarding;
    var finish = function (memoryOn) {
      if (!state.profile) return;
      var opened = onboarding ? onboarding.maybeShow({ role: perfilEntrada.role, profileId: perfilEntrada.id, memoryOn: memoryOn === true }) : false;
      showWhatsNew(opened);
    };
    var wantsMemory = onboarding && onboarding.pending(perfilEntrada.id) && perfilEntrada.role !== 'visitor' && window.LaiftMemory && window.LaiftMemory.probe;
    if (!wantsMemory) { finish(false); return; }
    var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(false); }, ONBOARDING_MEMORY_WAIT_MS); });
    Promise.race([window.LaiftMemory.probe(), timeout]).then(finish, function () { finish(false); });
  }

  // Novidades (ENG-07): aviso curto, uma vez por versão. Quem acabou de ver o onboarding é pessoa nova na
  // plataforma: as novidades ficam como vistas, sem segundo diálogo na mesma entrada.
  // Espera (até 2 s) as flags públicas chegarem, para a entrada dos destaques da Liga refletir a flag.
  var WHATS_NEW_FLAGS_WAIT_MS = 2000;
  function showWhatsNew(skipForNewcomer) {
    withBundle('novidades', function () {
      var flagsReady = uiFlagsPending || Promise.resolve();
      var timeout = new Promise(function (resolve) { setTimeout(resolve, WHATS_NEW_FLAGS_WAIT_MS); });
      Promise.race([flagsReady, timeout]).then(function () {
        if (!state.profile || !window.LaiftWhatsNew) return;
        if (skipForNewcomer) window.LaiftWhatsNew.markSeen();
        else window.LaiftWhatsNew.maybeShow();
      });
    });
  }

  /** Atualiza o "!" de votação aberta e o número de tarefas ativas na navegação inferior. Chamada no login e sempre que uma ação relevante (votar, aderir/concluir tarefa) muda esses números. */
  function refreshNavBadges() {
    if (!state.profile) return;
    // Visitantes não votam, não têm tarefas nem conexões — garante que os
    // badges fiquem escondidos ativamente (em vez de só não buscar dados),
    // porque um badge deixado visível por uma sessão anterior (membro/admin)
    // nesta mesma aba, antes de um visitante entrar, ficaria "preso" visível
    // se a função só retornasse sem tocar no DOM.
    if (state.profile.role === 'visitor') {
      document.getElementById('nav-badge-voting').classList.add('hidden');
      document.getElementById('nav-badge-tasks').classList.add('hidden');
      document.getElementById('nav-badge-connections').classList.add('hidden');
      document.getElementById('nav-badge-messages').classList.add('hidden');
      return;
    }

    if (window.LaiftMessaging) window.LaiftMessaging.refreshMessagesBadge();

    callApi('apiListOpenProposalsForVoting', state.sessionToken).then(function (res) {
      var votingBadge = document.getElementById('nav-badge-voting');
      var hasOpenVoting = res.success && res.proposals && res.proposals.some(function (p) { return !p.alreadyVoted; });
      votingBadge.classList.toggle('hidden', !hasOpenVoting);
    });

    callApi('apiListTasks', state.sessionToken).then(function (res) {
      var tasksBadge = document.getElementById('nav-badge-tasks');
      if (!res.success || !res.tasks) { tasksBadge.classList.add('hidden'); return; }
      var activeCount = res.tasks.filter(function (t) { return !t.alreadySignedUp; }).length;
      tasksBadge.textContent = String(activeCount);
      tasksBadge.classList.toggle('hidden', activeCount === 0);
    });

    callApi('apiListIncomingConnectionRequests', state.sessionToken).then(function (res) {
      var connBadge = document.getElementById('nav-badge-connections');
      if (!res.success || !res.requests) { connBadge.classList.add('hidden'); return; }
      connBadge.textContent = String(res.requests.length);
      connBadge.classList.toggle('hidden', res.requests.length === 0);
    });
  }

  // >>> nav-a11y (puro)
  // Texto oculto e estado de aba da navegação inferior (WCAG 1.3.1 e 4.1.2).
  // Sem DOM, para ser testado em scripts/nav-a11y.test.mjs. Não remova os marcadores.
  var NAV_BADGES = [
    { id: 'nav-badge-voting', srId: 'nav-badge-voting-sr', kind: 'voting' },
    { id: 'nav-badge-tasks', srId: 'nav-badge-tasks-sr', kind: 'tasks' },
    { id: 'nav-badge-connections', srId: 'nav-badge-connections-sr', kind: 'connections' },
    { id: 'nav-badge-messages', srId: 'nav-badge-messages-sr', kind: 'messages' },
  ];
  var NAV_BADGE_NOUNS = {
    tasks: { one: 'tarefa pendente', many: 'tarefas pendentes' },
    connections: { one: 'solicitação de conexão pendente', many: 'solicitações de conexão pendentes' },
    messages: { one: 'mensagem não lida', many: 'mensagens não lidas' },
  };

  /** Texto oculto do badge (vazio quando não há o que anunciar). */
  function navBadgeSrText(kind, count) {
    var n = Math.floor(Number(count)) || 0;
    if (n <= 0) return '';
    if (kind === 'voting') return 'há votação aberta';
    if (!Object.prototype.hasOwnProperty.call(NAV_BADGE_NOUNS, kind)) return '';
    var nouns = NAV_BADGE_NOUNS[kind];
    return n + ' ' + (n === 1 ? nouns.one : nouns.many);
  }

  /** Estado de uma aba: só a do painel atual fica ativa e recebe aria-current="page" (não depende só de cor). */
  function navItemState(panelId, activePanelId) {
    var isActive = panelId === activePanelId;
    return { active: isActive, ariaCurrent: isActive ? 'page' : null };
  }
  // <<< nav-a11y (puro)

  /** Lê o número (ou o "!" de votação, que é só presença) de um badge e atualiza o texto oculto dentro do botão. */
  function syncNavBadgeSr(entry) {
    var badge = document.getElementById(entry.id);
    var sr = document.getElementById(entry.srId);
    if (!badge || !sr) return;
    var count = 0;
    if (!badge.classList.contains('hidden')) {
      count = entry.kind === 'voting' ? 1 : parseInt(badge.textContent, 10);
    }
    var text = navBadgeSrText(entry.kind, count);
    if (sr.textContent !== text) sr.textContent = text;
  }

  function syncAllNavBadgesSr() {
    NAV_BADGES.forEach(syncNavBadgeSr);
  }

  /** O badge de mensagens é escrito por messaging.js; o observador cobre qualquer escrita sem acoplar os módulos. */
  function watchNavBadges() {
    syncAllNavBadgesSr();
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(syncAllNavBadgesSr);
    NAV_BADGES.forEach(function (entry) {
      var badge = document.getElementById(entry.id);
      if (badge) observer.observe(badge, { attributes: true, attributeFilter: ['class'], childList: true, characterData: true, subtree: true });
    });
  }
  watchNavBadges();

  function setupNavigationForRole(role) {
    document.querySelectorAll('#app-nav [data-scope], #app-menu [data-scope], #panel-home [data-scope]').forEach(function (btn) {
      var scope = btn.getAttribute('data-scope');
      var visible = scope === 'all' || (scope === 'visitor' && (role === 'visitor' || role === 'admin')) || (scope === 'candidate' && role === 'visitor') || (scope === 'member' && (role === 'member' || role === 'admin')) || (scope === 'admin' && role === 'admin');
      btn.classList.toggle('hidden', !visible);
    });
    applyRoleUi();
  }

  /** Menu Gestão, painéis por capacidade (data-cap) e o crachá com os cargos (frontend/roles-ui.js). */
  function applyRoleUi() {
    if (window.LaiftRoles) window.LaiftRoles.apply(document, state.profile);
  }

  document.querySelectorAll('#app-nav [data-panel], #app-menu [data-panel]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      showPanel(btn.getAttribute('data-panel'));
    });
  });

  // ===========================================================================
  // Modo admin dedicado: a engrenagem troca a barra inferior inteira (e o
  // rótulo do cabeçalho) para as opções de administração, em vez de abrir
  // uma gaveta por cima — clicar em "Voltar" (mesma barra) restaura a
  // navegação de membro comum. É só uma troca de interface: a autorização
  // real de cada ação continua sempre validada no servidor.
  // ===========================================================================
  function setAdminMode(active) {
    document.getElementById('nav-group-member').classList.toggle('hidden', active);
    document.getElementById('nav-group-admin').classList.toggle('hidden', !active);
    document.getElementById('header-scope-label').textContent = active ? 'Área administrativa' : 'Área do membro';
    showPanel(active ? 'panel-admin-dashboard' : 'panel-home');
  }

  document.getElementById('btn-enter-admin-mode').addEventListener('click', function () { setAdminMode(true); });
  document.getElementById('btn-exit-admin-mode').addEventListener('click', function () { setAdminMode(false); });

  // MOB-04: o código do painel admin e o da Guia não vêm no carregamento inicial (lazy-bundles.js).
  // Roda fn depois que o pacote chegar; se falhar (sem rede e sem cache), roda mesmo assim: cada
  // chamada abaixo já confere se o módulo existe e o painel fica no vazio de sempre.
  function withBundle(name, fn) {
    if (!window.LaiftLazy) { fn(); return; }
    window.LaiftLazy.load(name).then(fn, fn);
  }

  // Destaques da Liga: o bloco "Na Liga" da Início só baixa o pacote com a flag highlights_enabled ligada (atributo no <html>).
  function mountHighlights() {
    if (!state.sessionToken) return; // visitante não tem Início: nada de pedir destaques (evita 401)
    if (!document.documentElement.hasAttribute('data-flag-highlights-enabled')) {
      if (window.LaiftHighlights) window.LaiftHighlights.reset(document);
      return;
    }
    withBundle('destaques', function () { if (window.LaiftHighlights) window.LaiftHighlights.mount(window.App, document); });
  }

  // Início v3 (flag home_v2_enabled, desligada por padrão; docs/inicio-v3.md): o pacote inicio3 traz a tela nova, o CSS
  // e o "Meu desempenho" do Perfil. Sem a flag, vale a Início de sempre (home.js). Se o pacote falhar, cai nela também.
  var homeV2Requested = false;
  function homeV2On() { return document.documentElement.hasAttribute('data-flag-home-v2-enabled'); }
  function mountHomeV2() {
    if (!state.sessionToken) return; // visitante não tem Início: nenhuma chamada (evita 401)
    homeV2Requested = true;
    clearHomeError();
    var done = function () {
      if (window.LaiftHomeV3) window.LaiftHomeV3.load(window.App, document);
      else if (window.LaiftHome) window.LaiftHome.load(window.App, document);
      else showHomeError();
    };
    // Rede ruim: baixa o pacote de novo (recuo de 0,8 s e 2,4 s); se desistir, vale a Início de sempre ou o estado de erro.
    if (window.LaiftLazy && window.LaiftLazy.loadWithRetry) window.LaiftLazy.loadWithRetry('inicio3').then(done, done);
    else withBundle('inicio3', done);
  }

  // Estado de erro da Início (nenhuma versão pôde ser montada): mensagem e "Tentar de novo", nunca tela em branco.
  var HOME_LIBS = [['LaiftModules', 'modulos/shared/catalogo.js'], ['LaiftEngagement', 'engagement.js'], ['LaiftHome', 'home.js']];
  function clearHomeError() {
    var host = document.getElementById('home-v3');
    if (!host || !host.hasAttribute('data-load-error')) return;
    host.removeAttribute('data-load-error');
    clearEl(host);
    host.classList.add('hidden');
  }
  function retryHome() {
    var missing = HOME_LIBS.filter(function (item) { return !window[item[0]]; }).map(function (item) { return item[1]; });
    var again = function () { homeV2Requested = false; if (currentPanelId === 'panel-home' && state.sessionToken) PANEL_LOADERS['panel-home'](); };
    if (!window.LaiftLazy || !window.LaiftLazy.recover) window.location.reload();
    else window.LaiftLazy.recover(missing).then(again, again);
  }
  function showHomeError() {
    var host = document.getElementById('home-v3');
    if (!host || !window.LaiftStates) return;
    clearEl(host);
    host.setAttribute('data-load-error', '1');
    host.classList.remove('hidden');
    host.appendChild(window.LaiftStates.createStateNode(document, 'error', {
      title: 'Não foi possível carregar a Início',
      message: 'Uma parte do aplicativo não chegou, em geral por causa da conexão.',
      actionLabel: 'Tentar de novo', onAction: retryHome,
    }));
  }
  // A flag chega (ou volta do cache) depois do login: baixa o pacote (CSS da navegação responsiva) e monta a Início se ela está aberta.
  function enableHomeV2() {
    if (homeV2Requested || !state.sessionToken) return;
    if (currentPanelId === 'panel-home') { mountHomeV2(); return; }
    withBundle('inicio3', function () { if (window.LaiftHomeV3) window.LaiftHomeV3.ensureStyles(document); });
  }
  function resetHomeV2() {
    homeV2Requested = false;
    if (window.LaiftHomeV3) window.LaiftHomeV3.reset(document);
  }

  // Perfil v2 (flag profile_v2_enabled, desligada por padrão; docs/perfil-v2.md): o pacote perfil2 só reposiciona os
  // elementos do Perfil de sempre. Sem a flag (ou se o pacote falhar) o Perfil fica como era.
  function profileV2On() { return document.documentElement.hasAttribute('data-flag-profile-v2-enabled'); }
  function mountProfileV2() {
    withBundle('perfil2', function () { if (window.LaiftProfileV2) window.LaiftProfileV2.mount(window.App, document); });
  }

  // Administração v2 (flag admin_v2_enabled; docs/admin-v2.md): o pacote admin2 só acrescenta a barra de seções, a faixa de
  // pendências e a seção Flags ao modo administrador. Sem a flag (ou se o pacote falhar) o modo admin fica como era.
  var adminIndicators; // últimos indicadores do Painel (null = falhou), para a faixa de pendências
  function adminV2On() { return document.documentElement.hasAttribute('data-flag-admin-v2-enabled'); }
  function mountAdminV2() {
    withBundle('admin2', function () {
      if (!window.LaiftAdminV2) return;
      window.LaiftAdminV2.mount(window.App, document);
      if (adminIndicators !== undefined) window.LaiftAdminV2.setIndicators(adminIndicators); // o Painel pode ter respondido antes do pacote
    });
  }
  function syncAdminV2(panelId) {
    if (String(panelId).indexOf('panel-admin-') !== 0) return;
    if (adminV2On()) mountAdminV2();
    else if (window.LaiftAdminV2) window.LaiftAdminV2.reset();
  }

  // Mentoria v2 (flag mentoring_v2_enabled; docs/mentoria-v2.md): o pacote mentoria2 só reposiciona e enfeita os nós da tela de
  // sempre (mentoring.js continua dono dos dados e das ações). Flag desligada, ou pacote que falhou: a tela de sempre.
  function mentoringV2On() { return document.documentElement.hasAttribute('data-flag-mentoring-v2-enabled'); }
  function mountMentoringV2() {
    if (!mentoringV2On()) { if (window.LaiftMentoringV2) window.LaiftMentoringV2.reset(); return; }
    withBundle('mentoria2', function () { if (window.LaiftMentoringV2) window.LaiftMentoringV2.mount(window.App, document); });
  }

  // Processo seletivo v2 (flag selection_v2_enabled; docs/seletivo-v2.md): o pacote seletivo2 só desenha por cima da jornada de
  // sempre (selection.js). Com a flag ligada, espera o pacote antes de abrir a jornada; se falhar, abre a de sempre.
  function selectionV2On() { return document.documentElement.hasAttribute('data-flag-selection-v2-enabled'); }
  function selectionV2Ready() {
    if (!selectionV2On()) return Promise.resolve(false);
    return new Promise(function (resolve) { withBundle('seletivo2', function () { resolve(!!window.LaiftSelectionV2); }); });
  }

  // Mensagens v2 e Equipe v2 (flags messages_v2_enabled e team_v2_enabled; docs/mensagens-v2.md, docs/equipe-v2.md): os
  // pacotes só reapresentam as telas de sempre. Sem a flag (ou se o pacote falhar) a tela fica como era.
  function messagesV2On() { return document.documentElement.hasAttribute('data-flag-messages-v2-enabled'); }
  function mountMessagesV2() {
    withBundle('mensagens2', function () { if (window.LaiftMessagesV2) window.LaiftMessagesV2.mount(window.App, document); });
  }
  function teamV2On() { return document.documentElement.hasAttribute('data-flag-team-v2-enabled'); }
  function mountTeamV2() {
    withBundle('equipe2', function () { if (window.LaiftTeamV2) window.LaiftTeamV2.mount(window.App, document); });
  }

  // Propostas v2 e Tarefas v2 (flags proposals_v2_enabled e tasks_v2_enabled, desligadas por padrão; docs/propostas-v2.md e
  // docs/tarefas-v2.md): pacotes propostas2 e tarefas2 só reposicionam e dão novo visual aos elementos de sempre. Sem a flag
  // (ou se o pacote falhar) a tela fica como era.
  function proposalsV2On() { return document.documentElement.hasAttribute('data-flag-proposals-v2-enabled'); }
  function mountProposalsV2() {
    withBundle('propostas2', function () { if (window.LaiftProposalsV2) window.LaiftProposalsV2.mount(window.App, document); });
  }
  function tasksV2On() { return document.documentElement.hasAttribute('data-flag-tasks-v2-enabled'); }
  function mountTasksV2() {
    withBundle('tarefas2', function () { if (window.LaiftTasksV2) window.LaiftTasksV2.mount(window.App, document); });
  }

  // Biblioteca v2 (flag library_v2_enabled, desligada por padrão; docs/biblioteca-v2.md): o pacote biblioteca2 só dá o visual novo
  // à Biblioteca de sempre (library.js segue montando e buscando). Sem a flag (ou se o pacote falhar) a tela fica como era.
  function libraryV2On() { return document.documentElement.hasAttribute('data-flag-library-v2-enabled'); }
  function mountLibraryV2() {
    withBundle('biblioteca2', function () { if (window.LaiftLibraryV2) window.LaiftLibraryV2.mount(window.App, document); });
  }

  var PANEL_LOADERS = {
    // Início: resumo em uma requisição (frontend/home.js + apiGetHomeSummary).
    'panel-home': function () {
      clearHomeError();
      if (homeV2On()) mountHomeV2();
      else {
        resetHomeV2();
        if (window.LaiftHome) window.LaiftHome.load(window.App, document);
        else showHomeError(); // home.js não chegou: estado de erro com "Tentar de novo" em vez da Início vazia
      }
      mountHighlights();
    },
    'panel-events': loadEvents,
    'panel-orgchart': function () {
      loadOrgChartPanel();
      if (teamV2On()) mountTeamV2();
      else if (window.LaiftTeamV2) window.LaiftTeamV2.reset(document);
    },
    'panel-proposals': function () {
      loadProposalsAndVoting();
      if (proposalsV2On()) mountProposalsV2();
      else if (window.LaiftProposalsV2) window.LaiftProposalsV2.reset(document);
    },
    'panel-tasks': function () {
      loadTasks();
      if (tasksV2On()) mountTasksV2();
      else if (window.LaiftTasksV2) window.LaiftTasksV2.reset(document);
    },
    // Mentoria (ROL-04; frontend/mentoring.js, pacote sob demanda; o item do menu só aparece com a flag mentoring_enabled).
    'panel-mentoring': function () { withBundle('mentoria', function () { if (window.LaiftMentoring) window.LaiftMentoring.load(window.App); mountMentoringV2(); }); },
    'panel-profile': function () {
      loadProfileAndPreferences();
      if (window.LaiftMfa) window.LaiftMfa.load(window.App);
      if (window.LaiftPrivacy) window.LaiftPrivacy.load(window.App, document); // direitos do titular (LGPD)
      if (homeV2On()) withBundle('inicio3', function () { if (window.LaiftHomeV3) window.LaiftHomeV3.mountProfile(window.App, document); }); // Meu desempenho
      if (homeV2On()) withBundle('desempenho', function () { if (window.LaiftDesempenho) window.LaiftDesempenho.mount(window.App, document); }); // Desempenho por competência (O8)
      if (profileV2On()) mountProfileV2();
      else if (window.LaiftProfileV2) window.LaiftProfileV2.reset(document);
    },
    'panel-admin-dashboard': function () {
      loadAdminDashboard();
      withBundle('admin', function () { if (window.LaiftAdminUsage) window.LaiftAdminUsage.load(window.App); }); // uso da plataforma (DAT-01)
    },
    'panel-admin-flags': function () { withBundle('admin2', function () { if (window.LaiftAdminV2) window.LaiftAdminV2.loadFlags(window.App, document); }); },
    'panel-admin-users': function () { loadAdminUsers(1); },
    'panel-admin-events': loadAdminEvents,
    'panel-admin-proposals': loadAdminProposals,
    'panel-admin-tasks': loadAdminTasks,
    'panel-admin-feedback': function () { loadAdminFeedback(1); },
    'panel-admin-audit': function () { loadAdminAudit(1); },
    'panel-admin-reports': function () { loadAdminReports(1); },
    'panel-messages': function () {
      if (window.LaiftMessaging) window.LaiftMessaging.loadMessagingPanel();
      if (messagesV2On()) mountMessagesV2();
      else if (window.LaiftMessagesV2) window.LaiftMessagesV2.reset(document);
    },
    'panel-learn': function () { if (window.LaiftLearning) window.LaiftLearning.loadPanel(); },
    'panel-admin-fiscal': function () { if (window.LaiftLearning) window.LaiftLearning.loadFiscalPanel(); },
    'panel-courses': function () { if (window.LaiftLearning) window.LaiftLearning.loadCoursesPanel(); },
    // Fase 3 — painel admin de IA (frontend/admin-ai.js)
    'panel-admin-ai': function () {
      withBundle('admin', function () {
        if (window.LaiftAdminAi) window.LaiftAdminAi.loadPanel();
        // moderação da Guia (ADR 0004, O28): só para quem modera (admin ou cargo moderador).
        if (window.LaiftAdminModeration && window.LaiftRoles && window.LaiftRoles.has('reports.moderate')) window.LaiftAdminModeration.load(window.App);
      });
    },
    // Biblioteca LAIFT (CONTRATO-B2 §7). Fora de MEMBER_PANEL_ORDER de propósito (§1: gate por flag só no CSS).
    'panel-library': function () {
      if (libraryV2On()) mountLibraryV2();
      else if (window.LaiftLibraryV2) window.LaiftLibraryV2.reset();
      if (window.LaiftLibrary) window.LaiftLibrary.loadPanel();
    },
    // Processo seletivo (selection.js): jornada do candidato; só aparece no menu de quem ainda não é membro.
    'panel-selection': function () { if (window.LaiftSelection) selectionV2Ready().then(function () { window.LaiftSelection.load(window.App, document); }); },
    'panel-admin-selection': function () { withBundle('admin', function () { if (window.LaiftSelectionAdmin) window.LaiftSelectionAdmin.load(window.App, document); }); },
    'panel-admin-privacy': function () { withBundle('admin', function () { if (window.LaiftPrivacyAdmin) window.LaiftPrivacyAdmin.load(window.App, document); }); },
    'panel-admin-library': function () { withBundle('admin', function () { if (window.LaiftAdminLibrary) window.LaiftAdminLibrary.load(window.App); }); },
    // Cargos funcionais (ADR 0010): só o admin concede e retira (frontend/admin-roles.js).
    'panel-admin-roles': function () { withBundle('admin', function () { if (window.LaiftAdminRoles) window.LaiftAdminRoles.load(window.App); }); },
    // Destaques da Liga (capacidade home.curate; frontend/highlights-manage.js, pacote sob demanda).
    'panel-admin-highlights': function () { withBundle('destaques', function () { if (window.LaiftHighlightsManage) window.LaiftHighlightsManage.load(window.App); }); },
    // Cargo na liga para o gestor (capacidade orgchart.edit; frontend/orgchart-edit.js).
    'panel-gestao-orgchart': function () { if (window.LaiftOrgChartEdit) window.LaiftOrgChartEdit.load(window.App); },
  };

  var currentPanelId = 'panel-home';

  // Só troca qual <section> está visível/qual botão de nav fica ativo —
  // NUNCA dispara o PANEL_LOADERS. Existe separado de showPanel() porque
  // window.LaiftMessaging.openConversationWithPeer() (frontend/messaging.js)
  // precisa mostrar o painel de mensagens sem re-disparar loadMessagingPanel()
  // no meio da abertura de uma conversa específica — chamar showPanel() ali
  // causava uma segunda chamada concorrente ao loader que sobrescrevia a
  // conversa recém-aberta de volta para a lista (bug relatado: "ao clicar
  // para enviar, não vai").
  function showPanelSection(panelId) {
    var previousPanelId = currentPanelId;
    currentPanelId = panelId;
    document.querySelectorAll('.app-main > section').forEach(function (section) {
      section.classList.toggle('hidden', section.id !== panelId);
    });
    document.querySelectorAll('#app-nav [data-panel], #app-menu [data-panel]').forEach(function (btn) {
      var state = navItemState(btn.getAttribute('data-panel'), panelId);
      btn.classList.toggle('active', state.active);
      if (state.ariaCurrent) btn.setAttribute('aria-current', state.ariaCurrent);
      else btn.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    // Dica da Guia (assistant-hints.js): só avisa quando a tela muda de fato.
    if (previousPanelId !== panelId) document.dispatchEvent(new CustomEvent('laift:panelchange', { detail: { panel: panelId } }));
  }

  function showPanel(panelId, opts) {
    showPanelSection(panelId);
    // Botão Voltar do Android (MOB-01): cada troca entra no histórico; o popstate reabre sem empilhar de novo.
    // No Aprender com um módulo aberto, o estado leva o módulo (TRA-03): voltar fecha o módulo, não sai do Aprender.
    if (!(opts && opts.fromHistory === true) && window.LaiftPanelHistory) window.LaiftPanelHistory.push(panelId, openLearnModule(panelId));
    syncAdminV2(panelId);
    if (PANEL_LOADERS[panelId]) PANEL_LOADERS[panelId]();
    // Reavalia os indicadores ("!" de votação aberta, contagem de tarefas)
    // a cada navegação — não só no login — porque um admin pode ter
    // publicado uma tarefa ou aberto uma votação depois que a sessão atual
    // já estava ativa; sem isso o indicador ficava "congelado" no que
    // existia no momento do login.
    refreshNavBadges();
  }

  /** Módulo de estudo aberto, se o painel é o Aprender (senão ''). */
  function openLearnModule(panelId) {
    var learning = window.LaiftLearning;
    return panelId === 'panel-learn' && learning && typeof learning.activeModule === 'function' ? learning.activeModule() || '' : '';
  }

  /** Voltar/avançar do navegador: o módulo do estado abre ou fecha; nunca sobra o visualizador aberto fora do Aprender. */
  function showFromHistory(panelId, moduleId) {
    var learning = window.LaiftLearning;
    if (panelId === 'panel-learn' && learning) {
      if (moduleId) {
        showPanel(panelId, { fromHistory: true });
        learning.openModule(moduleId, { fromHistory: true });
        return;
      }
      if (learning.activeModule()) { learning.closeModule({ fromHistory: true }); return; }
    }
    showPanel(panelId, { fromHistory: true });
  }

  window.addEventListener('popstate', function (event) {
    if (!window.LaiftPanelHistory) return;
    window.LaiftPanelHistory.onPopState(event, {
      loggedIn: !!state.sessionToken,
      current: currentPanelId,
      currentModule: openLearnModule(currentPanelId),
      canOpen: function (id) { return getVisiblePanelOrder().indexOf(id) !== -1; },
    }, showFromHistory);
  });

  // ===========================================================================
  // Navegação por deslizar (swipe) entre painéis — padrão de app mobile.
  // Só entra em ação num gesto majoritariamente HORIZONTAL e acima de um
  // limite mínimo de distância, pra nunca competir com a rolagem vertical
  // normal da página (o CSS `touch-action: pan-y` em .app-main já entrega o
  // gesto vertical pro navegador de qualquer forma). Ignora toques que
  // começam dentro de controles de formulário, da barra de navegação
  // (que tem sua própria rolagem horizontal no modo admin) ou de modais.
  // ===========================================================================
  // Link seguro para o perfil público de uma rede: só https e só o host esperado (o valor vem do servidor,
  // mas dados antigos podem ter sido gravados sem a validação de host). Devolve '' se não for confiável.
  function socialProfileUrl(kind, value) {
    var raw = String(value || '').trim();
    if (!raw) return '';
    var url = '';
    if (kind === 'instagram') {
      if (/^[A-Za-z0-9_.]{1,30}$/.test(raw.replace(/^@/, ''))) url = 'https://www.instagram.com/' + raw.replace(/^@/, '') + '/';
    } else if (kind === 'linkedin') {
      try {
        var parsed = new URL(raw);
        if (parsed.protocol === 'https:' && /(^|\.)linkedin\.com$/i.test(parsed.hostname) && !parsed.username && !parsed.password) {
          url = parsed.origin + parsed.pathname;
        }
      } catch (err) { url = ''; }
    }
    return url && window.LaiftDom ? window.LaiftDom.safeUrl(url) : '';
  }

  var SWIPE_MIN_DISTANCE_PX = 60;
  var SWIPE_MAX_OFF_AXIS_PX = 60;
  var swipeStart = null;

  // Qualquer ancestral que role na horizontal (carrossel, chips, tabela) fica com o gesto:
  // o arrasto rola o próprio elemento e não pode também trocar de painel.
  function hasHorizontalScroller(target, boundary) {
    for (var node = target; node && node !== boundary && node.nodeType === 1; node = node.parentElement) {
      if (node.scrollWidth <= node.clientWidth + 1) continue;
      var overflowX = window.getComputedStyle(node).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
    return false;
  }

  function isSwipeExcluded(target) {
    if (!(target.closest)) return false;
    if (target.closest('input, select, textarea, .bottom-nav, .adm2-bar, .modal-overlay, canvas, .learn-viewer, .v3-strip, .hl-list')) return true;
    return hasHorizontalScroller(target, document.querySelector('.app-main'));
  }

  // Ordem do deslizar no modo membro: a mesma de antes do menu (os itens do menu entram no lugar certo).
  var MEMBER_PANEL_ORDER = ['panel-home', 'panel-learn', 'panel-events', 'panel-proposals', 'panel-tasks', 'panel-orgchart', 'panel-messages', 'panel-profile'];

  function getVisiblePanelOrder() {
    var adminMode = !document.getElementById('nav-group-admin').classList.contains('hidden');
    var selector = adminMode ? '#nav-group-admin [data-panel]' : '#nav-group-member [data-panel], #app-menu [data-panel]';
    var visible = Array.prototype.slice
      .call(document.querySelectorAll(selector))
      .filter(function (btn) { return !btn.classList.contains('hidden'); })
      .map(function (btn) { return btn.getAttribute('data-panel'); });
    if (adminMode) return visible;
    return MEMBER_PANEL_ORDER.filter(function (id) { return visible.indexOf(id) !== -1; });
  }

  function handleSwipeNavigation(deltaX) {
    var order = getVisiblePanelOrder();
    var currentIndex = order.indexOf(currentPanelId);
    if (currentIndex === -1) return;
    var nextIndex = deltaX < 0 ? currentIndex + 1 : currentIndex - 1;
    if (nextIndex < 0 || nextIndex >= order.length) return;
    showPanel(order[nextIndex]);
  }

  (function initSwipeNavigation() {
    var main = document.querySelector('.app-main');
    if (!main) return;

    main.addEventListener('touchstart', function (evt) {
      if (evt.touches.length !== 1 || isSwipeExcluded(evt.target)) { swipeStart = null; return; }
      swipeStart = { x: evt.touches[0].clientX, y: evt.touches[0].clientY };
    }, { passive: true });

    main.addEventListener('touchend', function (evt) {
      if (!swipeStart) return;
      var touch = evt.changedTouches[0];
      var deltaX = touch.clientX - swipeStart.x;
      var deltaY = touch.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.abs(deltaY) > SWIPE_MAX_OFF_AXIS_PX) return; // gesto majoritariamente vertical — era rolagem, não navegação
      if (Math.abs(deltaX) < SWIPE_MIN_DISTANCE_PX) return;
      handleSwipeNavigation(deltaX);
    }, { passive: true });
  })();

  // ===========================================================================
  // Eventos
  // ===========================================================================
  // Eventos v2 (flag events_v2_enabled; docs/eventos-v2.md): o pacote eventos2 só desenha; os dados e as ações são estes mesmos.
  // Flag desligada, ou pacote que falhou: a tela de sempre.
  function eventsV2On() { return document.documentElement.hasAttribute('data-flag-events-v2-enabled'); }
  function eventsV2Ready() {
    if (!eventsV2On()) return Promise.resolve(false);
    return new Promise(function (resolve) { withBundle('eventos2', function () { resolve(!!window.LaiftEventsV2); }); });
  }
  function eventsV2Context() {
    return {
      doc: document, loggedIn: !!state.sessionToken, formatDate: formatDate, canCancel: function (item) { return canCancelRegistration(item, Date.now()); },
      onRegister: registerForEvent, onCancel: confirmCancelRegistration, imageButton: eventImageButton,
    };
  }

  function loadEvents() {
    var v2 = eventsV2Ready();
    v2.then(function (on) { if (on) window.LaiftEventsV2.renderLoading(document); });
    setStatus('events-status', 'Carregando eventos...', 'info');
    showSkeleton('events-list', 3);
    var loaded = Promise.all([v2, callApi('apiListEvents', state.sessionToken || '')]).then(function (all) {
      var useV2 = all[0], res = all[1];
      if (useV2) {
        if (!res.success) { setStatus('events-status', '', null); window.LaiftEventsV2.renderEventsError(document, res, loadEvents); return; }
        setStatus('events-status', '', null);
        window.LaiftEventsV2.renderEvents(eventsV2Context(), res.events);
        return;
      }
      if (window.LaiftEventsV2) window.LaiftEventsV2.reset(document);
      if (!res.success) { clearSkeleton('events-list'); setStatus('events-status', res.message, 'error'); return; }
      setStatus('events-status', '', null);
      renderList('events-list', res.events, renderEventItem, 'Não há eventos publicados no momento.');
      renderEventsOccupancy(ensureEventsOccupancyContainer(), res.events);
    });
    loadEventsHistory(v2);
    return loaded;
  }

  // Ocupação dos eventos abertos (com vagas limitadas): barras do LaiftCharts, no máximo 6.
  var EVENTS_OCCUPANCY_MAX = 6;
  var eventsOccupancyChart = null;

  function ensureEventsOccupancyContainer() {
    var existing = document.getElementById('events-occupancy');
    if (existing) return existing;
    var list = document.getElementById('events-list');
    if (!list) return null;
    var node = h('div', { id: 'events-occupancy', className: 'home-chart' });
    list.parentNode.insertBefore(node, list);
    return node;
  }

  function renderEventsOccupancy(container, items) {
    if (!container) return;
    if (eventsOccupancyChart) { eventsOccupancyChart.destroy(); eventsOccupancyChart = null; }
    clearEl(container);
    var rows = (items || [])
      .filter(function (item) { return item.capacity > 0 && typeof item.spotsLeft === 'number'; })
      .slice(0, EVENTS_OCCUPANCY_MAX)
      .map(function (item) {
        return { label: item.title, value: Math.max(0, item.capacity - item.spotsLeft) };
      });
    if (!rows.length || !window.LaiftCharts) return;
    eventsOccupancyChart = window.LaiftCharts.barsHorizontal(container, rows, {
      title: 'Ocupação dos eventos abertos', fluid: true,
    });
  }

  function loadEventsHistory(v2) {
    var ready = v2 || eventsV2Ready();
    resetListForLoading('events-history-list');
    showSkeleton('events-history-list', 3);
    ready.then(function (on) { if (on && window.LaiftEventsV2) window.LaiftEventsV2.renderHistoryLoading(document); });
    Promise.all([ready, callApi('apiListRecentCompletedEvents')]).then(function (all) {
      var res = all[1];
      if (all[0] && window.LaiftEventsV2) {
        window.LaiftEventsV2.renderHistory(document, res, formatDate, function () { loadEventsHistory(); });
        return;
      }
      renderAsyncList('events-history-list', res, res && res.events, renderEventHistoryItem,
        'Ainda não há eventos concluídos no histórico.', loadEventsHistory);
    });
  }

  function renderEventHistoryItem(item) {
    var children = [];
    if (item.imageUrl) {
      children.push(eventImageButton(item.imageUrl, item.title));
    }
    children.push(text('h4', item.title));
    children.push(text('p', item.description));
    var meta = [text('span', 'Realizado em: ' + formatDate(item.eventDate))];
    if (item.location) meta.push(text('span', 'Local: ' + item.location));
    children.push(h('div', { className: 'meta-row' }, meta));
    return h('article', { className: 'list-item' }, children);
  }

  function renderEventItem(item) {
    var metaChildren = [
      text('span', 'Data: ' + formatDate(item.eventDate)),
      text('span', item.capacity !== null ? 'Vagas: ' + item.spotsLeft + '/' + item.capacity : 'Vagas ilimitadas'),
    ];
    if (item.location) metaChildren.push(text('span', 'Local: ' + item.location));
    if (item.status === 'in_progress') {
      metaChildren.unshift(h('span', { className: 'badge in-progress' }, ['Em andamento']));
    }

    var actionsChildren = [];
    if (!state.sessionToken) {
      actionsChildren.push(text('span', 'Faça login para se inscrever.', { className: 'muted' }));
    } else if (item.isRegistered) {
      actionsChildren.push(h('span', { className: 'badge' }, ['Inscrição confirmada']));
      if (canCancelRegistration(item, Date.now())) {
        actionsChildren.push(h('button', {
          type: 'button', className: 'secondary', onclick: function () { confirmCancelRegistration(item.id); },
        }, ['Cancelar inscrição']));
      }
    } else if (item.spotsLeft === 0) {
      actionsChildren.push(text('span', 'Sem vagas disponíveis.', { className: 'muted' }));
    } else {
      actionsChildren.push(h('button', {
        onclick: function () { registerForEvent(item.id); },
      }, ['Inscrever-se']));
    }

    var children = [];
    if (item.imageUrl) {
      children.push(eventImageButton(item.imageUrl, item.title));
    }
    children.push(text('h4', item.title));
    children.push(text('p', item.description));
    children.push(h('div', { className: 'meta-row' }, metaChildren));
    children.push(h('div', { className: 'actions-row' }, actionsChildren));

    return h('article', { className: 'list-item' }, children);
  }

  function registerForEvent(eventId) {
    callApi('apiRegisterForEvent', state.sessionToken, eventId).then(function (res) {
      loadEvents().then(function () {
        setStatus('events-status', res.message, res.success ? 'success' : 'error');
      });
    });
  }

  // >>> event-cancel (puro)
  /** Cancelar vale só para a PRÓPRIA inscrição, em evento que ainda não começou (a Worker confere de novo). */
  function canCancelRegistration(item, nowMs) {
    if (!item || item.isRegistered !== true || item.status === 'in_progress') return false;
    var when = new Date(item.eventDate).getTime();
    return !isNaN(when) && when > nowMs;
  }
  // <<< event-cancel (puro)

  /** Pede confirmação (diálogo acessível) e só então cancela; a lista é recarregada com a mensagem do servidor. */
  function confirmCancelRegistration(eventId) {
    openConfirm('Cancelar sua inscrição neste evento?', function () {
      callApi('apiCancelEventRegistration', state.sessionToken, eventId).then(function (res) {
        loadEvents().then(function () {
          setStatus('events-status', res.message, res.success ? 'success' : 'error');
        });
      });
    });
  }

  // ===========================================================================
  // Propostas e votação
  // ===========================================================================
  document.getElementById('form-proposal').addEventListener('submit', function (evt) {
    evt.preventDefault();
    if (state.profile.role === 'visitor') {
      setStatus('msg-proposal', 'Somente membros e administradores podem enviar propostas.', 'info');
      return;
    }
    var payload = {
      title: document.getElementById('proposal-title').value,
      description: document.getElementById('proposal-description').value,
    };
    callApi('apiSubmitProposal', state.sessionToken, payload).then(function (res) {
      setStatus('msg-proposal', res.message, res.success ? 'success' : 'error');
      if (res.success) {
        document.getElementById('form-proposal').reset();
        loadProposalsAndVoting();
      }
    });
  });

  function loadProposalsAndVoting() {
    loadMyProposals();
    loadOpenVotings();
  }

  function loadMyProposals() {
    if (state.profile.role === 'visitor') {
      renderList('my-proposals-list', [], function () {}, 'Suas propostas aparecem aqui para membros e administradores.');
      return;
    }
    resetListForLoading('my-proposals-list');
    showSkeleton('my-proposals-list', 2);
    callApi('apiListMyProposals', state.sessionToken).then(function (res) {
      renderAsyncList('my-proposals-list', res, res && res.proposals, function (p) {
        return h('article', { className: 'list-item', 'data-status': p.status }, [
          text('h4', p.title),
          text('p', p.description),
          h('div', { className: 'meta-row' }, [
            h('span', { className: 'badge' }, [proposalStatusLabel(p.status)]),
            text('span', 'Enviada em: ' + formatDate(p.created_at)),
          ]),
        ]);
      }, 'Você ainda não enviou propostas. Quando enviar uma, acompanhe a análise aqui.', loadMyProposals);
    });
  }

  function loadOpenVotings() {
    if (state.profile.role === 'visitor') {
      setStatus('voting-status', 'Somente membros e administradores podem votar.', 'info');
      renderList('voting-list', [], function () {}, 'Votações abertas aparecem aqui para membros e administradores.');
      return;
    }

    setStatus('voting-status', 'Carregando votações abertas...', 'info');
    resetListForLoading('voting-list');
    showSkeleton('voting-list', 3);
    callApi('apiListOpenProposalsForVoting', state.sessionToken).then(function (res) {
      setStatus('voting-status', '', null);
      renderAsyncList('voting-list', res, res && res.proposals, renderVotingItem, 'Não há votações abertas no momento.', loadOpenVotings);
    });
  }

  function proposalStatusLabel(status) {
    var labels = {
      submitted: 'Em análise', approved: 'Aprovada', rejected: 'Rejeitada',
      voting_open: 'Votação aberta', voting_closed: 'Votação encerrada',
    };
    return labels[status] || status;
  }

  function renderVotingItem(item) {
    var feedback = h('p', { className: 'status-msg' }, []);

    var actions = h('div', { className: 'actions-row' }, item.alreadyVoted
      ? [h('span', { className: 'badge' }, ['Voto registrado'])]
      : [
          h('button', { onclick: function () { submitVote(item.id, 'yes', '', feedback); } }, ['Sim']),
          h('button', { className: 'secondary', onclick: function () { submitVote(item.id, 'no', '', feedback); } }, ['Não']),
          h('button', {
            className: 'secondary',
            onclick: function () {
              openVoteComplementModal(function (text2) {
                if (!text2) return;
                submitVote(item.id, 'complement', text2, feedback);
              });
            },
          }, ['Comentar']),
        ]);

    return h('article', { className: 'list-item', 'data-voted': item.alreadyVoted ? 'true' : 'false' }, [
      text('h4', item.title),
      text('p', item.description),
      h('div', { className: 'meta-row' }, [text('span', 'Encerra em: ' + formatDate(item.votingClosesAt))]),
      actions,
      feedback,
    ]);
  }

  function submitVote(proposalId, choice, complement, feedbackEl) {
    callApi('apiCastVote', state.sessionToken, proposalId, choice, complement).then(function (res) {
      feedbackEl.textContent = res.message;
      feedbackEl.setAttribute('data-kind', res.success ? 'success' : 'error');
      if (res.success) { loadProposalsAndVoting(); refreshNavBadges(); }
    });
  }

  // ===========================================================================
  // Tarefas
  // ===========================================================================
  function loadTasks() {
    if (state.profile.role === 'visitor') {
      setStatus('tasks-status', 'Somente membros e administradores podem ver tarefas.', 'info');
      renderList('tasks-list', [], function () {}, '');
      return Promise.resolve();
    }
    setStatus('tasks-status', 'Carregando tarefas...', 'info');
    return callApi('apiListTasks', state.sessionToken).then(function (res) {
      if (!res.success) { setStatus('tasks-status', res.message, 'error'); return; }
      setStatus('tasks-status', '', null);
      renderList('tasks-list', res.tasks, renderTaskItem, 'Não há tarefas publicadas no momento.');
    });
  }

  function renderTaskItem(item) {
    var actions = [];
    if (item.alreadySignedUp) {
      actions.push(h('span', { className: 'badge' }, [item.completed ? 'Concluída' : 'Você aderiu']));
      if (!item.completed) {
        actions.push(h('button', { onclick: function () { markTaskComplete(item.id); } }, ['Marcar como concluída']));
      }
    } else {
      actions.push(h('button', { onclick: function () { signupForTask(item.id); } }, ['Aderir']));
    }

    var commentsBox = h('div', { className: 'task-comments hidden' }, []);
    var commentsToggle = h('button', {
      className: 'secondary',
      onclick: function () { toggleTaskComments(item.id, commentsBox, commentsToggle); },
    }, ['Comentários']);
    actions.push(commentsToggle);

    return h('article', { className: 'list-item', 'data-task-state': item.alreadySignedUp ? (item.completed ? 'done' : 'mine') : 'open' }, [
      text('h4', item.title),
      text('p', item.description),
      h('div', { className: 'meta-row' }, [
        text('span', 'Prazo: ' + formatDate(item.dueDate)),
        text('span', 'Pessoas aderidas: ' + item.signupCount),
      ]),
      h('div', { className: 'actions-row' }, actions),
      commentsBox,
    ]);
  }

  function signupForTask(taskId) {
    callApi('apiSignupForTask', state.sessionToken, taskId).then(function (res) {
      loadTasks().then(function () {
        setStatus('tasks-status', res.message, res.success ? 'success' : 'error');
      });
      refreshNavBadges();
    });
  }

  function markTaskComplete(taskId) {
    callApi('apiMarkTaskComplete', state.sessionToken, taskId).then(function (res) {
      loadTasks().then(function () {
        setStatus('tasks-status', res.message, res.success ? 'success' : 'error');
      });
    });
  }

  /** Alterna a exibição dos comentários de uma tarefa, carregando-os sob demanda na primeira vez que o painel é aberto. */
  function toggleTaskComments(taskId, box, toggleBtn) {
    var isHidden = box.classList.contains('hidden');
    if (!isHidden) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    loadTaskComments(taskId, box);
  }

  function loadTaskComments(taskId, box) {
    clearEl(box);
    box.appendChild(text('p', 'Carregando comentários...', { className: 'muted' }));
    callApi('apiListTaskComments', state.sessionToken, taskId).then(function (res) {
      clearEl(box);
      if (!res.success) { box.appendChild(text('p', res.message, { className: 'muted' })); return; }

      (res.comments || []).forEach(function (c) {
        box.appendChild(h('div', { className: 'task-comment' }, [
          text('p', c.message),
          h('div', { className: 'comment-meta' }, [text('span', c.authorName + ' — ' + formatDate(c.createdAt))]),
        ]));
      });
      if (!res.comments || !res.comments.length) {
        box.appendChild(text('p', 'Nenhum comentário ainda.', { className: 'empty-state' }));
      }

      var textarea = h('textarea', { maxlength: 1000, placeholder: 'Escreva um comentário...' }, []);
      var submitBtn = h('button', {
        onclick: function () {
          var msg = textarea.value.trim();
          if (!msg) return;
          callApi('apiSubmitTaskComment', state.sessionToken, taskId, msg).then(function (res2) {
            if (res2.success) loadTaskComments(taskId, box);
            else setStatus('tasks-status', res2.message, 'error');
          });
        },
      }, ['Enviar']);
      box.appendChild(h('div', { className: 'task-comment-form' }, [textarea, submitBtn]));
    });
  }

  // ===========================================================================
  // Equipe da liga — organograma (cargos/diretorias) e conexões entre membros
  // ===========================================================================
  var LEAGUE_POSITION_LABELS = {
    coordenacao_geral: 'Coordenador Geral',
    presidente: 'Presidente',
    vice_presidente: 'Vice-Presidente',
    coordenador: 'Coordenador(a)',
    diretor: 'Diretor(a)',
  };
  var DIRECTORATE_LABELS = {
    marketing: 'Marketing',
    cientifico: 'Científico',
    administrativo: 'Administrativo',
    financeiro: 'Financeiro',
  };

  function loadOrgChartPanel() {
    loadOrgChart();
    loadConnectionRequests();
    loadMyConnections();
  }

  function renderPersonCard(person) {
    var avatar = person.avatarUrl
      ? h('img', { className: 'orgchart-avatar', src: person.avatarUrl, alt: person.fullName })
      : h('span', { className: 'orgchart-avatar-placeholder' }, [(person.fullName || '?').charAt(0).toUpperCase()]);

    return h('button', {
      type: 'button', className: 'orgchart-card',
      onclick: function () { openMemberProfile(person.username); },
    }, [avatar, text('span', person.fullName, { className: 'orgchart-name' })]);
  }

  function orgChartLevel(labelText, people) {
    if (!people || !people.length) return null;
    var row = h('div', { className: 'orgchart-level' }, [text('span', labelText, { className: 'orgchart-level-label' })]);
    people.forEach(function (p) { row.appendChild(renderPersonCard(p)); });
    return row;
  }

  function loadOrgChart() {
    setStatus('orgchart-status', 'Carregando organograma...', 'info');
    callApi('apiGetOrgChart', state.sessionToken).then(function (res) {
      if (!res.success) { setStatus('orgchart-status', res.message, 'error'); return; }
      setStatus('orgchart-status', '', null);
      // Resposta sem `chart` (servidor antigo/erro parcial) vira organograma
      // vazio, em vez de um TypeError que deixava o painel em branco.
      renderOrgChartTree(res.chart || {});
    });
  }

  // Ordem de renderização reflete a hierarquia real da liga (não o formato
  // devolvido pelo backend): Coordenador Geral no topo, depois Coordenadores,
  // depois Presidente, depois Vice-Presidente, depois as diretorias, e por
  // fim os membros sem diretoria.
  function renderOrgChartTree(chart) {
    var container = document.getElementById('orgchart-tree');
    clearEl(container);

    var coordGeralLevel = orgChartLevel('Coordenador Geral', chart.coordenacaoGeral);
    if (coordGeralLevel) container.appendChild(coordGeralLevel);

    var coordLevel = orgChartLevel('Coordenadores', chart.coordenadores);
    if (coordLevel) container.appendChild(coordLevel);

    var presidenteLevel = orgChartLevel('Presidente', chart.presidente);
    if (presidenteLevel) container.appendChild(presidenteLevel);

    var viceLevel = orgChartLevel('Vice-Presidente', chart.vicePresidente);
    if (viceLevel) container.appendChild(viceLevel);

    var directoratesWrap = h('div', { className: 'orgchart-level' }, [text('span', 'Diretorias', { className: 'orgchart-level-label' })]);
    var grid = h('div', { className: 'orgchart-directorates' }, []);
    Object.keys(DIRECTORATE_LABELS).forEach(function (key) {
      var d = (chart.directorates || {})[key] || { diretor: null, members: [] };
      var box = h('div', { className: 'orgchart-directorate-box' }, [
        text('div', DIRECTORATE_LABELS[key], { className: 'orgchart-directorate-title' }),
      ]);
      box.appendChild(d.diretor ? renderPersonCard(d.diretor) : text('p', 'Sem diretor(a) definido(a).', { className: 'orgchart-empty-hint' }));

      var membersRow = h('div', { className: 'orgchart-directorate-members' }, []);
      (d.members || []).forEach(function (m) { membersRow.appendChild(renderPersonCard(m)); });
      if (!d.members || !d.members.length) membersRow.appendChild(text('p', 'Nenhum membro nesta diretoria ainda.', { className: 'orgchart-empty-hint' }));
      box.appendChild(membersRow);
      grid.appendChild(box);
    });
    directoratesWrap.appendChild(grid);
    container.appendChild(directoratesWrap);

    var noDirLevel = orgChartLevel('Membros sem diretoria', chart.membersWithoutDirectorate);
    if (noDirLevel) container.appendChild(noDirLevel);

    if (!container.childNodes.length) {
      container.appendChild(text('p', 'Ainda não há cargos ou diretorias atribuídos.', { className: 'empty-state' }));
    }
  }

  /** Abre o perfil de outro membro (organograma, pedidos, conexões) com info pública + ação de conexão/denúncia. */
  function openMemberProfile(username) {
    var overlay = document.getElementById('modal-member-profile');
    setStatus('msg-member-profile', 'Carregando perfil...', 'info');
    document.getElementById('modal-member-profile-title').textContent = '';
    document.getElementById('member-profile-position').textContent = '';
    clearEl(document.getElementById('member-profile-details'));
    clearEl(document.getElementById('member-profile-actions'));
    setAvatarPreview('member-profile-avatar', 'member-profile-avatar-placeholder', null);
    overlay.classList.remove('hidden');

    callApi('apiGetMemberProfile', state.sessionToken, username).then(function (res) {
      if (!res.success) { setStatus('msg-member-profile', res.message, 'error'); return; }
      setStatus('msg-member-profile', '', null);
      renderMemberProfile(res.profile, res.relationship);
    });
  }

  function renderMemberProfile(profile, relationship) {
    document.getElementById('modal-member-profile-title').textContent = profile.fullName;
    setAvatarPreview('member-profile-avatar', 'member-profile-avatar-placeholder', profile.avatarUrl || null);

    var positionLabel = '';
    if (profile.leaguePosition === 'diretor' && profile.directorate) {
      positionLabel = 'Diretor(a) de ' + (DIRECTORATE_LABELS[profile.directorate] || profile.directorate);
    } else if (profile.leaguePosition) {
      positionLabel = LEAGUE_POSITION_LABELS[profile.leaguePosition] || profile.leaguePosition;
    } else if (profile.directorate) {
      positionLabel = 'Diretoria de ' + (DIRECTORATE_LABELS[profile.directorate] || profile.directorate);
    }
    document.getElementById('member-profile-position').textContent = positionLabel;

    var details = document.getElementById('member-profile-details');
    clearEl(details);
    [
      ['Usuário', profile.username ? '@' + profile.username : ''],
      ['Escolaridade', profile.education],
      ['LinkedIn', profile.linkedinUrl, socialProfileUrl('linkedin', profile.linkedinUrl)],
      ['Instagram', profile.instagramHandle ? '@' + profile.instagramHandle : '', socialProfileUrl('instagram', profile.instagramHandle)],
      ['Interesses', profile.interests],
    ].forEach(function (pair) {
      if (!pair[1]) return;
      var value = pair[2]
        ? h('a', { href: pair[2], target: '_blank', rel: 'noopener noreferrer nofollow', 'class': 'social-link' }, [pair[1]])
        : text('span', pair[1]);
      details.appendChild(h('p', {}, [h('strong', {}, [pair[0] + ': ']), value]));
    });

    var actions = document.getElementById('member-profile-actions');
    clearEl(actions);
    if (relationship.isSelf) {
      actions.appendChild(text('span', 'Este é o seu perfil.', { className: 'muted' }));
      return;
    }
    if (relationship.isConnection) {
      actions.appendChild(h('span', { className: 'badge' }, ['Adicionado']));
      // Requisito novo 3 (docs/PLANO_FASE3_MENSAGERIA.md, seção 11.3): só
      // aparece para conexões aceitas — mensagem exige conexão, reforçado
      // pelo próprio gatilho do banco (guard_message_insert). Delega a
      // abertura do chat para frontend/messaging.js via window.LaiftMessaging.
      actions.appendChild(h('button', {
        onclick: function () {
          document.getElementById('modal-member-profile').classList.add('hidden');
          if (window.LaiftMessaging) {
            window.LaiftMessaging.openConversationWithPeer({ id: profile.id, fullName: profile.fullName, username: profile.username, avatarUrl: profile.avatarUrl });
          }
        },
      }, ['Enviar mensagem']));
    } else {
      actions.appendChild(h('button', {
        onclick: function () {
          callApi('apiSendConnectionRequest', state.sessionToken, { username: profile.username }).then(function (res) {
            setStatus('msg-member-profile', res.message, res.success ? 'success' : 'error');
          });
        },
      }, ['Adicionar']));
    }
    actions.appendChild(h('button', {
      className: 'secondary',
      onclick: function () { openReportForm(actions, profile.id); },
    }, ['Denunciar']));
  }

  function openReportForm(container, targetProfileId) {
    clearEl(container);
    var categorySelect = h('select', {}, [
      text('option', 'Assédio', { value: 'harassment' }),
      text('option', 'Spam', { value: 'spam' }),
      text('option', 'Falsidade de identidade', { value: 'impersonation' }),
      text('option', 'Conteúdo inadequado', { value: 'inappropriate_content' }),
      text('option', 'Outro', { value: 'other' }),
    ]);
    var detailsInput = h('textarea', { maxlength: 1000, placeholder: 'Descreva o ocorrido (opcional)' }, []);
    var submitBtn = h('button', {
      className: 'danger',
      onclick: function () {
        callApi('apiReportProfile', state.sessionToken, {
          targetProfileId: targetProfileId, category: categorySelect.value, details: detailsInput.value,
        }).then(function (res) {
          setStatus('msg-member-profile', res.message, res.success ? 'success' : 'error');
          if (res.success) clearEl(container);
        });
      },
    }, ['Enviar denúncia']);
    container.appendChild(h('div', { style: 'width:100%; display:grid; gap:8px; margin-top:6px;' }, [categorySelect, detailsInput, submitBtn]));
  }

  document.getElementById('modal-member-profile-close').addEventListener('click', function () {
    document.getElementById('modal-member-profile').classList.add('hidden');
  });
  document.getElementById('modal-member-profile').addEventListener('click', function (evt) {
    if (evt.target.id === 'modal-member-profile') document.getElementById('modal-member-profile').classList.add('hidden');
  });

  document.getElementById('form-connection-request').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var raw = document.getElementById('connection-request-value').value.trim();
    if (!raw) return;
    var digitsOnly = raw.replace(/\D/g, '');
    var looksLikePhone = /^[0-9()+\-.\s]+$/.test(raw) && digitsOnly.length >= 8;
    var payload = looksLikePhone ? { phone: raw } : { username: raw };

    setStatus('msg-connection-request', 'Enviando pedido...', 'info');
    callApi('apiSendConnectionRequest', state.sessionToken, payload).then(function (res) {
      setStatus('msg-connection-request', res.message, res.success ? 'success' : 'error');
      if (res.success) document.getElementById('form-connection-request').reset();
    });
  });

  function loadConnectionRequests() {
    callApi('apiListIncomingConnectionRequests', state.sessionToken).then(function (res) {
      if (!res.success) return;
      renderList('connection-requests-list', res.requests, renderConnectionRequestItem, 'Nenhum pedido de amizade recebido no momento.');
    });
  }

  function renderConnectionRequestItem(item) {
    var feedback = h('span', { className: 'status-msg' }, []);
    return h('article', { className: 'list-item' }, [
      renderPersonCard(item),
      h('div', { className: 'actions-row' }, [
        h('button', { onclick: function () { respondConnectionRequest(item.connectionId, 'accept', feedback); } }, ['Adicionar de volta']),
        h('button', { className: 'secondary', onclick: function () { respondConnectionRequest(item.connectionId, 'decline', feedback); } }, ['Recusar']),
      ]),
      feedback,
    ]);
  }

  function respondConnectionRequest(connectionId, decision, feedbackEl) {
    callApi('apiRespondConnectionRequest', state.sessionToken, connectionId, decision).then(function (res) {
      feedbackEl.textContent = res.message;
      feedbackEl.setAttribute('data-kind', res.success ? 'success' : 'error');
      if (res.success) { loadConnectionRequests(); loadMyConnections(); refreshNavBadges(); }
    });
  }

  function loadMyConnections() {
    callApi('apiListMyConnections', state.sessionToken).then(function (res) {
      if (!res.success) return;
      renderList('my-connections-list', res.connections, renderMyConnectionItem, 'Você ainda não tem ninguém adicionado.');
    });
  }

  function renderMyConnectionItem(item) {
    var feedback = h('span', { className: 'status-msg' }, []);
    return h('article', { className: 'list-item' }, [
      renderPersonCard({ fullName: item.fullName, username: item.username, avatarUrl: item.avatarUrl }),
      h('div', { className: 'actions-row' }, [
        h('button', {
          className: 'secondary',
          onclick: function () {
            callApi('apiRemoveConnection', state.sessionToken, item.connectionId).then(function (res) {
              feedback.textContent = res.message;
              feedback.setAttribute('data-kind', res.success ? 'success' : 'error');
              if (res.success) loadMyConnections();
            });
          },
        }, ['Remover']),
      ]),
      feedback,
    ]);
  }

  // ===========================================================================
  // Perfil e preferências
  // ===========================================================================
  function mergeServerProfile(raw) {
    state.profile.email = raw.email;
    state.profile.username = raw.username;
    state.profile = mergeProfileId(state.profile, raw);
    state.profile = withRoleInfo(state.profile, raw);
    applyRoleUi();
  }

  // Relê cargos e capacidades logo depois de ativar/desativar o MFA, sem recarregar (ROL-03).
  function refreshIdentity() {
    if (!state.sessionToken || !state.profile) return Promise.resolve(false);
    return callApi('apiGetMyProfile', state.sessionToken).then(function (res) {
      if (!res || !res.success || !state.profile) return false;
      mergeServerProfile(res.profile);
      return true;
    });
  }

  function loadProfileAndPreferences() {
    callApi('apiGetMyProfile', state.sessionToken).then(function (res) {
      if (!res.success) { setStatus('msg-profile', res.message, 'error'); return; }

      // O login só devolve id, nome e papel; o e-mail (identificador enviado aos
      // módulos de aprendizagem — ver learning.js) chega por aqui. O id nunca é apagado:
      // resposta sem id válido deixa o que já estava.
      if (state.profile) {
        mergeServerProfile(res.profile);
        if (window.LaiftLearning) window.LaiftLearning.onProfileReady();
      }

      document.getElementById('profile-name').value = res.profile.fullName || '';
      document.getElementById('profile-username').value = res.profile.username || '';
      document.getElementById('profile-phone').value = res.profile.phone || '';
      document.getElementById('profile-linkedin').value = res.profile.linkedinUrl || '';
      document.getElementById('profile-instagram').value = res.profile.instagramHandle || '';
      document.getElementById('profile-education').value = res.profile.education || '';
      document.getElementById('profile-interests').value = res.profile.interests || '';
      setAvatarPreview('profile-avatar-preview', 'profile-avatar-placeholder', res.profile.avatarUrl || null);

      document.getElementById('pref-theme').value = res.preferences.theme;
      document.getElementById('pref-email-notif').checked = !!res.preferences.emailNotifications;
      document.getElementById('pref-vibration').checked = isVibrationOn();

      applyPreferences(res.preferences);
    });
    loadProfileMetrics();
  }

  function loadProfileMetrics() {
    callApi('apiGetMyMetrics', state.sessionToken).then(function (res) {
      if (!res.success) return;
      var labels = {
        eventsCount: 'Eventos participados', tasksCount: 'Tarefas aderidas', tasksCompletedCount: 'Tarefas concluídas',
        proposalsCount: 'Propostas enviadas', votesCount: 'Votos registrados', feedbackCount: 'Feedbacks enviados',
      };
      // Visitantes não acessam tarefas nem votação — mostra só os 3 cards
      // que fazem sentido pro papel (o backend continua calculando tudo;
      // isso é só um filtro de exibição no cliente).
      var visibleKeys = (state.profile && state.profile.role === 'visitor')
        ? ['eventsCount', 'proposalsCount', 'feedbackCount']
        : Object.keys(labels);
      var container = document.getElementById('profile-metrics');
      clearEl(container);
      visibleKeys.forEach(function (key) {
        container.appendChild(h('div', { className: 'card stat-card' }, [
          text('span', labels[key]),
          text('strong', res.metrics[key]),
        ]));
      });
    });
    loadProfileLearningMetrics();
  }

  // Fase 2 — métricas de aprendizagem no perfil, vindas do mesmo agregado
  // do hub "Aprender" (apiLearnGetMyStats — calculado na Worker a partir de
  // learning_attempts). Contêiner próprio, criado aqui ao lado de
  // #profile-metrics: as duas chamadas são independentes e a que chegar
  // por último não pode apagar os cartões da outra.
  function loadProfileLearningMetrics() {
    var anchor = document.getElementById('profile-metrics');
    if (!anchor || !anchor.parentNode) return;
    var box = document.getElementById('profile-learning-metrics');
    if (!box) {
      box = h('div', { id: 'profile-learning-metrics', className: 'profile-learning-metrics' }, []);
      anchor.parentNode.insertBefore(box, anchor.nextSibling);
    }
    callLearningApi('apiLearnGetMyStats').then(function (res) {
      clearEl(box);
      if (!res.success || !res.stats) return;
      var s = res.stats;
      var unlocked = (s.badges || []).filter(function (b) { return b.unlocked; }).length;
      var cards = [
        ['Questões resolvidas', s.questionsAnswered],
        ['Aproveitamento nos simulados', s.accuracyPct === null || s.accuracyPct === undefined ? '—' : s.accuracyPct + '%'],
        ['Casos clínicos concluídos', s.clinicalCasesCompleted],
        ['Conquistas', unlocked + ' de ' + (s.badges || []).length],
      ];
      box.appendChild(text('h3', 'Aprendizagem', { className: 'profile-learning-title' }));
      var grid = h('div', { className: 'stat-grid' }, []);
      cards.forEach(function (c) {
        grid.appendChild(h('div', { className: 'card stat-card' }, [text('span', c[0]), text('strong', c[1])]));
      });
      box.appendChild(grid);
    });
  }

  document.getElementById('btn-profile-avatar-pick').addEventListener('click', function () {
    document.getElementById('profile-avatar-input').click();
  });

  document.getElementById('profile-avatar-input').addEventListener('change', function (evt) {
    var file = evt.target.files && evt.target.files[0];
    if (!file) return;

    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(file.type) === -1) {
      setStatus('msg-profile-avatar', 'Formato não suportado. Use JPEG, PNG, WEBP ou GIF.', 'error');
      evt.target.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_FILE_BYTES) {
      setStatus('msg-profile-avatar', 'Imagem muito grande (máximo 2MB).', 'error');
      evt.target.value = '';
      return;
    }

    setStatus('msg-profile-avatar', 'Enviando foto...', 'info');
    readFileAsBase64(file).then(function (base64) {
      return callApi('apiUpdateMyAvatar', state.sessionToken, base64, file.type);
    }).then(function (res) {
      setStatus('msg-profile-avatar', res.message, res.success ? 'success' : 'error');
      if (res.success) setAvatarPreview('profile-avatar-preview', 'profile-avatar-placeholder', res.avatarUrl);
    }).catch(function (err) {
      setStatus('msg-profile-avatar', err.message, 'error');
    });
    evt.target.value = '';
  });

  document.getElementById('form-profile').addEventListener('submit', function (evt) {
    evt.preventDefault();
    // Nome completo não vai no payload: é imutável após o cadastro (o campo
    // já fica desabilitado na interface) e o servidor ignora esse campo de
    // qualquer forma mesmo que alguém tente enviar via chamada direta.
    var payload = {
      username: document.getElementById('profile-username').value,
      phone: document.getElementById('profile-phone').value,
      linkedinUrl: document.getElementById('profile-linkedin').value,
      instagramHandle: document.getElementById('profile-instagram').value,
      education: document.getElementById('profile-education').value,
      interests: document.getElementById('profile-interests').value,
    };
    callApi('apiUpdateMyProfile', state.sessionToken, payload).then(function (res) {
      setStatus('msg-profile', res.message, res.success ? 'success' : 'error');
    });
  });

  // Vibração do quiz (ENG-05): preferência só deste aparelho (localStorage, padrão ligada); o motor do quiz
  // lê a mesma chave em modulos/shared/quiz-feedback.js. Storage bloqueado nunca lança.
  var VIBRATION_KEY = 'laift_vibration';
  function isVibrationOn() {
    try { return window.localStorage.getItem(VIBRATION_KEY) !== '0'; } catch (e) { return true; }
  }
  function setVibration(on) {
    try { window.localStorage.setItem(VIBRATION_KEY, on ? '1' : '0'); } catch (e) { /* storage bloqueado: vale o padrão */ }
  }
  document.getElementById('pref-vibration').checked = isVibrationOn();

  document.getElementById('btn-whats-new').addEventListener('click', function () {
    withBundle('novidades', function () { if (window.LaiftWhatsNew) window.LaiftWhatsNew.show(); });
  });

  document.getElementById('form-preferences').addEventListener('submit', function (evt) {
    evt.preventDefault();
    setVibration(document.getElementById('pref-vibration').checked);
    var payload = {
      theme: document.getElementById('pref-theme').value,
      emailNotifications: document.getElementById('pref-email-notif').checked,
    };
    callApi('apiUpdateMyPreferences', state.sessionToken, payload).then(function (res) {
      setStatus('msg-preferences', res.message, res.success ? 'success' : 'error');
      if (res.success) applyPreferences(payload);
    });
  });

  document.getElementById('form-feedback').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var message = document.getElementById('feedback-message').value;
    callApi('apiSubmitFeedback', state.sessionToken, message).then(function (res) {
      setStatus('msg-feedback', res.message, res.success ? 'success' : 'error');
      if (res.success) document.getElementById('form-feedback').reset();
    });
  });

  // ===========================================================================
  // Administração — dashboard
  // ===========================================================================
  var adminDashboardChart = null;

  function loadAdminDashboard() {
    callApi('apiAdminDashboard', state.sessionToken).then(function (res) {
      adminIndicators = res.success ? res.indicators : null;
      if (window.LaiftAdminV2) window.LaiftAdminV2.setIndicators(adminIndicators); // faixa de pendências da Administração v2
      if (!res.success) return;
      var labels = {
        active_members: 'Membros ativos', active_admins: 'Administradores',
        banned_accounts: 'Contas banidas', published_events: 'Eventos publicados',
        proposals_pending: 'Propostas em análise', proposals_voting: 'Propostas em votação',
        tasks_open: 'Tarefas abertas',
      };
      var container = document.getElementById('admin-dashboard-stats');
      clearEl(container);
      Object.keys(labels).forEach(function (key) {
        container.appendChild(h('div', { className: 'card stat-card' }, [
          text('span', labels[key]),
          text('strong', res.indicators[key]),
        ]));
      });
      renderAdminDashboardChart(res.indicators);
    });
  }

  // >>> admin-dashboard-chart (puro)
  // Rótulos curtos do eixo: o gráfico mora em ~44 px por indicador no celular. Os nomes completos
  // ficam nos cartões logo acima; aqui a ordem é a mesma deles.
  var ADMIN_CHART_LABELS = {
    active_members: 'Ativos', active_admins: 'Admins', banned_accounts: 'Banidas',
    published_events: 'Eventos', proposals_pending: 'Análise', proposals_voting: 'Votação',
    tasks_open: 'Tarefas',
  };

  /** Uma coluna por indicador (série única); valor ausente, negativo ou não numérico vira 0. */
  function adminDashboardRows(indicators) {
    var source = indicators || {};
    return Object.keys(ADMIN_CHART_LABELS).map(function (key) {
      var value = Number(source[key]);
      return { label: ADMIN_CHART_LABELS[key], values: [isFinite(value) && value > 0 ? value : 0] };
    });
  }
  // <<< admin-dashboard-chart (puro)

  /** Colunas dos mesmos indicadores dos cartões (LaiftCharts.groupedBars: SVG próprio, valores visíveis e tabela sr-only). */
  function renderAdminDashboardChart(indicators) {
    var container = document.getElementById('admin-dashboard-chart');
    var charts = window.LaiftCharts;
    if (!container || !charts) return;
    var rows = adminDashboardRows(indicators);
    if (adminDashboardChart) { adminDashboardChart.update(rows); return; }
    adminDashboardChart = charts.groupedBars(container, rows, {
      title: 'Indicadores administrativos', series: ['Indicadores'], width: 320, height: 220, fluid: true,
    });
  }

  /** Logout e sessão expirada: a Biblioteca (painel, ficha, curadoria) some da tela e descarta respostas pendentes. */
  function resetLibraryModules() {
    if (window.LaiftLibrary) window.LaiftLibrary.reset();
    if (window.LaiftLibraryDetail) window.LaiftLibraryDetail.reset();
    if (window.LaiftAdminLibrary) window.LaiftAdminLibrary.reset();
    if (window.LaiftAdminLibraryExtras) window.LaiftAdminLibraryExtras.reset();
  }

  /** Logout e sessão expirada: o cartão de memória e a conversa do Tutor da conta anterior somem da tela. */
  function resetAgentCards() {
    if (window.LaiftMemory && window.LaiftMemory.reset) window.LaiftMemory.reset();
    if (window.LaiftAgentsTutor && window.LaiftAgentsTutor.syncSession) window.LaiftAgentsTutor.syncSession();
  }

  /** Logout e sessão expirada: solta o gráfico (e o observer de largura) para a próxima conta começar limpa. */
  function resetAdminDashboardChart() {
    if (adminDashboardChart) { adminDashboardChart.destroy(); adminDashboardChart = null; }
  }

  // ===========================================================================
  // Administração — usuários
  // ===========================================================================
  var adminUsersState = { page: 1, search: '' };

  document.getElementById('form-user-search').addEventListener('submit', function (evt) {
    evt.preventDefault();
    adminUsersState.search = document.getElementById('user-search-input').value;
    loadAdminUsers(1);
  });

  function loadAdminUsers(page) {
    adminUsersState.page = page;
    callApi('apiAdminListUsers', state.sessionToken, { search: adminUsersState.search, page: page }).then(function (res) {
      if (!res.success) return;
      renderList('admin-users-list', res.users, renderAdminUserItem, 'Nenhum usuário encontrado.');
      renderPagination('admin-users-pagination', res.page, res.pageSize, res.total, loadAdminUsers);
    });
  }

  function renderAdminUserItem(user) {
    var roleSelect = h('select', {}, ['visitor', 'member', 'admin'].map(function (r) {
      var opt = text('option', roleLabelPt(r), { value: r });
      if (r === user.role) opt.setAttribute('selected', 'selected');
      return opt;
    }));

    var statusBadge = h('span', { className: 'badge' + (user.status === 'banned' ? ' banned' : '') }, [user.status === 'banned' ? 'Banido' : 'Ativo']);

    var actions = [
      h('button', {
        className: 'secondary',
        onclick: function () {
          var newRole = roleSelect.value;
          openConfirm('Confirmar alteração de papel de "' + user.fullName + '" para "' + roleLabelPt(newRole) + '"?', function () {
            openStepUp('Para alterar o papel, confirme a sua senha.', function (stepUp) {
              return callApi('apiAdminChangeUserRole', state.sessionToken, user.id, newRole, stepUp).then(function (res) {
                if (res.success) { alertInline(res); loadAdminUsers(adminUsersState.page); }
                return res;
              });
            });
          });
        },
      }, ['Alterar papel']),
    ];

    if (user.status === 'banned') {
      actions.push(h('button', {
        onclick: function () {
          openConfirm('Reativar a conta de "' + user.fullName + '"?', function () {
            openStepUp('Para reativar a conta, confirme a sua senha.', function (stepUp) {
              return callApi('apiAdminUnbanUser', state.sessionToken, user.id, stepUp).then(function (res) {
                if (res.success) { alertInline(res); loadAdminUsers(adminUsersState.page); }
                return res;
              });
            });
          });
        },
      }, ['Reativar conta']));
    } else {
      actions.push(h('button', {
        className: 'danger',
        onclick: function () {
          openConfirm('Banir a conta de "' + user.fullName + '"? Todas as sessões ativas serão revogadas.', function () {
            openStepUp('Para banir a conta, confirme a sua senha.', function (stepUp) {
              return callApi('apiAdminBanUser', state.sessionToken, user.id, stepUp).then(function (res) {
                if (res.success) { alertInline(res); loadAdminUsers(adminUsersState.page); }
                return res;
              });
            });
          });
        },
      }, ['Banir conta']));
    }

    var positionOptions = [{ value: '', label: 'Sem cargo de liderança' }].concat(
      Object.keys(LEAGUE_POSITION_LABELS).map(function (key) { return { value: key, label: LEAGUE_POSITION_LABELS[key] }; })
    );
    var positionSelect = h('select', {}, positionOptions.map(function (opt) {
      var el = text('option', opt.label, { value: opt.value });
      if (opt.value === (user.leaguePosition || '')) el.setAttribute('selected', 'selected');
      return el;
    }));
    var directorateOptions = [{ value: '', label: 'Sem diretoria' }].concat(
      Object.keys(DIRECTORATE_LABELS).map(function (key) { return { value: key, label: DIRECTORATE_LABELS[key] }; })
    );
    var directorateSelect = h('select', {}, directorateOptions.map(function (opt) {
      var el = text('option', opt.label, { value: opt.value });
      if (opt.value === (user.directorate || '')) el.setAttribute('selected', 'selected');
      return el;
    }));
    var cargoFeedback = h('span', { className: 'status-msg' }, []);
    var cargoRow = h('div', { className: 'actions-row' }, [
      positionSelect, directorateSelect,
      h('button', {
        className: 'admin-btn',
        onclick: function () {
          callApi('apiAdminSetLeaguePosition', state.sessionToken, user.id, {
            leaguePosition: positionSelect.value || null, directorate: directorateSelect.value || null,
          }).then(function (res) {
            cargoFeedback.textContent = res.message;
            cargoFeedback.setAttribute('data-kind', res.success ? 'success' : 'error');
            if (res.success) loadAdminUsers(adminUsersState.page);
          });
        },
      }, ['Atualizar cargo']),
    ]);

    return h('article', { className: 'list-item' }, [
      text('h4', user.fullName + ' ' + (user.emailConfirmed ? '' : '(e-mail não confirmado)')),
      text('p', user.email),
      h('div', { className: 'meta-row' }, [statusBadge, text('span', 'Cadastro: ' + formatDate(user.createdAt))]),
      h('div', { className: 'actions-row' }, [roleSelect].concat(actions)),
      cargoRow,
      cargoFeedback,
    ]);
  }

  function roleLabelPt(role) {
    return { visitor: 'Visitante', member: 'Membro', admin: 'Administrador' }[role] || role;
  }

  function alertInline(res) {
    // Feedback simples e não bloqueante para ações administrativas pontuais.
    window.setTimeout(function () {}, 0);
    if (!res.success) {
      setStatus('admin-users-list', '', null);
    }
    var banner = document.createElement('div');
    banner.className = 'status-msg';
    banner.setAttribute('data-kind', res.success ? 'success' : 'error');
    banner.textContent = res.message;
    var host = document.getElementById('panel-admin-users');
    host.insertBefore(banner, host.firstChild.nextSibling);
    setTimeout(function () { if (banner.parentNode) banner.parentNode.removeChild(banner); }, 4000);
  }

  // >>> paginacao (puro)
  // opts.totalIsLowerBound: o servidor contou só até o teto, então `total` é "mais de N"
  // (auditoria). Nesse caso não há "de P" e a última página real é a que veio incompleta.
  function paginationState(page, pageSize, total, opts) {
    var lowerBound = !!(opts && opts.totalIsLowerBound);
    var totalPages = Math.max(1, Math.ceil(total / pageSize));
    if (lowerBound) {
      return {
        label: 'Página ' + page + ' (mais de ' + total + ' registros)',
        hasPrev: page > 1,
        hasNext: !(opts && opts.isLastPage),
      };
    }
    return { label: 'Página ' + page + ' de ' + totalPages + ' (' + total + ' registros)', hasPrev: page > 1, hasNext: page < totalPages };
  }
  // <<< paginacao (puro)

  function renderPagination(containerId, page, pageSize, total, loader, opts) {
    var container = document.getElementById(containerId);
    clearEl(container);
    var state = paginationState(page, pageSize, total, opts);

    var prevBtn = h('button', { className: 'secondary' }, ['Anterior']);
    prevBtn.disabled = !state.hasPrev;
    prevBtn.addEventListener('click', function () { loader(page - 1); });

    var nextBtn = h('button', { className: 'secondary' }, ['Próxima']);
    nextBtn.disabled = !state.hasNext;
    nextBtn.addEventListener('click', function () { loader(page + 1); });

    container.appendChild(prevBtn);
    container.appendChild(text('span', state.label, { className: 'muted' }));
    container.appendChild(nextBtn);
  }

  // ===========================================================================
  // Administração — eventos
  // ===========================================================================
  var EVENT_TRANSITIONS = {
    draft: ['published'], published: ['in_progress', 'archived'],
    in_progress: ['closed', 'completed', 'archived'], closed: ['completed', 'archived'],
    completed: ['archived'], archived: [],
  };
  var EVENT_STATUS_LABELS = {
    draft: 'Rascunho', published: 'Publicado', in_progress: 'Em andamento',
    closed: 'Fechado', completed: 'Concluído', archived: 'Arquivado',
  };

  document.getElementById('form-admin-event').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var capacityRaw = document.getElementById('event-capacity').value;
    var payload = {
      title: document.getElementById('event-title').value,
      description: document.getElementById('event-description').value,
      eventDate: localDateTimeToIso(document.getElementById('event-date').value),
      visibility: document.getElementById('event-visibility').value,
      location: document.getElementById('event-location').value,
      capacity: capacityRaw === '' ? null : Number(capacityRaw),
    };
    callApi('apiAdminCreateEvent', state.sessionToken, payload).then(function (res) {
      setStatus('msg-admin-event', res.message, res.success ? 'success' : 'error');
      if (res.success) { document.getElementById('form-admin-event').reset(); loadAdminEvents(); }
    });
  });

  function loadAdminEvents() {
    callApi('apiAdminListAllEvents', state.sessionToken).then(function (res) {
      if (!res.success) return;
      renderList('admin-events-list', res.events, renderAdminEventItem, 'Nenhum evento cadastrado.');
    });
  }

  function renderAdminEventItem(item) {
    var options = (EVENT_TRANSITIONS[item.status] || []);
    var actions = [];
    if (options.length) {
      var select = h('select', {}, options.map(function (s) { return text('option', EVENT_STATUS_LABELS[s], { value: s }); }));
      actions.push(select);
      actions.push(h('button', {
        onclick: function () {
          callApi('apiAdminUpdateEventStatus', state.sessionToken, item.id, select.value).then(function (res) {
            setStatus('msg-admin-event', res.message, res.success ? 'success' : 'error');
            loadAdminEvents();
          });
        },
      }, ['Atualizar status']));
    }

    var imageInput = h('input', {
      type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', className: 'visually-hidden',
      onchange: function (evt) { uploadAdminEventImage(item.id, evt); },
    }, []);
    actions.push(h('button', { className: 'secondary', onclick: function () { imageInput.click(); } }, [item.image_url ? 'Trocar imagem' : 'Enviar imagem']));
    actions.push(imageInput);

    var children = [];
    if (item.image_url) {
      children.push(eventImageButton(item.image_url, item.title));
    }
    children.push(text('h4', item.title));
    var adminMeta = [
      h('span', { className: 'badge' + (item.status === 'in_progress' ? ' in-progress' : '') }, [EVENT_STATUS_LABELS[item.status] || item.status]),
      text('span', 'Data: ' + formatDate(item.event_date)),
      text('span', 'Inscritos: ' + item.registered_count + (item.capacity ? '/' + item.capacity : '')),
    ];
    if (item.location) adminMeta.push(text('span', 'Local: ' + item.location));
    children.push(h('div', { className: 'meta-row' }, adminMeta));
    children.push(h('div', { className: 'actions-row' }, actions));

    return h('article', { className: 'list-item' }, children);
  }

  function uploadAdminEventImage(eventId, evt) {
    var file = evt.target.files && evt.target.files[0];
    if (!file) return;

    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(file.type) === -1) {
      setStatus('msg-admin-event', 'Formato não suportado. Use JPEG, PNG, WEBP ou GIF.', 'error');
      return;
    }
    if (file.size > MAX_EVENT_IMAGE_FILE_BYTES) {
      setStatus('msg-admin-event', 'Imagem muito grande (máximo 5MB).', 'error');
      return;
    }

    setStatus('msg-admin-event', 'Enviando imagem...', 'info');
    readFileAsBase64(file).then(function (base64) {
      return callApi('apiAdminUploadEventImage', state.sessionToken, eventId, base64, file.type);
    }).then(function (res) {
      setStatus('msg-admin-event', res.message, res.success ? 'success' : 'error');
      if (res.success) loadAdminEvents();
    }).catch(function (err) {
      setStatus('msg-admin-event', err.message, 'error');
    });
  }

  // ===========================================================================
  // Administração — propostas
  // ===========================================================================
  function loadAdminProposals() {
    callApi('apiAdminListProposalsForReview', state.sessionToken).then(function (res) {
      if (!res.success) return;
      renderList('admin-proposals-list', res.proposals, renderAdminProposalItem, 'Nenhuma proposta cadastrada.');
    });
  }

  function renderAdminProposalItem(item) {
    var resultsBox = h('p', { className: 'status-msg' }, []);
    var actions = [
      h('button', {
        className: 'secondary',
        onclick: function () {
          callApi('apiGetProposalResults', state.sessionToken, item.id).then(function (res) {
            if (!res.success) { resultsBox.textContent = res.message; return; }
            if (res.results) {
              resultsBox.textContent = 'Sim: ' + res.results.yes + ' | Não: ' + res.results.no + ' | Comentários: ' + res.results.complement;
            } else {
              resultsBox.textContent = 'Resultados ainda não disponíveis.';
            }
          });
        },
      }, ['Ver resultados']),
    ];

    if (item.status === 'submitted') {
      actions.push(h('button', {
        onclick: function () { transitionProposal(item.id, 'approved', null); },
      }, ['Aprovar']));
      actions.push(h('button', {
        className: 'danger',
        onclick: function () {
          openConfirm('Rejeitar a proposta "' + item.title + '"?', function () { transitionProposal(item.id, 'rejected', null); });
        },
      }, ['Rejeitar']));
    } else if (item.status === 'approved') {
      var opensInput = h('input', { type: 'datetime-local' });
      var closesInput = h('input', { type: 'datetime-local' });
      actions.push(h('label', {}, ['Abre em: ', opensInput]));
      actions.push(h('label', {}, ['Fecha em: ', closesInput]));
      actions.push(h('button', {
        onclick: function () {
          transitionProposal(item.id, 'voting_open', {
            votingOpensAt: localDateTimeToIso(opensInput.value),
            votingClosesAt: localDateTimeToIso(closesInput.value),
          });
        },
      }, ['Abrir votação']));
    } else if (item.status === 'voting_open') {
      actions.push(h('button', {
        className: 'danger',
        onclick: function () {
          openConfirm('Encerrar a votação da proposta "' + item.title + '"?', function () { transitionProposal(item.id, 'voting_closed', null); });
        },
      }, ['Encerrar votação']));
    }

    return h('article', { className: 'list-item' }, [
      text('h4', item.title),
      text('p', item.description),
      h('div', { className: 'meta-row' }, [
        h('span', { className: 'badge' }, [proposalStatusLabel(item.status)]),
        text('span', 'Autor: ' + (item.author_name || 'Indisponível')),
        text('span', 'Enviada em: ' + formatDate(item.created_at)),
      ]),
      h('div', { className: 'actions-row' }, actions),
      resultsBox,
    ]);
  }

  function transitionProposal(id, newStatus, extra) {
    callApi('apiAdminTransitionProposal', state.sessionToken, id, newStatus, extra).then(function () {
      loadAdminProposals();
    });
  }

  // ===========================================================================
  // Administração — tarefas
  // ===========================================================================
  var TASK_TRANSITIONS = { draft: ['published'], published: ['completed', 'archived'], completed: ['archived'], archived: [] };
  var TASK_STATUS_LABELS = { draft: 'Rascunho', published: 'Publicada', completed: 'Concluída', archived: 'Arquivada' };

  document.getElementById('form-admin-task').addEventListener('submit', function (evt) {
    evt.preventDefault();
    var payload = {
      title: document.getElementById('task-title').value,
      description: document.getElementById('task-description').value,
      dueDate: localDateTimeToIso(document.getElementById('task-due').value),
    };
    callApi('apiAdminCreateTask', state.sessionToken, payload).then(function (res) {
      setStatus('msg-admin-task', res.message, res.success ? 'success' : 'error');
      if (res.success) { document.getElementById('form-admin-task').reset(); loadAdminTasks(); }
    });
  });

  function loadAdminTasks() {
    callApi('apiAdminListAllTasks', state.sessionToken).then(function (res) {
      if (!res.success) return;
      renderList('admin-tasks-list', res.tasks, renderAdminTaskItem, 'Nenhuma tarefa cadastrada.');
    });
  }

  function renderAdminTaskItem(item) {
    var options = TASK_TRANSITIONS[item.status] || [];
    var actions = [];
    if (options.length) {
      var select = h('select', {}, options.map(function (s) { return text('option', TASK_STATUS_LABELS[s], { value: s }); }));
      actions.push(select);
      actions.push(h('button', {
        onclick: function () {
          callApi('apiAdminUpdateTaskStatus', state.sessionToken, item.id, select.value).then(function (res) {
            setStatus('msg-admin-task', res.message, res.success ? 'success' : 'error');
            loadAdminTasks();
          });
        },
      }, ['Atualizar status']));
    }

    return h('article', { className: 'list-item' }, [
      text('h4', item.title),
      h('div', { className: 'meta-row' }, [
        h('span', { className: 'badge' }, [TASK_STATUS_LABELS[item.status] || item.status]),
        text('span', 'Prazo: ' + formatDate(item.due_date)),
        text('span', 'Adesões: ' + item.signup_count),
      ]),
      h('div', { className: 'actions-row' }, actions),
    ]);
  }

  // ===========================================================================
  // Administração — feedback
  // ===========================================================================
  function loadAdminFeedback(page) {
    callApi('apiAdminListFeedback', state.sessionToken, { page: page }).then(function (res) {
      if (!res.success) return;
      renderList('admin-feedback-list', res.feedback, function (item) {
        return h('article', { className: 'list-item' }, [
          text('p', item.message),
          h('div', { className: 'meta-row' }, [
            text('span', 'De: ' + (item.author_name || 'Anônimo')),
            text('span', formatDate(item.created_at)),
          ]),
        ]);
      }, 'Nenhum feedback recebido ainda.');
    });
  }

  // ===========================================================================
  // Administração — auditoria
  // ===========================================================================
  var AUDIT_ACTION_LABELS = {
    REGISTER: 'Cadastro', CONFIRM_EMAIL: 'Confirmação de e-mail', LOGIN: 'Login', LOGOUT: 'Saída',
    REQUEST_PASSWORD_RESET: 'Solicitação de redefinição de senha', CONFIRM_PASSWORD_RESET: 'Redefinição de senha confirmada',
    UPDATE_PROFILE: 'Atualização de perfil', UPDATE_AVATAR: 'Atualização de avatar', UPDATE_PREFERENCES: 'Atualização de preferências',
    SUBMIT_FEEDBACK: 'Envio de feedback', REGISTER_EVENT: 'Inscrição em evento', SUBMIT_PROPOSAL: 'Envio de proposta',
    CAST_VOTE: 'Voto registrado', TRANSITION_PROPOSAL: 'Mudança de status de proposta', SIGNUP_TASK: 'Adesão a tarefa',
    COMPLETE_TASK: 'Tarefa concluída', COMMENT_TASK: 'Comentário em tarefa', CREATE_EVENT: 'Criação de evento',
    UPDATE_EVENT_STATUS: 'Mudança de status de evento', UPDATE_EVENT_IMAGE: 'Imagem de evento atualizada',
    CREATE_TASK: 'Criação de tarefa', UPDATE_TASK_STATUS: 'Mudança de status de tarefa',
    CHANGE_USER_ROLE: 'Alteração de papel de usuário', BAN_USER: 'Banimento de conta', UNBAN_USER: 'Reativação de conta',
    assistant_moderation_alert: 'Alerta de moderação da Guia (nível 2)', assistant_auto_report: 'Denúncia automática da Guia (nível 3)',
  };

  var adminAuditState = { action: '', result: '' };

  (function populateAuditActionFilter() {
    var select = document.getElementById('audit-filter-action');
    if (!select) return;
    Object.keys(AUDIT_ACTION_LABELS).sort().forEach(function (action) {
      select.appendChild(text('option', AUDIT_ACTION_LABELS[action], { value: action }));
    });
  })();

  document.getElementById('form-audit-filter').addEventListener('submit', function (evt) {
    evt.preventDefault();
    adminAuditState.action = document.getElementById('audit-filter-action').value;
    adminAuditState.result = document.getElementById('audit-filter-result').value;
    loadAdminAudit(1);
  });

  function loadAdminAudit(page) {
    callApi('apiAdminListAuditLogs', state.sessionToken, { page: page, action: adminAuditState.action, result: adminAuditState.result }).then(function (res) {
      if (!res.success) return;
      renderList('admin-audit-list', res.logs, function (log) {
        return h('article', { className: 'list-item' }, [
          h('div', { className: 'meta-row' }, [
            h('span', { className: 'badge' + (log.result === 'failure' ? ' banned' : '') }, [AUDIT_ACTION_LABELS[log.action] || log.action]),
            text('span', 'Ator: ' + (log.actor_name || 'Sistema/Desconhecido')),
            text('span', formatDate(log.created_at)),
          ]),
        ]);
      }, 'Nenhum registro de auditoria.');
      renderPagination('admin-audit-pagination', res.page, res.pageSize, res.total, loadAdminAudit, {
        totalIsLowerBound: !!res.totalIsLowerBound,
        isLastPage: res.logs.length < res.pageSize,
      });
    });

    loadAdminErrorLogs(page);
  }

  function renderErrorLogItem(log) {
    return h('article', { className: 'list-item' }, [
      h('div', { className: 'meta-row' }, [h('span', { className: 'badge banned' }, [log.code]), text('span', formatDate(log.created_at))]),
      text('p', log.message),
    ]);
  }

  function loadAdminErrorLogs(page) {
    callApi('apiAdminListErrorLogs', state.sessionToken, { page: page }).then(function (res) {
      if (!res.success) return;
      renderList('admin-error-list', res.logs, renderErrorLogItem, 'Nenhum erro técnico registrado.');
      renderPagination('admin-error-pagination', res.page, res.pageSize, res.total, loadAdminErrorLogs);
    });
  }

  // ===========================================================================
  // Administração — denúncias
  // ===========================================================================
  var REPORT_STATUS_LABELS = { open: 'Aberta', under_review: 'Em análise', resolved: 'Resolvida', dismissed: 'Arquivada' };
  // Denúncia sem denunciante: a automática da Guia traz o aviso do servidor em details; as demais são de ex-membro.
  var AUTO_REPORT_PREFIX = 'Denúncia automática da Guia:';
  function reporterLabel(item) {
    if (item.reporterName) return item.reporterName;
    if (item.reporterHidden) return 'Oculto (só o administrador vê)'; // moderador decide pelo conteúdo (ADR 0010)
    var isAutomatic = String(item.details || '').indexOf(AUTO_REPORT_PREFIX) === 0;
    return isAutomatic ? 'Guia (automático)' : 'Ex-membro';
  }

  var REPORT_CATEGORY_LABELS = {
    harassment: 'Assédio', spam: 'Spam', impersonation: 'Falsidade de identidade',
    inappropriate_content: 'Conteúdo inadequado', other: 'Outro',
  };
  var REPORT_TRANSITIONS_UI = {
    open: ['under_review', 'resolved', 'dismissed'],
    under_review: ['resolved', 'dismissed'],
    resolved: [], dismissed: [],
  };
  var adminReportsState = { status: '' };

  document.getElementById('form-report-filter').addEventListener('submit', function (evt) {
    evt.preventDefault();
    adminReportsState.status = document.getElementById('report-filter-status').value;
    loadAdminReports(1);
  });

  function loadAdminReports(page) {
    callApi('apiAdminListReports', state.sessionToken, { status: adminReportsState.status, page: page }).then(function (res) {
      if (!res.success) return;
      renderList('admin-reports-list', res.reports, renderAdminReportItem, 'Nenhuma denúncia encontrada.');
      renderPagination('admin-reports-pagination', res.page, res.pageSize, res.total, loadAdminReports);
    });
  }

  function renderAdminReportItem(item) {
    var options = REPORT_TRANSITIONS_UI[item.status] || [];
    var actions = [];
    if (options.length) {
      var select = h('select', {}, options.map(function (s) { return text('option', REPORT_STATUS_LABELS[s], { value: s }); }));
      var noteInput = h('input', { type: 'text', placeholder: 'Nota de resolução (opcional)', style: 'flex:1 1 160px;' });
      actions.push(select, noteInput);
      actions.push(h('button', {
        onclick: function () {
          callApi('apiAdminResolveReport', state.sessionToken, item.id, { status: select.value, resolutionNote: noteInput.value }).then(function (res) {
            alertInline(res);
            loadAdminReports(1);
          });
        },
      }, ['Atualizar']));
    }

    var children = [
      h('div', { className: 'meta-row' }, [
        h('span', { className: 'badge' + (item.status === 'open' ? ' banned' : '') }, [REPORT_STATUS_LABELS[item.status] || item.status]),
        text('span', REPORT_CATEGORY_LABELS[item.category] || item.category),
        text('span', formatDate(item.createdAt)),
      ]),
      text('p', 'Denunciado: ' + (item.reportedName || 'Ex-membro') + (item.reportedUsername ? ' (@' + item.reportedUsername + ')' : '')),
      text('p', 'Denunciante: ' + reporterLabel(item) + (item.reporterUsername ? ' (@' + item.reporterUsername + ')' : '')),
    ];
    if (item.details) children.push(text('p', item.details, { className: 'muted' }));
    if (item.evidenceExcerpt) {
      children.push(h('div', { className: 'status-msg', 'data-kind': 'info' }, [
        text('strong', 'Trecho fornecido pelo denunciante (não verificável): '),
        text('span', item.evidenceExcerpt),
      ]));
    }
    if (item.resolutionNote) children.push(text('p', 'Resolução: ' + item.resolutionNote, { className: 'muted' }));
    children.push(h('div', { className: 'actions-row' }, actions));

    return h('article', { className: 'list-item' }, children);
  }

  // ===========================================================================
  // Inicialização — deep link (?mode=confirm|reset&token=...) lido direto da
  // URL, já que este site estático não tem template de servidor para injetar
  // esses valores. Nunca vai parar em HTML, só é usado como argumento de
  // fetch(), então não existe risco de XSS aqui mesmo sem escaping.
  // ===========================================================================
  function readDeepLink() {
    var params = new URLSearchParams(window.location.search);
    var mode = params.get('mode') || '';
    var token = params.get('token') || '';
    return {
      mode: mode === 'confirm' || mode === 'reset' ? mode : '',
      token: token,
    };
  }

  // ===========================================================================
  // Bridge com frontend/messaging.js (módulo ES — ver frontend/index.html e
  // o cabeçalho de messaging.js). Expõe só o mínimo necessário: nenhum
  // segredo passa por aqui, é só acesso ao token de sessão OPACO já salvo
  // em `state`, à função de chamada de API e aos mesmos builders de DOM
  // seguros (h/text) que o resto do app.js usa — para que a mensageria
  // nunca precise de innerHTML nem duplique essas funções.
  // ===========================================================================
  window.App = {
    // SEC-10: visão sem o token (só a alça opaca de session-view.js); o token fica em `state`, interno ao app.js.
    getState: function () { return publicSession.view; },
    // Identidade para os módulos de aprendizagem (frontend/modulos/, via
    // modulos/shared/laift-identity.js): só dados de exibição, nunca o
    // token de sessão.
    getIdentity: function () {
      if (!state.sessionToken || !state.profile) return null;
      return {
        fullName: state.profile.fullName,
        email: state.profile.email || '',
        username: state.profile.username || '',
        role: state.profile.role,
        capabilities: (state.profile.capabilities || []).slice(),
      };
    },
    // Atividade dentro dos iframes dos módulos não chega aos listeners deste
    // documento; laift-identity.js repassa por aqui para a sessão não expirar
    // no meio de um simulado (o throttle de 30s continua valendo).
    notifyActivity: resetSessionExpiryOnActivity,
    // Fase 2 — ponte dos módulos (allowlist + token só daqui) e tema efetivo.
    callLearningApi: callLearningApi,
    // CON-01: "Reportar erro" dos módulos reaproveita o feedback existente (texto curto, sessão da plataforma).
    submitContentReport: function (text) {
      if (!state.sessionToken) return Promise.resolve({ success: false, message: 'Sessão indisponível. Faça login novamente.' });
      return callApi('apiSubmitFeedback', state.sessionToken, String(text || '').slice(0, 600));
    },
    getTheme: getEffectiveTheme,
    getThemePreference: function () { return themePreference; },
    callApi: function (fnName) {
      var args = Array.prototype.slice.call(arguments, 1);
      if (args.length) args[0] = publicSession.resolve(args[0]);
      return callApi.apply(null, [fnName].concat(args));
    },
    finishLogin: finishLogin,
    h: h,
    text: text,
    clearEl: clearEl,
    setStatus: setStatus,
    renderList: renderList,
    formatDate: formatDate,
    showPanel: showPanel,
    showPanelSection: showPanelSection,
    openConfirm: openConfirm,
    openStepUp: openStepUp,
    refreshIdentity: refreshIdentity,
  };

  // Atalhos de URL das telas públicas (barras do blog e da Liga): /#cadastro abre o cadastro e
  // /#entrar o login com o foco no e-mail. O hash sai da URL depois de usado.
  // '#inscricao' (botão do processo seletivo nas páginas públicas): pede o login e, depois dele, abre a jornada.
  var PUBLIC_HASH_SCREENS = { '#cadastro': 'screen-register', '#entrar': 'screen-welcome', '#inscricao': 'screen-welcome' };
  var GOTO_KEY = 'laift_goto';
  var GOTO_TTL_MS = 2 * 60 * 60 * 1000;
  // Intenção de ir direto a um painel depois do login (ex.: inscrição no processo seletivo). Fica no localStorage com
  // validade de 2 h, para sobreviver ao link de confirmação de e-mail aberto em outra aba. É só conveniência: sem storage,
  // a pessoa abre o painel pelo menu. Guarda apenas o nome do painel e a hora, nada pessoal.
  function saveGotoIntent(panelId) {
    try { window.localStorage.setItem(GOTO_KEY, JSON.stringify({ to: panelId, at: Date.now() })); } catch (e) { /* sem storage */ }
  }
  function takeGotoIntent() {
    try {
      var raw = window.localStorage.getItem(GOTO_KEY);
      if (!raw) return null;
      window.localStorage.removeItem(GOTO_KEY);
      var data = JSON.parse(raw);
      return data && data.at && Date.now() - data.at < GOTO_TTL_MS ? data.to : null;
    } catch (e) { return null; }
  }
  // Quem vem de "Participar do processo seletivo" sem estar logado precisa saber por que caiu no login.
  function showSelectionLoginNotice() {
    var box = document.getElementById('login-inscricao-aviso');
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    box.appendChild(document.createTextNode('Para participar do processo seletivo, entre na sua conta ou crie uma (é rápido). Depois você segue direto para a inscrição.'));
    var create = document.createElement('button');
    create.type = 'button';
    create.className = 'secondary login-aviso__botao';
    create.addEventListener('click', function () { showPublicScreen('screen-register'); });
    create.textContent = 'Criar conta';
    box.appendChild(document.createElement('br'));
    box.appendChild(create);
    box.hidden = false;
  }
  function openPublicScreenFromHash() {
    var hash = window.location.hash || '';
    var screenId = PUBLIC_HASH_SCREENS[hash] || 'screen-welcome';
    window.APP_PUBLIC_HASH = hash; // a Entrada v2 (entrada-v2.js) abre a folha certa para #entrar, #inscricao e #cadastro
    if (hash === '#inscricao') saveGotoIntent('panel-selection');
    if (PUBLIC_HASH_SCREENS[hash]) {
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignora */ }
    }
    showPublicScreen(screenId);
    if (hash === '#inscricao') showSelectionLoginNotice();
    if (hash === '#entrar' || hash === '#inscricao') {
      var email = document.getElementById('login-email');
      if (email) email.focus();
    }
  }
  window.addEventListener('hashchange', function () {
    if (!state.sessionToken && PUBLIC_HASH_SCREENS[window.location.hash]) openPublicScreenFromHash();
  });

  (function init() {
    var deepLink = readDeepLink();
    window.APP_DEEP_LINK_MODE = deepLink.mode;
    window.APP_DEEP_LINK_TOKEN = deepLink.token;

    if (deepLink.mode === 'confirm' && deepLink.token) {
      setStatus('msg-login', 'Confirmando seu e-mail...', 'info');
      callApi('apiConfirmEmail', deepLink.token).then(function (res) {
        setStatus('msg-login', res.message, res.success ? 'success' : 'error');
      });
      showPublicScreen('screen-welcome');
      return;
    }

    if (deepLink.mode === 'reset' && deepLink.token) {
      callApi('apiValidateResetToken', deepLink.token).then(function (res) {
        if (!res.success) {
          setStatus('msg-reset', res.message, 'error');
          document.getElementById('reset-password').disabled = true;
          document.getElementById('reset-password-confirm').disabled = true;
        }
      });
      showPublicScreen('screen-reset');
      return;
    }

    // Restaura a sessão do cache local (até 30min), se houver uma válida —
    // o servidor SEMPRE revalida de verdade via apiGetMyProfile antes de
    // confiar em qualquer coisa salva no navegador.
    var cached = readSessionCache();
    if (cached) {
      restoreCachedSession(cached);
      return;
    }

    openPublicScreenFromHash();
  })();

  // Recarga com sessão salva. Só uma recusa do servidor apaga a sessão; uma
  // falha de rede (Wi-Fi instável, servidor fora do ar) mantém a sessão salva
  // e tenta de novo sozinha, sem mandar a pessoa para o login.
  function restoreCachedSession(cached) {
    state.sessionToken = cached.token;
    callApi('apiGetMyProfile', cached.token).then(function (res) {
      var outcome = restoreOutcome(res);
      if (outcome === 'retry') { waitToRetryRestore(); return; }
      if (outcome === 'logout') {
        clearSessionCache();
        state.sessionToken = null;
        showPublicScreen('screen-welcome');
        return;
      }
      setStatus('msg-login', '', null);
      state.profile = { id: profileIdOf(res.profile.id), fullName: res.profile.fullName, role: res.profile.role };
      state.profile = withRoleInfo(state.profile, res.profile);
      scheduleSessionExpiry(cached.expiresAt);
      enterApp();
    });
  }

  function waitToRetryRestore() {
    showSystemUnavailable(false); // tira o banner que callApi pôs na área logada, ainda escondida
    state.sessionToken = null;
    showPublicScreen('screen-welcome');
    setStatus('msg-login', 'Sem conexão com o servidor. Sua sessão continua salva: tentamos de novo assim que a internet voltar.', 'info');
    var timer = null;
    function retry() {
      clearTimeout(timer);
      window.removeEventListener('online', retry);
      if (state.sessionToken) return; // a pessoa entrou com a senha nesse meio-tempo
      var again = readSessionCache();
      if (!again) { setStatus('msg-login', 'Sua sessão expirou. Entre de novo.', 'info'); return; }
      setStatus('msg-login', 'Reconectando…', 'info');
      restoreCachedSession(again);
    }
    timer = setTimeout(retry, RESTORE_RETRY_MS);
    window.addEventListener('online', retry);
  }
})();
