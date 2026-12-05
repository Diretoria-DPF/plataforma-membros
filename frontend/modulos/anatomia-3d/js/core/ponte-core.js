/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * ponte-core.js — lógica pura do modo Substâncias (ponte substância → alvo → célula → órgão).
 * Dados: data/atlas/ponte.json (PDB, UniProt, HPA) e ponte-chembl.json (ChEMBL, CC BY-SA, arquivo separado),
 * gerados por tools/atlas-content/ponte.mjs. Sem DOM: testado em frontend/scripts/atlas-ponte-core.test.mjs.
 */

export const RE_INCHIKEY = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/;
/** Três tons de "aceso" para o 3D (claro → forte), legíveis sobre as cores das vísceras. */
export const TONS = Object.freeze(['#fcd34d', '#f59e0b', '#dc2626']);

/** InChIKeys que têm algum alvo na ponte. */
export function chavesComAlvo(ponte, chembl) {
  return new Set([...Object.keys(ponte?.pdb || {}), ...Object.keys(chembl?.mec || {})]);
}

/** Lê `#ponte=<InChIKey>` do hash; devolve a chave ou null. */
export function ikDoHash(hash) {
  if (typeof hash !== 'string') return null;
  const v = new URLSearchParams(hash.replace(/^#/, '')).get('ponte');
  return v && RE_INCHIKEY.test(v) ? v : null;
}

/** Nível 0..1 → índice do tom (0, 1, 2). */
export function tom(nivel) {
  return nivel >= 0.66 ? 2 : nivel >= 0.33 ? 1 : 0;
}

/**
 * Monta o caso de uma substância: alvos (com ações e fontes), células e órgãos agregados.
 * Células e órgãos guardam o maior nível entre os alvos e quais alvos os trazem; nível relativo ao maior do caso.
 */
export function montarCaso(ik, ponte, chembl) {
  const porAlvo = new Map();
  const add = (a, acao) => {
    if (!ponte.alvos[a]) return;
    const r = porAlvo.get(a) || { i: a, ...ponte.alvos[a], acoes: [] };
    if (!r.acoes.some((x) => x.tipo === acao.tipo && x.fonte === acao.fonte)) r.acoes.push(acao);
    porAlvo.set(a, r);
  };
  for (const a of ponte.pdb?.[ik] || []) add(a, { tipo: null, pt: 'observado ligado na estrutura', fonte: 'PDB' });
  for (const [a, tipo] of chembl?.mec?.[ik] || []) add(a, { tipo, pt: chembl.acoes?.[tipo] || 'outro', fonte: 'ChEMBL' });
  const alvos = [...porAlvo.values()].sort((x, y) => (x.g || '').localeCompare(y.g || ''));

  const agrega = (campo, tabela) => {
    const m = new Map();
    for (const a of alvos) for (const [k, v] of a[campo] || []) {
      const e = m.get(k) || { k, ...tabela[k], valor: 0, alvos: [] };
      e.valor = Math.max(e.valor, v);
      if (!e.alvos.includes(a.g)) e.alvos.push(a.g);
      m.set(k, e);
    }
    const lista = [...m.values()].sort((x, y) => y.valor - x.valor);
    const max = lista[0]?.valor || 1;
    for (const e of lista) e.nivel = e.valor / max;
    return lista;
  };
  return { ik, alvos, celulas: agrega('ce', ponte.celulas), orgaos: agrega('te', ponte.tecidos) };
}

/** sid → tom para acender no 3D (o maior nível vence quando dois tecidos usam o mesmo sid). */
export function coresDoCaso(caso) {
  const out = new Map();
  for (const o of caso.orgaos) for (const sid of o.sids || []) {
    const t = tom(o.nivel);
    if (!out.has(sid) || out.get(sid) < t) out.set(sid, t);
  }
  return out;
}

/** Busca por nome (sem acento, caixa baixa) entre as substâncias com alvo. */
export function buscar(termo, itens, limite = 8) {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = norm(termo).trim();
  if (q.length < 2) return [];
  const comeca = [], contem = [];
  for (const it of itens) {
    const n = norm(it.nome);
    if (n.startsWith(q)) comeca.push(it); else if (n.includes(q) || norm(it.en).includes(q)) contem.push(it);
    if (comeca.length >= limite) break;
  }
  return [...comeca, ...contem].slice(0, limite);
}
