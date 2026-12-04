/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * fisicoquimica.mjs — banco físico-químico do catálogo do Laboratório: os valores experimentais das fichas (texto da
 * fonte, ex.: "In water, 14,000 mg/L at 25 °C") viram NÚMEROS em unidade fixa, com a fonte de cada valor.
 * Regras fixas (sem IA): o número só entra quando a frase diz a grandeza e a unidade sem ambiguidade; na dúvida, fica
 * vazio. Entram também as propriedades calculadas do PubChem (massa molar, XLogP, TPSA).
 *
 * Saída: frontend/modulos/laboratorio/catalogo/fisicoquimica.json
 *   { v, gerado, colunas: [{ chave, nome, unidade }], listaFontes: [chave de fontes.json...], itens: [[id, valor|null, ...]],
 *     fontes: [[índice em listaFontes ou -1, ...]] }  (a linha i de fontes é a da linha i de itens)
 * Uso: node tools/lab/catalogo/fisicoquimica.mjs   (depois de compactar.mjs; lê os pacotes publicados p/NN.json)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.resolve(AQUI, '..', '..', '..', 'frontend', 'modulos', 'laboratorio', 'catalogo');

export const COLUNAS = [
  { chave: 'massa_molar', nome: 'Massa molar', unidade: 'g/mol' },
  { chave: 'ponto_fusao', nome: 'Ponto de fusão', unidade: '°C' },
  { chave: 'ponto_ebulicao', nome: 'Ponto de ebulição', unidade: '°C' },
  { chave: 'ponto_fulgor', nome: 'Ponto de fulgor', unidade: '°C' },
  { chave: 'densidade', nome: 'Densidade', unidade: 'g/cm³' },
  { chave: 'solubilidade_agua', nome: 'Solubilidade em água', unidade: 'mg/L' },
  { chave: 'logp', nome: 'log P (experimental)', unidade: '' },
  { chave: 'xlogp', nome: 'XLogP (calculado)', unidade: '' },
  { chave: 'pka', nome: 'pKa (o primeiro informado)', unidade: '' },
  { chave: 'pressao_vapor', nome: 'Pressão de vapor', unidade: 'mmHg' },
  { chave: 'indice_refracao', nome: 'Índice de refração', unidade: '' },
  { chave: 'tpsa', nome: 'Área polar (TPSA)', unidade: 'Å²' },
];

/** "1.2X10+3", "1.2x10-8", "1.2e-8", "14,000" → número (vírgula de milhar sai; vírgula decimal sozinha vira ponto). */
export function numero(t) {
  const s = String(t || '').trim().replace(/\s+/g, '');
  const m = s.match(/^(-?\d+(?:[.,]\d+)*)(?:[xX×]10([+-]?\d+)|[eE]([+-]?\d+))?$/);
  if (!m) return null;
  let base = m[1];
  base = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(base) ? base.replace(/,/g, '') : base.replace(',', '.');
  const exp = Number(m[2] ?? m[3] ?? 0);
  const v = Number(base) * 10 ** exp;
  return Number.isFinite(v) ? v : null;
}

const NUM = String.raw`(-?\s?\d+(?:[.,]\d+)*(?:\s*[xX×]\s*10\s*[+-]?\d+|[eE][+-]?\d+)?)`;
/** Número sozinho no começo do texto ("1.40", "1.4 (NTP, 1992)", "1.19 - 1.27 at 20 °C" → média). */
function numeroInicial(s) {
  const m = String(s || '').match(/^\s*(-?\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(-?\d+(?:\.\d+)?))?(?=\s*(?:$|\(|at\b|@|;|,|-\s|\/))/i);
  if (!m) return null;
  const a = Number(m[1]);
  return m[2] != null ? (a + Number(m[2])) / 2 : a;
}
const lerNum = (s) => numero(String(s).replace(/\s+/g, ''));
const redondo = (v, casas = 4) => (v == null ? null : Number(v.toPrecision(casas)));

/** Densidade em g/cm³: com unidade (g/cu cm, g/mL, g/cm3, kg/m3) ou "relative density (water = 1)". Faixa 0,05–25. */
export function densidade(texto) {
  // "(water = 1)" e "(air = 1)" dizem a referência, não o valor; densidade a granel, de solução, de gás ou de vapor não
  // é a da substância.
  const s = String(texto || '').replace(/\((?:water|air|ar|água)\s*=\s*1\)/gi, '');
  if (/bulk|lb\s*\/|solution|\bgas\b|vapou?r/i.test(s) && !/g\s*\/\s*(?:cu\s*cm|cm3|cm³|mL)\b/i.test(s)) return null;
  let m = s.match(new RegExp(NUM + String.raw`\s*(g\s*\/\s*(?:cu\s*cm|cm3|cm³|ml|mL|cc)|kg\s*\/\s*(?:m3|m³|cu\s*m)|g\s*\/\s*L)\b`, 'i'));
  let v = null;
  if (m) {
    v = lerNum(m[1]);
    const u = m[2].toLowerCase().replace(/\s/g, '');
    if (u.startsWith('kg') || u === 'g/l') v = v / 1000;
  } else if ((m = s.match(new RegExp(String.raw`(?:relative density|specific gravity|sp\.?\s*gr\.?|density)[^0-9-]{0,30}` + NUM, 'i')))) {
    v = lerNum(m[1]);
  } else {
    v = numeroInicial(s); // "0.79 at 68 °F (USCG)", "1.40": densidade relativa (água = 1), no campo de densidade
  }
  return v != null && v >= 0.05 && v <= 25 ? redondo(v) : null;
}

/** Solubilidade EM ÁGUA em mg/L. "miscible" vira 1.000.000 mg/L só quando a frase fala de água. */
export function solubilidadeAgua(texto) {
  const s = String(texto || '');
  if (!/\bwater\b|\bágua\b|\bH2O\b/i.test(s)) return null;
  if (/\bmiscible\b/i.test(s) && !/\bimmiscible\b/i.test(s) && !/mg\s*\/\s*L|g\s*\/\s*L/i.test(s)) return 1000000;
  const unidades = [
    [String.raw`mg\s*\/\s*L`, 1], [String.raw`ug\s*\/\s*L|µg\s*\/\s*L|μg\s*\/\s*L`, 0.001], [String.raw`g\s*\/\s*L`, 1000],
    [String.raw`mg\s*\/\s*mL`, 1000], [String.raw`g\s*\/\s*100\s*(?:mL|ml|cc|g)(?:\s*(?:of\s*)?water)?|g\s*\/\s*dL`, 10000], [String.raw`g\s*\/\s*mL`, 1000000],
  ];
  for (const [u, fator] of unidades) {
    const m = s.match(new RegExp(NUM + String.raw`\s*(?:` + u + String.raw`)\b`, 'i'));
    if (m) {
      const v = lerNum(m[1]);
      if (v != null && v >= 0 && v * fator <= 1.5e6) return redondo(v * fator);
    }
  }
  return null;
}

/** log P / log Kow. */
export function logp(texto) {
  const s = String(texto || '');
  if (/[<>≤≥]|estimated|not measurable/i.test(s)) return null;
  const m = s.match(new RegExp(String.raw`(?:lo[gw]\s*(?:Kow|P|Pow|Ko\/w)|logP)\s*(?:\(.*?\)\s*)?[=:]?\s*` + NUM, 'i'));
  const v = m ? lerNum(m[1]) : numeroInicial(s); // no campo de log P, "0.23" ou "5.41 @ 25 °C" é o próprio valor
  return v != null && v >= -10 && v <= 15 ? redondo(v) : null;
}

/** pKa: o primeiro valor de "pKa = 9.38" ou "pKa1 = 3.5". */
export function pka(texto) {
  const m = String(texto || '').match(new RegExp(String.raw`pK(?:a|b)?\s*\d?\s*(?:\(.*?\)\s*)?(?:=|:|of|approximately|approx\.?|~|is)?\s*` + NUM, 'i'));
  if (!m || /pKb/i.test(m[0])) return null;
  const v = lerNum(m[1]);
  return v != null && v >= -12 && v <= 60 ? redondo(v) : null;
}

/** Pressão de vapor em mmHg (mm Hg, torr, Pa, kPa, atm, bar); a primeira medida da frase. */
export function pressaoVapor(texto) {
  const s = String(texto || '');
  const m = s.match(new RegExp(NUM + String.raw`\s*(mm\s*Hg|mmHg|torr|kPa|Pa|atm|bar|mbar)\b`, 'i'));
  if (!m) return null;
  const v = lerNum(m[1]);
  const u = m[2].toLowerCase().replace(/\s/g, '');
  const fator = { mmhg: 1, torr: 1, pa: 1 / 133.322, kpa: 7.50062, atm: 760, bar: 750.062, mbar: 0.750062 }[u];
  return v != null && v >= 0 && fator ? redondo(v * fator) : null;
}

/** Índice de refração (nD): número entre 1,2 e 2,0. */
export function indiceRefracao(texto) {
  const s = String(texto || '');
  const rotulo = s.match(/ind(?:ex|ices)\s+of\s+refraction\s*[:=]?\s*(\d\.\d{1,6})(?!\d)/i);
  if (rotulo) {
    const v = Number(rotulo[1]);
    return v >= 1.0 && v <= 3.5 ? v : null; // com o rótulo, vale até minerais (nD ~3)
  }
  const m = s.match(/(?:^|[^\d.])(1\.\d{2,5})(?!\d)/);
  const v = m ? Number(m[1]) : null;
  return v != null && v >= 1.2 && v <= 2.0 ? v : null;
}

// Temperatura da fonte (`c`, já em °C pela coleta), menos quando o texto é desigualdade ou aproximação (">500 °C" não é 500).
const INEXATO = /[<>≥≤]|\b(greater|less|more) than\b|\babove\b|\bbelow\b|\bapprox|\babout\b|\bca\.|\bover\b|\bunder\b/i;
const temperatura = (e) => (typeof e.c === 'number' && Number.isFinite(e.c) && e.c > -273.2 && e.c < 4000 && !INEXATO.test(e.texto || '') ? e.c : null);

const LEITORES = {
  ponto_fusao: temperatura, ponto_ebulicao: temperatura, ponto_fulgor: temperatura,
  densidade: (e) => densidade(e.texto), solubilidade_agua: (e) => solubilidadeAgua(e.texto), logp: (e) => logp(e.texto),
  pka: (e) => pka(e.texto), pressao_vapor: (e) => pressaoVapor(e.texto), indice_refracao: (e) => indiceRefracao(e.texto),
};
const ORIGEM = { solubilidade_agua: 'solubilidade' };

/** Primeiro valor que a regra consegue ler, na ordem das fontes da ficha: { v, fonte } ou null. */
export function valorDe(ficha, chave) {
  if (chave === 'massa_molar' || chave === 'xlogp' || chave === 'tpsa') {
    const c = ficha.calculadas?.[chave];
    const v = c && typeof c === 'object' ? Number(c.v) : Number(c);
    return Number.isFinite(v) ? { v: redondo(v, 6), fonte: 'pubchem' } : null;
  }
  const lista = ficha.experimentais?.[ORIGEM[chave] || chave] || [];
  for (const e of lista) {
    // Valor já normalizado (conjuntos externos, externas.mjs) vale como está; temperaturas usam `c`, como as do PubChem.
    const v = typeof e.c !== 'number' && typeof e.v === 'number' && Number.isFinite(e.v) ? e.v : LEITORES[chave](e);
    if (v != null) return { v, fonte: e.fonte };
  }
  return null;
}

/**
 * Grava em cada valor experimental da ficha o número normalizado (`v`, na unidade da coluna) quando a regra consegue ler o
 * texto da fonte; assim a ficha mostra no "Essencial" o mesmo número do banco. Valores externos já chegam com `v`.
 * Devolve quantos valores ganharam `v`.
 */
export function anotarValores(ficha) {
  let n = 0;
  for (const c of COLUNAS) {
    const ler = LEITORES[c.chave];
    const lista = ler && ficha.experimentais?.[ORIGEM[c.chave] || c.chave];
    if (!lista) continue;
    for (const e of lista) {
      if (typeof e.v === 'number' && typeof e.c !== 'number') continue; // externo
      const v = ler(e);
      if (v == null) delete e.v; else { e.v = v; n++; }
    }
  }
  return n;
}

/**
 * Linhas da tabela: itens = [id, valor...]; fontes = [código...] (um código por coluna, índice em `listaFontes`; -1 = sem
 * valor). As chaves das fontes são as de fontes.json do catálogo (nome, licença e endereço ficam lá).
 */
export function linhas(fichas) {
  const itens = [];
  const fontes = [];
  const listaFontes = [];
  const codigo = (f) => {
    if (f == null) return -1;
    let i = listaFontes.indexOf(f);
    if (i === -1) i = listaFontes.push(f) - 1;
    return i;
  };
  for (const f of fichas) {
    const vals = COLUNAS.map((c) => valorDe(f, c.chave));
    itens.push([f.id, ...vals.map((x) => (x ? x.v : null))]);
    fontes.push(vals.map((x) => codigo(x ? x.fonte : null)));
  }
  return { itens, fontes, listaFontes };
}

export function cobertura(itens) {
  const n = itens.length || 1;
  return Object.fromEntries(COLUNAS.map((c, i) => [c.chave, Math.round((1000 * itens.filter((l) => l[i + 1] != null).length) / n) / 10]));
}

function main() {
  const fichas = [];
  let anotados = 0;
  for (const a of fs.readdirSync(path.join(DIR, 'p')).filter((x) => /^\d+\.json$/.test(x)).sort()) {
    const arq = path.join(DIR, 'p', a);
    const pac = JSON.parse(fs.readFileSync(arq, 'utf8'));
    for (const f of pac.fichas) anotados += anotarValores(f);
    fs.writeFileSync(arq, JSON.stringify(pac));
    fichas.push(...pac.fichas);
  }
  console.log(`valores com número normalizado na ficha: ${anotados}`);
  const { itens, fontes, listaFontes } = linhas(fichas);
  const gerado = fichas[0]?.coletado_em || new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(DIR, 'fisicoquimica.json'), JSON.stringify({ v: 1, gerado, colunas: COLUNAS, listaFontes, itens, fontes }));
  const cob = cobertura(itens);
  console.log(`banco físico-químico: ${itens.length} substâncias; cobertura (%): ${JSON.stringify(cob)}`);
  return cob;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
