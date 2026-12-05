#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * auditoria-ossos.mjs — confere o esqueleto do Atlas contra a contagem clássica do adulto: 206 ossos
 * (Gray's Anatomy, 42ª ed.; Moore, Clinically Oriented Anatomy; Terminologia Anatomica 2ª ed., FIPAT 2019).
 * Axial 80 = crânio 22 (8 neurocrânio + 14 viscerocrânio) + ossículos 6 + hioide 1 + coluna 26 (7 C, 12 T, 5 L, sacro, cóccix)
 *          + tórax 25 (24 costelas + esterno);
 * Apendicular 126 = membros superiores 64 + membros inferiores 62.
 * O esterno vem no 3D em 3 peças (manúbrio, corpo, processo xifoide) e conta como 1 osso; sesamoides além das patelas,
 * dentes, cartilagens e seios/células aéreas são estruturas do sistema, mas não entram nos 206.
 * Uso: node tools/atlas-content/auditoria-ossos.mjs  (sai com 1 se faltar ou sobrar osso)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const ESTRUTURAS = path.resolve(AQUI, '..', '..', 'frontend', 'modulos', 'anatomia-3d', 'data', 'atlas', 'generated', 'structures.json');

const par = (n) => [n, 2];
const dedos = ['first', 'second', 'third', 'fourth', 'fifth'];
/** [nome em inglês no 3D, quantidade esperada] por grupo. */
export const CANONE = {
  'crânio': [['Frontal bone', 1], par('Parietal bone'), ['Occipital bone', 1], par('Temporal bone'), ['Sphenoid bone', 1], ['Ethmoid bone', 1],
    par('Nasal bone'), par('Maxilla'), par('Zygomatic bone'), par('Palatine bone'), par('Lacrimal bone'), par('Inferior nasal concha bone'), ['Vomer', 1], ['Mandible', 1]],
  'ossículos da audição': [par('Malleus'), par('Incus'), par('Stapes')],
  'hioide': [['Hyoid bone', 1]],
  'coluna vertebral': [['Atlas (C1)', 1], ['Axis (C2)', 1], ...[3, 4, 5, 6, 7].map((i) => [`Vertebra C${i}`, 1]),
    ...Array.from({ length: 12 }, (_, i) => [`Vertebra T${i + 1}`, 1]), ...[1, 2, 3, 4, 5].map((i) => [`Vertebra L${i}`, 1]), ['Sacrum', 1], ['Coccyx', 1]],
  'tórax': [...['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'].map((o) => par(`${o} rib`)), ['Esterno (manúbrio + corpo + xifoide)', 1]],
  'membros superiores': [par('Clavicle'), par('Scapula'), par('Humerus'), par('Radius'), par('Ulna'),
    ...['Scaphoid', 'Lunate', 'Triquetrum', 'Pisiform', 'Trapezium', 'Trapezoid', 'Capitate', 'Hamate'].map((b) => par(`${b} bone`)),
    ...dedos.map((d) => par(`${d[0].toUpperCase() + d.slice(1)} metacarpal bone`)),
    ...dedos.map((d) => par(`Proximal phalanx of ${d} finger of hand`)), ...dedos.slice(1).map((d) => par(`Middle phalanx of ${d} finger of hand`)),
    ...dedos.map((d) => par(`Distal phalanx of ${d} finger of hand`))],
  'membros inferiores': [par('Hip bone'), par('Femur'), par('Patella'), par('Tibia'), par('Fibula'), par('Talus'), par('Calcaneus'), par('Navicular bone'),
    par('Cuboid bone'), par('Medial cuneiform bone'), par('Intermediate cuneiform bone'), par('Lateral cuneiform bone'),
    ...dedos.map((d) => par(`${d[0].toUpperCase() + d.slice(1)} metatarsal bone`)),
    ...dedos.map((d) => par(`Proximal phalanx of ${d} finger of foot`)), ...dedos.slice(1).map((d) => par(`Middle phalanx of ${d} finger of foot`)),
    ...dedos.map((d) => par(`Distal phalanx of ${d} finger of foot`))]
};
const ESTERNO = ['Manubrium of sternum', 'Body of sternum', 'Xiphoid process'];

export function auditar(estruturas) {
  const conta = new Map();
  for (const e of estruturas) if (e.system === 'esqueletico') conta.set(e.englishName, (conta.get(e.englishName) || 0) + 1);
  const grupos = {};
  const problemas = [];
  let total = 0;
  for (const [g, lista] of Object.entries(CANONE)) {
    let n = 0;
    for (const [nome, esperado] of lista) {
      const achado = nome.startsWith('Esterno') ? (ESTERNO.every((p) => conta.get(p)) ? 1 : 0) : (conta.get(nome) || 0);
      if (achado !== esperado) problemas.push(`${g}: ${nome} — esperado ${esperado}, no 3D ${achado}`);
      n += Math.min(achado, esperado);
    }
    grupos[g] = n;
    total += n;
  }
  const canonicos = new Set(Object.values(CANONE).flat().map(([n]) => n).concat(ESTERNO));
  const fora = [...conta.entries()].filter(([n]) => !canonicos.has(n)).map(([n, q]) => `${n} (${q})`);
  return { total, grupos, problemas, fora, axial: grupos['crânio'] + grupos['ossículos da audição'] + grupos.hioide + grupos['coluna vertebral'] + grupos['tórax'], apendicular: grupos['membros superiores'] + grupos['membros inferiores'] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = JSON.parse(fs.readFileSync(ESTRUTURAS, 'utf8'));
  const r = auditar(Array.isArray(s) ? s : s.structures || Object.values(s));
  console.log(`ossos: ${r.total}/206 (axial ${r.axial}/80, apendicular ${r.apendicular}/126)`);
  console.log(Object.entries(r.grupos).map(([g, n]) => `  ${g}: ${n}`).join('\n'));
  if (r.problemas.length) console.log('problemas:\n  ' + r.problemas.join('\n  '));
  console.log(`no sistema esquelético, fora dos 206: ${r.fora.join('; ')}`);
  if (r.total !== 206) process.exitCode = 1;
}
