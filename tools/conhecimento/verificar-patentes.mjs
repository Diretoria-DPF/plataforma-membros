#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Critério de veracidade por patente (pedido do dono: "se existe a patente, muito provavelmente funciona"): para cada
 * reação do banco que produz um fármaco ou insumo de interesse, busca no SureChEMBL (EMBL-EBI, patentes químicas
 * abertas) documentos que citem o produto junto com o reagente principal, e grava conhecimento/curado/patentes.json.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/conhecimento/verificar-patentes.mjs
 *
 * Estados: "encontrada" (há documento; ver lista), "sem resultado" e "indisponível" (a busca do SureChEMBL não
 * respondeu; rodar de novo depois). Patente encontrada é evidência de que o processo foi descrito e reivindicado; não
 * substitui a conferência no livro nem a revisão do farmacêutico. Depois de rodar, gere a base de novo
 * (gerar-kb-quimica.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const R = require(path.join(RAIZ, 'frontend/modulos/laboratorio/reacoes/reacoes-dados.js'));
const SAIDA = path.join(RAIZ, 'conhecimento', 'curado', 'patentes.json');
const API = 'https://www.surechembl.org/api/search/content';

// Reações cujo produto é fármaco ou insumo industrial: onde a patente faz sentido como evidência.
const ALVOS = ['sintese-aas', 'sintese-paracetamol', 'cloridrato-lidocaina', 'esterificacao-fischer', 'nitracao-benzeno',
  'friedel-crafts-acilacao', 'hidrogenacao-eteno', 'hidratacao-eteno', 'saponificacao-triglicerideo', 'fermentacao-alcoolica'];

async function buscar(consulta) {
  try {
    const r = await fetch(`${API}?query=${encodeURIComponent(consulta)}`, { signal: AbortSignal.timeout(90000) });
    if (!r.ok) return { estado: 'indisponível', detalhe: `HTTP ${r.status}` };
    const j = await r.json();
    const docs = (j.data && (j.data.results || j.data.documents)) || j.results || [];
    if (!docs.length) return { estado: 'sem resultado' };
    return {
      estado: 'encontrada',
      resultados: docs.slice(0, 5).map((d) => ({ ucid: d.ucid || d.doc_id || d.id, titulo: d.ttl_en || d.title || null, data: d.pd || d.publication_date || null })),
    };
  } catch (e) {
    return { estado: 'indisponível', detalhe: e.name === 'TimeoutError' ? 'tempo esgotado' : e.message };
  }
}

const anterior = fs.existsSync(SAIDA) ? JSON.parse(fs.readFileSync(SAIDA, 'utf8')) : { verificacoes: [] };
const lista = [];
for (const id of ALVOS) {
  const rx = R.REACOES.find((x) => x.id === id);
  if (!rx) continue;
  const consulta = `"${rx.produtos[0].nomeEn}" AND "${rx.reagentes[0].nomeEn}"`;
  const res = await buscar(consulta);
  const velho = anterior.verificacoes.find((v) => v.reacao === id);
  // Indisponível agora não apaga um resultado anterior encontrado.
  const item = res.estado === 'indisponível' && velho && velho.estado === 'encontrada' ? velho : { reacao: id, consulta, fonte: 'SureChEMBL (EMBL-EBI)', em: new Date().toISOString().slice(0, 10), ...res };
  lista.push(item);
  console.log(`${item.estado.padEnd(14)} ${id}`);
}
fs.writeFileSync(SAIDA, JSON.stringify({ versao: 1, criterio: 'patente encontrada = processo descrito e reivindicado; evidência de que funciona, não prova final', verificacoes: lista }, null, 1) + '\n');
