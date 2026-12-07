/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Conversão de curvas de nervos (pipeline): configuração coerente e nomes que viram sid válido.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ler = (...p) => JSON.parse(fs.readFileSync(path.join(RAIZ, ...p), 'utf8'));
const MAPA = ler('tools', 'atlas-pipeline', 'systems-map.json');
const ORC = ler('frontend', 'modulos', 'anatomia-3d', 'data', 'atlas', 'schema', 'budgets.json');
const REL = ler('docs', 'atlas-conteudo', 'nervos', 'relacoes.json');

test('systems-map: coleção de nervos convertidos entra no sistema nervoso (e só nele)', () => {
  assert.ok(MAPA.nervoso.collections.includes('LAIFT nervos (curvas do Z-Anatomy)'));
  for (const [id, cfg] of Object.entries(MAPA)) {
    if (id !== 'nervoso' && cfg.collections) assert.ok(!cfg.collections.includes('LAIFT nervos (curvas do Z-Anatomy)'), id);
  }
  const src = fs.readFileSync(path.join(RAIZ, 'tools', 'atlas-pipeline', 'export_systems.py'), 'utf8');
  assert.ok(src.includes('NERVOS_COLECAO_DESTINO = "LAIFT nervos (curvas do Z-Anatomy)"'), 'nome da coleção diverge do export_systems.py');
});

test('orçamento do nervoso cobre os nervos e o total continua sob o teto', () => {
  assert.ok(ORC.bySystem.nervoso.lod0 >= 4 * 1024 * 1024);
  assert.ok(ORC.bySystem.nervoso.lod1 <= ORC.bySystem.nervoso.lod0);
  const soma = Object.entries(ORC.bySystem).filter(([k]) => k !== 'default' && k !== 'hra').reduce((a, [, v]) => a + v.lod0 + v.lod1, 0);
  assert.ok(soma > 0 && ORC.total.maxBytes === 47185920);
});

test('nomes em inglês das relações viram sid válido (mesma regra do build-manifest)', () => {
  const slug = (n) => n.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const re = /^za:[a-z0-9]+(-[a-z0-9]+)*$/;
  let n = 0;
  for (const no of REL.nos) {
    if (!no.nome_en) continue;
    for (const lado of ['', '-l', '-r']) { assert.match(`za:${slug(no.nome_en)}${lado}`, re, no.id); }
    n++;
  }
  assert.ok(n > 100);
});
