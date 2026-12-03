/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// SRI do RDKit_minimal.wasm (docs/LAB_ESTUDIO_WASM_SRI.md, caminho 2): o Estúdio instancia o .wasm só com bytes
// buscados com `integrity` (o navegador confere o sha384). Aqui: o contrato de window.LAIFT_RDKIT_OPCOES, e o hash
// conferido contra o pacote do npm quando o espelho do e2e está instalado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUDIO = path.join(DIR, 'modulos/laboratorio/studio');
const loaderSrc = fs.readFileSync(path.join(STUDIO, 'studio-loader.js'), 'utf8');

function carregarLoader() {
  const win = {
    document: { querySelector: () => null, querySelectorAll: () => [], head: { appendChild() {} }, createElement: () => ({}) },
    console: { warn() {}, info() {}, log() {} },
  };
  win.window = win;
  vm.runInNewContext(loaderSrc, Object.assign(win, { setInterval, clearInterval, setTimeout, clearTimeout, Promise, Object }));
  return win;
}

test('loader expõe as opções do RDKit com o .wasm da mesma versão e com SRI sha384', () => {
  const w = carregarLoader();
  assert.equal(typeof w.LAIFT_RDKIT_OPCOES, 'function');
  assert.match(w.LAIFT_RDKIT_WASM.integrity, /^sha384-[A-Za-z0-9+/]{64}$/);
  assert.equal(w.LAIFT_RDKIT_WASM.url, w.LAIFT_RDKIT_DIST + 'RDKit_minimal.wasm');
  const op = w.LAIFT_RDKIT_OPCOES();
  assert.equal(op.locateFile('RDKit_minimal.wasm'), w.LAIFT_RDKIT_DIST + 'RDKit_minimal.wasm');
  assert.equal(typeof op.instantiateWasm, 'function');
});

test('instantiateWasm busca com integrity, cors e sem credenciais, e instancia só os bytes recebidos', async () => {
  const w = carregarLoader();
  const pedidos = [];
  const bytes = new ArrayBuffer(8);
  let recebido = null;
  const feito = new Promise((resolve) => {
    const op = w.LAIFT_RDKIT_OPCOES({
      fetch: (u, o) => { pedidos.push([u, o]); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(bytes) }); },
      WebAssembly: { instantiate: (b, imp) => { assert.equal(b, bytes); assert.deepEqual(imp, { env: 1 }); return Promise.resolve({ instance: 'I', module: 'M' }); } },
    });
    assert.equal(JSON.stringify(op.instantiateWasm({ env: 1 }, (i, m) => { recebido = [i, m]; resolve(); })), '{}');
  });
  await feito;
  assert.deepEqual(recebido, ['I', 'M']);
  assert.equal(pedidos[0][0], w.LAIFT_RDKIT_WASM.url);
  assert.equal(pedidos[0][1].integrity, w.LAIFT_RDKIT_WASM.integrity);
  assert.equal(pedidos[0][1].mode, 'cors');
  assert.equal(pedidos[0][1].credentials, 'omit');
});

test('integridade recusada (fetch rejeita) ou HTTP de erro: não instancia e avisa', async () => {
  const w = carregarLoader();
  for (const fetchFalho of [() => Promise.reject(new TypeError('Failed integrity metadata check')), () => Promise.resolve({ ok: false, status: 404 })]) {
    let instanciou = false;
    const aviso = await new Promise((resolve) => {
      w.LAIFT_RDKIT_OPCOES({
        fetch: fetchFalho,
        WebAssembly: { instantiate: () => { instanciou = true; return Promise.resolve({}); } },
        avisar: resolve,
      }).instantiateWasm({}, () => { instanciou = true; });
    });
    assert.match(aviso, /\.wasm recusado/);
    assert.equal(instanciou, false);
  }
});

test('studio.js inicia o RDKit sempre com LAIFT_RDKIT_OPCOES (nenhum locateFile solto sem o SRI do .wasm)', () => {
  const studio = fs.readFileSync(path.join(STUDIO, 'studio.js'), 'utf8');
  assert.equal((studio.match(/initRDKitModule\(window\.LAIFT_RDKIT_OPCOES\(\)\)|initFn\(window\.LAIFT_RDKIT_OPCOES\(\)\)/g) || []).length, 2);
  assert.doesNotMatch(studio, /locateFile:\s*function/);
});

test('o hash do .wasm bate com o pacote do npm (quando o espelho do e2e estiver instalado)', (t) => {
  const wasm = path.join(DIR, 'scripts/e2e/cdn-mirror/node_modules/@rdkit/rdkit/dist/RDKit_minimal.wasm');
  if (!fs.existsSync(wasm)) { t.skip('espelho do npm não instalado (scripts/e2e/cdn-mirror)'); return; }
  const w = carregarLoader();
  const hash = 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(wasm)).digest('base64');
  assert.equal(hash, w.LAIFT_RDKIT_WASM.integrity);
});
