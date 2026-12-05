/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * detalhar-fichas.mjs — detalhamento universal, ADITIVO. Para toda estrutura de generated/structures.json que ainda não
 * tem ficha em content/<sistema>.json, acrescenta uma ficha auto-draft com resumo montado SÓ de fontes estruturadas
 * (nome PT, categoria anatômica, sistema, lado e nome latino). Não reconsulta o Wikidata nem toca nas fichas que já
 * existem — por isso não arrasta a deriva de ids da coleta ao vivo. As fichas ricas (Wikipédia/legado/ASCT+B) ficam
 * intactas. Tudo marcado review.status=auto-draft para a revisão do conselho editorial.
 *
 * Uso: node tools/atlas-content/detalhar-fichas.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resumoEstruturado } from './build-content.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(AQUI, '../../frontend/modulos/anatomia-3d/data/atlas');
const CONTENT = path.join(DATA, 'content');
const ler = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function main() {
  const estruturas = ler(path.join(DATA, 'generated', 'structures.json'));
  // Carrega as fichas por sistema (preserva o que já existe).
  const porSistema = {};
  for (const f of fs.readdirSync(CONTENT).filter((n) => n.endsWith('.json'))) {
    porSistema[f.replace('.json', '')] = ler(path.join(CONTENT, f));
  }
  const jaTem = new Set();
  for (const sistema of Object.values(porSistema)) for (const sid of Object.keys(sistema)) jaTem.add(sid);

  const hoje = new Date().toISOString().slice(0, 10);
  let novas = 0;
  for (const e of estruturas) {
    if (jaTem.has(e.sid)) continue;
    const meta = { sid: e.sid, namePt: e.namePt, english: e.englishName, latin: e.latinName, system: e.system, side: e.side };
    const resumo = resumoEstruturado(meta);
    if (!resumo) continue;
    const sistema = e.system || 'outros';
    if (!porSistema[sistema]) porSistema[sistema] = {};
    porSistema[sistema][e.sid] = {
      ids: {},
      summary_pt: resumo,
      sources: [{
        field: 'summary_pt',
        type: 'other',
        ref: 'Metadados estruturais do Atlas (Z-Anatomy/HRA; nomes PT e montagem LAIFT)',
        license: 'proprietary-laift',
      }],
      review: { status: 'auto-draft', date: hoje },
    };
    novas++;
  }

  // Grava cada sistema com as chaves ordenadas (diff estável).
  for (const [sistema, mapa] of Object.entries(porSistema)) {
    const ordenado = Object.fromEntries(Object.keys(mapa).sort().map((k) => [k, mapa[k]]));
    fs.writeFileSync(path.join(CONTENT, `${sistema}.json`), JSON.stringify(ordenado, null, 1) + '\n');
  }
  const total = estruturas.filter((e) => jaTem.has(e.sid) || true).length;
  const cobertas = estruturas.filter((e) => jaTem.has(e.sid)).length + novas;
  console.log(`Fichas estruturadas acrescentadas: ${novas}. Cobertura: ${cobertas}/${estruturas.length} estruturas.`);
}

main();
