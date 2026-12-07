/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * molecular.js — lógica pura da aba "Molecular" da ficha (sistema nervoso).
 * Sem DOM: agrupa e filtra o catálogo `data/atlas/molecular/nervoso.json`.
 * Os textos vêm das fontes (UniProt/ChEBI) em inglês; nada é traduzido aqui.
 */

/** Sistemas que têm catálogo molecular de referência. */
export const SISTEMAS_MOLECULARES = Object.freeze({ nervoso: 'molecular/nervoso.json' });

/** Ordem e rótulo (PT) dos grupos. Categorias novas caem no fim, com o próprio nome. */
export const CATEGORIAS = Object.freeze([
  { id: 'neurotransmissor', label: 'Neurotransmissores' },
  { id: 'receptor', label: 'Receptores' },
  { id: 'canal', label: 'Canais iônicos' },
  { id: 'transportador', label: 'Transportadores' },
  { id: 'enzima', label: 'Enzimas' },
]);

/** A aba só existe para sistemas com catálogo. */
export function temAbaMolecular(system) {
  return Object.prototype.hasOwnProperty.call(SISTEMAS_MOLECULARES, system);
}

function normaliza(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Itens válidos (id, categoria e nome presentes); ignora o resto sem lançar. */
export function itensValidos(dados) {
  const lista = dados && Array.isArray(dados.itens) ? dados.itens : [];
  return lista.filter((i) => i && typeof i.id === 'string' && typeof i.categoria === 'string' && (i.nome_en || i.nome_pt));
}

/** Filtra por nome (EN/PT), gene ou categoria; termo vazio devolve tudo. */
export function filtrarItens(itens, termo) {
  const t = normaliza(termo).trim();
  if (!t) return itens.slice();
  return itens.filter((i) => [i.nome_en, i.nome_pt, i.gene, i.categoria].some((v) => normaliza(v).includes(t)));
}

/** Agrupa por categoria, na ordem de CATEGORIAS; dentro do grupo, A a Z pelo nome. Não muta a entrada. */
export function agruparPorCategoria(itens) {
  const porCat = new Map();
  for (const i of itens) {
    if (!porCat.has(i.categoria)) porCat.set(i.categoria, []);
    porCat.get(i.categoria).push(i);
  }
  const nome = (i) => i.nome_pt || i.nome_en || '';
  const ordemConhecida = CATEGORIAS.map((c) => c.id);
  const ids = [...ordemConhecida.filter((id) => porCat.has(id)), ...[...porCat.keys()].filter((id) => !ordemConhecida.includes(id)).sort()];
  return ids.map((id) => ({
    id,
    label: (CATEGORIAS.find((c) => c.id === id) || { label: id }).label,
    itens: porCat.get(id).slice().sort((a, b) => nome(a).localeCompare(nome(b), 'en', { sensitivity: 'base' })),
  }));
}

/** Texto de função: `funcao_en` ou `definicao_en` (ChEBI). */
export function textoDoItem(i) {
  return i.funcao_en || i.definicao_en || '';
}

/** Localização subcelular sem repetições, preservando a ordem. */
export function localizacaoUnica(i) {
  return [...new Set(Array.isArray(i.localizacao_subcelular) ? i.localizacao_subcelular : [])];
}

/** Nome da fonte para a tela: tira o parêntese de curadoria ("UniProtKB (…, Swiss-Prot)" → "UniProtKB"). */
export function nomeDaFonte(fonte) {
  const n = (fonte && fonte.nome) || '';
  return n.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
}
