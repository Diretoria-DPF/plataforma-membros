#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * mapear.mjs — etapa E2 do catálogo do Laboratório: junta a semente (consolidado.csv), a coleta
 * (.cache/catalogo/coleta/<cid>.json) e as faixas da FDA IID numa ficha normalizada por InChIKey.
 *
 * Saídas em .cache/catalogo/saida/ (insumo da E3 e da E4; os pacotes publicados saem na E4):
 *  - fichas.jsonl   uma ficha por linha; cada valor com a fonte (`fonte` = chave em `fontes`), data da coleta;
 *  - 3d.jsonl       confôrmero 3D do PubChem por InChIKey ({id, e, x, b});
 *  - chembl.jsonl   campos do ChEMBL (CC BY-SA 3.0), separados das fichas;
 *  - fontes.json    dicionário de fontes {chave: {nome, licenca, url}}.
 * E o relatório RELATORIO_E2.md ao lado deste arquivo.
 *
 * Uso: node tools/lab/catalogo/mapear.mjs [--data=AAAA-MM-DD]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCsv } from './lib/csv.mjs';
import { dirCache } from './lib/rede.mjs';
import { temperaturaC } from './lib/pubchem.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');

/** Fontes fixas do pipeline (as do PUG View chegam pela coleta). */
export const FONTES_FIXAS = {
  pubchem: { nome: 'PubChem (NLM), propriedades calculadas e confôrmero 3D', licenca: 'domínio público', url: 'https://pubchem.ncbi.nlm.nih.gov/' },
  dcb: { nome: 'Denominação Comum Brasileira (Anvisa), lista consolidada', licenca: 'ato público', url: 'https://www.gov.br/anvisa/pt-br/assuntos/farmacopeia/dcb' },
  rename: { nome: 'RENAME 2024 (Ministério da Saúde)', licenca: 'documento público', url: 'https://www.gov.br/saude/pt-br/composicao/sectics/rename' },
  wikidata: { nome: 'Wikidata', licenca: 'CC0', url: 'https://www.wikidata.org/' },
  'fda-iid': { nome: 'FDA Inactive Ingredient Database', licenca: 'domínio público', url: 'https://www.fda.gov/drugs/drug-approvals-and-databases/inactive-ingredients-database-download' },
  chebi: { nome: 'ChEBI (EMBL-EBI)', licenca: 'CC BY 4.0', url: 'https://www.ebi.ac.uk/chebi/' },
  chembl: { nome: 'ChEMBL (EMBL-EBI)', licenca: 'CC BY-SA 3.0', url: 'https://www.ebi.ac.uk/chembl/' },
};

const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const val = (v, u, fonte = 'pubchem') => (num(v) === null ? undefined : { v: num(v), ...(u ? { u } : {}), fonte });

/** Sinônimos curtos e legíveis (sem códigos de registro), no máximo 12. */
export function sinonimosCurtos(lista, excluir = []) {
  const fora = new Set(excluir.filter(Boolean).map((s) => s.toLowerCase()));
  const out = [];
  for (const s of lista || []) {
    const t = String(s).trim();
    if (t.length < 3 || t.length > 40 || fora.has(t.toLowerCase())) continue;
    if (/^(UNII|CHEMBL|CHEBI|DTXSID|DTXCID|NSC|SCHEMBL|AKOS|MFCD|ZINC|BDBM|HMS|EINECS|CAS|EC |BRN|CCRIS|HSDB|RTECS|AI3|WLN|DB\d|D\d{5}|C\d{5}|Q\d+)/i.test(t)) continue;
    if (/^\d{2,7}-\d\d-\d$/.test(t) || /^[A-Z0-9]{10}$/.test(t) || /^[\d-]+$/.test(t)) continue;
    if (out.some((o) => o.toLowerCase() === t.toLowerCase())) continue;
    out.push(t);
    if (out.length >= 12) break;
  }
  return out;
}

/**
 * Faixas da FDA IID por via: a maior potência registrada em cada via (por unidade), e a exposição diária máxima.
 * @returns {{via:string, forma:string, max:number, unidade:string, tipo:'potencia'|'max_diaria'}[]}
 */
export function faixasPorVia(linhas) {
  const melhor = new Map();
  for (const r of linhas || []) {
    for (const [tipo, v, u] of [['potencia', r.potencia, r.unidade], ['max_diaria', r.max_diaria, r.unidade_max_diaria]]) {
      const n = num(v);
      if (n === null || !u) continue;
      const k = `${r.via}|${u}|${tipo}`;
      const a = melhor.get(k);
      if (!a || n > a.max) melhor.set(k, { via: r.via, forma: r.forma, max: n, unidade: u, tipo });
    }
  }
  return [...melhor.values()].sort((a, b) => a.via.localeCompare(b.via) || a.tipo.localeCompare(b.tipo) || a.unidade.localeCompare(b.unidade));
}

/** Fontes que vêm da semente (e não da coleta): saem e entram de novo quando a semente muda (ressemear.mjs). */
export const FONTES_DA_SEMENTE = ['dcb', 'wikidata', 'rename', 'fda-iid', 'chebi'];

/**
 * Campos da ficha que vêm só da semente (consolidado.csv ou polimeros-misturas.csv) e das faixas da FDA IID: família,
 * nomes, identificadores, ATC, formulação e as fontes correspondentes. `usos` (Wikidata, da coleta) entra na formulação.
 */
export function camposDaSemente(sem, { faixas = [], usos = [] } = {}) {
  const familias = sem.familias.split(';').filter(Boolean);
  const atc = sem.atc ? sem.atc.split(';').filter(Boolean) : [];
  let formulacao = null;
  if (familias.includes('excipiente') || familias.includes('farmaco')) {
    const ehExc = familias.includes('excipiente');
    formulacao = {
      papel: ehExc ? 'excipiente' : 'ativo',
      faixa: ehExc && faixas.length ? { v: faixas, fonte: 'fda-iid' } : null,
      funcoes: ehExc && usos.length ? { v: usos.map((u) => u.pt || u.en), fonte: 'wikidata' } : null,
    };
  }
  const fontes = new Set();
  if (sem.nome_pt_fonte === 'DCB') fontes.add('dcb');
  if (sem.nome_pt_fonte === 'wikidata' || atc.length || usos.length) fontes.add('wikidata');
  if (sem.origens.includes('rename')) fontes.add('rename');
  if (formulacao?.faixa) fontes.add('fda-iid');
  if (sem.chebi) fontes.add('chebi');
  return {
    familia: sem.familia,
    familias,
    prioridade: Number(sem.prioridade),
    rename: sem.origens.includes('rename'),
    nome: {
      pt: sem.nome_pt || null,
      pt_fonte: sem.nome_pt_fonte === 'DCB' ? 'dcb' : sem.nome_pt_fonte === 'wikidata' ? 'wikidata' : null,
      dcb: sem.dcb || null,
      en: sem.nome_en || sem.titulo || null,
    },
    ids: {
      cas: sem.cas || null, unii: sem.unii || null, chebi: sem.chebi || null, wikidata: sem.qid || null,
      hsdb: sem.hsdb || null,
    },
    atc: atc.length ? { v: atc, fonte: 'wikidata' } : null,
    formulacao,
    fontes,
  };
}

/** Monta a ficha (sem o 3D e sem o ChEMBL) a partir da semente e da coleta. */
export function montarFicha(sem, col, { faixas = [], data }) {
  const p = col?.propriedades || {};
  const exp = {};
  for (const [k, lista] of Object.entries(col?.experimentais || {})) {
    exp[k] = lista.map((x) => {
      const c = ['ponto_fusao', 'ponto_ebulicao', 'ponto_fulgor'].includes(k) ? temperaturaC(x.texto) : null;
      return c === null ? x : { ...x, c };
    });
  }
  const usos = (col?.usos || []).map((u) => ({ pt: u.pt, en: u.en })).filter((u) => u.pt || u.en);
  const s = camposDaSemente(sem, { faixas, usos });
  const farm = { ...(col?.farmacologia || {}) };
  if (s.atc) farm.atc = s.atc;
  const fontesUsadas = new Set(['pubchem', ...Object.keys(col?.fontes || {}), ...s.fontes]);

  const ficha = {
    id: sem.inchikey,
    cid: Number(sem.cid),
    familia: s.familia,
    familias: s.familias,
    prioridade: s.prioridade,
    rename: s.rename,
    nome: {
      ...s.nome,
      iupac: p.IUPACName || null,
      sinonimos: sinonimosCurtos(col?.sinonimos, [sem.nome_pt, sem.nome_en, sem.titulo]),
    },
    ids: s.ids,
    estrutura: {
      formula: p.MolecularFormula || sem.formula || null, smiles: p.SMILES || null, tem_3d: Boolean(col?.tres_d), fonte: 'pubchem',
      // Sal ou mistura sem confôrmero próprio: o 3D é o do composto pai no PubChem (CID indicado).
      ...(col?.tres_d?.pai ? { cid_3d: col.tres_d.pai } : {}),
    },
    calculadas: Object.fromEntries(Object.entries({
      massa_molar: val(p.MolecularWeight, 'g/mol'), massa_exata: val(p.ExactMass, 'Da'), xlogp: val(p.XLogP),
      tpsa: val(p.TPSA, 'Å²'), doadores_h: val(p.HBondDonorCount), aceptores_h: val(p.HBondAcceptorCount),
      ligacoes_rotaveis: val(p.RotatableBondCount), carga: val(p.Charge), complexidade: val(p.Complexity),
      atomos_pesados: val(p.HeavyAtomCount),
    }).filter(([, v]) => v)),
    experimentais: exp,
    seguranca: { ghs: col?.ghs || null },
    toxicologia: col?.toxicologia || {},
    farmacologia: farm,
    formulacao: s.formulacao,
    usos: usos.length ? { v: usos, fonte: 'wikidata' } : null,
    texto: null, // E3: resumo didático em PT pela IA, com status 'em_revisao' até a Diretoria aprovar
    fontes: [...fontesUsadas].sort(),
    coletado_em: data,
  };
  return ficha;
}

/**
 * Ficha de polímero ou mistura (polimeros-misturas.csv): sem CID, sem estrutura, sem 3D e sem propriedades de molécula
 * pequena (as do monômero ou de um componente não valem para o material). Ficam nomes, identificadores, ATC e formulação.
 */
export function montarFichaMacro(sem, { faixas = [], data }) {
  const s = camposDaSemente(sem, { faixas });
  return {
    id: sem.id,
    tipo: sem.tipo,
    familia: s.familia,
    familias: s.familias,
    prioridade: s.prioridade,
    rename: s.rename,
    nome: { ...s.nome, iupac: null, sinonimos: [] },
    ids: s.ids,
    estrutura: { formula: null, smiles: null, tem_3d: false, fonte: null },
    calculadas: {},
    experimentais: {},
    seguranca: { ghs: null },
    toxicologia: {},
    farmacologia: s.atc ? { atc: s.atc } : {},
    formulacao: s.formulacao,
    usos: null,
    texto: null,
    fontes: [...s.fontes].sort(),
    coletado_em: data,
  };
}

async function main() {
  const data = (process.argv.find((a) => a.startsWith('--data=')) || '').slice(7) || new Date().toISOString().slice(0, 10);
  const cache = dirCache(RAIZ);
  const dirColeta = path.join(cache, 'coleta');
  const saida = path.join(cache, 'saida');
  fs.mkdirSync(saida, { recursive: true });
  const sementes = lerCsv(path.join(AQUI, 'sementes', 'consolidado.csv'));
  const faixasPorUnii = new Map();
  for (const r of lerCsv(path.join(AQUI, 'sementes', 'fda-iid-faixas.csv'))) {
    if (!faixasPorUnii.has(r.unii)) faixasPorUnii.set(r.unii, []);
    faixasPorUnii.get(r.unii).push(r);
  }
  const fontes = { ...FONTES_FIXAS };
  const fFichas = fs.openSync(path.join(saida, 'fichas.jsonl'), 'w');
  const f3d = fs.openSync(path.join(saida, '3d.jsonl'), 'w');
  const fChembl = fs.openSync(path.join(saida, 'chembl.jsonl'), 'w');
  const fichas = [];
  let semColeta = 0;
  let com3d = 0;
  let comChembl = 0;
  for (const sem of sementes) {
    const arq = path.join(dirColeta, `${sem.cid}.json`);
    if (!fs.existsSync(arq)) { semColeta++; continue; }
    const col = JSON.parse(fs.readFileSync(arq, 'utf8'));
    Object.assign(fontes, col.fontes || {});
    const ficha = montarFicha(sem, col, { faixas: faixasPorVia(faixasPorUnii.get(sem.unii)), data });
    fichas.push(ficha);
    fs.writeSync(fFichas, JSON.stringify(ficha) + '\n');
    if (col.tres_d) { com3d++; const { pai, ...m } = col.tres_d; fs.writeSync(f3d, JSON.stringify({ id: ficha.id, ...m }) + '\n'); }
    if (col.chembl) {
      comChembl++;
      const c = col.chembl;
      fs.writeSync(fChembl, JSON.stringify({ id: ficha.id, chembl: c.id, fase_max: num(c.fase), primeira_aprovacao: c.aprovacao || null, mecanismos: c.mecanismos, fonte: 'chembl', coletado_em: data }) + '\n');
    }
  }
  // Polímeros e misturas: não passam pela coleta (não têm CID); a ficha sai só da semente e da FDA IID.
  const arqMacro = path.join(AQUI, 'sementes', 'polimeros-misturas.csv');
  for (const sem of fs.existsSync(arqMacro) ? lerCsv(arqMacro) : []) {
    const ficha = montarFichaMacro(sem, { faixas: faixasPorVia(faixasPorUnii.get(sem.unii)), data });
    fichas.push(ficha);
    fs.writeSync(fFichas, JSON.stringify(ficha) + '\n');
  }
  for (const f of [fFichas, f3d, fChembl]) fs.closeSync(f);
  fs.writeFileSync(path.join(saida, 'fontes.json'), JSON.stringify(fontes, null, 1));
  fs.writeFileSync(path.join(AQUI, 'RELATORIO_E2.md'), relatorio({ fichas, com3d, comChembl, semColeta, fontes, data, saida }));
  console.log(`fichas: ${fichas.length}; 3D: ${com3d}; ChEMBL: ${comChembl}; sem coleta: ${semColeta}`);
}

export function relatorio({ fichas, com3d, comChembl, semColeta, fontes, data, saida }) {
  const n = fichas.length;
  const pct = (k) => (n ? ((100 * k) / n).toFixed(1).replace('.', ',') : '0') + ' %';
  const c = (f) => fichas.filter(f).length;
  const fams = ['farmaco', 'excipiente', 'reagente', 'toxicologia'];
  const tem = (o) => o && Object.keys(o).length > 0;
  const bytes = (a) => (fs.existsSync(path.join(saida, a)) ? (fs.statSync(path.join(saida, a)).size / 1e6).toFixed(1).replace('.', ',') + ' MB' : '—');
  return [
    '# Catálogo do Laboratório: relatório da etapa E2 (coleta e mapeamento)', '',
    `Gerado por \`tools/lab/catalogo/mapear.mjs\` em ${data}. Não edite à mão.`, '',
    `**${n} fichas**: ${c((f) => !f.tipo)} com InChIKey (sem coleta: ${semColeta}) e ${c((f) => f.tipo)} de polímero ou mistura, sem estrutura. **3D do PubChem: ${com3d} (${pct(com3d)})**; meta ≥ 90 %.`, '',
    '## Cobertura por seção', '', '| Seção | Fichas | % |', '|---|---|---|',
    `| Nome PT (DCB) | ${c((f) => f.nome.pt_fonte === 'dcb')} | ${pct(c((f) => f.nome.pt_fonte === 'dcb'))} |`,
    `| Nome PT (Wikidata, vai para a revisão) | ${c((f) => f.nome.pt_fonte === 'wikidata')} | ${pct(c((f) => f.nome.pt_fonte === 'wikidata'))} |`,
    `| Propriedades calculadas (PubChem) | ${c((f) => tem(f.calculadas))} | ${pct(c((f) => tem(f.calculadas)))} |`,
    `| Propriedades experimentais (fonte aberta) | ${c((f) => tem(f.experimentais))} | ${pct(c((f) => tem(f.experimentais)))} |`,
    `| Ponto de fusão | ${c((f) => f.experimentais.ponto_fusao)} | ${pct(c((f) => f.experimentais.ponto_fusao))} |`,
    `| Solubilidade | ${c((f) => f.experimentais.solubilidade)} | ${pct(c((f) => f.experimentais.solubilidade))} |`,
    `| GHS | ${c((f) => f.seguranca.ghs)} | ${pct(c((f) => f.seguranca.ghs))} |`,
    `| DL50 e valores de toxicidade | ${c((f) => f.toxicologia.dl50)} | ${pct(c((f) => f.toxicologia.dl50))} |`,
    `| Antídoto e tratamento (HSDB) | ${c((f) => f.toxicologia.antidoto)} | ${pct(c((f) => f.toxicologia.antidoto))} |`,
    `| Mecanismo de ação (fonte aberta) | ${c((f) => f.farmacologia.mecanismo)} | ${pct(c((f) => f.farmacologia.mecanismo))} |`,
    `| ATC | ${c((f) => f.farmacologia.atc)} | ${pct(c((f) => f.farmacologia.atc))} |`,
    `| Formulação: papel e faixa de uso (FDA IID) | ${c((f) => f.formulacao?.faixa)} | ${pct(c((f) => f.formulacao?.faixa))} |`,
    `| ChEMBL (pacote separado, CC BY-SA) | ${comChembl} | ${pct(comChembl)} |`,
    '', '## Por família', '', '| Família | Fichas | Com 3D | Com GHS | Com experimentais |', '|---|---|---|---|---|',
    ...fams.map((fa) => {
      const l = fichas.filter((f) => f.familia === fa);
      const k = (g) => l.filter(g).length;
      return `| ${fa} | ${l.length} | ${k((f) => f.estrutura.tem_3d)} | ${k((f) => f.seguranca.ghs)} | ${k((f) => tem(f.experimentais))} |`;
    }),
    '', '## Fontes usadas', '', '| Chave | Fonte | Licença |', '|---|---|---|',
    ...Object.entries(fontes).sort().map(([k, f]) => `| ${k} | ${f.nome} | ${f.licenca} |`),
    '', `Tamanho bruto: fichas ${bytes('fichas.jsonl')}, 3D ${bytes('3d.jsonl')}, ChEMBL ${bytes('chembl.jsonl')} (a compactação é a E4).`, '',
    'Sem 3D no PubChem (sais, metais, polímeros e moléculas grandes): o Estúdio gera a geometria no navegador (RDKit/OpenChemLib).', '',
  ].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
