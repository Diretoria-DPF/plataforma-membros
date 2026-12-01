#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Confere cada espécie do banco de reações (frontend/modulos/laboratorio/reacoes/reacoes-dados.js) contra bases de
 * referência: busca o composto pelo nome em inglês (nomeEn) no ChEBI (EBI, pelo OLS4) e, se não achar, no PubChem, e
 * compara a InChIKey oficial com a da estrutura (SMILES) guardada, calculada pelo RDKit. Gera
 * docs/laboratorio/VERIFICACAO_REACOES.md com o resultado de cada espécie.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/lab/verificar-reacoes.mjs   (rede para www.ebi.ac.uk e pubchem.ncbi.nlm.nih.gov; a
 *   variável faz o fetch do Node usar o HTTPS_PROXY, onde houver proxy)
 *
 * Igual = mesma InChIKey. "Mesma conectividade" = só o primeiro bloco da InChIKey bate (difere estereoquímica,
 * protonação ou forma iônica). Não é teste de CI: depende de rede e do ritmo das bases.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(path.join(RAIZ, 'frontend', 'package.json'));
const D = require(path.join(RAIZ, 'frontend/modulos/laboratorio/reacoes/reacoes-dados.js'));
const R = await require('@rdkit/rdkit')();
const SAIDA = path.join(RAIZ, 'docs', 'laboratorio', 'VERIFICACAO_REACOES.md');

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(url, tentativas = 4) {
  for (let i = 0; i < tentativas; i++) {
    const res = await fetch(url).catch(() => null);
    if (res && res.ok) return res.json();
    if (res && res.status === 404) return null;
    await espera(1500 * (i + 1));
  }
  return undefined; // indisponível
}

/** ChEBI pelo OLS4: termo com o rótulo (ou sinônimo exato) igual ao nome; InChIKey da anotação do ChEBI. */
async function chebi(nome) {
  const busca = await json(`https://www.ebi.ac.uk/ols4/api/search?q=${encodeURIComponent(nome)}&ontology=chebi&exact=true&rows=5`);
  if (busca === undefined) return { erro: 'ChEBI indisponível' };
  const docs = (busca && busca.response && busca.response.docs) || [];
  for (const d of docs) {
    const t = await json(`https://www.ebi.ac.uk/ols4/api/ontologies/chebi/terms?iri=${encodeURIComponent(d.iri)}`);
    const termo = t && t._embedded && t._embedded.terms[0];
    const chave = termo && termo.annotation && (termo.annotation.inchi_key_string || [])[0];
    if (chave) return { fonte: 'ChEBI', id: d.obo_id, rotulo: termo.label, inchikey: chave, link: `https://www.ebi.ac.uk/chebi/searchId.do?chebiId=${d.obo_id}` };
  }
  return { erro: 'não encontrado no ChEBI' };
}

async function pubchem(nome) {
  const p = await json(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(nome)}/property/InChIKey,IUPACName/JSON`, 3);
  if (p === undefined) return { erro: 'PubChem indisponível' };
  if (!p) return { erro: 'não encontrado no PubChem' };
  const x = p.PropertyTable.Properties[0];
  return { fonte: 'PubChem', id: `CID ${x.CID}`, rotulo: x.IUPACName || '', inchikey: x.InChIKey, link: `https://pubchem.ncbi.nlm.nih.gov/compound/${x.CID}` };
}

async function referencia(nome) {
  const c = await chebi(nome);
  if (!c.erro) return c;
  const p = await pubchem(nome);
  return p.erro ? { erro: `${c.erro}; ${p.erro}` } : p;
}

function chaveLocal(smiles) {
  const m = R.get_mol(smiles);
  const inchi = m.get_inchi();
  m.delete();
  return R.get_inchikey_for_inchi(inchi);
}

const especies = new Map();
for (const r of D.REACOES) {
  for (const p of r.reagentes.concat(r.produtos)) {
    if (!especies.has(p.nomeEn)) especies.set(p.nomeEn, { ...p, reacoes: [] });
    especies.get(p.nomeEn).reacoes.push(r.id);
  }
}

// Resultado confirmado antes (✔ ou ≈) não se perde só porque a base ficou indisponível nesta rodada.
const anteriores = new Map();
if (fs.existsSync(SAIDA)) {
  for (const l of fs.readFileSync(SAIDA, 'utf8').split('\n')) {
    const c = l.split(' | ');
    if (c.length >= 6 && /✔|≈/.test(l)) anteriores.set(c[1].trim(), l);
  }
}

const linhas = [];
let iguais = 0;
let conectividade = 0;
let problemas = 0;
for (const e of especies.values()) {
  const local = chaveLocal(e.smiles);
  const pc = await referencia(e.nomeEn);
  await espera(300);
  let situacao;
  const antes = anteriores.get(e.nomeEn);
  if (pc.erro && /indisponível/.test(pc.erro) && antes && antes.includes(`\`${local}\``)) {
    linhas.push(antes);
    if (antes.includes('✔')) iguais++; else conectividade++;
    process.stdout.write(`(mantido)                ${e.nomeEn}\n`);
    continue;
  }
  if (pc.erro) { situacao = `✘ ${pc.erro}`; problemas++; }
  else if (pc.inchikey === local) { situacao = '✔ igual'; iguais++; }
  else if (pc.inchikey.split('-')[0] === local.split('-')[0]) { situacao = '≈ mesma conectividade'; conectividade++; }
  else { situacao = '✘ estrutura diferente'; problemas++; }
  linhas.push(`| ${e.nomePt} | ${e.nomeEn} | ${pc.link ? `[${pc.fonte} ${pc.id}](${pc.link})` : '—'} | \`${local}\` | ${pc.inchikey ? `\`${pc.inchikey}\`` : '—'} | ${situacao} |`);
  process.stdout.write(`${situacao.padEnd(24)} ${e.nomeEn}\n`);
}

const md = `# Conferência do banco de reações em bases de referência (ChEBI e PubChem)

Gerado por \`tools/lab/verificar-reacoes.mjs\` em ${new Date().toISOString().slice(0, 10)}. Cada espécie foi buscada pelo
nome em inglês no ChEBI (EBI) e, se não encontrada, no PubChem; a InChIKey oficial foi comparada com a da estrutura
(SMILES) guardada no banco, calculada pelo RDKit.

**Resumo:** ${especies.size} espécies; ${iguais} iguais; ${conectividade} com a mesma conectividade (diferença de forma iônica,
protonação ou estereoquímica); ${problemas} com problema.

| Espécie | Nome em inglês | Referência | InChIKey do banco | InChIKey da referência | Situação |
|---|---|---|---|---|---|
${linhas.join('\n')}
`;
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, md, 'utf8');
console.log(`\n${iguais} iguais, ${conectividade} mesma conectividade, ${problemas} problemas → ${path.relative(RAIZ, SAIDA)}`);
