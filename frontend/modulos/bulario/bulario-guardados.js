/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Favoritas e progresso do Bulário: só no aparelho (localStorage), só identificadores de ficha. Nada é enviado.
// Armazenamento bloqueado ou cheio não quebra a tela: vale só enquanto a página estiver aberta.
(function (root) {
  'use strict';

  var CHAVE = 'laift_bulario_v1';
  var memoria = null;

  function lista(x) {
    return Array.isArray(x) ? x.filter(function (id, i) { return typeof id === 'string' && /^[a-z0-9_-]{1,60}$/.test(id) && x.indexOf(id) === i; }).slice(0, 500) : [];
  }
  function ler() {
    if (memoria) return memoria;
    var d = null;
    try { d = JSON.parse(root.localStorage.getItem(CHAVE)); } catch (e) { /* bloqueado ou inválido */ }
    memoria = { favoritas: lista(d && d.favoritas), vistas: lista(d && d.vistas) };
    return memoria;
  }
  function gravar() {
    try { root.localStorage.setItem(CHAVE, JSON.stringify(memoria)); } catch (e) { /* só em memória */ }
  }

  var api = {
    CHAVE: CHAVE,
    favorita: function (id) { return ler().favoritas.indexOf(id) >= 0; },
    vista: function (id) { return ler().vistas.indexOf(id) >= 0; },
    alternar: function (id) {
      var d = ler(), i = d.favoritas.indexOf(id);
      if (i >= 0) d.favoritas.splice(i, 1); else d.favoritas = lista(d.favoritas.concat(id));
      gravar();
      return i < 0;
    },
    marcarVista: function (id) {
      var d = ler();
      if (d.vistas.indexOf(id) < 0) { d.vistas = lista(d.vistas.concat(id)); gravar(); }
    },
    // Conta só o que ainda existe no bulário.
    quantas: function (ids) { return ids.filter(api.vista).length; },
    temDados: function () { var d = ler(); return d.favoritas.length + d.vistas.length > 0; },
    apagar: function () {
      memoria = { favoritas: [], vistas: [] };
      try { root.localStorage.removeItem(CHAVE); } catch (e) { /* nada a apagar */ }
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaiftBularioGuardados = api;
})(typeof window !== 'undefined' ? window : globalThis);
