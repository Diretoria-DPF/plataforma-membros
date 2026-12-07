/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Publica o catálogo molecular no Atlas: valida docs/atlas-conteudo/molecular/<sistema>.json
// e grava a cópia servida ao navegador em frontend/modulos/anatomia-3d/data/atlas/molecular/.
// Uso: node tools/atlas-content/publicar-molecular.mjs [sistema ...]   (padrão: nervoso)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const SISTEMAS = process.argv.slice(2).length ? process.argv.slice(2) : ['nervoso'];
const DESTINO = 'frontend/modulos/anatomia-3d/data/atlas/molecular';

export function validar(dados) {
  const erros = [];
  if (!dados || !Array.isArray(dados.itens) || !dados.itens.length) return ['sem itens'];
  const ids = new Set();
  dados.itens.forEach((i, n) => {
    const q = `item ${n} (${i && i.id})`;
    if (!i || !i.id) return erros.push(`${q}: sem id`);
    if (ids.has(i.id)) erros.push(`${q}: id repetido`);
    ids.add(i.id);
    if (!i.categoria) erros.push(`${q}: sem categoria`);
    if (!i.nome_en && !i.nome_pt) erros.push(`${q}: sem nome`);
    if (!i.fonte || !/^https:\/\//.test(i.fonte.url || '') || !i.fonte.licenca || !i.fonte.nome) erros.push(`${q}: fonte/licença incompletas`);
    if (!i.revisao || !i.revisao.status) erros.push(`${q}: sem revisao.status`);
  });
  return erros;
}

if (process.argv[1] && process.argv[1].endsWith('publicar-molecular.mjs')) {
  mkdirSync(DESTINO, { recursive: true });
  for (const s of SISTEMAS) {
    const dados = JSON.parse(readFileSync(`docs/atlas-conteudo/molecular/${s}.json`, 'utf8'));
    const erros = validar(dados);
    if (erros.length) { console.error(`${s}: ${erros.length} erro(s)\n - ${erros.join('\n - ')}`); process.exit(1); }
    writeFileSync(`${DESTINO}/${s}.json`, JSON.stringify(dados) + '\n');
    console.log(`${s}: ${dados.itens.length} itens publicados em ${DESTINO}/${s}.json`);
  }
}
