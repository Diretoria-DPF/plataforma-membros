#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Gera os desenhos (SVG), os grupos funcionais e o 3D (molfile) de cada espécie do banco de reações, um JSON por reação em
 * frontend/modulos/laboratorio/reacoes/desenhos/<id>.json. Feito aqui, com o RDKit no Node, para a tela de reações
 * não precisar do RDKit no navegador (7,3 MB de WASM e 'unsafe-eval' na CSP, que só o Estúdio e o Atlas têm).
 *
 *   node tools/lab/gerar-desenhos-reacoes.mjs            grava os arquivos
 *   node tools/lab/gerar-desenhos-reacoes.mjs --check    só confere se estão atualizados (usado no teste)
 *   node tools/lab/gerar-desenhos-reacoes.mjs --refazer-3d   recalcula também o 3D já gravado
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
const REFAZER_3D = process.argv.includes('--refazer-3d');
const OCL = require(path.join(RAIZ, 'frontend/modulos/laboratorio/vendor/openchemlib/openchemlib-full.js'));

/** SVG compacto: sem a declaração XML e com números de 1 casa decimal (o desenho não muda na tela). */
function compactar(svg) {
  return svg
    .replace(/<\?xml[^>]*\?>\s*/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(\d+\.\d)\d+/g, '$1')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

/**
 * Coordenadas 3D (molfile V2000) para o visualizador: OpenChemLib gera uma conformação (semente fixa, resultado
 * sempre igual) e o campo de força MMFF94s ajusta a geometria. Só para molécula única com 2 ou mais átomos que o MMFF
 * descreve: sais e íons soltos, átomos isolados, H₂ e complexos de metal ficam sem 3D (a geometria não seria ajustada).
 */
/**
 * Molfile V2000 escrito direto das coordenadas. O toMolfile() do OpenChemLib reescala a molécula quando só há ligações
 * com hidrogênio (a água saía com O–H de 1,5 Å). Grava (x, −y, −z), a mesma rotação de 180° do OpenChemLib, que não
 * espelha a molécula (a quiralidade é conferida pelo RDKit no teste). Cabeçalho vazio e 3 casas decimais.
 */
function molfile(m) {
  const n = m.getAllAtoms();
  const b = m.getAllBonds();
  const f = (v) => (Math.abs(v) < 0.0005 ? 0 : v).toFixed(3).padStart(10);
  const i3 = (v) => String(v).padStart(3);
  const linhas = ['', '', '', `${i3(n)}${i3(b)}  0  0  0  0  0  0  0  0999 V2000`];
  const cargas = [];
  for (let i = 0; i < n; i++) {
    linhas.push(`${f(m.getAtomX(i))}${f(-m.getAtomY(i))}${f(-m.getAtomZ(i))} ${m.getAtomLabel(i).padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
    if (m.getAtomCharge(i)) cargas.push([i + 1, m.getAtomCharge(i)]);
  }
  for (let i = 0; i < b; i++) linhas.push(`${i3(m.getBondAtom(0, i) + 1)}${i3(m.getBondAtom(1, i) + 1)}${i3(m.getBondOrder(i))}  0`);
  for (let k = 0; k < cargas.length; k += 8) {
    const parte = cargas.slice(k, k + 8);
    linhas.push(`M  CHG${i3(parte.length)}` + parte.map(([a, c]) => ` ${i3(a)} ${i3(c)}`).join(''));
  }
  linhas.push('M  END');
  return linhas.join('\n');
}

export function gerar3D(smiles) {
  if (smiles.includes('.')) return null;
  try {
    const mol = OCL.Molecule.fromSmiles(smiles);
    mol.addImplicitHydrogens(); // água, metano e amônia contam pelos hidrogênios (a geometria deles é a lição)
    if (mol.getAllAtoms() < 2) return null;
    const conf = new OCL.ConformerGenerator(42, false).getOneConformerAsMolecule(mol);
    if (!conf) return null;
    try {
      new OCL.ForceFieldMMFF94(conf, OCL.ForceFieldMMFF94.MMFF94SPLUS, {}).minimise(4000, 1e-4, 1e-6);
    } catch (e) {
      return null; // sem tipo no MMFF (H₂, metais): a geometria não seria ajustada, então fica sem 3D
    }
    return molfile(conf);
  } catch (e) {
    return null;
  }
}

export async function gerar() {
  const R = await require('@rdkit/rdkit')();
  const saida = {};
  for (const r of D.REACOES) {
    const especies = {};
    // 3D já gravado é reaproveitado: o gerador de conformações do OpenChemLib tem limite de tempo e pode variar com a
    // carga da máquina; assim o arquivo só muda quando a molécula muda (e o teste de atualização fica estável).
    const arqAtual = path.join(PASTA, 'desenhos', `${r.id}.json`);
    const antigo = !REFAZER_3D && fs.existsSync(arqAtual) ? JSON.parse(fs.readFileSync(arqAtual, 'utf8')).especies || {} : {};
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
      const m3d = w === 220 ? ((antigo[chave] && antigo[chave].m3d) || gerar3D(smiles)) : null;
      especies[chave] = {
        svg,
        ...(m3d ? { m3d } : {}),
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
