/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Coleta determinística (sem IA) de receptores, canais, enzimas e neurotransmissores do sistema nervoso.
// Fontes abertas: UniProt (CC BY 4.0), ChEBI (CC BY 4.0). Saída: docs/atlas-conteudo/molecular/nervoso.json
// Uso: node tools/atlas-content/coletar-molecular.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
const GENES = {
  enzima: ['ACHE', 'BCHE', 'MAOA', 'MAOB', 'COMT', 'TH', 'DDC', 'CHAT', 'GAD1', 'DBH', 'PNMT', 'TPH2'],
  receptor: ['GABRA1', 'GRIN1', 'GRIA2', 'CHRNA7', 'CHRM1', 'CHRM2', 'DRD2', 'HTR2A', 'HTR1A', 'ADRB1', 'ADRA2A', 'OPRM1'],
  canal: ['SCN1A', 'SCN8A', 'KCNQ2'],
  transportador: ['SLC6A4', 'SLC6A3', 'SLC17A7'],
};
const CHEBI = { 15355: 'acetilcolina', 18243: 'dopamina', 28790: 'serotonina', 16865: 'GABA', 18357: 'noradrenalina', 15428: 'glicina', 18295: 'histamina', 16015: 'glutamato' };
const limpa = (s) => String(s || '').replace(/<[^>]+>/g, '').trim();
const get = async (u) => { for (let i = 0; i < 4; i++) { const r = await fetch(u); if (r.ok) return r.json(); await new Promise((x) => setTimeout(x, 800 * (i + 1))); } throw new Error('falhou ' + u); };
const out = { gerado_por: 'tools/atlas-content/coletar-molecular.mjs', licencas: { uniprot: 'CC BY 4.0', chebi: 'CC BY 4.0' }, itens: [] };
const campos = 'accession,gene_names,protein_name,cc_function,cc_subcellular_location,cc_tissue_specificity';
for (const [categoria, lista] of Object.entries(GENES)) for (const g of lista) {
  const url = `https://rest.uniprot.org/uniprotkb/search?query=gene_exact:${g}+AND+organism_id:9606+AND+reviewed:true&format=json&fields=${campos}&size=1`;
  const r = (await get(url)).results?.[0];
  if (!r) { console.log('sem resultado', g); continue; }
  const c = (t) => (r.comments || []).filter((x) => x.commentType === t);
  out.itens.push({
    id: `uniprot:${r.primaryAccession}`, categoria, gene: g,
    nome_en: r.proteinDescription?.recommendedName?.fullName?.value || r.proteinDescription?.submissionNames?.[0]?.fullName?.value || g,
    funcao_en: c('FUNCTION').flatMap((x) => (x.texts || []).map((t) => t.value)).join(' ') || null,
    localizacao_subcelular: c('SUBCELLULAR LOCATION').flatMap((x) => (x.subcellularLocations || []).map((s) => s.location?.value)).filter(Boolean),
    tecidos_en: c('TISSUE SPECIFICITY').flatMap((x) => (x.texts || []).map((t) => t.value)).join(' ') || null,
    fonte: { nome: 'UniProtKB (revisado, Swiss-Prot)', url: `https://www.uniprot.org/uniprotkb/${r.primaryAccession}`, licenca: 'CC BY 4.0' },
    revisao: { status: 'auto-draft' },
  });
}
for (const [id, pt] of Object.entries(CHEBI)) {
  const r = await get(`https://www.ebi.ac.uk/chebi/backend/api/public/compound/CHEBI:${id}/`);
  out.itens.push({
    id: `chebi:${id}`, categoria: 'neurotransmissor', nome_pt: pt, nome_en: limpa(r.name),
    definicao_en: limpa(r.definition), formula: r.chemical_data?.formula || null,
    fonte: { nome: 'ChEBI', url: `https://www.ebi.ac.uk/chebi/searchId.do?chebiId=CHEBI:${id}`, licenca: 'CC BY 4.0' },
    revisao: { status: 'auto-draft' },
  });
}
mkdirSync('docs/atlas-conteudo/molecular', { recursive: true });
writeFileSync('docs/atlas-conteudo/molecular/nervoso.json', JSON.stringify(out, null, 1) + '\n');
console.log(out.itens.length, 'itens');
