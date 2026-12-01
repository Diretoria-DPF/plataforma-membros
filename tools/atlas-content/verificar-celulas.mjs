#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Confere os termos da Cell Ontology (CL) e da Gene Ontology (GO) de data/atlas/celulas/*.json na EBI (OLS4): o termo
 * existe, não está obsoleto e o rótulo em inglês bate com o guardado. Gera docs/atlas-qa/VERIFICACAO_CELULAS.md.
 *   NODE_USE_ENV_PROXY=1 node tools/atlas-content/verificar-celulas.mjs   (rede para www.ebi.ac.uk; a variável faz o fetch do
 *   Node usar o HTTPS_PROXY, onde houver proxy)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(RAIZ, 'frontend/modulos/anatomia-3d/data/atlas/celulas');
const SAIDA = path.join(RAIZ, 'docs/atlas-qa/VERIFICACAO_CELULAS.md');

async function termo(ontologia, curie) {
  const iri = `http://purl.obolibrary.org/obo/${curie.replace(':', '_')}`;
  const url = `https://www.ebi.ac.uk/ols4/api/ontologies/${ontologia}/terms?iri=${encodeURIComponent(iri)}`;
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url).catch(() => null);
    if (res && res.ok) {
      const t = (await res.json())._embedded.terms[0];
      return { rotulo: t.label, obsoleto: !!t.is_obsolete };
    }
    await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
  }
  return { erro: 'EBI indisponível' };
}

const linhas = [];
let ok = 0;
let falhas = 0;
for (const arq of fs.readdirSync(DIR).filter((f) => f.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, arq), 'utf8'));
  const itens = d.celulas.map((c) => ({ tipo: 'CL', ont: 'cl', id: c.cl, nome: c.nome, esperado: c.clRotulo }))
    .concat(d.organelas.map((o) => ({ tipo: 'GO', ont: 'go', id: o.go, nome: o.nome, esperado: null })));
  for (const it of itens) {
    const t = await termo(it.ont, it.id);
    let s;
    if (t.erro) { s = `✘ ${t.erro}`; falhas++; }
    else if (t.obsoleto) { s = '✘ termo obsoleto'; falhas++; }
    else if (it.esperado && t.rotulo !== it.esperado) { s = `✘ rótulo é "${t.rotulo}"`; falhas++; }
    else { s = '✔'; ok++; }
    linhas.push(`| ${arq} | ${it.nome} | [${it.id}](https://www.ebi.ac.uk/ols4/ontologies/${it.ont}/classes?obo_id=${it.id}) | ${t.rotulo || '—'} | ${s} |`);
    process.stdout.write(`${s.padEnd(4)} ${it.id} ${t.rotulo || ''}\n`);
  }
}
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, `# Conferência dos termos do Atlas celular na EBI (OLS4)

Gerado por \`tools/atlas-content/verificar-celulas.mjs\` em ${new Date().toISOString().slice(0, 10)}. Cada termo foi buscado
na Cell Ontology (CL) ou na Gene Ontology (GO) da EBI: precisa existir, não estar obsoleto e, nas células, ter o mesmo
rótulo em inglês guardado no arquivo.

**Resumo:** ${ok} confirmados, ${falhas} com problema.

| Arquivo | Nome na plataforma | Termo | Rótulo na ontologia | Situação |
|---|---|---|---|---|
${linhas.join('\n')}
`, 'utf8');
console.log(`\n${ok} confirmados, ${falhas} com problema → ${path.relative(RAIZ, SAIDA)}`);
