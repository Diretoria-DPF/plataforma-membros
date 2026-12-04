/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Conversor AqSolDB (Sorkun et al., Sci Data 2019; CC0 1.0) -> dados/aqsoldb.json
// Uso: node aqsoldb.mjs <curated-solubility-dataset.tab> <catalogo.jsonl> [saida.json]
// Origem do arquivo: https://dataverse.harvard.edu/api/access/datafile/3407241
// Só `solubilidade_agua` (mg/L) = 10^LogS (mol/L) × MolWt (g/mol) × 1000, 4 algarismos significativos.
// Exclui IDs com prefixo de conjunto de origem A (eChemPortal) e D (ECHA, conforme orientação),
// por cautela de licença. A coluna "Group" (G1..G5) é qualidade/concordância, não origem.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const [entrada, catalogoPath, saida = join(aqui, 'dados', 'aqsoldb.json')] = process.argv.slice(2);
if (!entrada || !catalogoPath) {
  console.error('Uso: node aqsoldb.mjs <curated-solubility-dataset.tab> <catalogo.jsonl> [saida.json]');
  process.exit(1);
}
// A = eChemPortal (OCDE; termos de reuso não confirmados) fica de fora. D = EPI Suite Data da EPA (Sorkun et al. 2019,
// "Dataset D was downloaded from EPI Suite Data website"): dado público do governo dos EUA, reaberto em 04/12/2026.
const EXCLUIR = new Set(['A']);

const catalogo = new Map();
for (const l of readFileSync(catalogoPath, 'utf8').split('\n')) {
  if (l.trim()) { const j = JSON.parse(l); catalogo.set(j.inchikey, j); }
}

const limpa = (s) => s.replace(/^"|"$/g, '');
const linhas = readFileSync(entrada, 'utf8').split(/\r?\n/).filter(Boolean);
const cab = linhas[0].split('\t').map(limpa);
const col = Object.fromEntries(cab.map((c, i) => [c, i]));
for (const c of ['ID', 'Name', 'InChIKey', 'Solubility', 'Group', 'MolWt']) {
  if (!(c in col)) throw new Error(`coluna ausente: ${c}`);
}

const cont = { lidas: 0, excluidas: {}, invalidas: 0, sem_catalogo: 0, casadas_inchikey: 0 };
const registros = [];
for (const l of linhas.slice(1)) {
  const f = l.split('\t').map(limpa);
  cont.lidas++;
  const id = f[col.ID];
  const origem = id.split('-')[0];
  if (EXCLUIR.has(origem)) { cont.excluidas[origem] = (cont.excluidas[origem] || 0) + 1; continue; }
  const logS = Number(f[col.Solubility]);
  const mw = Number(f[col.MolWt]);
  if (!Number.isFinite(logS) || !Number.isFinite(mw) || mw <= 0) { cont.invalidas++; continue; }
  const ik = f[col.InChIKey];
  if (!catalogo.has(ik)) { cont.sem_catalogo++; continue; }
  const valor = Number((10 ** logS * mw * 1000).toPrecision(4));
  if (!Number.isFinite(valor)) { cont.invalidas++; continue; }
  cont.casadas_inchikey++;
  registros.push({
    inchikey: ik,
    propriedade: 'solubilidade_agua',
    valor,
    // Valor já em mg/L (o que a ficha mostra); a origem (LogS e massa molar do próprio AqSolDB) vem entre parênteses.
    texto: `${valor.toLocaleString('pt-BR', { maximumSignificantDigits: 4 })} mg/L (de LogS ${logS.toPrecision(4).replace('.', ',')} mol/L e massa molar ${mw.toPrecision(5).replace('.', ',')} g/mol)`,
    referencia: `AqSolDB ${id}; origem ${origem}; grupo ${f[col.Group]}`,
    casamento: 'inchikey',
  });
}

const doc = {
  fonte: {
    chave: 'aqsoldb',
    nome: 'AqSolDB (solubilidade aquosa curada)',
    url: 'https://doi.org/10.7910/DVN/OVHAW8',
    licenca: 'CC0 1.0',
    citacao: 'Sorkun MC, Khetan A, Er S. AqSolDB, a curated reference set of aqueous solubility and 2D descriptors for a diverse set of compounds. Sci Data 6, 143 (2019). doi:10.1038/s41597-019-0151-1',
    versao: '1.0',
  },
  registros,
};
writeFileSync(saida, JSON.stringify(doc, null, 1) + '\n');
console.error(JSON.stringify(cont), 'registros:', registros.length, 'substancias:', new Set(registros.map((r) => r.inchikey)).size);
