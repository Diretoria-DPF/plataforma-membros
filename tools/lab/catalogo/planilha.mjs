#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * planilha.mjs — etapa E5 do catálogo do Laboratório: gera a planilha única de revisão da Diretoria
 * (tools/lab/catalogo/revisao/planilha-revisao.csv), agrupada por família e ordenada por importância (RENAME
 * primeiro, depois as mais citadas), com o nome PT, o texto da IA e as fontes de cada ficha.
 *
 * A Diretoria preenche `decisao` (APROVAR, CORRIGIR ou RECUSAR) e, ao corrigir, as colunas `corr_*`. A planilha
 * volta pelo aplicar-revisao.mjs, que gera frontend/modulos/laboratorio/catalogo/revisao.json.
 * Só entram fichas com texto da IA para os fatos atuais e ainda não aprovado.
 *
 * Uso: node tools/lab/catalogo/planilha.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gravarCsv } from './lib/csv.mjs';
import { DIR_CATALOGO } from './compactar.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const ARQ_PLANILHA = path.join(AQUI, 'revisao', 'planilha-revisao.csv');
export const ORDEM_FAMILIA = ['farmaco', 'excipiente', 'reagente', 'toxicologia'];
const ROTULO = { farmaco: 'Fármaco', excipiente: 'Excipiente', reagente: 'Reagente/solvente', toxicologia: 'Toxicologia' };

export const COLUNAS = ['ordem', 'familia', 'rename', 'id', 'nome_pt', 'nome_pt_fonte', 'dcb', 'nome_pt_sugerido_ia', 'nome_en',
  'resumo', 'farmacologia', 'seguranca', 'formulacao', 'fontes', 'modelo', 'hash', 'decisao', 'corr_nome_pt', 'corr_resumo',
  'corr_farmacologia', 'corr_seguranca', 'corr_formulacao', 'observacao', 'revisor'];

/** Linhas da planilha a partir das fichas publicadas (só texto em revisão), na ordem de revisão. */
export function linhasPlanilha(fichas, fontes) {
  const pend = fichas.filter((f) => f.texto && f.texto.status === 'em_revisao');
  pend.sort((a, b) => ORDEM_FAMILIA.indexOf(a.familia) - ORDEM_FAMILIA.indexOf(b.familia)
    || Number(b.rename) - Number(a.rename) || a.prioridade - b.prioridade);
  return pend.map((f, i) => ({
    ordem: i + 1,
    familia: ROTULO[f.familia],
    rename: f.rename ? 'sim' : '',
    id: f.id,
    nome_pt: f.nome.pt || '',
    nome_pt_fonte: f.nome.pt_fonte === 'dcb' ? 'DCB (Anvisa)' : f.nome.pt_fonte === 'wikidata' ? 'Wikidata (conferir)' : '',
    dcb: f.nome.dcb || '',
    nome_pt_sugerido_ia: f.texto.nome_pt || '',
    nome_en: f.nome.en || '',
    resumo: f.texto.resumo,
    farmacologia: f.texto.farmacologia || '',
    seguranca: f.texto.seguranca || '',
    formulacao: f.texto.formulacao || '',
    fontes: (f.fontes || []).map((k) => fontes[k]?.nome || k).join('; '),
    modelo: f.texto.modelo,
    hash: f.texto.hash,
    decisao: '', corr_nome_pt: '', corr_resumo: '', corr_farmacologia: '', corr_seguranca: '', corr_formulacao: '', observacao: '', revisor: '',
  }));
}

function main() {
  const indice = JSON.parse(fs.readFileSync(path.join(DIR_CATALOGO, 'indice.json'), 'utf8'));
  const fontes = JSON.parse(fs.readFileSync(path.join(DIR_CATALOGO, 'fontes.json'), 'utf8'));
  const fichas = [];
  for (let p = 0; p < indice.pacotes; p++) {
    fichas.push(...JSON.parse(fs.readFileSync(path.join(DIR_CATALOGO, 'p', `${String(p).padStart(2, '0')}.json`), 'utf8')).fichas);
  }
  const linhas = linhasPlanilha(fichas, fontes);
  fs.mkdirSync(path.dirname(ARQ_PLANILHA), { recursive: true });
  gravarCsv(ARQ_PLANILHA, COLUNAS, linhas);
  const porFam = ORDEM_FAMILIA.map((f) => `${ROTULO[f]}: ${linhas.filter((l) => l.familia === ROTULO[f]).length}`).join('; ');
  console.log(`planilha de revisão: ${linhas.length} fichas (${porFam})`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
