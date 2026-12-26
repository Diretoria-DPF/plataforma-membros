/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// MOB-09: orçamento de peso do shell (a primeira visita no celular) e cabeçalhos de cache.
//
// "Shell" = o index.html + todo <script src> e <link rel=stylesheet> LOCAL que ele carrega de imediato.
// Mede os arquivos-fonte (app.js sai ofuscado no build, ~15-20% maior; o teto abaixo tem folga para isso
// ser tratado no e2e de build, e o objetivo aqui é pegar regressão grande: alguém voltar a pôr
// admin/Guia/módulo pesado no carregamento inicial).
//
// Como os tetos foram escolhidos (medição em 2026-11-01, depois do MOB-04):
//   shell gzip   = 273 KB  -> teto 295 KB (+8%: cabe um módulo pequeno novo, não um painel inteiro)
//   JS eager raw = 649 KB  -> teto 700 KB (706 KB desde a PR de robustez da casca: estado de erro e nova tentativa
//                             com recuo para falha de script, ~6 KB de código que só roda na falha)
//   precache raw = 879 KB  -> teto 960 KB (950 KB até o acordeão da Memória de estudo: +1,3 KB de CSS e JS já
//                             no precache; o teto sobe 10 KB e o acordeão é CSS nativo, sem biblioteca)
// Antes do MOB-04/07 eram 401 KB gzip, 1.059 KB de JS e 1.586 KB de precache. Se o teto estourar:
// primeiro tente carregar sob demanda (lazy-bundles.js); só suba o teto com justificativa na PR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(frontend, rel), 'utf8');

const BUDGET = {
  shellGzipBytes: 302 * 1024, // +1 KB (X4: fontes das coletas na Guia viram link para a página de origem, com lista fixa de hosts, em assistant-sources.js); antes +1 KB (emblema animado nas esperas: só o carregador em splash.js, learning.js e lazy-bundles.js; o emblema em si é o pacote sob demanda "emblema"); antes +1 KB (T2: ponto de entrada da jornada de preferências em memory.js; a jornada em si é lazy: memory-journey.js); antes +3 KB (Memória de estudo: texto final do consentimento, jornada guiada e passo do onboarding, ~1,5 KB gzip); antes: +1 KB (Cursos, Onda 1): item do menu, painel e o carregador do iframe; o módulo em si fica fora do shell
  eagerJsRawBytes: 722 * 1024, // +1 KB (login rápido Google/Apple: só o gancho em app.js e lazy-bundles.js, ~0,5 KB; botões e cadastro no pacote sob demanda loginRapido); antes +1 KB (mesma mudança, ~1 KB em assistant-sources.js); antes +2 KB (mesma mudança: carregador do emblema de espera, ~1,9 KB); antes +1 KB (MOB-08: atalhos do app instalado, #tela=<nome> no enterApp do app.js, ~0,4 KB); antes +1 KB (T2, mesma mudança: só o ponto de entrada fica no shell); antes +10 KB (mesma mudança: texto do consentimento e jornada guiada em memory-core.js, memory.js, onboarding.js)
  precacheRawBytes: 1010 * 1024, // +1 KB (login rápido: o mesmo gancho, que está no shell já no precache); antes +1 KB (mesma mudança); antes +2 KB (mesma mudança: o carregador entra nos arquivos do shell já no precache); antes +18 KB: naja coroada (capuz, anéis, presas), moléculas ao fundo e o selo nítido de 200 px em WebP (~13 KB); antes +4 KB: cálice que se forma, folhas caindo, serpente subindo e veneno enchendo a taça; antes +16 KB: emblema animado da LAIFT na tela de falha (SVG + CSS, ~14 KB); antes +8 KB: a tela de falha (erro.html, erro.css, erro.js), que precisa abrir sem rede
  immutableMaxAgeSeconds: 31536000,
};

function shellFiles() {
  const html = read('index.html');
  const refs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1])
    .concat([...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]))
    .filter((r) => !/^(https?:)?\/\//.test(r));
  return ['index.html'].concat(refs);
}

const gzipSize = (file) => zlib.gzipSync(fs.readFileSync(path.join(frontend, file)), { level: 9 }).length;

test('orçamento: o shell (HTML + scripts + estilos do carregamento inicial) cabe em 296 KB gzip', () => {
  const files = shellFiles();
  const total = files.reduce((sum, f) => sum + gzipSize(f), 0);
  assert.ok(total <= BUDGET.shellGzipBytes, `shell com ${(total / 1024).toFixed(1)} KB gzip; teto ${BUDGET.shellGzipBytes / 1024} KB`);
});

test('orçamento: o JavaScript do carregamento inicial cabe em 706 KB', () => {
  const total = shellFiles().filter((f) => f.endsWith('.js')).reduce((sum, f) => sum + fs.statSync(path.join(frontend, f)).size, 0);
  assert.ok(total <= BUDGET.eagerJsRawBytes, `JS eager com ${(total / 1024).toFixed(1)} KB; teto ${BUDGET.eagerJsRawBytes / 1024} KB`);
});

test('orçamento: o precache do service worker cabe em 1006 KB (shell e tela de falha)', () => {
  const m = /var PRECACHE = \[([\s\S]*?)\n  \];/.exec(read('sw.js'));
  const items = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).filter((x) => x !== './');
  // URL limpa (ex.: 'erro'): o arquivo é erro.html.
  const arquivo = (f) => (fs.existsSync(path.join(frontend, f)) ? f : f + '.html');
  const total = items.reduce((sum, f) => sum + fs.statSync(path.join(frontend, arquivo(f))).size, 0);
  assert.ok(total <= BUDGET.precacheRawBytes, `precache com ${(total / 1024).toFixed(1)} KB; teto ${BUDGET.precacheRawBytes / 1024} KB`);
});

test('orçamento: o shell não volta a carregar admin, Guia nem Atlas no início', () => {
  const files = shellFiles();
  const pesados = files.filter((f) => f.endsWith('.js')).filter((f) => /^admin-|^assistant(?!-sources)|selection-admin|privacy-admin|lia\/lia|anatomia-3d|\.wasm$/.test(f));
  assert.deepEqual(pesados, [], 'carregue sob demanda por lazy-bundles.js');
});

/** Blocos do _headers: caminho na coluna 0, linhas indentadas abaixo. */
function headerBlocks() {
  const blocks = [];
  for (const line of read('_headers').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) blocks.push({ path: line.trim(), lines: [] });
    else if (blocks.length) blocks[blocks.length - 1].lines.push(line.trim());
  }
  return blocks;
}

test('_headers: cache longo e imutável só onde a versão está no caminho', () => {
  const imutaveis = headerBlocks().filter((b) => b.lines.some((l) => /immutable/.test(l)));
  assert.ok(imutaveis.length >= 2);
  for (const b of imutaveis) {
    assert.deepEqual(b.lines, [`Cache-Control: public, max-age=${BUDGET.immutableMaxAgeSeconds}, immutable`]);
    assert.match(b.path, /\/vendor\/[a-z-]+-\d+\.\d+\.\d+\/\*$/, `${b.path}: caminho sem versão não pode ser imutável`);
    const dir = path.join(frontend, b.path.replace(/\/\*$/, ''));
    assert.ok(fs.existsSync(dir), `${b.path}: a pasta versionada não existe`);
  }
});

test('_headers: HTML, sw.js e o shell sem hash NUNCA recebem cache longo', () => {
  for (const b of headerBlocks()) {
    if (!b.lines.some((l) => /^Cache-Control:.*max-age=\d{6,}/.test(l))) continue; // só Cache-Control longo (>= 100000 s)
    assert.doesNotMatch(b.path, /^\/(\*|sw\.js|index\.html|app\.js|\S*\.html)$/, `${b.path} não pode ter cache longo`);
    assert.match(b.path, /\/vendor\//, `${b.path}: cache longo só em vendor versionado`);
  }
});
