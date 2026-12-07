/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Publica a árvore de ramos dos nervos no Atlas: valida docs/atlas-conteudo/nervos/relacoes.json e grava só
// id, nomes, nível e filhos em frontend/modulos/anatomia-3d/data/atlas/nervos/arvore.json.
// Uso: node tools/atlas-content/publicar-arvore-nervos.mjs   (a partir da raiz do repositório)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const ORIGEM = 'docs/atlas-conteudo/nervos/relacoes.json';
const DESTINO = 'frontend/modulos/anatomia-3d/data/atlas/nervos';

export function validar(dados) {
  if (!dados || !Array.isArray(dados.nos) || !dados.nos.length) return ['sem nós'];
  const erros = [];
  const porId = new Map(dados.nos.map((n) => [n.id, n]));
  if (porId.size !== dados.nos.length) erros.push('id repetido');
  if (dados.nos.filter((n) => n.pai === null).length !== 1) erros.push('deve haver uma única raiz');
  for (const n of dados.nos) {
    if (!n.id || !n.nome_pt || !n.nivel) erros.push(`${n.id}: id, nome_pt ou nível ausente`);
    for (const f of n.filhos || []) {
      const filho = porId.get(f);
      if (!filho || filho.pai !== n.id) erros.push(`${n.id}: filho ${f} inexistente ou com outro pai`);
    }
  }
  return erros;
}

export function montar(dados) {
  return {
    gerado_por: 'tools/atlas-content/publicar-arvore-nervos.mjs',
    raiz: dados.nos.find((n) => n.pai === null).id,
    fontes: Object.values(dados.fontes || {}).map(({ nome, url, licenca }) => ({ nome, url, licenca })),
    nos: dados.nos.map((n) => ({
      id: n.id, nome_pt: n.nome_pt, nome_en: n.nome_en || null, nivel: n.nivel, filhos: n.filhos || [],
    })),
  };
}

if (process.argv[1] && process.argv[1].endsWith('publicar-arvore-nervos.mjs')) {
  const dados = JSON.parse(readFileSync(ORIGEM, 'utf8'));
  const erros = validar(dados);
  if (erros.length) { console.error(`${erros.length} erro(s)\n - ${erros.join('\n - ')}`); process.exit(1); }
  mkdirSync(DESTINO, { recursive: true });
  writeFileSync(`${DESTINO}/arvore.json`, JSON.stringify(montar(dados)) + '\n');
  console.log(`${dados.nos.length} nós publicados em ${DESTINO}/arvore.json`);
}
