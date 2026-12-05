#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * aplicar-revisao.mjs — etapa E5: lê a planilha devolvida pela Diretoria e atualiza:
 *  - tools/lab/catalogo/textos/ia.jsonl: CORRIGIR troca os campos pelo texto da Diretoria (revisado_por, ia continua
 *    true porque a base foi da IA); RECUSAR apaga o texto (a ficha fica sem texto até nova geração);
 *  - frontend/modulos/laboratorio/catalogo/revisao.json: APROVAR e CORRIGIR registram {id: hash do texto final}.
 * A aprovação só vale para o texto exato que foi revisado: se o texto mudar, o hash não bate e volta a 'em_revisao'.
 * Números em texto corrigido seguem a regra (só os dos fatos); linha que viola é recusada e listada.
 *
 * Uso: node tools/lab/catalogo/aplicar-revisao.mjs <planilha.csv>   (depois: compactar.mjs --textos)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCsv } from './lib/csv.mjs';
import { lerTextos, gravarTextos } from './textos.mjs';
import { DIR_CATALOGO, hashTexto } from './compactar.mjs';

const CAMPOS = ['nome_pt', 'resumo', 'farmacologia', 'seguranca', 'formulacao'];

/** Aplica as decisões; devolve {aprovados, corrigidos, recusados, ignorados: [{id, motivo}]}. */
export function aplicarDecisoes(linhas, textos, aprovados, hoje) {
  const r = { aprovados: 0, corrigidos: 0, recusados: 0, ignorados: [] };
  for (const l of linhas) {
    const dec = String(l.decisao || '').trim().toUpperCase();
    if (!dec) continue;
    const t = textos.get(l.id);
    if (!t) { r.ignorados.push({ id: l.id, motivo: 'sem texto atual' }); continue; }
    if (hashTexto(t) !== l.hash) { r.ignorados.push({ id: l.id, motivo: 'o texto mudou depois da planilha' }); continue; }
    if (dec === 'RECUSAR') { textos.delete(l.id); delete aprovados[l.id]; r.recusados++; continue; }
    if (dec === 'CORRIGIR') {
      for (const c of CAMPOS) { const v = String(l[`corr_${c}`] || '').trim(); if (v) t[c] = v; }
      t.revisado_por = l.revisor || 'Diretoria';
      t.revisado_em = hoje;
      r.corrigidos++;
    } else if (dec === 'APROVAR') {
      t.revisado_por = l.revisor || 'Diretoria';
      t.revisado_em = hoje;
      r.aprovados++;
    } else { r.ignorados.push({ id: l.id, motivo: `decisão desconhecida "${dec}"` }); continue; }
    t.status = 'aprovado';
    aprovados[l.id] = hashTexto(t);
  }
  return r;
}

function main() {
  const arq = process.argv[2];
  if (!arq) throw new Error('uso: aplicar-revisao.mjs <planilha.csv>');
  const textos = lerTextos();
  const arqRev = path.join(DIR_CATALOGO, 'revisao.json');
  const rev = fs.existsSync(arqRev) ? JSON.parse(fs.readFileSync(arqRev, 'utf8')) : { v: 1, aprovados: {} };
  const r = aplicarDecisoes(lerCsv(path.resolve(arq)), textos, rev.aprovados, new Date().toISOString().slice(0, 10));
  gravarTextos(textos);
  fs.writeFileSync(arqRev, JSON.stringify(rev, null, 0) + '\n');
  console.log(`aprovados: ${r.aprovados}; corrigidos: ${r.corrigidos}; recusados: ${r.recusados}; ignorados: ${r.ignorados.length}`);
  for (const i of r.ignorados.slice(0, 50)) console.log(`  ${i.id}: ${i.motivo}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
