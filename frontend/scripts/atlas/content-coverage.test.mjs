/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * content-coverage.test.mjs — toda estrutura do corpo 3D tem ficha de conteúdo (detalhamento universal, 05/12/2026).
 * Guarda a cobertura de 100%: se uma exportação futura trouxer estruturas novas sem rodar o build de conteúdo, ou se
 * o resumo estruturado de reserva parar de ser gerado, este teste quebra. Confere também que todo resumo é não-vazio e
 * que todo campo preenchido tem fonte (mesma regra do validate-content, aqui sobre os dados REAIS servidos).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(here, '../../modulos/anatomia-3d/data/atlas');
const ler = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const TEXT_FIELDS = ['summary_pt', 'anatomy.relations', 'anatomy.vascularization', 'anatomy.innervation',
  'anatomy.lymph', 'histology.epithelium', 'histology.tissues', 'histology.cells', 'clinical'];
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const naoVazio = (v) => v != null && (typeof v === 'string' ? v.trim().length > 0 : Array.isArray(v) ? v.length > 0 : true);

function carregarContent() {
  const dir = path.join(DATA, 'content');
  const mapa = new Map();
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    const o = ler(path.join(dir, f));
    for (const [sid, rec] of Object.entries(o)) mapa.set(sid, rec);
  }
  return mapa;
}

test('toda estrutura 3D tem ficha de conteúdo', () => {
  const estruturas = ler(path.join(DATA, 'generated/structures.json'));
  const content = carregarContent();
  const semFicha = estruturas.filter((e) => !content.has(e.sid)).map((e) => e.sid);
  assert.equal(semFicha.length, 0, `estruturas sem ficha: ${semFicha.length} (ex.: ${semFicha.slice(0, 5).join(', ')})`);
});

test('toda ficha tem resumo não-vazio, status de revisão e fonte por campo preenchido', () => {
  const content = carregarContent();
  const problemas = [];
  for (const [sid, rec] of content) {
    if (!naoVazio(rec.summary_pt)) problemas.push(`${sid}: summary_pt vazio`);
    if (!rec.review || !naoVazio(rec.review.status)) problemas.push(`${sid}: sem review.status`);
    const campos = new Set((rec.sources || []).map((s) => s && s.field).filter(Boolean));
    for (const f of TEXT_FIELDS) {
      if (naoVazio(getPath(rec, f)) && !campos.has(f)) problemas.push(`${sid}: campo "${f}" sem fonte`);
    }
  }
  assert.equal(problemas.length, 0, `fichas com problema: ${problemas.length} (ex.: ${problemas.slice(0, 5).join(' | ')})`);
});
