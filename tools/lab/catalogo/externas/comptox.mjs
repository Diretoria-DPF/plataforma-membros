/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Conversor EPA CompTox (registros experimentais físico-químicos) -> dados/comptox.json
//
// Entrada: ExperimentalRecords.db (SQLite), extraído de ExperimentalRecords.zip
//   (EPA CompTox Chemicals Dashboard Data, clowder da EPA, 140.543.340 bytes, 2021-09-29):
//   https://clowder.edap-cluster.com/api/files/6154b538e4b0b85abf33a21e/blob
// Uso: node --no-warnings comptox.mjs <ExperimentalRecords.db> <catalogo.jsonl> [saida.json] [--incluir-fonte=OChem,...]
//
// Regras (só valores EXPERIMENTAIS medidos; nada predito):
//  - registros com keep='true' e flag='false' da tabela da EPA, sem qualificador (<, >, ~, <=, >=, ?),
//    com valor pontual final (faixas min/max descartadas) e unidade esperada;
//  - fontes aceitas por padrão: OPERA (PHYSPROP curado), ICF (literatura) e PubChem, exceto PubChem sem fonte
//    original rastreável e com origem DrugBank ou HMDB (licenças não-comerciais); PubChem/pKA descartado
//    (campo com vários pKa na mesma string). Descartadas por cautela de licença/qualidade: LookChem, ChemicalBook,
//    eChemPortalAPI (ECHA), OChem, OFMPub, QSARDB, ThreeM, ADDoPT, AqSolDB (ingerido à parte) e Bradley
//    (licença não declarada). `--incluir-fonte` reabre fontes por decisão explícita;
//  - condições: p.eb. a ~760 mmHg; pressão de vapor a 20-25 C; solubilidade, densidade, logP e pKa a 20-25 C
//    (ou sem temperatura declarada, exceto pressão de vapor); logP sem pH; solubilidade em pH 6-8 ou sem pH;
//  - mol/L -> mg/L com a massa molar (RDKit) da SMILES do catálogo; g/L -> mg/L (x1000);
//  - várias medições por substância/propriedade: mediana (duplicatas idênticas da mesma fonte contam uma vez).
// Casamento: InChIKey completo (gerado da SMILES do registro com RDKit) e, na falta, CAS normalizado
//   (com conferência do bloco de conectividade quando o registro tem SMILES).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const extra = args.filter((a) => a.startsWith('--incluir-fonte=')).flatMap((a) => a.split('=')[1].split(','));
const pos = args.filter((a) => !a.startsWith('--'));
const [dbPath, catalogoPath, saida = join(aqui, 'dados', 'comptox.json')] = pos;
if (!dbPath || !catalogoPath) {
  console.error('Uso: node --no-warnings comptox.mjs <ExperimentalRecords.db> <catalogo.jsonl> [saida.json] [--incluir-fonte=OChem]');
  process.exit(1);
}

// RDKit (wasm) do frontend do repositório
const rdkitDist = join(aqui, '..', '..', '..', '..', 'frontend', 'node_modules', '@rdkit', 'rdkit', 'dist') + '/';
const require = createRequire(import.meta.url);
const RDKit = await require(rdkitDist + 'RDKit_minimal.js')({ locateFile: (f) => rdkitDist + f });
const molDe = (smi) => { try { return RDKit.get_mol(smi); } catch { return null; } };

const cas = (s) => {
  if (!s) return null;
  const t = String(s).trim();
  const m = /^(\d{2,7})-(\d{2})-(\d)$/.exec(t);
  if (!m) return null;
  const d = (m[1] + m[2]).split('').reverse().reduce((a, c, i) => a + (i + 1) * Number(c), 0) % 10;
  return d === Number(m[3]) ? t : null;
};

const catalogo = new Map();
const porCas = new Map();
for (const l of readFileSync(catalogoPath, 'utf8').split('\n')) {
  if (!l.trim()) continue;
  const j = JSON.parse(l);
  catalogo.set(j.inchikey, j);
  const c = cas(j.cas);
  if (c) porCas.set(c, [...(porCas.get(c) || []), j.inchikey]);
}
const mmCache = new Map();
const massaMolar = (ik) => {
  if (mmCache.has(ik)) return mmCache.get(ik);
  let v = null;
  const m = molDe(catalogo.get(ik).smiles);
  if (m) { try { v = JSON.parse(m.get_descriptors()).amw; } catch { v = null; } m.delete(); }
  mmCache.set(ik, v);
  return v;
};
const ikCache = new Map();
const inchikeyDe = (smi) => {
  if (ikCache.has(smi)) return ikCache.get(smi);
  let k = null;
  const m = molDe(smi);
  if (m) { try { k = RDKit.get_inchikey_for_inchi(m.get_inchi()) || null; } catch { k = null; } m.delete(); }
  ikCache.set(smi, k);
  return k;
};

const FONTES = new Set(['OPERA', 'ICF', 'PubChem', ...extra]);
const ORIGEM_PUBCHEM_NEGADA = new Set(['DrugBank', 'Human Metabolome Database (HMDB)']);
const PROPS = {
  'Melting point': ['ponto_fusao', 'C', '°C'],
  'Boiling point': ['ponto_ebulicao', 'C', '°C'],
  'Flash point': ['ponto_fulgor', 'C', '°C'],
  Density: ['densidade', 'g/cm3', 'g/cm3'],
  'Water solubility': ['solubilidade_agua', ['g/L', 'M'], 'mg/L'],
  'Octanol water partition coefficient': ['logp', null, ''],
  'Vapor pressure': ['pressao_vapor', 'mmHg', 'mmHg'],
  pKA: ['pka', null, ''],
  pKAa: ['pka', null, ''],
  pKAb: ['pka', null, ''],
};
const SUBTIPO = { pKA: '', pKAa: 'ácido', pKAb: 'básico' };
const FAIXA = {
  ponto_fusao: [-273, 4000], ponto_ebulicao: [-273, 4000], ponto_fulgor: [-273, 1500], densidade: [0.01, 30],
  solubilidade_agua: [1e-9, 1.1e6], logp: [-15, 20], pressao_vapor: [1e-20, 1e5], pka: [-15, 35],
};
const entre = (t, a, b) => t != null && t >= a && t <= b;
const num = (v) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

// Verificação de reprodutibilidade (só PubChem): o valor final calculado pela EPA precisa poder ser obtido de um
// número da própria string original (com conversões usuais de unidade). Descarta erros de conversão da EPA.
const numerosDe = (vs, excluirTemp) => {
  const out = [];
  const re = /(-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d*\.?\d+)(?:\s*[Xx×*]\s*10\s*\^?\s*([+-]?\d+)|[eE]([+-]?\d+))?/g;
  let m;
  while ((m = re.exec(vs))) {
    const ant = vs.slice(Math.max(0, m.index - 4), m.index);
    const dep = vs.slice(m.index + m[0].length, m.index + m[0].length + 4);
    if (excluirTemp && (/(\bat\s|@\s?|\/\s?)$/i.test(ant) || /^\s*°/.test(dep) || /^\s*(deg|F\b|C\b)/.test(dep))) continue;
    const base = Number(m[1].replace(/,/g, ''));
    const e = m[2] ?? m[3];
    out.push(e != null ? base * 10 ** Number(e) : base);
  }
  return out;
};
const FATORES = {
  densidade: [1, 0.001],
  solubilidade_agua: [1, 0.001, 10, 1000, 0.01, 1e-6],
  pressao_vapor: [1, 1 / 133.322, 0.750062, 7.50062, 760, 750.062],
};
const reproduz = (prop, vs, v) => {
  const perto = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 0.03, prop.startsWith('ponto') ? 0.6 : 0);
  if (prop.startsWith('ponto')) return numerosDe(vs, false).some((n) => [n, (n - 32) * 5 / 9, n - 273.15].some((c) => perto(v, c)));
  if (FATORES[prop]) return numerosDe(vs, true).some((n) => FATORES[prop].some((f) => perto(v, n * f)));
  return true;
};

const db = new DatabaseSync(dbPath, { readOnly: true });
const nomesProp = Object.keys(PROPS).map((p) => `'${p}'`).join(',');
const linhas = db.prepare(`SELECT id_physchem, casrn, dsstox_substance_id, smiles, source_name, property_name,
  property_value_string, property_value_numeric_qualifier, property_value_point_estimate_final,
  property_value_min_final, property_value_max_final, property_value_units_final, pressure_mmHg,
  temperature_C, pH, note, original_source_name, reference
  FROM ExperimentalRecords WHERE keep='true' AND flag='false' AND property_name IN (${nomesProp})`).all();

const rel = { linhas_lidas_propriedades_alvo: linhas.length, descartes: {}, por_propriedade: {} };
const desc = (m) => { rel.descartes[m] = (rel.descartes[m] || 0) + 1; };
const stat = (p) => (rel.por_propriedade[p] ||= { experimentais_validos: 0, casados_inchikey: 0, casados_cas: 0, registros: 0, substancias: 0 });
const grupos = new Map();
const mediana = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

for (const r of linhas) {
  if (!FONTES.has(r.source_name)) { desc('fonte_nao_aceita:' + r.source_name); continue; }
  if (r.source_name === 'PubChem' && (!r.original_source_name || ORIGEM_PUBCHEM_NEGADA.has(r.original_source_name))) { desc('pubchem_origem_nao_rastreavel_ou_nao_comercial'); continue; }
  if (r.source_name === 'PubChem' && r.property_name.startsWith('pKA')) { desc('pubchem_pka_multivalor'); continue; }
  const [prop, un] = PROPS[r.property_name];
  const vs = r.property_value_string || '';
  if (r.source_name === 'PubChem' && ['solubilidade_agua', 'pressao_vapor', 'densidade'].includes(prop) && /;|\band\b/i.test(vs)) { desc('pubchem_multicondicao'); continue; }
  if (r.property_value_numeric_qualifier) { desc('qualificador'); continue; }
  if (/[<>~≈?]|estim|calc|predict|approx|\bca\.?\s/i.test(vs)) { desc('texto_estimado_ou_aproximado'); continue; }
  const v0 = num(r.property_value_point_estimate_final);
  if (v0 == null) { desc('sem_valor_pontual'); continue; }
  if (r.property_value_min_final || r.property_value_max_final) { desc('faixa'); continue; }
  const unid = r.property_value_units_final;
  if (Array.isArray(un) ? !un.includes(unid) : (un ?? null) !== (unid || null)) { desc('unidade_inesperada'); continue; }
  const nota = `${r.note || ''} ${vs}`.toLowerCase();
  if ((prop === 'ponto_fusao' || prop === 'ponto_ebulicao') && /decompos|decomp\.|sublim/.test(nota)) { desc('decomposicao_ou_sublimacao'); continue; }
  if (prop === 'densidade' && /assumed/.test(nota)) { desc('unidade_assumida'); continue; }
  const t = num(r.temperature_C), p = num(r.pressure_mmHg), ph = num(r.pH);
  if (prop === 'ponto_ebulicao' && p != null && Math.abs(p - 760) > 5) { desc('pressao_fora_de_760'); continue; }
  if (prop === 'pressao_vapor' && !entre(t, 20, 25)) { desc('temperatura_vp_fora_de_20_25'); continue; }
  if (['solubilidade_agua', 'logp', 'pka'].includes(prop) && t != null && !entre(t, 20, 25)) { desc('temperatura_fora_de_20_25'); continue; }
  if (prop === 'densidade' && t != null && !entre(t, 15, 25)) { desc('temperatura_densidade_fora_de_15_25'); continue; }
  if (prop === 'logp' && ph != null) { desc('logp_com_ph'); continue; }
  if (prop === 'solubilidade_agua' && ph != null && !entre(ph, 6, 8)) { desc('ph_fora_de_6_8'); continue; }

  // casamento
  let ik = null, metodo = null;
  const smi = (r.smiles || '').trim();
  const kSmi = smi ? inchikeyDe(smi) : null;
  if (kSmi && catalogo.has(kSmi)) { ik = kSmi; metodo = 'inchikey'; }
  else {
    const c = cas(r.casrn);
    const cand = c ? porCas.get(c) : null;
    if (!cand) { desc('sem_casamento'); continue; }
    if (cand.length > 1) { desc('cas_ambiguo_no_catalogo'); continue; }
    if (kSmi && kSmi.slice(0, 14) !== cand[0].slice(0, 14)) { desc('conflito_smiles_x_cas'); continue; }
    ik = cand[0]; metodo = 'cas';
  }

  if (r.source_name === 'PubChem' && !reproduz(prop, vs, v0)) { desc('pubchem_valor_nao_reproduzivel_pela_string'); continue; }
  let valor = v0;
  if (prop === 'solubilidade_agua') {
    if (unid === 'g/L') valor = v0 * 1000;
    else { const mw = massaMolar(ik); if (!mw) { desc('sem_massa_molar'); continue; } valor = v0 * mw * 1000; }
  }
  if (prop === 'solubilidade_agua' && (valor >= 9.9e5 || /miscib/i.test(vs))) { desc('miscivel_ou_limite_1000_g_L'); continue; }
  const [a, b] = FAIXA[prop];
  if (!(valor >= a && valor <= b)) { desc('valor_implausivel'); continue; }
  stat(prop).experimentais_validos++;
  const sub = SUBTIPO[r.property_name] ?? '';
  const chave = `${ik}|${prop}|${sub}`;
  const g = grupos.get(chave) || { ik, prop, sub, linhas: [], metodos: new Set(), dtxsid: null, vistos: new Set() };
  g.metodos.add(metodo);
  g.dtxsid ||= r.dsstox_substance_id || null;
  const rotulo = r.original_source_name && r.source_name === 'PubChem' ? `PubChem/${r.original_source_name}` : r.source_name;
  const dup = `${valor}|${rotulo}`;
  if (!g.vistos.has(dup)) { g.vistos.add(dup); g.linhas.push({ valor, rotulo, vs, metodo }); }
  grupos.set(chave, g);
}

const fmt = (x) => Number(x.toPrecision(5));
/** Faixa aceitável entre a menor e a maior medição de um grupo, por propriedade. */
export function dispersaoAlta(prop, mn, mx) {
  if (prop === 'ponto_fusao' || prop === 'ponto_ebulicao' || prop === 'ponto_fulgor') return mx - mn > 20;
  if (prop === 'pressao_vapor' || prop === 'solubilidade_agua') return mn <= 0 ? mx > 0 : mx / mn > 10;
  if (prop === 'logp' || prop === 'pka') return mx - mn > 1;
  if (prop === 'densidade') return mx - mn > 0.1;
  return false;
}
const registros = [];
const subst = {};
for (const g of grupos.values()) {
  const vals = g.linhas.map((l) => l.valor);
  const med = fmt(mediana(vals));
  const mn = fmt(Math.min(...vals)), mx = fmt(Math.max(...vals));
  // Medições que discordam demais (fontes/métodos diferentes) não viram mediana: o grupo fica de fora (validação final).
  if (dispersaoAlta(g.prop, mn, mx)) { stat(g.prop).dispersao_alta = (stat(g.prop).dispersao_alta || 0) + 1; continue; }
  const u = Object.values(PROPS).find((x) => x[0] === g.prop)[2];
  const un = u ? ` ${u}` : '';
  const pre = g.sub ? `pKa ${g.sub}: ` : '';
  const orig = g.linhas.length === 1 && g.linhas[0].vs && !/NaN/.test(g.linhas[0].vs) ? g.linhas[0].vs : null;
  const texto = g.linhas.length === 1
    ? `${pre}${orig ? `${orig} [${med}${un}]` : med + un}`
    : `${pre}mediana de ${g.linhas.length} medições: ${med}${un} (${mn}–${mx}${un})`;
  const cont = {};
  for (const l of g.linhas) cont[l.rotulo] = (cont[l.rotulo] || 0) + 1;
  const fontes = Object.entries(cont).slice(0, 4).map(([k, n]) => `${k}×${n}`).join(', ');
  const casamento = g.metodos.has('inchikey') ? 'inchikey' : 'cas';
  registros.push({
    inchikey: g.ik, propriedade: g.prop, valor: med, texto,
    referencia: `EPA CompTox ExperimentalRecords${g.dtxsid ? ' ' + g.dtxsid : ''}; fontes: ${fontes}`,
    casamento,
  });
  const s = stat(g.prop);
  s.registros++;
  (subst[g.prop] ||= new Set()).add(g.ik);
  s[casamento === 'inchikey' ? 'casados_inchikey' : 'casados_cas']++;
}
for (const [p, set] of Object.entries(subst)) stat(p).substancias = set.size;
registros.sort((x, y) => (x.inchikey + x.propriedade).localeCompare(y.inchikey + y.propriedade) || x.texto.localeCompare(y.texto));

const doc = {
  fonte: {
    chave: 'comptox',
    nome: 'EPA CompTox Chemicals Dashboard (dados experimentais)',
    url: 'https://www.epa.gov/comptox-tools/downloadable-computational-toxicology-data',
    licenca: 'Dados abertos da EPA: "free of all copyright restrictions, and fully and freely available for both non-commercial and commercial use"',
    citacao: 'Williams AJ et al. The CompTox Chemistry Dashboard: a community data resource for environmental chemistry. J Cheminform 9, 61 (2017). doi:10.1186/s13321-017-0247-6; Mansouri K et al. OPERA models for predicting physicochemical properties and environmental fate endpoints. J Cheminform 10, 10 (2018). doi:10.1186/s13321-018-0263-1',
    versao: 'ExperimentalRecords.db (EPA clowder, 2021-09-29)',
  },
  registros,
};
writeFileSync(saida, JSON.stringify(doc, null, 1) + '\n');
console.error(JSON.stringify(rel, null, 1));
console.error('registros:', registros.length, 'substâncias:', new Set(registros.map((r) => r.inchikey)).size);
