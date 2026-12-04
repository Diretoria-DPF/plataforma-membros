#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * estruturas.mjs — coordenadas 2D de cada substância, calculadas aqui (OpenChemLib, BSD-3, vendor/ do Laboratório) a
 * partir do SMILES do PubChem, para a tela desenhar a estrutura sem biblioteca no aparelho (desenho2d.js; CSP estrita).
 * Saída: frontend/modulos/laboratorio/catalogo/2d/NN.json, um por pacote de fichas:
 *   { v, pacote, fonte: 'pubchem', escala: 10, mol: { InChIKey: { e: "CCNO", c: [dx, dy ×10 do comprimento médio de ligação],
 *     b: [i, j, ordem, ...], h?: [H implícitos por átomo], q?: [carga por átomo] } } }
 * Sais e hidratos: só o maior fragmento. Roda depois de compactar.mjs. Uso: node tools/lab/catalogo/estruturas.mjs [dir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DIR_CATALOGO = path.resolve(AQUI, '..', '..', '..', 'frontend', 'modulos', 'laboratorio', 'catalogo');
const OCL = createRequire(import.meta.url)(path.resolve(AQUI, '..', '..', '..', 'frontend', 'modulos', 'laboratorio', 'vendor', 'openchemlib', 'openchemlib-full.js'));
export const MAX_SMILES = 400; // acima disso o desenho não se lê; a ficha mostra o SMILES completo em "Todos os dados"

export const fragmentoPrincipal = (sm) => String(sm || '').split('.').sort((a, b) => b.length - a.length)[0];

/** SMILES → { e, c, b, h?, q? } (coordenadas inteiras, em décimos do comprimento médio de ligação) ou null. */
export function coordenadas2d(smiles) {
  const sm = fragmentoPrincipal(smiles);
  if (!sm || sm.length > MAX_SMILES) return null;
  let m;
  try { m = OCL.Molecule.fromSmiles(sm); m.inventCoordinates(); } catch { return null; }
  const n = m.getAllAtoms();
  if (!n) return null;
  const bl = m.getAverageBondLength() || 1;
  let e = '';
  const c = [], h = [], q = [];
  let px = 0, py = 0;
  for (let i = 0; i < n; i++) {
    e += m.getAtomLabel(i);
    const x = Math.round((m.getAtomX(i) / bl) * 10), y = Math.round((m.getAtomY(i) / bl) * 10);
    c.push(x - px, y - py);
    px = x; py = y;
    h.push(m.getImplicitHydrogens(i));
    q.push(m.getAtomCharge(i));
  }
  const b = [];
  for (let j = 0; j < m.getAllBonds(); j++) b.push(m.getBondAtom(0, j), m.getBondAtom(1, j), m.getBondOrder(j));
  const out = { e, c, b };
  if (h.some(Boolean)) out.h = h;
  if (q.some(Boolean)) out.q = q;
  return out;
}

export function gerarEstruturas(dir = DIR_CATALOGO) {
  const saida = path.join(dir, '2d');
  fs.mkdirSync(saida, { recursive: true });
  for (const a of fs.readdirSync(saida)) if (/^\d+\.json$/.test(a)) fs.rmSync(path.join(saida, a));
  let total = 0, com = 0;
  for (const a of fs.readdirSync(path.join(dir, 'p')).filter((x) => /^\d+\.json$/.test(x)).sort()) {
    const pac = JSON.parse(fs.readFileSync(path.join(dir, 'p', a), 'utf8'));
    const mol = {};
    for (const f of pac.fichas) {
      total++;
      const m = coordenadas2d(f.estrutura?.smiles);
      if (m) { mol[f.id] = m; com++; }
    }
    fs.writeFileSync(path.join(saida, a), JSON.stringify({ v: 1, pacote: pac.pacote, fonte: 'pubchem', escala: 10, mol }));
  }
  return { total, com };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = gerarEstruturas(process.argv[2] ? path.resolve(process.argv[2]) : DIR_CATALOGO);
  console.log(`estruturas 2D: ${r.com} de ${r.total}`);
}
