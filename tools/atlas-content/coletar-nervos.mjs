/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Coleta determinística (sem IA) da tabela de relações dos nervos do corpo humano.
// Fontes abertas: Gray's Anatomy 1918 (domínio público; texto OCR do Internet Archive) para as RELAÇÕES e os trechos;
// Wikidata (CC0; Terminologia Anatomica 98) para nomes em inglês/latim e identificadores.
// Descartada: OpenStax Anatomia e Fisiologia 2e (licença real CC BY-NC-SA 4.0, não comercial).
// Cada nó só entra se a relação com o pai for achada no texto bruto; o resto vai para "fora".
// Saída: docs/atlas-conteudo/nervos/relacoes.json
// Uso: node tools/atlas-content/coletar-nervos.mjs [pasta-cache]
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOS, SECOES, CABECALHOS_CN } from './nervos-spec.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CACHE = process.argv[2] || join(tmpdir(), 'atlas-nervos');
const GRAY_URL = 'https://archive.org/download/anatomyofhumanbo1918gray/anatomyofhumanbo1918gray_djvu.txt';
const GRAY_PAGINA = 'https://archive.org/details/anatomyofhumanbo1918gray';
const FONTE_GRAY = { nome: "Gray's Anatomy of the Human Body, 20ª ed. (1918), Henry Gray; texto OCR do Internet Archive", url: GRAY_PAGINA, licenca: 'Domínio público (publicado em 1918)' };
const UA = { 'User-Agent': 'atlas-coleta/1.0 (conteudo aberto)' };
mkdirSync(CACHE, { recursive: true });

async function baixar(url, arquivo, headers = {}) {
  const caminho = join(CACHE, arquivo);
  if (existsSync(caminho)) return readFileSync(caminho, 'utf8');
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { headers: { ...UA, ...headers } });
    if (r.ok) { const txt = await r.text(); writeFileSync(caminho, txt); return txt; }
    await new Promise((x) => setTimeout(x, 800 * (i + 1)));
  }
  throw new Error('falhou ' + url);
}

const sparql = (prefixo) => `SELECT ?i ?en ?la ?mesh ?ta WHERE { ?i wdt:P1323 ?ta . FILTER(STRSTARTS(?ta,"${prefixo}"))
 OPTIONAL{?i rdfs:label ?en FILTER(LANG(?en)="en")} OPTIONAL{?i rdfs:label ?la FILTER(LANG(?la)="la")} OPTIONAL{?i wdt:P486 ?mesh} }`;
async function wikidata() {
  const mapa = new Map();
  for (const [pre, arq] of [['A14.2', 'wd-a14-2.json'], ['A14.3', 'wd-a14-3.json']]) {
    const txt = await baixar('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(sparql(pre)), arq, { Accept: 'application/sparql-results+json' });
    for (const b of JSON.parse(txt).results.bindings) {
      const ta = b.ta.value; const r = mapa.get(ta) || { q: b.i.value.split('/').pop() };
      if (b.en && !r.en) r.en = b.en.value;
      if (b.la && !r.la) r.la = b.la.value;
      if (b.mesh && !r.mesh) r.mesh = b.mesh.value;
      mapa.set(ta, r);
    }
  }
  return mapa;
}
const limpaLatim = (s) => (s ? s.split(',')[0].replace(/["'`]/g, '').replace(/^n\s+/i, 'N. ').trim() : null);

// ---------- texto bruto e seções ----------
const bruto = await baixar(GRAY_URL, 'gray-1918.txt');
const texto = bruto.replace(/-\s*\n\s*/g, '').replace(/\s+/g, ' ');
const i0 = texto.search(/THE CRANIAL NERVES \(NERVI CEREBRALES/);
const fimNeuro = texto.indexOf('THE ORGANS OF THE SENSES', i0);
if (i0 < 0 || fimNeuro < 0) throw new Error('ancoras do Gray nao encontradas');
const neuro = texto.slice(i0, fimNeuro + 30);
const achar = (src, desde = 0) => { const m = new RegExp(src).exec(neuro.slice(desde)); return m ? desde + m.index : -1; };
const secoes = { todo: neuro };
for (const [k, [a, b]] of Object.entries(SECOES)) {
  const ia = achar(a); const ib = achar(b, ia + 10);
  if (ia < 0 || ib < 0) { console.log('seção sem âncora:', k); continue; }
  secoes[k] = neuro.slice(ia, ib);
}
let cursor = 0; const posCN = [];
for (const [k, src] of CABECALHOS_CN) {
  const p = achar(src, cursor);
  if (p < 0) { console.log('cabeçalho CN sem âncora:', k); continue; }
  posCN.push([k, p]); cursor = p + 10;
}
posCN.forEach(([k, p], i) => { secoes[k] = neuro.slice(p, i + 1 < posCN.length ? posCN[i + 1][1] : achar(SECOES.espinais[0], p)); });

const wd = await wikidata();

// ---------- verificação ----------
const porId = new Map(NOS.map((n) => [n[0], n]));
const sec = (id) => { let n = porId.get(id); while (n) { if (n[4].sec) return n[4].sec; n = porId.get(n[2]); } return 'todo'; };
function trecho(m) {
  const s = m[0];
  return s.length <= 300 ? s : `${s.slice(0, 140)} [...] ${s.slice(-140)}`;
}
function prova(re, chave) {
  const t = secoes[chave] || neuro;
  const m = new RegExp(re, 'i').exec(t);
  return m ? trecho(m) : null;
}

const aceitos = new Map(); const fora = [];
for (const [id, nivel, pai, pt, o] of NOS) {
  if (pai && !aceitos.has(pai)) { fora.push({ id, nome_pt: pt, motivo: pai in {} ? '' : `pai "${pai}" não verificado` }); continue; }
  const chave = nivel === 'par craniano' ? sec(pai) : sec(id);
  const t = o.ev ? prova(o.ev, chave) : null;
  if (!t) { fora.push({ id, nome_pt: pt, motivo: 'relação não achada no texto bruto de fonte aberta' }); continue; }
  const w = o.ta ? wd.get(o.ta) : null;
  const claim = (par) => { if (!par) return null; const x = prova(par[1], sec(id)); return x ? { texto: par[0], trecho: x } : null; };
  const f = claim(o.fn); const te = claim(o.terr); const og = claim(o.origem); const fo = claim(o.forame);
  const no = {
    id, nome_pt: pt, nome_en: w?.en || o.en || null, nome_latim: limpaLatim(w?.la), nivel, pai,
    filhos: [],
    funcao_pt: f?.texto || null, territorio_pt: te?.texto || null,
    fonte: { ...FONTE_GRAY, trecho_bruto_curto: t },
    revisao: { status: 'auto-draft' },
  };
  if (o.x) Object.assign(no, o.x);
  if (o.origens) no.origens = o.origens;
  if (og) no.origem_aparente_pt = og.texto;
  if (fo) no.forame_saida_pt = fo.texto;
  const extras = {};
  if (f) extras.funcao = f.trecho; if (te) extras.territorio = te.trecho; if (og) extras.origem_aparente = og.trecho; if (fo) extras.forame_saida = fo.trecho;
  if (Object.keys(extras).length) no.fonte.trechos_adicionais = extras;
  if (w) {
    no.ids_externos = { ta98: o.ta, wikidata: w.q, ...(w.mesh ? { mesh: w.mesh } : {}) };
    no.fonte_nomes = { nome: 'Wikidata (Terminologia Anatomica 98)', url: `https://www.wikidata.org/wiki/${w.q}`, licenca: 'CC0 1.0' };
  }
  aceitos.set(id, no);
}
// origens: mantém só as aceitas; pai -> filhos
for (const no of aceitos.values()) {
  if (no.origens) { no.origens = no.origens.filter((x) => aceitos.has(x)); if (!no.origens.length) delete no.origens; }
  if (no.contribui_para) { no.contribui_para = no.contribui_para.filter((x) => aceitos.has(x)); }
  if (no.pai) aceitos.get(no.pai).filhos.push(no.id);
}
const nos = [...aceitos.values()];
const porNivel = {};
for (const n of nos) porNivel[n.nivel] = (porNivel[n.nivel] || 0) + 1;

const saida = {
  gerado_por: 'tools/atlas-content/coletar-nervos.mjs',
  aviso: 'Rascunho automático para o conselho editorial. Relações extraídas de texto bruto de fonte aberta; nomes em português são a tradução da Terminologia Anatômica e exigem revisão humana. Sem dose, sem clínica.',
  fontes: {
    gray_1918: { ...FONTE_GRAY, observacao: 'Nomenclatura BNA (ex.: peroneal = fibular; cord = fascículo).' },
    wikidata: { nome: 'Wikidata (Terminologia Anatomica 98)', url: 'https://www.wikidata.org', licenca: 'CC0 1.0' },
  },
  fontes_descartadas: [
    { nome: 'OpenStax Anatomy & Physiology 2e', url: 'https://openstax.org/books/anatomy-and-physiology-2e', motivo: 'licença real CC BY-NC-SA 4.0 (não comercial): incompatível com uso comercial' },
    { nome: 'Wikisource, Gray 1918', url: 'https://en.wikisource.org/wiki/Index:Anatomy_of_the_Human_Body_(1918).djvu', motivo: 'capítulos de nervos sem transcrição; usado o texto OCR do Internet Archive do mesmo livro' },
  ],
  resumo: { total: nos.length, por_nivel: porNivel, fora: fora.length },
  nos,
  fora,
};
mkdirSync(join(RAIZ, 'docs/atlas-conteudo/nervos'), { recursive: true });
writeFileSync(join(RAIZ, 'docs/atlas-conteudo/nervos/relacoes.json'), JSON.stringify(saida, null, 2) + '\n');
console.log('nós:', nos.length, porNivel, '| fora:', fora.length);
for (const x of fora) console.log('  fora:', x.id, '-', x.motivo);
