/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * modes/ponte.js — modo Substâncias do Atlas: onde uma substância do Laboratório age no corpo.
 * Forma escolhida pela Diretoria (05/12/2026): trilha de etapas no topo (Substância › Alvos › Células › Órgãos)
 * + corpo aceso (os órgãos acendem no 3D pelo nível de expressão do alvo) + resumo em números no topo.
 * Link direto: #ponte=<InChIKey> (o botão "Onde age no corpo" da ficha do Laboratório usa esse link).
 * DOM só com LaiftDom.h (sem innerHTML; CSP estrita). Lógica pura em core/ponte-core.js.
 */
import { EVENTS } from '../core/bus.js';
import { montarCaso, coresDoCaso, chavesComAlvo, buscar, ikDoHash, TONS } from '../core/ponte-core.js';

const ETAPAS = ['Substância', 'Alvos', 'Células', 'Órgãos'];

export function createPonteMode({ bus, fetchJson, base, indiceLab, mostrarCamada = null }) {
  const h = (...a) => window.LaiftDom.h(...a);
  let ponte = null, chembl = null, itens = [], ctx = null;
  let caso = null, etapa = 0, acesos = [];
  let raiz = null, offHash = null;

  async function carregar() {
    if (ponte) return;
    const [p, c, ind] = await Promise.all([fetchJson(`${base}ponte.json`), fetchJson(`${base}ponte-chembl.json`), fetchJson(indiceLab)]);
    ponte = p; chembl = c;
    const com = chavesComAlvo(ponte, chembl);
    itens = ind.itens.filter((l) => com.has(l[0])).map((l) => ({ ik: l[0], nome: l[1] || l[2], en: l[2] || '' }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  }

  function apagar() {
    if (!ctx?.registry) return;
    for (const sid of acesos) ctx.registry.setColor(sid, null);
    acesos = [];
  }

  // Acende o que já está carregado; o resto acende quando o GLB do sistema terminar de carregar (SYSTEM_LOAD_DONE).
  function acender(ligarCamada = true) {
    apagar();
    if (!caso || !ctx?.registry) return;
    const cores = coresDoCaso(caso);
    if (cores.size && ligarCamada) {
      // Liga a camada pelo mesmo caminho da busca (estado + evento), senão a visibilidade não muda.
      if (mostrarCamada) mostrarCamada('visceras'); else bus.emit(EVENTS.LAYER_SET, { layer: 'visceras', visible: true, opacity: 1 });
    }
    for (const [sid, t] of cores) {
      if (!ctx.registry.getBySid(sid)) continue;
      ctx.registry.setColor(sid, TONS[t]);
      acesos.push(sid);
    }
    if (cores.size) status(`${caso.nome}: ${caso.alvos.length} alvo(s), ${caso.celulas.length} tipo(s) celular(es), ${caso.orgaos.length} órgão(s) ou tecido(s). ${acesos.length ? `${acesos.length} estrutura(s) acesa(s) no 3D.` : ''}`);
  }

  function status(txt) {
    const s = raiz?.querySelector('[data-ponte-status]');
    if (s) s.textContent = txt;
  }

  function nomeDe(ik) { return itens.find((i) => i.ik === ik)?.nome || ik; }

  function selecionar(ik) {
    if (!ponte || !chavesComAlvo(ponte, chembl).has(ik)) { status('Esta substância ainda não tem alvo conhecido no corpo.'); return; }
    caso = montarCaso(ik, ponte, chembl);
    caso.nome = nomeDe(ik);
    etapa = 1;
    desenhar();
    status(`${caso.nome}: ${caso.alvos.length} alvo(s), ${caso.celulas.length} tipo(s) celular(es), ${caso.orgaos.length} órgão(s) ou tecido(s).`);
    acender();
  }

  function barra(nivel) {
    const b = h('span', { className: 'ponte-barra', 'aria-hidden': 'true' });
    b.style.width = `${Math.max(4, Math.round(nivel * 100))}%`;
    return b;
  }

  function linha(titulo, detalhe, nivel, extra) {
    return h('li', { className: 'ponte-linha' }, [
      h('div', { className: 'ponte-linha-txt' }, [h('span', { className: 'ponte-nome', text: titulo }), detalhe ? h('small', { text: detalhe }) : null, nivel != null ? barra(nivel) : null]),
      extra || null
    ]);
  }

  function conteudoEtapa() {
    if (!caso) return h('p', { className: 'ponte-vazio', text: 'Busque uma substância do catálogo do Laboratório para ver onde ela age no corpo.' });
    if (etapa === 0) {
      return h('div', {}, [h('p', {}, [h('strong', { text: caso.nome })]), h('p', { className: 'ponte-ik', text: `InChIKey ${caso.ik}` })]);
    }
    if (etapa === 1) {
      // Nome da proteína em PT (proteinas-pt.json); sem tradução, só o símbolo do gene e o código UniProt (nunca o inglês).
      return h('ul', { className: 'ponte-lista' }, caso.alvos.map((a) => linha(a.p ? `${a.g} · ${a.p}` : `${a.g} (UniProt ${a.u})`,
        a.acoes.map((x) => `${x.pt} (${x.fonte})`).join('; '), null)));
    }
    if (etapa === 2) {
      if (!caso.celulas.length) return h('p', { className: 'ponte-vazio', text: 'O Human Protein Atlas não mostra expressão específica destes alvos em tipos celulares.' });
      return h('ul', { className: 'ponte-lista' }, caso.celulas.slice(0, 25).map((c) => linha(c.pt || c.en, `alvo: ${c.alvos.join(', ')} · ${c.valor} nCPM`, c.nivel)));
    }
    if (!caso.orgaos.length) return h('p', { className: 'ponte-vazio', text: 'O Human Protein Atlas não mostra expressão específica destes alvos em tecidos.' });
    return h('ul', { className: 'ponte-lista' }, caso.orgaos.map((o) => {
      const ver = o.sids?.length
        ? h('button', { type: 'button', className: 'ponte-ver', onClick: () => bus.emit(EVENTS.STRUCTURE_SELECT, { sid: o.sids[0], source: 'ponte' }), text: 'Ver no 3D' })
        : h('small', { className: 'ponte-sem3d', text: 'sem modelo 3D' });
      return linha(o.pt || o.en, `alvo: ${o.alvos.join(', ')} · ${o.valor} nTPM`, o.nivel, ver);
    }));
  }

  function desenhar() {
    if (!raiz) return;
    window.LaiftDom.clear(raiz);
    const n = caso ? [1, caso.alvos.length, caso.celulas.length, caso.orgaos.length] : [0, 0, 0, 0];
    const resumo = h('div', { className: 'ponte-resumo' }, [
      ['alvos', n[1]], ['tipos celulares', n[2]], ['órgãos e tecidos', n[3]]
    ].map(([r, v]) => h('div', {}, [h('b', { text: String(v) }), h('span', { text: r })])));

    const campo = h('input', { type: 'search', id: 'ponte-busca', className: 'ponte-busca', placeholder: 'Ex.: ácido acetilsalicílico, cafeína', autocomplete: 'off', 'aria-label': 'Buscar substância' });
    const resultados = h('ul', { className: 'ponte-resultados', role: 'listbox', 'aria-label': 'Substâncias encontradas' });
    campo.addEventListener('input', () => {
      window.LaiftDom.clear(resultados);
      for (const it of buscar(campo.value, itens)) {
        resultados.appendChild(h('li', {}, [h('button', { type: 'button', className: 'ponte-opcao', onClick: () => selecionar(it.ik), text: it.nome })]));
      }
    });

    const trilha = h('nav', { className: 'ponte-trilha', 'aria-label': 'Etapas da ponte' }, ETAPAS.map((t, k) => h('button', {
      type: 'button', 'aria-current': k === etapa ? 'step' : false, disabled: !caso && k > 0,
      onClick: () => { etapa = k; desenhar(); }
    }, [h('span', { text: t }), h('small', { text: k === 0 ? (caso ? '1' : '–') : String(n[k]) })])));

    const legenda = caso && acesos.length ? h('p', { className: 'ponte-legenda' }, [
      'No 3D: ', ...['menor', 'médio', 'maior'].map((r, k) => { const c = h('span', { className: 'ponte-tom', text: r }); c.style.setProperty('--tom', TONS[k]); return c; }), ' nível de expressão do alvo.'
    ]) : null;

    const fontes = h('details', { className: 'ponte-fontes' }, [h('summary', { text: 'Fontes desta ponte' }), h('ul', {}, [
      h('li', { text: 'Alvos: estruturas do Protein Data Bank (CC0) e mecanismos de ação do ChEMBL (CC BY-SA 3.0, EMBL-EBI).' }),
      h('li', { text: 'Células e tecidos: Human Protein Atlas, expressão específica de RNA (CC BY 4.0).' }),
      h('li', { text: 'Proteínas: UniProtKB/Swiss-Prot (CC BY 4.0). Os níveis são relativos ao maior valor desta substância.' })
    ])]);

    const titulo = caso ? h('h3', { className: 'ponte-titulo', text: caso.nome }) : null;
    raiz.append(titulo || '', resumo, h('label', { className: 'ponte-rotulo', for: 'ponte-busca', text: 'Substância' }), campo, resultados, trilha,
      h('div', { className: 'ponte-etapa' }, [conteudoEtapa()]), legenda || '', h('p', { className: 'ponte-status', role: 'status', 'aria-live': 'polite', dataset: { ponteStatus: '' } }), fontes);
  }

  async function enter(c) {
    ctx = c;
    raiz = h('div', { className: 'ponte' });
    try { await carregar(); } catch (e) { console.warn('[ponte] dados indisponíveis:', e); }
    desenhar();
    if (!ponte) { status('Os dados da ponte não carregaram. Tente de novo.'); return; }
    status(`${itens.length} substâncias do catálogo com alvo conhecido no corpo.`);
    const ik = ikDoHash(window.location.hash);
    if (ik) selecionar(ik);
    const aoHash = () => { const k = ikDoHash(window.location.hash); if (k && k !== caso?.ik) selecionar(k); };
    window.addEventListener('hashchange', aoHash);
    const offCarga = bus.on(EVENTS.SYSTEM_LOAD_DONE, () => { if (caso) acender(false); });
    offHash = () => { window.removeEventListener('hashchange', aoHash); offCarga(); };
  }

  function exit() {
    apagar();
    if (offHash) offHash();
    offHash = null;
    raiz = null;
  }

  return { id: 'substancias', label: 'Substâncias', icon: 'pill', enter, exit, sheetContent: () => raiz, selecionar };
}
