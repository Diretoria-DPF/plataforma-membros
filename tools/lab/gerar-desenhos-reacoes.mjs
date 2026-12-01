#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Gera os desenhos (SVG) e os grupos funcionais de cada espécie do banco de reações, um JSON por reação em
 * frontend/modulos/laboratorio/reacoes/desenhos/<id>.json. Feito aqui, com o RDKit no Node, para a tela de reações
 * não precisar do RDKit no navegador (7,3 MB de WASM e 'unsafe-eval' na CSP, que só o Estúdio e o Atlas têm).
 *
 *   node tools/lab/gerar-desenhos-reacoes.mjs            grava os arquivos
 *   node tools/lab/gerar-desenhos-reacoes.mjs --check    só confere se estão atualizados (usado no teste)
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(RAIZ, 'frontend', 'package.json'));
const PASTA = path.join(RAIZ, 'frontend/modulos/laboratorio/reacoes');
const D = require(path.join(PASTA, 'reacoes-dados.js'));
const G = require(path.join(PASTA, 'grupos-funcionais.js'));

/** SVG compacto: sem a declaração XML e com números de 1 casa decimal (o desenho não muda na tela). */
function compactar(svg) {
  return svg
    .replace(/<\?xml[^>]*\?>\s*/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(\d+\.\d)\d+/g, '$1')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

export async function gerar() {
  const R = await require('@rdkit/rdkit')();
  const saida = {};
  for (const r of D.REACOES) {
    const especies = {};
    const desenhar = (smiles, w, h) => {
      const chave = `${smiles}|${w}`;
      if (especies[chave]) return;
      const res = G.detectar(R, smiles);
      const det = G.destaques(res);
      det.width = w;
      det.height = h;
      det.bondLineWidth = 1.5;
      const mol = R.get_mol(smiles);
      const svg = compactar(mol.get_svg_with_highlights(JSON.stringify(det)));
      mol.delete();
      especies[chave] = {
        svg,
        grupos: (res.ok ? res.grupos : []).map((g) => ({ id: g.id, nome: g.nome, cor: g.cor, texto: g.texto, n: g.ocorrencias.length })),
      };
    };
    for (const p of r.reagentes.concat(r.produtos)) desenhar(p.smiles, 220, 160);
    for (const e of r.etapas) for (const s of e.especies || []) desenhar(s, 160, 120);
    saida[r.id] = JSON.stringify({ reacao: r.id, especies }) + '\n';
  }
  return saida;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const check = process.argv.includes('--check');
  const dir = path.join(PASTA, 'desenhos');
  const arquivos = await gerar();
  let desatualizados = 0;
  if (!check) fs.mkdirSync(dir, { recursive: true });
  for (const [id, conteudo] of Object.entries(arquivos)) {
    const alvo = path.join(dir, `${id}.json`);
    const atual = fs.existsSync(alvo) ? fs.readFileSync(alvo, 'utf8') : null;
    if (atual === conteudo) continue;
    desatualizados++;
    if (!check) fs.writeFileSync(alvo, conteudo, 'utf8');
  }
  const sobras = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && !arquivos[f.replace(/\.json$/, '')]) : [];
  if (!check) sobras.forEach((f) => fs.unlinkSync(path.join(dir, f)));
  console.log(check
    ? `${desatualizados} desatualizado(s), ${sobras.length} sobrando`
    : `${Object.keys(arquivos).length} reações; ${desatualizados} arquivo(s) gravado(s); ${sobras.length} removido(s)`);
  if (check && (desatualizados || sobras.length)) process.exitCode = 1;
}
