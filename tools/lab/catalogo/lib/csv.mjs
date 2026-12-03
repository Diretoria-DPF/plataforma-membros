/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/** csv.mjs — CSV (RFC 4180, separador vírgula, UTF-8) para as sementes do catálogo do Laboratório. */
import fs from 'node:fs';

export function campoCsv(v) {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Escreve objetos com as colunas dadas (na ordem dada). */
export function paraCsv(colunas, linhas) {
  const out = [colunas.join(',')];
  for (const l of linhas) out.push(colunas.map((c) => campoCsv(l[c])).join(','));
  return out.join('\n') + '\n';
}

/** Lê CSV com cabeçalho: lista de objetos. */
export function lerCsvTexto(texto) {
  const linhas = [];
  let campo = '';
  let linha = [];
  let aspas = false;
  const s = String(texto).replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (aspas) {
      if (c === '"' && s[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ',') { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.length > 1 || linha[0] !== '') linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
  const [cab, ...resto] = linhas;
  return resto.map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] ?? ''])));
}

export function lerCsv(caminho) {
  return lerCsvTexto(fs.readFileSync(caminho, 'utf8'));
}

export function gravarCsv(caminho, colunas, linhas) {
  fs.writeFileSync(caminho, paraCsv(colunas, linhas));
}
