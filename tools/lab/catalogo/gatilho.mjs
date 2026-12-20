#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * gatilho.mjs — decide se um push pediu mesmo o pipeline do catálogo.
 *
 * O filtro `paths` do GitHub não basta: no 1º push de uma branch ele compara com o pai do commit novo mais antigo,
 * então uma branch velha que incorporou a main "muda" execucao.json sem ter mexido nele. Aqui vale só a diferença
 * da própria branch em relação à main (três pontos).
 *
 * Uso: node tools/lab/catalogo/gatilho.mjs  → grava rodar=true|false em $GITHUB_OUTPUT
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const ARQUIVO = 'tools/lab/catalogo/execucao.json';

export function branchPediuExecucao({ base = 'origin/main', cwd = process.cwd() } = {}) {
  const saida = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`, '--', ARQUIVO], { cwd, encoding: 'utf8' });
  return saida.trim() !== '';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const rodar = branchPediuExecucao();
  console.log(rodar ? `A branch mudou ${ARQUIVO}: o pipeline roda.` : `A branch não mudou ${ARQUIVO} em relação à main: nada a fazer.`);
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `rodar=${rodar}\n`);
}
