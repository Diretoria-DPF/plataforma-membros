#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * coletar.mjs — etapa E2 do catálogo do Laboratório: para cada substância de sementes/consolidado.csv, coleta
 * nas fontes abertas e grava o extraído em .cache/catalogo/coleta/<cid>.json (retomável).
 *
 *  - PubChem PUG REST: propriedades calculadas e sinônimos (lotes de 100), confôrmero 3D em SDF (lotes de 50);
 *  - PubChem PUG View, só valores de fonte aberta (lib/pubchem.mjs): propriedades experimentais, GHS,
 *    toxicologia (DL50, antídoto, resumo) e, para fármacos, farmacologia (mecanismo, classes FDA e MeSH).
 *    Em lote por seção (annotations/heading), filtrado pelos nossos CIDs: centenas de páginas, não ~20 mil chamadas;
 *  - Wikidata (CC0): usos (P366), em PT e EN;
 *  - ChEMBL (CC BY-SA 3.0, vai para pacote separado): fase máxima, 1ª aprovação e mecanismos, para fármacos.
 *
 * Uso: node tools/lab/catalogo/coletar.mjs [--limite=N]   (depois: mapear.mjs)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCsv } from './lib/csv.mjs';
import { buscar, sparql, dirCache, emParalelo } from './lib/rede.mjs';
import crypto from 'node:crypto';
import { valoresAbertos, extrairGhs, classesMesh, lerSdf, filtrarAnotacoes, juntarAnotacao } from './lib/pubchem.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');
const PUG = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
const ANOT = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/annotations/heading/JSON';
const CHEMBL = 'https://www.ebi.ac.uk/chembl/api/data';

export const PROPRIEDADES = ['MolecularFormula', 'MolecularWeight', 'ExactMass', 'XLogP', 'TPSA', 'HBondDonorCount',
  'HBondAcceptorCount', 'RotatableBondCount', 'Charge', 'Complexity', 'HeavyAtomCount', 'IUPACName', 'SMILES'];

/** [heading do PUG View, chave na ficha, máximo de valores, corte em caracteres]. */
export const EXPERIMENTAIS = [
  ['Physical Description', 'descricao', 1, 300], ['Color/Form', 'cor_forma', 1, 160], ['Odor', 'odor', 1, 120],
  ['Melting Point', 'ponto_fusao', 3, 120], ['Boiling Point', 'ponto_ebulicao', 3, 120], ['Flash Point', 'ponto_fulgor', 2, 120],
  ['Solubility', 'solubilidade', 3, 200], ['Density', 'densidade', 2, 120], ['Vapor Pressure', 'pressao_vapor', 2, 120],
  ['LogP', 'logp', 2, 80], ['Dissociation Constants', 'pka', 2, 120], ['Refractive Index', 'indice_refracao', 1, 80],
  ['Stability/Shelf Life', 'estabilidade', 1, 300],
  // Ampliação (04/12/2026): mais propriedades físico-químicas do PubChem, mesmas regras de licença.
  ['Viscosity', 'viscosidade', 2, 160], ['Surface Tension', 'tensao_superficial', 1, 160],
  ['Heat of Vaporization', 'calor_vaporizacao', 1, 160], ['Heat of Combustion', 'calor_combustao', 1, 160],
  ['Autoignition Temperature', 'autoignicao', 1, 120], ['Decomposition', 'decomposicao', 1, 240],
  ['pH', 'ph', 1, 160], ["Henry's Law Constant", 'henry', 1, 160], ['Optical Rotation', 'rotacao_optica', 1, 160],
];
/** Fontes recusadas pela licença, por seção: alimenta RELATORIO_FONTES_RECUSADAS.md. */
const RECUSADAS = new Map();
export const TOXICOLOGIA = [
  ['Non-Human Toxicity Values', 'dl50', 5, 200], ['Toxicity Summary', 'resumo', 1, 700],
  ['Antidote and Emergency Treatment', 'antidoto', 2, 700], ['Human Toxicity Values', 'humana', 2, 200],
];
export const FARMACOLOGIA = [['Mechanism of Action', 'mecanismo', 2, 600], ['FDA Pharmacological Classification', 'classes_fda', 4, 200]];

const extrair = (lista, record, fontes) => {
  const o = {};
  for (const [h, k, max, corte] of lista) {
    const v = valoresAbertos(record, h, { max, corte, fontes, recusadas: RECUSADAS });
    if (v.length) o[k] = v;
  }
  return o;
};

async function main() {
  const limite = Number((process.argv.find((a) => a.startsWith('--limite=')) || '').slice(9)) || Infinity;
  const cache = dirCache(RAIZ);
  const dirColeta = path.join(cache, 'coleta');
  fs.mkdirSync(dirColeta, { recursive: true });
  const lista = lerCsv(path.join(AQUI, 'sementes', 'consolidado.csv')).slice(0, limite);
  const cids = lista.map((e) => Number(e.cid));
  console.log(`substâncias: ${lista.length}`);

  // 1. Propriedades calculadas e sinônimos (lotes de 100)
  const props = new Map();
  const sins = new Map();
  for (let i = 0; i < cids.length; i += 100) {
    const lote = cids.slice(i, i + 100).join(',');
    const opt = { cache, metodo: 'POST', corpo: `cid=${lote}`, cabecalhos: { 'content-type': 'application/x-www-form-urlencoded' } };
    const p = await buscar(`${PUG}/compound/cid/property/${PROPRIEDADES.join(',')}/JSON`, opt);
    for (const r of p?.PropertyTable?.Properties || []) props.set(r.CID, r);
    const s = await buscar(`${PUG}/compound/cid/synonyms/JSON`, {
      ...opt,
      transformar: (j) => ({ InformationList: { Information: (j?.InformationList?.Information || []).map((x) => ({ CID: x.CID, Synonym: (x.Synonym || []).slice(0, 40) })) } }),
    });
    for (const r of s?.InformationList?.Information || []) sins.set(r.CID, r.Synonym || []);
  }
  console.log(`propriedades: ${props.size}; sinônimos: ${sins.size}`);

  // 2. Confôrmero 3D (lotes de 50; quem não tem 3D simplesmente não volta)
  const tres = new Map();
  for (let i = 0; i < cids.length; i += 50) {
    const lote = cids.slice(i, i + 50);
    let sdf = await buscar(`${PUG}/compound/cid/${lote.join(',')}/record/SDF?record_type=3d`, {
      cache, tipo: 'texto', transformar: (t) => JSON.stringify([...lerSdf(t)]),
    });
    for (const [cid, m] of JSON.parse(sdf || '[]')) tres.set(cid, m);
  }
  const proprio = tres.size;
  // Sem confôrmero próprio (sal, mistura): o PubChem tem o do composto pai ("cloridrato de metformina" → metformina).
  const pais = new Map();
  await emParalelo(cids.filter((c) => !tres.has(c)), 3, async (cid) => {
    const j = await buscar(`${PUG}/compound/cid/${cid}/cids/JSON?cids_type=parent`, { cache }).catch(() => null);
    const pai = j?.IdentifierList?.CID?.[0];
    if (pai && pai !== cid) pais.set(cid, pai);
  });
  const cidsPai = [...new Set(pais.values())];
  const tresPai = new Map();
  for (let i = 0; i < cidsPai.length; i += 50) {
    const sdf = await buscar(`${PUG}/compound/cid/${cidsPai.slice(i, i + 50).join(',')}/record/SDF?record_type=3d`, {
      cache, tipo: 'texto', transformar: (t) => JSON.stringify([...lerSdf(t)]),
    });
    for (const [cid, m] of JSON.parse(sdf || '[]')) tresPai.set(cid, m);
  }
  for (const [cid, pai] of pais) if (tresPai.has(pai)) tres.set(cid, { ...tresPai.get(pai), pai });
  console.log(`3D: ${tres.size}/${cids.length} (próprio ${proprio}; do composto pai ${tres.size - proprio})`);

  // 3. Usos no Wikidata (P366), em lotes de 200 QIDs
  const usos = new Map();
  const qids = [...new Set(lista.map((e) => e.qid).filter(Boolean))];
  for (let i = 0; i < qids.length; i += 200) {
    const vals = qids.slice(i, i + 200).map((q) => `wd:${q}`).join(' ');
    const rows = await sparql(`SELECT ?i ?u ?pt ?en WHERE { VALUES ?i { ${vals} } ?i wdt:P366 ?u .
      OPTIONAL { ?u rdfs:label ?pt FILTER(LANG(?pt)="pt") } OPTIONAL { ?u rdfs:label ?en FILTER(LANG(?en)="en") } }`, cache);
    for (const r of rows) {
      const q = r.i.split('/').pop();
      if (!usos.has(q)) usos.set(q, []);
      const u = { qid: r.u.split('/').pop(), pt: r.pt || '', en: r.en || '' };
      if (!usos.get(q).some((x) => x.qid === u.qid)) usos.get(q).push(u);
    }
  }

  // 4. ChEMBL (fármacos), em lotes de 50. Complementar: um lote com erro é dividido ao meio até isolar o item
  //    problemático, que fica sem ChEMBL (um 500 do ChEMBL não derruba a coleta).
  const chembl = new Map();
  const farmacos = lista.filter((e) => e.familias.includes('farmaco'));
  let semChembl = 0;
  async function emLotesTolerantes(itens, montarUrl, transformar, usar) {
    const r = await buscar(montarUrl(itens), { cache, transformar, tentativas: 3 }).catch(() => undefined);
    if (r !== undefined) { usar(r || []); return; }
    if (itens.length === 1) { semChembl++; return; }
    const meio = Math.ceil(itens.length / 2);
    await emLotesTolerantes(itens.slice(0, meio), montarUrl, transformar, usar);
    await emLotesTolerantes(itens.slice(meio), montarUrl, transformar, usar);
  }
  for (let i = 0; i < farmacos.length; i += 50) {
    await emLotesTolerantes(farmacos.slice(i, i + 50).map((e) => e.inchikey),
      (iks) => `${CHEMBL}/molecule.json?molecule_structures__standard_inchi_key__in=${iks.join(',')}&only=molecule_chembl_id,max_phase,first_approval,pref_name,molecule_structures&limit=100`,
      (j) => (j?.molecules || []).map((x) => ({ id: x.molecule_chembl_id, fase: x.max_phase, aprovacao: x.first_approval, nome: x.pref_name, ik: x.molecule_structures?.standard_inchi_key })),
      (m) => { for (const x of m) if (x.ik && !chembl.has(x.ik)) chembl.set(x.ik, { ...x, mecanismos: [] }); });
  }
  const porChembl = new Map([...chembl.values()].map((x) => [x.id, x]));
  const ids = [...porChembl.keys()];
  for (let i = 0; i < ids.length; i += 50) {
    await emLotesTolerantes(ids.slice(i, i + 50),
      (l) => `${CHEMBL}/mechanism.json?molecule_chembl_id__in=${l.join(',')}&only=molecule_chembl_id,mechanism_of_action,action_type,target_chembl_id&limit=1000`,
      (j) => (j?.mechanisms || []).map((x) => ({ id: x.molecule_chembl_id, moa: x.mechanism_of_action, tipo: x.action_type, alvo: x.target_chembl_id })),
      (r) => {
        for (const x of r) {
          const alvo = porChembl.get(x.id);
          if (alvo && x.moa && !alvo.mecanismos.some((y) => y.moa === x.moa)) alvo.mecanismos.push({ moa: x.moa, tipo: x.tipo, alvo: x.alvo });
        }
      });
  }
  if (semChembl) console.log(`ChEMBL: ${semChembl} consulta(s) com erro no servidor (itens ficam sem ChEMBL)`);
  console.log(`ChEMBL: ${chembl.size}/${farmacos.length} fármacos`);

  // 5. PUG View em lote: cada seção vem inteira (todas as substâncias do PubChem, 1.000 anotações por página) e só
  //    ficam as dos nossos CIDs. São centenas de páginas no lugar de ~20 mil chamadas por CID (evita o bloqueio).
  const conjunto = new Set(cids);
  const chaveConjunto = crypto.createHash('sha256').update(cids.slice().sort((a, b) => a - b).join(',')).digest('hex').slice(0, 12);
  const records = new Map();
  const secoesLote = [...new Set([...EXPERIMENTAIS, ...TOXICOLOGIA, ...FARMACOLOGIA].map((x) => x[0]).concat(['GHS Classification', 'MeSH Pharmacological Classification']))];
  for (const heading of secoesLote) {
    let paginas = 1;
    let n = 0;
    for (let pg = 1; pg <= paginas; pg++) {
      const r = await buscar(`${ANOT}?heading=${encodeURIComponent(heading)}&heading_type=Compound&page=${pg}`, {
        cache, chaveExtra: chaveConjunto,
        transformar: (j) => ({ total: j?.Annotations?.TotalPages || 0, itens: filtrarAnotacoes(j?.Annotations?.Annotation, conjunto) }),
      });
      if (!r) break;
      paginas = r.total || 1;
      for (const a of r.itens) for (const cid of a.cids) { juntarAnotacao(records, cid, heading, a); n++; }
    }
    console.log(`  ${heading}: ${paginas} página(s), ${n} anotação(ões) dos nossos CIDs`);
  }

  let feitos = 0;
  for (const e of lista) {
    const cid = Number(e.cid);
    const rec = records.get(cid) || null;
    const fontes = {};
    const farmaco = e.familias.includes('farmaco');
    const farm = farmaco && rec ? extrair(FARMACOLOGIA, rec, fontes) : {};
    if (farmaco && rec) { const mesh = classesMesh(rec, fontes); if (mesh.length) farm.classes_mesh = mesh; }
    const col = {
      cid, inchikey: e.inchikey, propriedades: props.get(cid) || null, sinonimos: sins.get(cid) || [],
      tres_d: tres.get(cid) || null, usos: usos.get(e.qid) || [], chembl: chembl.get(e.inchikey) || null,
      experimentais: rec ? extrair(EXPERIMENTAIS, rec, fontes) : {}, ghs: rec ? extrairGhs(rec, fontes) : null,
      toxicologia: rec ? extrair(TOXICOLOGIA, rec, fontes) : {}, farmacologia: farm, fontes,
    };
    fs.writeFileSync(path.join(dirColeta, `${cid}.json`), JSON.stringify(col));
    feitos++;
  }
  console.log(`fichas coletadas: ${feitos}`);
  const linhasRec = [...RECUSADAS.entries()].sort((a, b) => b[1] - a[1]).slice(0, 80)
    .map(([k, n]) => { const [h, nome, lic] = k.split('\t'); return `| ${h} | ${nome.replace(/\|/g, '/')} | ${(lic || '(sem licença declarada)').replace(/\|/g, '/')} | ${n} |`; });
  fs.writeFileSync(path.join(AQUI, 'RELATORIO_FONTES_RECUSADAS.md'), [
    '# Fontes recusadas pela licença (coleta do catálogo)', '',
    'Valores do PubChem que ficaram de fora porque a fonte não está na lista aberta (`lib/pubchem.mjs`, FONTES_ABERTAS) nem',
    'declara licença CC BY/CC0. Uma fonte só entra depois de a Diretoria conferir a licença dela.', '',
    '| Seção | Fonte | Licença declarada | Valores |', '|---|---|---|---|', ...linhasRec, '',
  ].join('\n'));
  console.log(`coleta gravada em ${dirColeta}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
