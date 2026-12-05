#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Fotos reais das células do sangue, do Human Protein Atlas (HPA, CC BY 4.0, conforme proteinatlas.org/about/licence),
 * para a aba "Células do sangue". O crédito segue o pedido do HPA: "image credit: Human Protein Atlas", link direto para a
 * imagem na versão do atlas (vNN.proteinatlas.org) e citação de Uhlén et al. 2015.
 *
 * Para cada célula, uma proteína marcadora clássica daquele tipo celular (lista MARCADORES, com a obra que a apoia).
 * O script lê o XML do gene no HPA, escolhe o anticorpo com a melhor validação, confere na anotação do próprio HPA
 * que o tecido escolhido tem coloração alta ou média nas células esperadas, baixa até 4 imagens desse tecido, fica com a de mais marcação, reduz
 * (recorta o quadrado com mais marcação marrom — recorte-marcacao.py —, 640 px, WebP) e grava:
 *   frontend/modulos/anatomia-3d/data/atlas/celulas/fotos/<celula>.webp
 *   frontend/modulos/anatomia-3d/data/atlas/celulas/sangue-fotos.json  (crédito, licença, links e legenda)
 * Marcador que não passar na conferência fica de fora e aparece no relatório.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/atlas-content/baixar-fotos-hpa.mjs
 *
 * Rede: www.proteinatlas.org e images.proteinatlas.org. Requer o ImageMagick (convert) com WebP.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PASTA = path.join(RAIZ, 'frontend/modulos/anatomia-3d/data/atlas/celulas');
const FOTOS = path.join(PASTA, 'fotos');
const VERSAO_HPA = '26'; // versão do atlas citada no link (proteinatlas.org/about/releases)
const RECORTE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'recorte-marcacao.py');

// celula -> marcador. "celulas" = trecho do nome do tipo celular na anotação do HPA para aquele tecido.
const MARCADORES = [
  { celula: 'hemacia', gene: 'GYPA', proteina: 'glicoforina A', tecido: 'Bone marrow', tecidoPt: 'medula óssea', celulas: 'hematopoietic', marca: 'as células da linhagem vermelha (eritroblastos e hemácias)', obra: 'hoffbrand' },
  { celula: 'megacariocito', gene: 'ITGA2B', proteina: 'integrina alfa-IIb (CD41)', tecido: 'Bone marrow', tecidoPt: 'medula óssea', celulas: 'hematopoietic', marca: 'os megacariócitos, células grandes que liberam as plaquetas', obra: 'hoffbrand' },
  { celula: 'neutrofilo', gene: 'MPO', proteina: 'mieloperoxidase', tecido: 'Bone marrow', tecidoPt: 'medula óssea', celulas: 'hematopoietic', marca: 'as células da linhagem mieloide (precursores dos neutrófilos), ricas em grânulos de mieloperoxidase', obra: 'hoffbrand' },
  { celula: 'macrofago', gene: 'CD68', proteina: 'CD68', tecido: 'Lung', tecidoPt: 'pulmão', celulas: 'macrophages', marca: 'os macrófagos alveolares, dentro dos alvéolos', obra: 'hoffbrand' },
  { celula: 'linfocito_b', gene: 'MS4A1', proteina: 'CD20', tecido: 'Lymph node', tecidoPt: 'linfonodo', celulas: 'germinal center', marca: 'os linfócitos B, concentrados nos folículos', obra: 'hoffbrand' },
  { celula: 'linfocito_t', gene: 'CD3E', proteina: 'CD3 épsilon', tecido: 'Lymph node', tecidoPt: 'linfonodo', celulas: 'non-germinal center', marca: 'os linfócitos T, fora dos folículos', obra: 'hoffbrand' },
  { celula: 'plasmocito', gene: 'MZB1', proteina: 'MZB1', tecido: 'Bone marrow', tecidoPt: 'medula óssea', celulas: 'hematopoietic', marca: 'os plasmócitos, células que produzem anticorpos', obra: 'hoffbrand' },
  { celula: 'celula_tronco', gene: 'CD34', proteina: 'CD34', tecido: 'Bone marrow', tecidoPt: 'medula óssea', celulas: 'hematopoietic', marca: 'as células-tronco e progenitoras (o CD34 também cora o endotélio dos vasos)', obra: 'hoffbrand' },
];

const VERIF = { enhanced: 3, supported: 2, approved: 1, uncertain: 0 };
const NIVEL = { high: 3, medium: 2, low: 1, 'not detected': 0 };

async function texto(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url).catch(() => null);
    if (r && r.ok) return r.text();
    await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
  }
  throw new Error(`falhou: ${url}`);
}

const tag = (xml, nome) => [...xml.matchAll(new RegExp(`<${nome}\\b([^>]*)>([\\s\\S]*?)</${nome}>`, 'g'))].map((m) => ({ attr: m[1], corpo: m[2] }));
const um = (xml, nome) => { const m = xml.match(new RegExp(`<${nome}\\b[^>]*>([\\s\\S]*?)</${nome}>`)); return m ? m[1].trim() : null; };

async function ensembl(gene) {
  const j = JSON.parse(await texto(`https://www.proteinatlas.org/api/search_download.php?search=${gene}&format=json&columns=g,eg&compress=no`));
  const x = j.find((g) => g.Gene === gene);
  if (!x) throw new Error(`gene ${gene} não encontrado no HPA`);
  return x.Ensembl;
}

async function escolher(m) {
  const ens = await ensembl(m.gene);
  const xml = await texto(`https://www.proteinatlas.org/${ens}.xml`);
  const candidatos = [];
  for (const ab of tag(xml, 'antibody')) {
    const id = (ab.attr.match(/id="([^"]+)"/) || [])[1];
    const te = tag(ab.corpo, 'tissueExpression').find((t) => /assayType="tissue"/.test(t.attr));
    if (!id || !te) continue;
    const verif = (te.corpo.match(/<verification type="validation">([^<]+)</) || [])[1] || 'uncertain';
    for (const d of tag(te.corpo, 'data')) {
      if (um(d.corpo, 'tissue') !== m.tecido) continue;
      const celulas = tag(d.corpo, 'tissueCell').map((c) => ({ tipo: um(c.corpo, 'cellType') || '', nivel: (c.corpo.match(/<level type="staining">([^<]+)</) || [])[1] || 'not detected' }));
      const alvo = celulas.filter((c) => c.tipo.toLowerCase().includes(m.celulas)).sort((a, b) => NIVEL[b.nivel] - NIVEL[a.nivel])[0];
      const imagens = [...d.corpo.matchAll(/<imageUrl>([^<]+)<\/imageUrl>/g)].map((x) => x[1]);
      if (alvo && imagens.length) candidatos.push({ ens, anticorpo: id, verif, celulaHpa: alvo.tipo, nivel: alvo.nivel, imagens });
    }
  }
  candidatos.sort((a, b) => (VERIF[b.verif] ?? 0) - (VERIF[a.verif] ?? 0) || NIVEL[b.nivel] - NIVEL[a.nivel]);
  const c = candidatos[0];
  if (!c) return { erro: `sem imagem de ${m.tecido} com anotação de ${m.celulas || 'células'}` };
  if (NIVEL[c.nivel] < 2) return { erro: `coloração ${c.nivel} em ${c.celulaHpa} (${c.anticorpo})` };
  return c;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hpa-'));
fs.mkdirSync(FOTOS, { recursive: true });
const fotos = [];
const fora = [];
for (const m of MARCADORES) {
  const c = await escolher(m).catch((e) => ({ erro: e.message }));
  if (c.erro) { fora.push(`${m.celula} (${m.gene}): ${c.erro}`); console.log(`✘ ${m.celula}: ${c.erro}`); continue; }
  // Até 4 imagens do tecido: fica a que tem o quadrado com mais marcação marrom (as células coradas aparecem de perto).
  let melhor = null;
  for (const [i, url] of c.imagens.slice(0, 4).entries()) {
    const r = await fetch(url);
    if (!r.ok) continue;
    const bruto = path.join(tmp, `${m.celula}-${i}.jpg`);
    fs.writeFileSync(bruto, Buffer.from(await r.arrayBuffer()));
    const rec = JSON.parse(execFileSync('python3', ['-I', RECORTE, bruto, '1000']).toString());
    if (!melhor || rec.fracao > melhor.rec.fracao) melhor = { url, bruto, rec };
  }
  if (!melhor) { fora.push(`${m.celula}: imagens indisponíveis`); continue; }
  c.imagem = melhor.url;
  const destino = path.join(FOTOS, `${m.celula}.webp`);
  const { x, y, lado } = melhor.rec;
  execFileSync('convert', [melhor.bruto, '-crop', `${lado}x${lado}+${x}+${y}`, '+repage', '-strip', '-resize', '640x640>', '-quality', '62', destino]);
  const pagina = `https://v${VERSAO_HPA}.proteinatlas.org/${c.ens}-${m.gene}/tissue/${m.tecido.toLowerCase().replace(/ /g, '+')}`;
  fotos.push({
    celula: m.celula,
    arquivo: `fotos/${m.celula}.webp`,
    legenda: `${m.tecidoPt[0].toUpperCase()}${m.tecidoPt.slice(1)} humana corada para ${m.proteina} (gene ${m.gene}): em marrom, ${m.marca}. Núcleos em azul.`,
    gene: m.gene,
    proteina: m.proteina,
    tecido: m.tecidoPt,
    anticorpo: c.anticorpo,
    validacaoHpa: c.verif,
    anotacaoHpa: `${c.celulaHpa}: coloração ${c.nivel}`,
    pagina,
    imagemOriginal: c.imagem,
    credito: `Crédito da imagem: Human Protein Atlas (anticorpo ${c.anticorpo})`,
    licenca: 'CC BY 4.0',
    licencaUrl: 'https://creativecommons.org/licenses/by/4.0/',
    alteracoes: 'recorte da região com marcação, reduzido a 640 px e convertido para WebP pela LAIFT',
    recorte: melhor.rec,
    obraMarcador: m.obra,
  });
  console.log(`✔ ${m.celula}: ${m.gene} ${c.anticorpo} (${c.verif}; ${c.celulaHpa} ${c.nivel}) ${(fs.statSync(destino).size / 1024).toFixed(0)} KB`);
}
fs.rmSync(tmp, { recursive: true, force: true });
const saida = {
  versao: 1,
  fonte: `Human Protein Atlas, versão ${VERSAO_HPA}.0 (v${VERSAO_HPA}.proteinatlas.org). Uhlén M. et al. Tissue-based map of the human proteome. Science 347(6220):1260419, 2015. DOI 10.1126/science.1260419.`,
  licenca: 'CC BY 4.0 (página de licença do HPA, conferida em 01/12/2026)',
  baixadoEm: new Date().toISOString().slice(0, 10),
  fotos,
};
fs.writeFileSync(path.join(PASTA, 'sangue-fotos.json'), JSON.stringify(saida, null, 1) + '\n');
console.log(`\n${fotos.length} fotos gravadas; ${fora.length} de fora${fora.length ? ':\n  ' + fora.join('\n  ') : ''}`);
