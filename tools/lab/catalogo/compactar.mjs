#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * compactar.mjs — etapa E4 do catálogo do Laboratório: transforma a saída da E2 (fichas, 3D, ChEMBL, fontes) e os
 * textos da E3 nos arquivos estáticos publicados em frontend/modulos/laboratorio/catalogo/:
 *
 *  - indice.json      busca no navegador: [id, nome PT, nome EN, sinônimos, família, fórmula, pacote, flags]
 *  - p/NN.json        fichas completas (~85 por pacote), com o texto da IA só quando há texto para os fatos atuais
 *  - 3d/NN.json       confôrmero 3D do PubChem compacto: {e:"CClNO…", c:[inteiros ×100 em delta], b:[i,j,ordem…]}
 *  - chembl/NN.json   campos do ChEMBL (CC BY-SA 3.0), separados, com a atribuição
 *  - fontes.json      dicionário de fontes {chave: {nome, licenca, url}}
 *  - revisao.json     textos aprovados pela Diretoria {id: hash do texto} (E5; nunca é gerado aqui)
 *
 * Nada disso entra no PRECACHE do service worker. Uso:
 *   node tools/lab/catalogo/compactar.mjs [--entrada=.cache/catalogo/saida] [--por-pacote=85]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lerTextos, fatosDaFicha, hashFatos } from './textos.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..');
export const DIR_CATALOGO = path.join(RAIZ, 'frontend', 'modulos', 'laboratorio', 'catalogo');
export const VERSAO = 1;
export const FAMILIA_COD = { farmaco: 'f', excipiente: 'e', reagente: 'r', toxicologia: 't' };
export const ATRIBUICAO_CHEMBL = 'Dados do ChEMBL (EMBL-EBI), licença CC BY-SA 3.0 (https://creativecommons.org/licenses/by-sa/3.0/). '
  + 'Mendez D. et al., ChEMBL: towards direct deposition of bioassay data, Nucleic Acids Res. 2019. Separados do restante do catálogo.';

/** Confôrmero → formato compacto: elementos concatenados, coordenadas ×100 em delta, ligações planas. */
export function compactar3d({ e, x, b }) {
  const c = [];
  let ant = [0, 0, 0];
  for (let i = 0; i < e.length; i++) {
    for (let k = 0; k < 3; k++) {
      const v = Math.round(x[3 * i + k] * 100);
      c.push(v - ant[k]);
      ant[k] = v;
    }
  }
  return { e: e.join(''), c, b };
}

/** Inverso de compactar3d (o mesmo algoritmo roda no Estúdio). */
export function expandir3d({ e, c, b }) {
  const elem = String(e).match(/[A-Z][a-z]?/g) || [];
  const x = [];
  const ac = [0, 0, 0];
  for (let i = 0; i < elem.length; i++) for (let k = 0; k < 3; k++) { ac[k] += c[3 * i + k]; x.push(ac[k] / 100); }
  return { e: elem, x, b };
}

export const hashTexto = (t) => crypto.createHash('sha256').update(JSON.stringify([t.nome_pt, t.resumo, t.farmacologia, t.seguranca, t.formulacao])).digest('hex').slice(0, 16);

/** Junta o texto da IA à ficha: só se foi gerado para os fatos atuais; aprovado só se o hash do texto bate. */
export function textoDaFicha(ficha, textos, revisao) {
  const t = textos.get(ficha.id);
  if (!t || t.hash !== hashFatos(fatosDaFicha(ficha))) return null;
  const h = hashTexto(t);
  const aprovado = revisao[ficha.id] === h;
  return {
    status: aprovado ? 'aprovado' : 'em_revisao', ia: true, modelo: t.modelo, gerado_em: t.gerado_em, hash: h,
    nome_pt: t.nome_pt || null, resumo: t.resumo, farmacologia: t.farmacologia || null, seguranca: t.seguranca || null,
    formulacao: t.formulacao || null,
  };
}

/** Marca do tipo no índice: p = polímero, m = mistura (sem estrutura); molécula não tem marca. */
export const TIPO_COD = { polimero: 'p', mistura: 'm' };

/** Linha do índice. Flags: r = RENAME, 3 = tem 3D, x = texto aprovado, q = tem ChEMBL, p/m = polímero/mistura. */
export function linhaIndice(f, pacote, temChembl) {
  const sin = (f.nome.sinonimos || []).slice(0, 3).join('|');
  const nomePt = f.nome.pt || (f.texto?.status === 'aprovado' ? f.texto.nome_pt : '') || '';
  const flags = (f.rename ? 'r' : '') + (f.estrutura.tem_3d ? '3' : '') + (f.texto?.status === 'aprovado' ? 'x' : '') + (temChembl ? 'q' : '')
    + (TIPO_COD[f.tipo] || '');
  return [f.id, nomePt, f.nome.en || '', sin, FAMILIA_COD[f.familia], f.estrutura.formula || '', pacote, flags];
}

const lerJsonl = (a) => (fs.existsSync(a) ? fs.readFileSync(a, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const nn = (i) => String(i).padStart(2, '0');

function limparDir(d) {
  fs.mkdirSync(d, { recursive: true });
  for (const a of fs.readdirSync(d)) if (/^\d+\.json$/.test(a)) fs.rmSync(path.join(d, a));
}

/**
 * Só os textos: refaz o campo `texto` de cada ficha nos pacotes já publicados (p/NN.json) e o nome PT e a marca de texto
 * aprovado no índice. Não precisa do cache da coleta, então roda em qualquer branch (textos novos e revisão da Diretoria).
 */
export function atualizarTextosNosPacotes({ dir = DIR_CATALOGO, textos = lerTextos() } = {}) {
  const arqRev = path.join(dir, 'revisao.json');
  const revisao = fs.existsSync(arqRev) ? JSON.parse(fs.readFileSync(arqRev, 'utf8')).aprovados || {} : {};
  const arqIndice = path.join(dir, 'indice.json');
  const indice = JSON.parse(fs.readFileSync(arqIndice, 'utf8'));
  const linhas = new Map(indice.itens.map((l, i) => [l[0], i]));
  let comTexto = 0;
  for (const a of fs.readdirSync(path.join(dir, 'p')).filter((x) => /^\d+\.json$/.test(x)).sort()) {
    const arq = path.join(dir, 'p', a);
    const pac = JSON.parse(fs.readFileSync(arq, 'utf8'));
    pac.fichas = pac.fichas.map((f0) => {
      const { texto: _antigo, ...f } = f0;
      const texto = textoDaFicha(f, textos, revisao);
      if (texto) comTexto++;
      const i = linhas.get(f.id);
      if (i !== undefined) {
        const antes = indice.itens[i];
        indice.itens[i] = linhaIndice({ ...f, texto }, antes[6], String(antes[7] || '').includes('q'));
      }
      return { ...f0, texto }; // mesma posição da chave: o diff mostra só o texto que mudou
    });
    fs.writeFileSync(arq, JSON.stringify(pac));
  }
  fs.writeFileSync(arqIndice, JSON.stringify(indice));
  if (!fs.existsSync(arqRev)) fs.writeFileSync(arqRev, JSON.stringify({ v: VERSAO, aprovados: {} }) + '\n');
  return { fichas: indice.itens.length, comTexto };
}

/**
 * Grava os pacotes p/, 3d/ e chembl/, o índice e o fontes.json a partir das fichas já montadas (ordem por prioridade,
 * estável). `mol3d`: id → 3D compacto; `chembl`: id → campos do ChEMBL sem o id.
 */
export function empacotar({ fichas, mol3d = new Map(), chembl = new Map(), fontes, porPacote = 85, textos = lerTextos(), dir = DIR_CATALOGO, gerado }) {
  const arqRev = path.join(dir, 'revisao.json');
  const revisao = fs.existsSync(arqRev) ? JSON.parse(fs.readFileSync(arqRev, 'utf8')).aprovados || {} : {};
  const ordem = [...fichas].sort((a, b) => a.prioridade - b.prioridade);
  for (const d of ['p', '3d', 'chembl']) limparDir(path.join(dir, d));
  const indice = [];
  let comTexto = 0;
  for (let i = 0, pac = 0; i < ordem.length; i += porPacote, pac++) {
    const lote = ordem.slice(i, i + porPacote).map((f) => {
      const texto = textoDaFicha(f, textos, revisao);
      if (texto) comTexto++;
      return { ...f, texto };
    });
    const m3d = {};
    const mChembl = {};
    for (const f of lote) {
      const t = mol3d.get(f.id);
      if (t && !f.tipo) m3d[f.id] = t;
      const c = chembl.get(f.id);
      if (c) mChembl[f.id] = c;
      indice.push(linhaIndice(f, pac, Boolean(c)));
    }
    const base = { v: VERSAO, pacote: pac };
    fs.writeFileSync(path.join(dir, 'p', `${nn(pac)}.json`), JSON.stringify({ ...base, fichas: lote }));
    fs.writeFileSync(path.join(dir, '3d', `${nn(pac)}.json`), JSON.stringify({ ...base, fonte: 'pubchem', escala: 100, mol: m3d }));
    fs.writeFileSync(path.join(dir, 'chembl', `${nn(pac)}.json`), JSON.stringify({ ...base, licenca: 'CC BY-SA 3.0', atribuicao: ATRIBUICAO_CHEMBL, itens: mChembl }));
  }
  fs.writeFileSync(path.join(dir, 'indice.json'), JSON.stringify({
    v: VERSAO, gerado: gerado || ordem[0]?.coletado_em || new Date().toISOString().slice(0, 10), total: indice.length,
    pacotes: Math.ceil(ordem.length / porPacote),
    campos: ['id', 'nome_pt', 'nome_en', 'sinonimos', 'familia', 'formula', 'pacote', 'flags'],
    familias: Object.fromEntries(Object.entries(FAMILIA_COD).map(([k, v]) => [v, k])),
    itens: indice,
  }));
  fs.writeFileSync(path.join(dir, 'fontes.json'), JSON.stringify(fontes));
  if (!fs.existsSync(arqRev)) fs.writeFileSync(arqRev, JSON.stringify({ v: VERSAO, aprovados: {} }) + '\n');
  return { total: indice.length, pacotes: Math.ceil(ordem.length / porPacote), comTexto };
}

async function main() {
  if (process.argv.includes('--textos')) {
    const r = atualizarTextosNosPacotes();
    console.log(`só textos: ${r.fichas} fichas; com texto: ${r.comTexto}`);
    return;
  }
  const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=').slice(1).join('=');
  const entrada = path.resolve(arg('entrada') || path.join(RAIZ, '.cache', 'catalogo', 'saida'));
  const porPacote = Number(arg('por-pacote')) || 85;
  const fichas = lerJsonl(path.join(entrada, 'fichas.jsonl'));
  if (!fichas.length) throw new Error(`sem fichas em ${entrada}`);
  const tres = new Map(lerJsonl(path.join(entrada, '3d.jsonl')).map((m) => [m.id, compactar3d(m)]));
  const chembl = new Map(lerJsonl(path.join(entrada, 'chembl.jsonl')).map(({ id, ...resto }) => [id, resto]));
  const fontes = JSON.parse(fs.readFileSync(path.join(entrada, 'fontes.json'), 'utf8'));
  const r = empacotar({ fichas, mol3d: tres, chembl, fontes, porPacote });
  console.log(`índice: ${r.total}; pacotes: ${r.pacotes}; com texto: ${r.comTexto}; 3D: ${tres.size}; ChEMBL: ${chembl.size}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
