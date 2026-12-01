#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Confere cada espécie do banco de reações (frontend/modulos/laboratorio/reacoes/reacoes-dados.js) contra o PubChem:
 * busca o composto pelo nome em inglês (nomeEn) e compara a InChIKey do PubChem com a da estrutura (SMILES) guardada,
 * calculada pelo RDKit. Gera docs/laboratorio/VERIFICACAO_REACOES.md com o resultado de cada espécie.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/lab/verificar-reacoes.mjs   (rede para pubchem.ncbi.nlm.nih.gov; a variável faz o fetch
 *   do Node usar o HTTPS_PROXY, onde houver proxy)
 *
 * Igual = mesma InChIKey. "Mesma conectividade" = só o primeiro bloco da InChIKey bate (difere estereoquímica,
 * protonação ou forma iônica). Não é teste de CI: depende de rede e do ritmo do PubChem (no máximo 4 consultas/s).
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

async function pubchem(nome) {
  const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(nome)}/property/InChIKey,IUPACName/JSON`;
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const res = await fetch(url).catch(() => null);
    if (res && res.ok) {
      const p = (await res.json()).PropertyTable.Properties[0];
      return { cid: p.CID, inchikey: p.InChIKey, iupac: p.IUPACName || '' };
    }
    if (res && res.status === 404) return { erro: 'nome não encontrado no PubChem' };
    await espera(1500 * (tentativa + 1)); // 503 "ServerBusy": espera e tenta de novo
  }
  return { erro: 'PubChem indisponível' };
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

const linhas = [];
let iguais = 0;
let conectividade = 0;
let problemas = 0;
for (const e of especies.values()) {
  const local = chaveLocal(e.smiles);
  const pc = await pubchem(e.nomeEn);
  await espera(300);
  let situacao;
  if (pc.erro) { situacao = `✘ ${pc.erro}`; problemas++; }
  else if (pc.inchikey === local) { situacao = '✔ igual'; iguais++; }
  else if (pc.inchikey.split('-')[0] === local.split('-')[0]) { situacao = '≈ mesma conectividade'; conectividade++; }
  else { situacao = '✘ estrutura diferente'; problemas++; }
  linhas.push(`| ${e.nomePt} | ${e.nomeEn} | ${pc.cid ? `[${pc.cid}](https://pubchem.ncbi.nlm.nih.gov/compound/${pc.cid})` : '—'} | \`${local}\` | ${pc.inchikey ? `\`${pc.inchikey}\`` : '—'} | ${situacao} |`);
  process.stdout.write(`${situacao.padEnd(24)} ${e.nomeEn}\n`);
}

const md = `# Conferência do banco de reações no PubChem

Gerado por \`tools/lab/verificar-reacoes.mjs\` em ${new Date().toISOString().slice(0, 10)}. Cada espécie foi buscada no
PubChem pelo nome em inglês, e a InChIKey dele foi comparada com a da estrutura (SMILES) guardada no banco, calculada
pelo RDKit.

**Resumo:** ${especies.size} espécies; ${iguais} iguais; ${conectividade} com a mesma conectividade (diferença de forma iônica,
protonação ou estereoquímica); ${problemas} com problema.

| Espécie | Nome em inglês | CID no PubChem | InChIKey do banco | InChIKey do PubChem | Situação |
|---|---|---|---|---|---|
${linhas.join('\n')}
`;
fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, md, 'utf8');
console.log(`\n${iguais} iguais, ${conectividade} mesma conectividade, ${problemas} problemas → ${path.relative(RAIZ, SAIDA)}`);
