#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * traduzir-proteinas.mjs — nomes das proteínas (UniProt, em inglês) em português do Brasil, para a tela do Atlas.
 * Tradução por IA (Cloudflare Workers AI, modelo @cf/openai/gpt-oss-120b) em lotes, com regras de nomenclatura
 * bioquímica; o resultado fica em proteinas-pt.json com status "gerado automaticamente" (fila de revisão do conselho).
 * Só o nome em inglês vai ao modelo (dado público do UniProt). Retomável: o que já está no arquivo não é pedido de novo.
 * Variáveis: CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_AI_TOKEN (no ambiente da sessão o proxy injeta o token).
 * Uso: NODE_USE_ENV_PROXY=1 node tools/atlas-content/traduzir-proteinas.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAIDA as RECEPTOMA } from './receptoma.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const ARQ = path.join(AQUI, 'proteinas-pt.json');
const MODELO = '@cf/openai/gpt-oss-120b';
const LOTE = 40;
const SISTEMA = 'Você é tradutor técnico de bioquímica para português do Brasil. Traduza nomes de proteínas humanas seguindo a ' +
  'nomenclatura dos livros brasileiros (Lehninger, Guyton, Rang & Dale): acentos corretos e grafia brasileira ("catiônico", ' +
  '"proteico"), siglas, números e símbolos de genes mantidos (ex.: "receptor D2 de dopamina", "receptor beta-1 adrenérgico", ' +
  '"prostaglandina-endoperóxido sintase 1", "citocromo P450 3A4"). Não invente siglas novas. Responda SOMENTE um objeto JSON ' +
  '{"id": "nome em português"} com todos os ids recebidos.';

/** Normaliza a saída do modelo: hífens especiais, grafia europeia, espaços, inicial minúscula (exceto sigla). */
export function normalizar(t) {
  let s = String(t || '').replace(/[‐-–−]/g, '-').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const pares = [[/catiónic/g, 'catiônic'], [/aniónic/g, 'aniônic'], [/iónic/g, 'iônic'], [/protéic/g, 'proteic'], [/génic/g, 'gênic'], [/ómic/g, 'ômic'], [/interferão/g, 'interferon'], [/oxygenas/g, 'oxigenas'], [/cadherin/g, 'caderin'], [/protocaderin/g, 'protocaderin'],
    [/quinase (tirosina|serina\/treonina|serina-treonina)/g, '$1 quinase'], [/lipoxigenase (\d+)-aracídica/g, 'araquidonato $1-lipoxigenase'],
    [/lipoxigenase (\d+[A-Z]?)-aracídica/g, 'araquidonato $1-lipoxigenase'], [/aracídic[oa]/g, 'araquidônico'], [/ de não-receptor/g, ' não receptora'],
    [/ sem receptor\b/g, ' não receptora'], [/glutationa S-transferase/g, 'glutationa S-transferase'], [/\bfator de elongação\b/g, 'fator de alongamento'],
    [/receptor Toll-like/g, 'receptor do tipo Toll'], [/tipo-?(\d+)-like/g, 'semelhante ao tipo $1'], [/([\p{L}\d]+)-like/gu, 'semelhante a $1']];
  for (const [a, b] of pares) s = s.replace(a, b);
  if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]/.test(s)) s = s[0].toLowerCase() + s.slice(1);
  return s;
}

/** Nomes únicos a traduzir: receptoma (n) e alvos da ponte (n), quando existirem. */
export function nomesParaTraduzir(dirAtlas = path.dirname(RECEPTOMA)) {
  const s = new Set();
  const rec = JSON.parse(fs.readFileSync(RECEPTOMA, 'utf8'));
  for (const i of rec.itens) if (i.n) s.add(i.n);
  const p = path.join(dirAtlas, 'ponte.json');
  if (fs.existsSync(p)) for (const a of JSON.parse(fs.readFileSync(p, 'utf8')).alvos) if (a.n) s.add(a.n);
  return [...s].sort();
}

async function traduzirLote(nomes, { conta, token }) {
  const entrada = Object.fromEntries(nomes.map((n, i) => [String(i + 1), n]));
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${conta}/ai/run/${MODELO}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ input: [{ role: 'system', content: SISTEMA }, { role: 'user', content: JSON.stringify(entrada) }], reasoning: { effort: 'low' } })
  });
  if (!r.ok) throw new Error(`Workers AI: HTTP ${r.status}`);
  const j = await r.json();
  const txt = (j.result?.output || []).filter((x) => x.type === 'message').flatMap((x) => x.content.map((c) => c.text)).join('');
  const obj = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
  const out = {};
  nomes.forEach((n, i) => { const t = obj[String(i + 1)]; if (typeof t === 'string' && t.trim()) out[n] = normalizar(t); });
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const conta = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_AI_TOKEN || 'x';
  if (!conta) { console.error('Falta CLOUDFLARE_ACCOUNT_ID'); process.exit(1); }
  const atual = fs.existsSync(ARQ) ? JSON.parse(fs.readFileSync(ARQ, 'utf8')) : { nomes: {} };
  const faltam = nomesParaTraduzir().filter((n) => !atual.nomes[n]);
  console.log(`a traduzir: ${faltam.length}`);
  for (let i = 0; i < faltam.length; i += LOTE) {
    const grupo = faltam.slice(i, i + LOTE);
    for (let t = 0; t < 3; t++) {
      try { Object.assign(atual.nomes, await traduzirLote(grupo, { conta, token })); break; } catch (e) { console.warn(`lote ${i}: ${e.message}; tentativa ${t + 1}`); }
    }
    const saida = { descricao: 'Nomes das proteínas em português do Brasil (UniProt → PT). Tradução por IA (Cloudflare Workers AI, gpt-oss-120b) com regras de nomenclatura; passa pela revisão do conselho.', status: 'gerado automaticamente', modelo: MODELO, nomes: Object.fromEntries(Object.entries(atual.nomes).sort()) };
    fs.writeFileSync(ARQ, JSON.stringify(saida, null, 1) + '\n');
    process.stdout.write(`${Math.min(i + LOTE, faltam.length)}/${faltam.length}\r`);
  }
  console.log(`\ntraduzidos: ${Object.keys(atual.nomes).length}`);
}
