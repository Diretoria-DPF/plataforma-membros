#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Consulta a base de conhecimento de química (conhecimento/quimica.kb.json.gz). Uso da máquina (agentes, testes,
 * conferência); não vai para o site.
 *
 *   node tools/conhecimento/consultar.mjs ferro              busca pelo índice (nome, símbolo, fórmula, sinônimo)
 *   node tools/conhecimento/consultar.mjs --mistura Na água   eventos de mistura que citam os dois termos
 *   node tools/conhecimento/consultar.mjs --resumo            contagem de cada coleção
 *
 * Também exporta carregar() e buscar() para uso em outros scripts.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ARQ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'conhecimento', 'quimica.kb.json.gz');
const norm = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

let cache = null;
export function carregar() {
  if (!cache) cache = JSON.parse(zlib.gunzipSync(fs.readFileSync(ARQ)).toString('utf8'));
  return cache;
}

function registro(kb, tipo, id) {
  if (tipo === 'elemento') return kb.elementos[id - 1];
  if (tipo === 'grupo') return kb.grupos.find((g) => g.id === id);
  if (tipo === 'evento') return kb.eventos.find((e) => e.id === id);
  if (tipo === 'reacao') return kb.reacoes.lista.find((r) => r.id === id);
  if (tipo === 'especie') return kb.bancada.especies[id];
  if (tipo === 'processo') return kb.processos.find((p) => p.id === id);
  return null;
}

/** Busca exata no índice; sem resultado, busca por trecho nos termos do índice. */
export function buscar(termo) {
  const kb = carregar();
  const k = norm(termo);
  let alvos = kb.indice[k] || [];
  if (!alvos.length) alvos = Object.entries(kb.indice).filter(([t]) => t.includes(k)).flatMap(([, v]) => v).slice(0, 20);
  const vistos = new Set();
  return alvos.filter(([t, id]) => !vistos.has(t + id) && vistos.add(t + id)).map(([tipo, id]) => ({ tipo, id, dados: registro(kb, tipo, id) }));
}

export function mistura(a, b) {
  const kb = carregar();
  const [x, y] = [norm(a), norm(b)];
  const elemento = (t) => kb.elementos.find((e) => norm(e.s) === t || norm(e.pt) === t);
  const classes = (t) => { const e = elemento(t); return e ? [t, norm(e.c), norm(e.pt), e.c.includes('metal') && !e.c.includes('não') ? 'metal' : ''] : [t]; };
  const casa = (lado, cl) => lado.some((txt) => cl.some((c) => c && norm(txt).includes(c)));
  const [cx, cy] = [classes(x), classes(y)];
  return kb.eventos.filter((e) => (casa(e.a, cx) && casa(e.b, cy)) || (casa(e.a, cy) && casa(e.b, cx)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const kb = carregar();
  if (args[0] === '--resumo' || !args.length) {
    console.log(JSON.stringify({ elementos: kb.elementos.length, grupos: kb.grupos.length, eventos: kb.eventos.length, reacoes: kb.reacoes.lista.length, especiesDaBancada: Object.keys(kb.bancada.especies).length, rotas: kb.bancada.rotas.length, sinteses: Object.keys(kb.sinteses).length, processos: kb.processos.length, ensaios: kb.ensaios.ensaios.length, termosNoIndice: Object.keys(kb.indice).length }, null, 1));
  } else if (args[0] === '--mistura') {
    console.log(JSON.stringify(mistura(args[1], args[2]), null, 1));
  } else {
    console.log(JSON.stringify(buscar(args.join(' ')), null, 1));
  }
}
