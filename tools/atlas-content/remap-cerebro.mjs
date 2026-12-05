/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * remap-cerebro.mjs — troca, no conteúdo do Atlas, as estruturas do encéfalo e da medula do Z-Anatomy retiradas por
 * licença (05/12/2026) pelo equivalente do 3D atual (cerebro-allen.json): encéfalo do Allen (za:allen-*) e medula do HRA.
 * Mantém o lado, tira repetidos das listas, tira dos distratores o que virou resposta certa e grava os apelidos em
 * sid-aliases.json para links antigos. Idempotente.
 *
 * Uso: node tools/atlas-content/remap-cerebro.mjs --medula <sid da medula do HRA>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(AQUI, '../../frontend/modulos/anatomia-3d/data/atlas');
const ler = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export function tabela(mapa, medula, existe) {
  const t = new Map();
  for (const [antigo, novo] of Object.entries(mapa.allen)) {
    for (const lado of ['l', 'r']) t.set(`za:${antigo}-${lado}`, `za:allen-${novo}-${lado}`);
    t.set(`za:${antigo}`, `za:allen-${novo}-l`);
  }
  if (medula) for (const antigo of mapa.medula) for (const suf of ['', '-l', '-r']) t.set(`za:${antigo}${suf}`, medula);
  for (const [a, n] of t) if (existe.has(a) || !existe.has(n)) t.delete(a); // só troca o que sumiu e tem destino
  return t;
}

function trocar(v, t) {
  if (typeof v === 'string') return t.get(v) || v;
  if (Array.isArray(v)) {
    const out = v.map((x) => trocar(x, t));
    return out.every((x) => typeof x === 'string') ? [...new Set(out)] : out;
  }
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = trocar(x, t);
    if (Array.isArray(o.distractorSids)) {
      const certas = new Set([o.correctSid, ...(o.correctSids || [])].filter(Boolean));
      o.distractorSids = o.distractorSids.filter((s) => !certas.has(s));
    }
    return o;
  }
  return v;
}

function main() {
  const i = process.argv.indexOf('--medula');
  const medula = i > 0 ? process.argv[i + 1] : null;
  const existe = new Set(ler(path.join(DATA, 'generated', 'structures.json')).map((e) => e.sid));
  if (medula && !existe.has(medula)) throw new Error(`medula inexistente no 3D: ${medula}`);
  const t = tabela(ler(path.join(AQUI, 'cerebro-allen.json')), medula, existe);
  const arquivos = ['quiz-cases.json', 'compounds.json', 'trilhas.json', 'processes.json']
    .concat(fs.readdirSync(path.join(DATA, 'content')).filter((f) => f.endsWith('.json')).map((f) => `content/${f}`))
    .concat(fs.readdirSync(path.join(DATA, 'scenarios')).filter((f) => f.endsWith('.json')).map((f) => `scenarios/${f}`));
  let total = 0;
  for (const f of arquivos) {
    const p = path.join(DATA, f);
    const antes = fs.readFileSync(p, 'utf8');
    // Troca só o texto dos identificadores (mantém a formatação); reescreve o JSON só se surgirem repetidos.
    // Fichas (content/) da medula não trocam: um trato ou núcleo não vira "segmento da medula"; ficam na lista sem 3D.
    const ficha = f.startsWith('content/');
    let novo = antes.replace(/"(za:[a-z0-9-]+)"/g, (m, sid) => (t.has(sid) && !(ficha && !t.get(sid).startsWith('za:allen-')) ? `"${t.get(sid)}"` : m));
    if (novo === antes) continue;
    const obj = JSON.parse(novo);
    const limpo = trocar(obj, new Map());
    if (JSON.stringify(limpo) !== JSON.stringify(obj)) {
      const recuo = (antes.match(/\n( +)\S/) || [, '  '])[1].length;
      novo = JSON.stringify(limpo, null, recuo) + '\n';
    }
    fs.writeFileSync(p, novo); total++; console.log(`atualizado: ${f}`);
  }
  const pa = path.join(DATA, 'sid-aliases.json');
  const al = ler(pa);
  for (const [a, n] of t) if (n.startsWith('za:allen-')) al[a] = n; // medula: sem apelido (as fichas antigas continuam valendo)
  for (const [a, n] of Object.entries(al)) if (t.has(a) && !n.startsWith('za:allen-')) delete al[a];
  fs.writeFileSync(pa, JSON.stringify(Object.fromEntries(Object.entries(al).sort(([a], [b]) => a.localeCompare(b))), null, 2) + '\n');
  console.log(`${[...t.values()].filter((n) => n.startsWith('za:allen-')).length} apelidos; ${total} arquivo(s) de conteúdo atualizados.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
