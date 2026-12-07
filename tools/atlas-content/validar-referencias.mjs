/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Reconfere (com curl) os URLs do índice de validação do sistema nervoso e imprime os que falharam.
// Cada item tem `checks`: { url, textos[], prova, json?, bruto?, topicos? } (json = pede JSON; bruto = não descarta <script>, para páginas que guardam o texto em JSON embutido). A resposta precisa ser 2xx/3xx e conter TODOS os textos
// (sem diferenciar maiúsculas, aspas curvas nem espaços). Item sem checks, ou com algum check falho, fica 'nao-verificado'.
// Entrada/saída: docs/atlas-conteudo/referencias/nervoso-referencias.json
// Uso: node tools/atlas-content/validar-referencias.mjs [--gravar] [--id=B03]
//   --gravar  atualiza `verificado`, `licenca.confirmada` e `topicos[].confirmado` no JSON
//   (sem --gravar só imprime; código de saída 1 se algum item falhou)
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const ARQ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'atlas-conteudo', 'referencias', 'nervoso-referencias.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) LAIFT-validador-referencias';
const LISTAS = ['lista_A_abertas_reutilizaveis', 'lista_B_conferencia', 'candidatas_A_nao_reutilizaveis_ou_pendentes'];
const PARALELO = 5;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const args = process.argv.slice(2);
const gravar = args.includes('--gravar');
const soId = (args.find((a) => a.startsWith('--id=')) || '').slice(5);
const hoje = new Date().toISOString().slice(0, 10);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const limpar = (s, bruto = false) => (bruto ? s : s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' '))
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\\//g, '/')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ')
  .replace(/\s+/g, ' ').toLowerCase();

let ativos = 0;
const fila = [];
const vaga = () => new Promise((ok) => { const t = () => (ativos < PARALELO ? (ativos++, ok()) : fila.push(t)); t(); });
const libera = () => { ativos--; fila.shift()?.(); };

async function baixar(url, json, bruto) {
  await vaga();
  const dir = mkdtempSync(join(tmpdir(), 'ref-'));
  const arq = join(dir, 'corpo');
  try {
    let http = 0;
    for (let t = 0; t < 4; t++) {
      try {
        const extra = json ? ['-H', 'Accept: application/json'] : [];
        const { stdout } = await run('curl', ['-sL', '-m', '60', '-A', UA, ...extra, '-o', arq, '-w', '%{http_code}', url]);
        http = Number(stdout.trim()) || 0;
      } catch { http = 0; }
      if (http && http !== 429 && http < 500) break;
      await espera(1500 * (t + 1));
    }
    let corpo = '';
    try { corpo = limpar(readFileSync(arq, 'utf8'), bruto); } catch { /* sem corpo */ }
    return { http, corpo };
  } finally { rmSync(dir, { recursive: true, force: true }); libera(); }
}

const cache = new Map();
const obter = (url, json, bruto) => { const k = `${json ? 'J' : 'H'}${bruto ? 'B' : ''} ${url}`; if (!cache.has(k)) cache.set(k, baixar(url, json, bruto)); return cache.get(k); };

async function conferirCheck(c) {
  const r = await obter(c.url, c.json, c.bruto);
  const faltando = (c.textos || []).filter((t) => !r.corpo.includes(limpar(t)));
  const ok = r.http >= 200 && r.http < 400 && faltando.length === 0 && (c.textos || []).length > 0;
  return { url: c.url, prova: c.prova, http: r.http, ok, faltando };
}

async function conferirItem(item) {
  const res = await Promise.all((item.checks || []).map(conferirCheck));
  const ok = res.length > 0 && res.every((r) => r.ok);
  const topicos = Object.fromEntries(Object.entries(item.topicos || {}).map(([k, v]) => {
    const rel = (item.checks || []).map((c, i) => [c, res[i]]).filter(([c]) => (c.topicos || []).includes(k));
    return [k, { ...v, confirmado: rel.length > 0 && rel.every(([, r]) => r.ok) }];
  }));
  const prLic = (item.checks || []).map((c, i) => [c, res[i]]).filter(([c]) => c.prova === 'licenca');
  const licenca = { ...item.licenca, confirmada: prLic.length > 0 && prLic.every(([, r]) => r.ok) };
  const verificado = {
    data: hoje, metodo: ok ? 'curl' : 'nao-verificado', http: res[0]?.http ?? null,
    checks: res.map(({ url, prova, http, ok: o }) => ({ url, prova, http, ok: o })),
  };
  return { novo: { ...item, topicos, licenca, verificado }, res, ok };
}

const doc = JSON.parse(readFileSync(ARQ, 'utf8'));
const saida = { ...doc };
const falhas = [];
const resumo = {};
for (const lista of LISTAS) {
  const itens = doc[lista] || [];
  const novos = await Promise.all(itens.map(async (it) => (soId && it.id !== soId ? { novo: it, res: [], ok: true, pulado: true } : conferirItem(it))));
  saida[lista] = novos.map((n) => n.novo);
  resumo[lista] = { total: itens.length, verificadas: novos.filter((n) => !n.pulado && n.ok).length };
  novos.forEach((n, i) => {
    if (n.pulado || n.ok) return;
    const it = itens[i];
    if (!(it.checks || []).length) falhas.push(`${it.id} | ${it.titulo} | sem checks (nao-verificado)`);
    n.res.filter((r) => !r.ok).forEach((r) => falhas.push(`${it.id} | ${it.titulo} | HTTP ${r.http} | ${r.url}${r.faltando.length ? ` | texto ausente: ${r.faltando.join(' ; ')}` : ''}`));
  });
}
if (gravar) writeFileSync(ARQ, JSON.stringify({ ...saida, validado_em: hoje }, null, 2) + '\n');
console.log(JSON.stringify(resumo, null, 2));
console.log(falhas.length ? `\nFALHARAM (${falhas.length}):\n${falhas.join('\n')}` : '\nTodos os checks passaram.');
if (falhas.length) process.exitCode = 1;
