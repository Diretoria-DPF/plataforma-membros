/**
 * arvore-nervos-regras.js — regras puras da árvore de ramos dos nervos (sem DOM):
 * casar um nó com o modelo 3D, buscar, listar as linhas visíveis e responder ao teclado.
 */

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Nome em inglês comparável: sem lado, sem algarismo romano entre parênteses e sem "the". */
export function chaveEn(nome) {
  return String(nome || '').toLowerCase()
    .replace(/\(\s*(?:[ivx]+|left|right|l|r)\s*\)/g, ' ')
    .replace(/\b(?:left|right|the)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** chave do nome em inglês → sid (a estrutura sem lado tem preferência). */
export function indexarModelos(entries) {
  const mapa = new Map();
  for (const e of entries || []) {
    const chave = chaveEn(e && e.names && e.names.en);
    if (chave && (!mapa.has(chave) || !e.side)) mapa.set(chave, e.sid);
  }
  return mapa;
}

export function indexarArvore(dados) {
  const porId = new Map(dados.nos.map((n) => [n.id, n]));
  const pai = new Map();
  for (const n of dados.nos) for (const f of n.filhos) pai.set(f, n.id);
  return { raiz: dados.raiz, porId, pai };
}

/**
 * @returns {null|{visiveis: Set<string>, abertos: Set<string>, achados: number}} `null` sem termo.
 *   Visíveis: os achados, seus ancestrais e seus descendentes (para dar para abrir um grupo achado).
 */
export function filtrar(arv, termo) {
  const t = semAcento(termo);
  if (!t) return null;
  const visiveis = new Set();
  const abertos = new Set();
  let achados = 0;
  const descendentes = (id) => { visiveis.add(id); arv.porId.get(id).filhos.forEach(descendentes); };
  for (const n of arv.porId.values()) {
    if (!semAcento(n.nome_pt).includes(t) && !semAcento(n.nome_en).includes(t)) continue;
    achados += 1;
    descendentes(n.id);
    for (let p = arv.pai.get(n.id); p; p = arv.pai.get(p)) { visiveis.add(p); abertos.add(p); }
  }
  return { visiveis, abertos, achados };
}

/** Ids na ordem em que aparecem na tela. */
export function linhasVisiveis(arv, abertos, visiveis) {
  const linhas = [];
  const andar = (id) => {
    if (visiveis && !visiveis.has(id)) return;
    linhas.push(id);
    if (abertos.has(id)) arv.porId.get(id).filhos.forEach(andar);
  };
  andar(arv.raiz);
  return linhas;
}

/** Teclado do padrão `tree` (WAI-ARIA). @returns {null|{foco?: string, abrir?: string, fechar?: string}} */
export function acaoDaTecla(arv, linhas, abertos, id, key) {
  const i = linhas.indexOf(id);
  const temFilhos = arv.porId.get(id).filhos.length > 0;
  const focar = (alvo) => (alvo && alvo !== id ? { foco: alvo } : null);
  if (key === 'ArrowDown') return focar(linhas[i + 1]);
  if (key === 'ArrowUp') return focar(linhas[i - 1]);
  if (key === 'Home') return focar(linhas[0]);
  if (key === 'End') return focar(linhas[linhas.length - 1]);
  if (key === 'ArrowRight') {
    if (!temFilhos) return null;
    return abertos.has(id) ? focar(linhas[i + 1]) : { abrir: id };
  }
  if (key === 'ArrowLeft') return temFilhos && abertos.has(id) ? { fechar: id } : focar(arv.pai.get(id));
  return null;
}

/** O sistema nervoso está em uso: camada Nervos ligada ou estrutura nervosa selecionada. */
export function usaSistemaNervoso(state, getEntry) {
  if (state.layers && state.layers.nervos && state.layers.nervos.visible) return true;
  const entry = state.selectedSid ? getEntry(state.selectedSid) : null;
  return !!entry && entry.system === 'nervoso';
}
