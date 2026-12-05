#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * corrigir-identidade.mjs — aplica as regras de identidade (lib/identidade.mjs) às sementes já resolvidas, SEM consultar
 * o PubChem: usado em 05/12/2026, quando o PubChem recusava o IP da sessão, para corrigir o que a validação de 04/12 achou.
 * A execução completa do resolver.mjs (na Action do catálogo, com o cache das consultas) faz o mesmo e mais: rejeita também
 * as sementes resolvidas por nome ou UNII depois que o CAS falhou, o que só se sabe consultando o PubChem.
 *
 * O que faz, com o que dá para saber sem o PubChem:
 *  - entrada do consolidado com nome (EN ou PT) de polímero ou mistura, ou apontada por semente de polímero com CID ou
 *    InChIKey da própria fonte: refeita só com as sementes que não são de polímero e que se ligam a ela com certeza
 *    (InChIKey ou CID da fonte) ou pelo mesmo UNII, o mesmo CAS ou um nome igual ao título, ao IUPAC ou a um sinônimo do
 *    composto; sem nenhuma, sai do consolidado; nome PT, CAS e QID vêm de novo da DCB e do Wikidata (resolver.mjs);
 *  - todas as sementes de polímero e mistura viram polimeros-misturas.csv (agruparMacros) e saem de nao-resolvidos.csv;
 *  - os tetos das famílias de cauda longa são reaplicados.
 * Depois: ressemear.mjs, externas.mjs, estruturas.mjs, fisicoquimica.mjs, validar.mjs e planilha.mjs.
 * Uso: node tools/lab/catalogo/corrigir-identidade.mjs   (precisa do Wikidata; grava em sementes/ e RELATORIO_E1.md)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCsv, gravarCsv } from './lib/csv.mjs';
import { dirCache } from './lib/rede.mjs';
import { normalizar } from './sementes.mjs';
import { tipoMacro } from './lib/identidade.mjs';
import {
  montarPedidos, novaEntrada, juntarNaEntrada, completarEntradas, aplicarTetos, agruparMacros, wikidataPorInchikey, bloqueado,
  relatorio, COLS, COLS_MACRO,
} from './resolver.mjs';
import { DIR_CATALOGO } from './compactar.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');
const SEM = path.join(AQUI, 'sementes');

/** Fichas publicadas por id (para os sinônimos e o IUPAC do composto). */
function fichasPublicadas(dir = DIR_CATALOGO) {
  const indice = JSON.parse(fs.readFileSync(path.join(dir, 'indice.json'), 'utf8'));
  const m = new Map();
  for (let p = 0; p < indice.pacotes; p++) {
    for (const f of JSON.parse(fs.readFileSync(path.join(dir, 'p', `${String(p).padStart(2, '0')}.json`), 'utf8')).fichas) m.set(f.id, f);
  }
  return m;
}

/** Sementes (não de polímero) que se ligam à entrada: pela fonte (certo) ou por UNII, CAS ou nome do composto. */
export function sementesDaEntrada(e, pedidos, ficha) {
  const nomes = new Set([e.titulo, ficha?.nome?.iupac, ...(ficha?.nome?.sinonimos || [])].filter(Boolean).map(normalizar));
  return pedidos.filter((p) => !p.tipo && ((p.inchikey && p.inchikey === e.inchikey) || (p.cid && Number(p.cid) === Number(e.cid))
    || (p.unii && p.unii === e.unii) || (p.cas && p.cas === e.cas) || nomes.has(normalizar(p.nome_en || p.nome))));
}

async function main() {
  const ler = (a) => lerCsv(path.join(SEM, a));
  const s = {
    dcb: ler('dcb.csv'), rename: ler('rename.csv'), eml: ler('eml-oms.csv'), atc: ler('wikidata-atc.csv'),
    iid: ler('fda-iid.csv'), chebi: ler('chebi-papeis.csv'), hsdb: ler('hsdb-antidoto.csv'),
  };
  const dcbPorCas = new Map();
  for (const d of s.dcb) if (d.cas && !dcbPorCas.has(d.cas)) dcbPorCas.set(d.cas, d);
  const dcbPorNome = new Map(s.dcb.map((d) => [normalizar(d.nome), d]));
  const pedidos = montarPedidos(s);
  for (const p of pedidos) p.tipo = tipoMacro([p.nome, p.nome_en, p.nome_pt, p.nome_pt_wd]);

  const antes = ler('consolidado.csv').map((e) => ({ ...e, cid: Number(e.cid), prioridade: Number(e.prioridade), sitelinks: Number(e.sitelinks || 0) }));
  const fichas = fichasPublicadas();
  const apontadas = new Set();
  for (const p of pedidos.filter((x) => x.tipo)) {
    for (const e of antes) if ((p.inchikey && p.inchikey === e.inchikey) || (p.cid && Number(p.cid) === e.cid)) apontadas.add(e.inchikey);
  }
  const afetadas = antes.filter((e) => apontadas.has(e.inchikey) || tipoMacro([e.nome_en, e.nome_pt]));
  const titulosMacro = [];
  const refeitas = [];
  const removidas = [];
  for (const e of afetadas) {
    let apoio = sementesDaEntrada(e, pedidos, fichas.get(e.inchikey));
    // Só nome PT (DCB) num composto com título de polímero ou mistura: a semente é de polímero ou mistura.
    const tTitulo = tipoMacro([e.titulo]);
    if (tTitulo && apoio.every((p) => !p.nome_en)) {
      for (const p of apoio) { Object.assign(p, { tipo: tTitulo, titulo_pubchem: e.titulo }); titulosMacro.push(p); }
      apoio = [];
    }
    if (!apoio.length) { removidas.push(e); continue; }
    const n = novaEntrada(e.inchikey, e.cid, { Title: e.titulo, MolecularFormula: e.formula });
    for (const p of apoio) juntarNaEntrada(n, p);
    refeitas.push(n);
  }
  const wd = await wikidataPorInchikey(refeitas.map((e) => e.inchikey), dirCache(RAIZ));
  completarEntradas(refeitas, wd, { dcbPorCas, dcbPorNome });

  const fora = new Set(afetadas.map((e) => e.inchikey));
  const entradas = [...antes.filter((e) => !fora.has(e.inchikey)), ...refeitas];
  const { finais, cortados } = aplicarTetos(entradas);

  const macrosPedidos = pedidos.filter((p) => p.tipo && !bloqueado({ nomes: [p.nome, p.nome_en] }));
  const macros = agruparMacros(macrosPedidos, { dcb: s.dcb });
  const ehMacro = new Set(macrosPedidos.map((p) => `${p.origem}|${p.nome}`));
  const naoResolvidos = ler('nao-resolvidos.csv').filter((r) => !ehMacro.has(`${r.origem}|${r.nome}`));

  gravarCsv(path.join(SEM, 'consolidado.csv'), COLS, finais);
  gravarCsv(path.join(SEM, 'polimeros-misturas.csv'), COLS_MACRO, macros);
  gravarCsv(path.join(SEM, 'nao-resolvidos.csv'), ['origem', 'nome', 'cas', 'motivo'], naoResolvidos);
  // O relatório da E1 conta os cortes de todas as famílias; os de antes da correção vêm do relatório anterior.
  const arqRel = path.join(AQUI, 'RELATORIO_E1.md');
  const cortadosAntes = Number((fs.readFileSync(arqRel, 'utf8').match(/mais citadas na Wikipédia\): (\d+)/) || [])[1] || 0);
  fs.writeFileSync(arqRel, relatorio({
    pedidos, finais, naoResolvidos, bloqueados: ler('bloqueados.csv'), cortados: { length: cortadosAntes + cortados.length }, s, macros,
    nota: 'Correção de identidade de 05/12/2026 aplicada sem o PubChem (`corrigir-identidade.mjs`): polímeros e misturas já separados; '
      + 'a rejeição das sementes resolvidas por nome ou UNII depois que o CAS falhou entra na próxima execução completa do `resolver.mjs`.',
  }));

  console.log(`entradas afetadas: ${afetadas.length}; refeitas: ${refeitas.length}; saíram: ${removidas.length}; cortadas pelo teto: ${cortados.length}`);
  for (const e of refeitas) {
    const a = antes.find((x) => x.inchikey === e.inchikey);
    console.log(`  = ${e.inchikey} ${a.nome_pt || '-'} / ${a.nome_en} (CAS ${a.cas || '-'})  →  ${e.nome_pt || '-'} / ${e.nome_en} (CAS ${e.cas || '-'}) [${e.origens}]${e.cortado ? ' CORTADA' : ''}`);
  }
  for (const e of removidas) console.log(`  - ${e.inchikey} ${e.nome_pt || '-'} / ${e.nome_en} (${e.titulo})`);
  for (const e of cortados.filter((x) => !fora.has(x.inchikey))) console.log(`  ✂ ${e.inchikey} ${e.nome_pt || '-'} / ${e.nome_en} (${e.familia}, ${e.sitelinks} sitelinks)`);
  console.log(`consolidado: ${finais.length}; polímeros e misturas: ${macros.length} (${macros.filter((m) => m.tipo === 'polimero').length} polímeros); não resolvidos: ${naoResolvidos.length}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
