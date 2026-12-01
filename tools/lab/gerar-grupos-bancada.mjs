#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Grupos funcionais de cada substância da bancada do Laboratório, para o painel do processo (plano Q4). O RDKit roda
 * aqui, no Node (no navegador da bancada ele exigiria 7 MB de WASM e 'unsafe-eval'). Lê os SMILES do dicionário
 * molecular de js/script.js, de data/lab-database.js e de data/sinteses-database.js e grava
 * frontend/modulos/laboratorio/painel/grupos-especies.json no formato
 * { grupos: { id: { nome, cor } }, especies: { "<smiles>": ["id_do_grupo", ...] } }.
 *
 *   node tools/lab/gerar-grupos-bancada.mjs            grava
 *   node tools/lab/gerar-grupos-bancada.mjs --check    só confere (usado no teste)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(RAIZ, 'frontend', 'package.json'));
const LAB = path.join(RAIZ, 'frontend/modulos/laboratorio');
const SAIDA = path.join(LAB, 'painel', 'grupos-especies.json');
const G = require(path.join(LAB, 'reacoes', 'grupos-funcionais.js'));

/** Todos os SMILES da bancada (sem repetição, em ordem). */
export function smilesDaBancada() {
  const fonte = fs.readFileSync(path.join(LAB, 'js', 'script.js'), 'utf8');
  const m = fonte.match(/const DICIONARIO_MOLECULAR = (\{[\s\S]*?\n {2}\});/);
  if (!m) throw new Error('DICIONARIO_MOLECULAR não encontrado em js/script.js');
  const dic = vm.runInNewContext(`(${m[1]})`);
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  for (const f of ['data/lab-database.js', 'data/sinteses-database.js']) vm.runInContext(fs.readFileSync(path.join(LAB, f), 'utf8'), ctx);
  const todos = [
    ...Object.values(dic),
    ...Object.values(ctx.window.LAB_DATABASE.species),
    ...Object.values(ctx.window.BANCO_SINTESES_LAIFT),
  ].map((x) => x && x.smiles).filter((s) => typeof s === 'string' && s && s !== '--' && !s.startsWith('RADICAL_'));
  return [...new Set(todos)].sort();
}

export async function gerar() {
  const R = await require('@rdkit/rdkit')();
  const especies = {};
  const usados = new Set();
  for (const s of smilesDaBancada()) {
    const r = G.detectar(R, s);
    if (!r.ok || !r.grupos.length) continue;
    especies[s] = r.grupos.map((g) => g.id);
    especies[s].forEach((id) => usados.add(id));
  }
  // Nome e cor só dos grupos que aparecem na bancada: o painel não precisa do motor inteiro.
  const grupos = {};
  for (const g of G.GRUPOS) if (usados.has(g.id)) grupos[g.id] = { nome: g.nome, cor: g.cor };
  return JSON.stringify({ grupos, especies }) + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const novo = await gerar();
  const atual = fs.existsSync(SAIDA) ? fs.readFileSync(SAIDA, 'utf8') : null;
  if (process.argv.includes('--check')) {
    console.log(atual === novo ? 'grupos da bancada atualizados' : 'grupos da bancada DESATUALIZADOS');
    if (atual !== novo) process.exitCode = 1;
  } else {
    fs.writeFileSync(SAIDA, novo);
    const j = JSON.parse(novo);
    console.log(`${Object.keys(j.especies).length} substâncias com grupos; ${(novo.length / 1024).toFixed(1)} KB`);
  }
}
