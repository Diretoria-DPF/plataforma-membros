#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * ressemear.mjs — aplica as sementes (consolidado.csv e polimeros-misturas.csv, saída do resolver.mjs) às fichas já
 * publicadas, sem o cache da coleta: refaz só o que vem da semente (família, nomes, CAS/UNII/ChEBI/Wikidata/HSDB, ATC,
 * formulação e as fontes correspondentes; mapear.mjs, camposDaSemente) e guarda o que veio da coleta (propriedades,
 * GHS, toxicologia, farmacologia, 3D, ChEMBL).
 *
 *  - ficha de molécula cujo InChIKey saiu do consolidado: sai do catálogo (relatado);
 *  - InChIKey novo no consolidado: fica para a próxima coleta (relatado; a Action do catálogo coleta e publica);
 *  - polímeros e misturas: fichas refeitas de polimeros-misturas.csv (mapear.mjs, montarFichaMacro).
 * Depois rode externas.mjs, estruturas.mjs, fisicoquimica.mjs e validar.mjs (como no workflow do catálogo).
 * Uso: node tools/lab/catalogo/ressemear.mjs [--data=AAAA-MM-DD] [--por-pacote=85]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCsv } from './lib/csv.mjs';
import { camposDaSemente, montarFichaMacro, faixasPorVia, FONTES_DA_SEMENTE } from './mapear.mjs';
import { DIR_CATALOGO, empacotar } from './compactar.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SEM = path.join(AQUI, 'sementes');

/** Refaz numa ficha de molécula os campos que vêm da semente; devolve a ficha nova. */
export function aplicarSemente(f, sem, faixas) {
  const usos = f.usos?.v || [];
  const s = camposDaSemente(sem, { faixas, usos });
  const nomes = new Set([s.nome.pt, s.nome.en, sem.titulo].filter(Boolean).map((t) => t.toLowerCase()));
  const farmacologia = { ...(f.farmacologia || {}) };
  if (s.atc) farmacologia.atc = s.atc; else delete farmacologia.atc;
  const fontes = new Set((f.fontes || []).filter((k) => !FONTES_DA_SEMENTE.includes(k) || (k === 'wikidata' && usos.length)));
  for (const k of s.fontes) fontes.add(k);
  return {
    ...f,
    familia: s.familia,
    familias: s.familias,
    prioridade: s.prioridade,
    rename: s.rename,
    nome: { ...f.nome, ...s.nome, sinonimos: (f.nome?.sinonimos || []).filter((t) => !nomes.has(String(t).toLowerCase())) },
    ids: s.ids,
    farmacologia,
    formulacao: s.formulacao,
    fontes: [...fontes].sort(),
  };
}

export function ressemear({ dir = DIR_CATALOGO, consolidado, macros, faixasIid, data, porPacote = 85 }) {
  const indice = JSON.parse(fs.readFileSync(path.join(dir, 'indice.json'), 'utf8'));
  const fontes = JSON.parse(fs.readFileSync(path.join(dir, 'fontes.json'), 'utf8'));
  const publicadas = new Map();
  const mol3d = new Map();
  const chembl = new Map();
  for (let p = 0; p < indice.pacotes; p++) {
    const nn = String(p).padStart(2, '0');
    for (const f of JSON.parse(fs.readFileSync(path.join(dir, 'p', `${nn}.json`), 'utf8')).fichas) publicadas.set(f.id, f);
    for (const [id, m] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, '3d', `${nn}.json`), 'utf8')).mol)) mol3d.set(id, m);
    for (const [id, c] of Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'chembl', `${nn}.json`), 'utf8')).itens)) chembl.set(id, c);
  }
  const faixasPorUnii = new Map();
  for (const r of faixasIid) {
    if (!faixasPorUnii.has(r.unii)) faixasPorUnii.set(r.unii, []);
    faixasPorUnii.get(r.unii).push(r);
  }
  const faixas = (unii) => faixasPorVia(faixasPorUnii.get(unii));

  // Mesma ordem do pipeline (consolidado, depois polímeros e misturas): a ordenação estável por prioridade dá os mesmos pacotes.
  const fichas = [];
  const pendentes = [];
  const noConsolidado = new Set();
  for (const sem of consolidado) {
    noConsolidado.add(sem.inchikey);
    const f = publicadas.get(sem.inchikey);
    if (!f || f.tipo) { pendentes.push(sem); continue; }
    fichas.push(aplicarSemente(f, sem, faixas(sem.unii)));
  }
  const removidas = [...publicadas.values()].filter((f) => !f.tipo && !noConsolidado.has(f.id));
  for (const sem of macros) fichas.push(montarFichaMacro(sem, { faixas: faixas(sem.unii), data }));
  for (const f of removidas) { mol3d.delete(f.id); chembl.delete(f.id); }
  const r = empacotar({ fichas, mol3d, chembl, fontes, porPacote, dir, gerado: indice.gerado });
  return { ...r, removidas, pendentes, macros: macros.length };
}

function main() {
  const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=').slice(1).join('=');
  const data = arg('data') || new Date().toISOString().slice(0, 10);
  const arqMacro = path.join(SEM, 'polimeros-misturas.csv');
  const r = ressemear({
    consolidado: lerCsv(path.join(SEM, 'consolidado.csv')),
    macros: fs.existsSync(arqMacro) ? lerCsv(arqMacro) : [],
    faixasIid: lerCsv(path.join(SEM, 'fda-iid-faixas.csv')),
    data,
    porPacote: Number(arg('por-pacote')) || 85,
  });
  console.log(`fichas: ${r.total} em ${r.pacotes} pacotes; polímeros e misturas: ${r.macros}; com texto: ${r.comTexto}`);
  console.log(`saíram do catálogo (InChIKey fora do consolidado): ${r.removidas.length}`);
  for (const f of r.removidas) console.log(`  - ${f.id} ${f.nome?.pt || ''} / ${f.nome?.en || ''}`);
  console.log(`no consolidado e ainda sem coleta (entram na próxima execução da Action): ${r.pendentes.length}`);
  for (const s of r.pendentes) console.log(`  + ${s.inchikey} ${s.nome_pt || ''} / ${s.nome_en || s.titulo}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
