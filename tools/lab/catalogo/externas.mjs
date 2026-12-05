#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * externas.mjs — junta às fichas publicadas os valores experimentais de conjuntos abertos de fora do PubChem.
 *
 * Entrada: tools/lab/catalogo/externas/dados/*.json, gerados pelos conversores de externas/ (um por conjunto):
 *   { fonte: { chave, nome, url, licenca, citacao, versao }, registros: [{ inchikey, propriedade, valor, texto, referencia, casamento }] }
 * Saída: os pacotes p/NN.json e o fontes.json do catálogo, no lugar. Cada valor entra em ficha.experimentais[propriedade]
 * DEPOIS dos valores do PubChem, como { texto, fonte, v, ref? } (e `c` nas temperaturas), e a fonte entra em ficha.fontes.
 * Idempotente: antes de juntar, tira o que veio de qualquer fonte externa (o pipeline roda isto a cada execução).
 * Roda entre compactar.mjs e fisicoquimica.mjs. Uso: node tools/lab/catalogo/externas.mjs [diretório do catálogo]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tipoMacro } from './lib/identidade.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR_DADOS = path.join(AQUI, 'externas', 'dados');
const ARQ_EXCLUSOES = path.join(AQUI, 'externas', 'exclusoes.json');
const DIR_CATALOGO = path.resolve(AQUI, '..', '..', '..', 'frontend', 'modulos', 'laboratorio', 'catalogo');

/** Propriedade externa → chave em ficha.experimentais e faixa plausível (fora dela o valor é descartado). */
export const PROPRIEDADES = {
  logp: { chave: 'logp', min: -15, max: 20 },
  ponto_fusao: { chave: 'ponto_fusao', min: -273.15, max: 4000, temp: true },
  ponto_ebulicao: { chave: 'ponto_ebulicao', min: -273.15, max: 6000, temp: true },
  ponto_fulgor: { chave: 'ponto_fulgor', min: -273.15, max: 1000, temp: true },
  densidade: { chave: 'densidade', min: 0.01, max: 25 },
  solubilidade_agua: { chave: 'solubilidade', min: 0, max: 5e6 },
  pka: { chave: 'pka', min: -15, max: 60 },
  pressao_vapor: { chave: 'pressao_vapor', min: 0, max: 1e7 },
  indice_refracao: { chave: 'indice_refracao', min: 1, max: 3.5 },
};
const POR_FONTE = 3; // no máximo 3 valores da mesma fonte por propriedade (medições repetidas incham o pacote)
// Cláusulas que fecham a licença: NC/ND das Creative Commons e "somente uso não comercial". Frases que LIBERAM os dois usos
// ("commercial and non-commercial use") não contam.
const LICENCA_FECHADA = /\b(BY-NC|BY-ND|NC-SA|NC-ND|non-?commercial use only|no ?derivatives?|apenas uso não comercial)\b/i;

/** Lê e confere os conjuntos; devolve { conjuntos, erros }. */
export function lerConjuntos(dir = DIR_DADOS) {
  const conjuntos = [];
  const erros = [];
  if (!fs.existsSync(dir)) return { conjuntos, erros };
  for (const a of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, a), 'utf8'));
    const f = d.fonte || {};
    if (!f.chave || !f.nome || !f.url || !f.licenca) { erros.push(`${a}: fonte sem chave, nome, url ou licença`); continue; }
    if (LICENCA_FECHADA.test(f.licenca)) { erros.push(`${a}: licença não aberta (${f.licenca})`); continue; }
    conjuntos.push(d);
  }
  return { conjuntos, erros };
}

/** Lê externas/exclusoes.json: { itens: [{ fonte?, inchikey?, ref? (expressão), motivo }] }. */
export function lerExclusoes(arq = ARQ_EXCLUSOES) {
  if (!fs.existsSync(arq)) return { itens: [] };
  const d = JSON.parse(fs.readFileSync(arq, 'utf8'));
  return { itens: (d.itens || []).map((x) => ({ ...x, re: x.ref ? new RegExp(x.ref) : null })) };
}

/** O registro cai em alguma exclusão? (todas as condições do item precisam valer) */
export function excluido(r, chaveFonte, exclusoes) {
  return exclusoes.itens.some((x) => (!x.fonte || x.fonte === chaveFonte) && (!x.inchikey || x.inchikey === r.inchikey)
    && (!x.re || x.re.test(r.referencia || '')));
}

/**
 * Ficha de polímero ou mistura (tipo marcado pelo pipeline, lib/identidade.mjs) não recebe medição de molécula pequena.
 * A regra de nome fica como rede de segurança: ficha de molécula com nome de polímero é erro de identidade (o validador
 * acusa) e também não recebe medição.
 */
export function fichaDePolimero(ficha) {
  return Boolean(ficha.tipo) || Boolean(tipoMacro([ficha.nome?.en, ficha.nome?.pt]));
}

/** Índice inchikey → [{ chave, entrada }] com os valores válidos. */
export function indexar(conjuntos, exclusoes = { itens: [] }) {
  const mapa = new Map();
  for (const { fonte, registros } of conjuntos) {
    for (const r of registros || []) {
      const p = PROPRIEDADES[r.propriedade];
      const v = Number(r.valor);
      if (!p || !r.inchikey || !Number.isFinite(v) || v < p.min || v > p.max || !r.texto) continue;
      if (excluido(r, fonte.chave, exclusoes)) continue;
      const e = { texto: String(r.texto).slice(0, 200), fonte: fonte.chave, v: Number(v.toPrecision(6)) };
      if (p.temp) e.c = Math.round(v * 10) / 10;
      if (r.referencia) e.ref = String(r.referencia).slice(0, 200);
      if (!mapa.has(r.inchikey)) mapa.set(r.inchikey, []);
      mapa.get(r.inchikey).push({ chave: p.chave, e });
    }
  }
  return mapa;
}

/** Junta numa ficha (no lugar); devolve quantos valores entraram. */
export function juntar(ficha, valores, chavesExternas) {
  const exp = ficha.experimentais || {};
  for (const k of Object.keys(exp)) {
    exp[k] = exp[k].filter((e) => !chavesExternas.has(e.fonte));
    if (!exp[k].length) delete exp[k];
  }
  ficha.fontes = (ficha.fontes || []).filter((k) => !chavesExternas.has(k));
  let n = 0;
  for (const { chave, e } of valores || []) {
    const lista = exp[chave] || (exp[chave] = []);
    if (lista.filter((x) => x.fonte === e.fonte).length >= POR_FONTE) continue;
    if (lista.some((x) => x.fonte === e.fonte && x.v === e.v)) continue;
    lista.push(e);
    if (!ficha.fontes.includes(e.fonte)) ficha.fontes.push(e.fonte);
    n++;
  }
  if (Object.keys(exp).length) ficha.experimentais = exp;
  return n;
}

function main() {
  const dir = path.resolve(process.argv[2] || DIR_CATALOGO);
  const { conjuntos, erros } = lerConjuntos();
  for (const e of erros) console.error(`externas: ${e}`);
  if (erros.length) process.exit(1);
  const fontes = JSON.parse(fs.readFileSync(path.join(dir, 'fontes.json'), 'utf8'));
  const chavesExternas = new Set(Object.keys(fontes).filter((k) => fontes[k].externa));
  for (const { fonte } of conjuntos) {
    chavesExternas.add(fonte.chave);
    fontes[fonte.chave] = { nome: fonte.nome, licenca: fonte.licenca, url: fonte.url, citacao: fonte.citacao || '', externa: true };
  }
  const exclusoes = lerExclusoes();
  const mapa = indexar(conjuntos, exclusoes);
  let total = 0;
  let fichasCom = 0;
  for (const a of fs.readdirSync(path.join(dir, 'p')).filter((x) => /^\d+\.json$/.test(x)).sort()) {
    const arq = path.join(dir, 'p', a);
    const pac = JSON.parse(fs.readFileSync(arq, 'utf8'));
    for (const f of pac.fichas) {
      const n = juntar(f, fichaDePolimero(f) ? [] : mapa.get(f.id), chavesExternas);
      total += n;
      if (n) fichasCom++;
    }
    fs.writeFileSync(arq, JSON.stringify(pac));
  }
  fs.writeFileSync(path.join(dir, 'fontes.json'), JSON.stringify(fontes));
  console.log(`fontes externas: ${conjuntos.map((c) => c.fonte.chave).join(', ') || 'nenhuma'}; valores juntados: ${total} em ${fichasCom} fichas`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
