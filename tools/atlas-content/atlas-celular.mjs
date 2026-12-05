#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-celular.mjs — linha L2 do Atlas: tipos celulares de cada sistema, a partir das ontologias abertas.
 *
 * Fontes (licença lida no LICENSE de cada repositório em 04/12/2026):
 *  - Cell Ontology (cl.obo da release no GitHub), CC BY 4.0: tipo celular, "parte de" (BFO:0000050) um órgão do Uberon,
 *    "se origina de" (RO:0002202), "capaz de" (RO:0002215, processos da Gene Ontology) e a ilustração do HRA (foaf:depiction, CC BY 4.0);
 *  - Uberon (uberon-basic.obo), CC BY 3.0: hierarquia de órgãos (is_a e part_of) para decidir o sistema;
 *  - receptoma.json (UniProt + HPA, CC BY 4.0): receptores com expressão específica no tipo celular, quando o HPA tem o tipo.
 * Entram os tipos dos subconjuntos human_reference_atlas ou cellxgene_subset (os usados em atlas humanos), não obsoletos.
 * Nome em PT: dicionários da LAIFT (receptoma-nomes-pt.json e atlas-celular-nomes-pt.json); o que faltar fica null e
 * vai para a fila de tradução. Nada de texto em inglês na tela: os rótulos EN ficam só como referência.
 * Saída: frontend/modulos/anatomia-3d/data/atlas/celulas/<sistema>.ontologia.json (o sangue curado à mão não é tocado).
 * Uso: node tools/atlas-content/atlas-celular.mjs --cl cl.obo --uberon uberon-basic.obo
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAIDA as RECEPTOMA } from './receptoma.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(path.dirname(RECEPTOMA), 'celulas');
export const SISTEMAS = {
  digestorio: ['UBERON:0001007', 'Sistema digestório'],
  respiratorio: ['UBERON:0001004', 'Sistema respiratório'],
  urinario: ['UBERON:0001008', 'Sistema urinário'],
  endocrino: ['UBERON:0000949', 'Sistema endócrino'],
  nervoso: ['UBERON:0001016', 'Sistema nervoso'],
  reprodutor: ['UBERON:0000990', 'Sistema reprodutor'],
  tegumentar: ['UBERON:0002416', 'Sistema tegumentar'],
  muscular: ['UBERON:0000383', 'Sistema muscular'],
  cardiovascular: ['UBERON:0004535', 'Sistema cardiovascular'],
  linfatico: ['UBERON:0002465', 'Sistema linfático'],
  esqueletico: ['UBERON:0001434', 'Sistema esquelético'],
  olho: ['UBERON:0000970', 'Olho']
};
const PARTE = new Set(['BFO:0000050', 'part_of']);
const SUBCONJ = new Set(['human_reference_atlas', 'cellxgene_subset']);
const MAX_REC = 12;
/** Termos de outras espécies (camundongo, nematoides, teleósteos): o Atlas é humano. */
export const OUTRA_ESPECIE = /\((sensu [^)]*|Mmus|Mus)\)/;

/** Lê um OBO: { id: { id, name, def, is_a[], rel[[prop, alvo, rotulo]], sub[], obs, fig } }. */
export function lerObo(texto) {
  const T = {};
  let t = null;
  for (const l of texto.split('\n')) {
    if (l === '[Term]') { t = { is_a: [], rel: [], sub: [], obs: false }; continue; }
    if (l.startsWith('[')) { t = null; continue; }
    if (!t) continue;
    if (l.startsWith('id: ')) { t.id = l.slice(4); T[t.id] = t; }
    else if (l.startsWith('name: ')) t.name = l.slice(6);
    else if (l.startsWith('is_a: ')) t.is_a.push(l.slice(6).split(' ')[0]);
    else if (l.startsWith('relationship: ')) { const m = l.slice(14).match(/^(\S+) (\S+)(?: \{[^}]*\})?(?: ! (.*))?$/); if (m) t.rel.push([m[1], m[2], m[3] || '']); }
    else if (l.startsWith('subset: ')) t.sub.push(l.slice(8));
    else if (l === 'is_obsolete: true') t.obs = true;
    else if (l.startsWith('property_value: foaf:depiction ')) {
      const m = l.match(/"(https:\/\/[^"]+)"[^{]*\{([^}]*)\}/);
      if (m && !t.fig) { const lic = (m[2].match(/licence="([^"]+)"/) || [])[1]; const doi = (m[2].match(/xref="(doi:[^"]+)"/) || [])[1]; t.fig = { url: m[1], licenca: lic || null, doi: doi || null }; }
    }
  }
  return T;
}

/** Ancestrais de um termo do Uberon por is_a e part_of (fecho transitivo, com memória). */
export function ancestrais(U) {
  const memo = new Map();
  const sobe = (k) => {
    if (memo.has(k)) return memo.get(k);
    memo.set(k, new Set());
    const s = new Set();
    const t = U[k];
    if (t) {
      for (const a of [...t.is_a, ...t.rel.filter((r) => PARTE.has(r[0])).map((r) => r[1])]) {
        if (!a.startsWith('UBERON:')) continue;
        s.add(a);
        for (const b of sobe(a)) s.add(b);
      }
    }
    memo.set(k, s);
    return s;
  };
  return sobe;
}

export function gerar({ cl, uberon }) {
  const C = lerObo(cl), U = lerObo(uberon);
  const sobe = ancestrais(U);
  const rec = JSON.parse(fs.readFileSync(RECEPTOMA, 'utf8'));
  const nomes = JSON.parse(fs.readFileSync(path.join(AQUI, 'receptoma-nomes-pt.json'), 'utf8'));
  const arqExtra = path.join(AQUI, 'atlas-celular-nomes-pt.json');
  const extra = fs.existsSync(arqExtra) ? JSON.parse(fs.readFileSync(arqExtra, 'utf8')) : { celulas: {}, orgaos: {}, funcoes: {} };
  const manual = JSON.parse(fs.readFileSync(path.join(AQUI, 'hpa-cl.json'), 'utf8')).mapa;
  for (const c of rec.celulas) if (!c.cl && manual[c.en]) c.cl = manual[c.en]; // o mesmo mapa que receptoma.mjs aplica
  const ptCel = new Map();
  for (const c of rec.celulas) if (c.cl && c.pt) ptCel.set(c.cl, c.pt);
  const ptOrg = new Map();
  for (const t of rec.tecidos) if (t.uberon && t.pt) ptOrg.set(t.uberon, t.pt);
  // Receptores por CL: tipos do HPA ligados à Cell Ontology no receptoma.
  const recPorCl = new Map();
  rec.celulas.forEach((c, i) => {
    if (!c.cl) return;
    const lista = rec.itens.filter((x) => x.ce?.some(([k]) => k === i)).map((x) => [x.u, x.g, x.ce.find(([k]) => k === i)[1]]);
    recPorCl.set(c.cl, { hpa: c.en, rec: lista.sort((a, b) => b[2] - a[2]).slice(0, MAX_REC) });
  });
  void nomes;

  // Órgão de cada célula: o "parte de" do próprio termo ou, se não houver, o do ancestral (is_a) mais próximo que o declare.
  const memoP = new Map();
  const partesDe = (id, visto = new Set()) => {
    if (memoP.has(id)) return memoP.get(id);
    const t = C[id];
    if (!t || visto.has(id)) return [];
    visto.add(id);
    let p = t.rel.filter((r) => PARTE.has(r[0]) && r[1].startsWith('UBERON:'));
    if (!p.length) for (const a of t.is_a) { p = partesDe(a, visto); if (p.length) break; }
    memoP.set(id, p);
    return p;
  };
  const faltam = { celulas: new Set(), orgaos: new Set(), funcoes: new Set() };
  const saida = {};
  for (const [sis, [raiz, titulo]] of Object.entries(SISTEMAS)) {
    const orgaos = [], idxOrg = new Map(), go = {};
    const celulas = [];
    for (const t of Object.values(C)) {
      if (!t.id?.startsWith('CL:') || t.obs || !t.sub.some((s) => SUBCONJ.has(s)) || OUTRA_ESPECIE.test(t.name || '')) continue;
      const parte = partesDe(t.id);
      const aqui = parte.filter((r) => r[1] === raiz || sobe(r[1]).has(raiz));
      if (!aqui.length) continue;
      const orgs = aqui.map(([, o, rot]) => {
        if (!idxOrg.has(o)) {
          const pt = ptOrg.get(o) || extra.orgaos[o] || null;
          if (!pt) faltam.orgaos.add(`${o}\t${U[o]?.name || rot.replace(/^part of /, '')}`);
          orgaos.push({ uberon: o, en: U[o]?.name || rot.replace(/^part of /, ''), pt });
          idxOrg.set(o, orgaos.length - 1);
        }
        return idxOrg.get(o);
      });
      const pt = ptCel.get(t.id) || extra.celulas[t.id] || null;
      if (!pt) faltam.celulas.add(`${t.id}\t${t.name}`);
      const funcoes = t.rel.filter((r) => r[0] === 'RO:0002215' && r[1].startsWith('GO:')).map((r) => r[1]);
      for (const r of t.rel) if (r[0] === 'RO:0002215' && r[1].startsWith('GO:')) {
        go[r[1]] = { en: r[2].replace(/^capable of /, ''), pt: extra.funcoes[r[1]] || null };
        if (!extra.funcoes[r[1]]) faltam.funcoes.add(`${r[1]}\t${r[2]}`);
      }
      const origem = t.rel.find((r) => r[0] === 'RO:0002202' && r[1].startsWith('CL:'))?.[1] || null;
      const c = { cl: t.id, en: t.name, pt, orgaos: orgs, pai: t.is_a.find((a) => a.startsWith('CL:')) || null };
      if (origem) c.origem = origem;
      if (funcoes.length) c.funcoes = funcoes;
      const r = recPorCl.get(t.id);
      if (r) { c.hpa = r.hpa; if (r.rec.length) c.receptores = r.rec; }
      if (t.fig && /creativecommons\.org\/licenses\/by\/4\.0/.test(t.fig.licenca || '')) c.figura = t.fig;
      celulas.push(c);
    }
    celulas.sort((a, b) => a.cl.localeCompare(b.cl));
    const ids = new Set(celulas.map((c) => c.cl));
    for (const c of celulas) if (c.pai && !ids.has(c.pai)) c.pai = null; // a árvore só liga células do mesmo sistema
    saida[sis] = {
      v: 1, sistema: sis, titulo, uberon: raiz,
      revisao: { status: 'gerado automaticamente', observacao: 'lista e relações vêm das ontologias; nomes em PT da LAIFT passam pela revisão do conselho' },
      fontes: {
        cl: { nome: 'Cell Ontology', licenca: 'CC BY 4.0', versao: (cl.match(/^data-version: (.*)$/m) || [])[1] || '', url: 'https://obophenotype.github.io/cell-ontology/' },
        uberon: { nome: 'Uberon', licenca: 'CC BY 3.0', versao: (uberon.match(/^data-version: (.*)$/m) || [])[1] || '', url: 'https://obophenotype.github.io/uberon/' },
        go: { nome: 'Gene Ontology (rótulos via Cell Ontology)', licenca: 'CC BY 4.0' },
        receptores: { nome: 'UniProt + Human Protein Atlas (receptoma.json)', licenca: 'CC BY 4.0' },
        figuras: { nome: 'Human Reference Atlas, unidades funcionais 2D', licenca: 'CC BY 4.0' }
      },
      orgaos, go, celulas
    };
  }
  return { saida, faltam };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const { saida, faltam } = gerar({ cl: fs.readFileSync(arg('--cl'), 'utf8'), uberon: fs.readFileSync(arg('--uberon'), 'utf8') });
  fs.mkdirSync(DIR, { recursive: true });
  for (const [s, d] of Object.entries(saida)) fs.writeFileSync(path.join(DIR, `${s}.ontologia.json`), JSON.stringify(d));
  const f = arg('--faltam');
  if (f) fs.writeFileSync(f, JSON.stringify(Object.fromEntries(Object.entries(faltam).map(([k, v]) => [k, [...v].sort()])), null, 1));
  console.log(Object.entries(saida).map(([s, d]) => `${s}: ${d.celulas.length} células (PT ${d.celulas.filter((c) => c.pt).length}, receptores ${d.celulas.filter((c) => c.receptores).length}, figura ${d.celulas.filter((c) => c.figura).length})`).join('\n'));
  console.log(`faltam nomes PT: células ${faltam.celulas.size}, órgãos ${faltam.orgaos.size}, funções ${faltam.funcoes.size}`);
}
