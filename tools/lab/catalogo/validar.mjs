#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * validar.mjs — validador do catálogo publicado do Laboratório (E4; roda no CI por frontend/scripts/lab-catalogo.test.mjs).
 *
 *  - esquema do índice, dos pacotes, do 3D e do ChEMBL; ids únicos e InChIKey bem formado;
 *  - identidade: ficha de molécula não leva nome de polímero ou mistura; ficha de polímero ou mistura (id UNII-, WD- ou
 *    NOME-) não tem CID, estrutura, 3D, 2D nem propriedades de molécula pequena (lib/identidade.mjs);
 *  - orçamento de peso (gzip): índice ≤ 350 KB; pacote de fichas ≤ 150 KB; pacote 3D ≤ 200 KB;
 *  - cada valor com fonte cadastrada em fontes.json; ChEMBL nunca dentro das fichas (licença BY-SA separada);
 *  - texto de IA sempre com ia:true e status 'em_revisao' ou 'aprovado' (aprovado só com o hash em revisao.json);
 *  - lista de bloqueio CBRN (a mesma do pipeline) e nenhuma rota de síntese.
 * Uso: node tools/lab/catalogo/validar.mjs [diretório]   (sai com 1 e lista os erros)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { bloqueado, RE_INCHIKEY } from './resolver.mjs';
import { DIR_CATALOGO, FAMILIA_COD, TIPO_COD, expandir3d, hashTexto } from './compactar.mjs';
import { RE_ID_MACRO, tipoMacro } from './lib/identidade.mjs';

export const ORCAMENTO_GZIP = { indice: 350 * 1024, pacote: 150 * 1024, tres_d: 200 * 1024, fisicoquimica: 200 * 1024, estruturas: 40 * 1024 };
const FAMILIAS = new Set(Object.keys(FAMILIA_COD));

/** Erros de identidade de uma ficha (molécula × polímero ou mistura). */
export function errosDeIdentidade(f, flags = '') {
  const erros = [];
  const marca = (TIPO_COD[f.tipo] || '');
  if (f.tipo) {
    if (!TIPO_COD[f.tipo]) erros.push(`${f.id}: tipo ${f.tipo}`);
    if (!RE_ID_MACRO.test(f.id)) erros.push(`${f.id}: ${f.tipo} sem id UNII-, WD- ou NOME-`);
    if (f.cid != null) erros.push(`${f.id}: ${f.tipo} com CID (estrutura de monômero ou componente)`);
    if (f.estrutura?.tem_3d || f.estrutura?.smiles || f.estrutura?.formula) erros.push(`${f.id}: ${f.tipo} com estrutura`);
    if (Object.keys(f.calculadas || {}).length) erros.push(`${f.id}: ${f.tipo} com propriedades calculadas de molécula`);
    if (Object.keys(f.experimentais || {}).length) erros.push(`${f.id}: ${f.tipo} com propriedades experimentais de molécula`);
  } else {
    if (!RE_INCHIKEY.test(f.id)) erros.push(`${f.id}: molécula sem InChIKey`);
    const t = tipoMacro([f.nome?.en, f.nome?.pt]);
    if (t) erros.push(`${f.id}: nome de ${t === 'polimero' ? 'polímero' : 'mistura'} (${f.nome?.en || f.nome?.pt}) em ficha de molécula`);
  }
  for (const c of Object.values(TIPO_COD)) if (String(flags).includes(c) !== (c === marca)) erros.push(`${f.id}: marca de tipo no índice não confere`);
  return erros;
}
const gz = (buf) => zlib.gzipSync(buf, { level: 9 }).length;

/** Percorre a ficha: todo objeto com `texto` ou `v` (valor de fonte) precisa de `fonte` cadastrada. */
export function valoresSemFonte(no, fontes, caminho = '', out = []) {
  if (Array.isArray(no)) { no.forEach((x, i) => valoresSemFonte(x, fontes, `${caminho}[${i}]`, out)); return out; }
  if (!no || typeof no !== 'object') return out;
  if (('texto' in no || 'v' in no) && !(no.fonte && fontes[no.fonte])) out.push(caminho || '(raiz)');
  for (const [k, v] of Object.entries(no)) {
    if (k === 'texto' && typeof v !== 'object') continue;
    valoresSemFonte(v, fontes, caminho ? `${caminho}.${k}` : k, out);
  }
  return out;
}

export function validarCatalogo(dir = DIR_CATALOGO) {
  const erros = [];
  const ler = (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8'));
  const tam = { indice: 0, maiorPacote: 0, maior3d: 0 };
  const indice = ler('indice.json');
  const fontes = ler('fontes.json');
  const revisao = ler('revisao.json').aprovados || {};
  tam.indice = gz(fs.readFileSync(path.join(dir, 'indice.json')));
  if (tam.indice > ORCAMENTO_GZIP.indice) erros.push(`índice com ${Math.round(tam.indice / 1024)} KB gzip (teto ${ORCAMENTO_GZIP.indice / 1024})`);
  if (indice.itens.length !== indice.total) erros.push('índice: total diferente do número de itens');
  const ids = new Map();
  const flagsDe = new Map(indice.itens.map((l) => [l[0], l[7] || '']));
  for (const it of indice.itens) {
    const [id, nomePt, nomeEn, , fam, , pac] = it;
    if (!RE_INCHIKEY.test(id) && !RE_ID_MACRO.test(id)) erros.push(`índice: id inválido ${id}`);
    if (ids.has(id)) erros.push(`índice: duplicado ${id}`);
    ids.set(id, pac);
    if (!indice.familias[fam]) erros.push(`índice: família ${fam} em ${id}`);
    if (!(pac >= 0 && pac < indice.pacotes)) erros.push(`índice: pacote ${pac} em ${id}`);
    if (!nomePt && !nomeEn) erros.push(`índice: ${id} sem nome`);
  }
  let fichas = 0;
  let com3d = 0;
  for (let p = 0; p < indice.pacotes; p++) {
    const nn = String(p).padStart(2, '0');
    const bruto = fs.readFileSync(path.join(dir, 'p', `${nn}.json`));
    const g = gz(bruto);
    tam.maiorPacote = Math.max(tam.maiorPacote, g);
    if (g > ORCAMENTO_GZIP.pacote) erros.push(`p/${nn}.json com ${Math.round(g / 1024)} KB gzip (teto ${ORCAMENTO_GZIP.pacote / 1024})`);
    const pac = JSON.parse(bruto);
    const b3 = fs.readFileSync(path.join(dir, '3d', `${nn}.json`));
    tam.maior3d = Math.max(tam.maior3d, gz(b3));
    if (gz(b3) > ORCAMENTO_GZIP.tres_d) erros.push(`3d/${nn}.json acima do teto`);
    const mol = JSON.parse(b3).mol;
    const ch = JSON.parse(fs.readFileSync(path.join(dir, 'chembl', `${nn}.json`), 'utf8'));
    if (ch.licenca !== 'CC BY-SA 3.0' || !/ChEMBL/.test(ch.atribuicao || '')) erros.push(`chembl/${nn}.json sem licença/atribuição`);
    for (const f of pac.fichas) {
      fichas++;
      if (ids.get(f.id) !== p) erros.push(`${f.id}: está no pacote ${p} mas o índice diz ${ids.get(f.id)}`);
      if (!FAMILIAS.has(f.familia)) erros.push(`${f.id}: família ${f.familia}`);
      erros.push(...errosDeIdentidade(f, flagsDe.get(f.id)));
      if (f.tipo && mol[f.id]) erros.push(`${f.id}: ${f.tipo} com 3D no 3d/${nn}.json`);
      if ('chembl' in f) erros.push(`${f.id}: campo do ChEMBL dentro da ficha`);
      for (const k of f.fontes || []) if (!fontes[k]) erros.push(`${f.id}: fonte ${k} sem cadastro`);
      for (const c of valoresSemFonte({ calculadas: f.calculadas, experimentais: f.experimentais, toxicologia: f.toxicologia, farmacologia: f.farmacologia, formulacao: f.formulacao, usos: f.usos }, fontes)) {
        erros.push(`${f.id}: valor sem fonte em ${c}`);
      }
      if (f.seguranca?.ghs && !fontes[f.seguranca.ghs.fonte]) erros.push(`${f.id}: GHS sem fonte`);
      if (f.formulacao?.faixa && !f.formulacao.papel) erros.push(`${f.id}: faixa sem papel`);
      if (f.texto) {
        if (f.texto.ia !== true || !['em_revisao', 'aprovado'].includes(f.texto.status)) erros.push(`${f.id}: texto sem ia/status`);
        if (f.texto.status === 'aprovado' && revisao[f.id] !== hashTexto(f.texto)) erros.push(`${f.id}: aprovado sem registro em revisao.json`);
        if (/\b(sintetiz|rota sint[eé]tica|passo a passo)\b/i.test(JSON.stringify(f.texto))) erros.push(`${f.id}: texto fala de síntese`);
      }
      if (bloqueado({ nomes: [f.nome?.pt, f.nome?.en, f.texto?.nome_pt], cid: f.cid, inchikey: f.id })) erros.push(`${f.id}: na lista de bloqueio CBRN`);
      if (f.estrutura?.tem_3d) {
        com3d++;
        const m = mol[f.id];
        if (!m) erros.push(`${f.id}: tem_3d sem molécula no 3d/${nn}.json`);
        else {
          const x = expandir3d(m);
          if (x.x.length !== 3 * x.e.length || m.b.length % 3) erros.push(`${f.id}: 3D malformado`);
        }
      }
    }
  }
  if (fichas !== indice.total) erros.push(`pacotes com ${fichas} fichas; índice com ${indice.total}`);
  // Banco físico-químico (fisicoquimica.mjs): mesmo conjunto de ids do índice, fonte cadastrada em cada valor, no teto.
  if (fs.existsSync(path.join(dir, 'fisicoquimica.json'))) {
    const fq = ler('fisicoquimica.json');
    tam.fisicoquimica = gz(fs.readFileSync(path.join(dir, 'fisicoquimica.json')));
    if (tam.fisicoquimica > ORCAMENTO_GZIP.fisicoquimica) erros.push(`físico-química com ${Math.round(tam.fisicoquimica / 1024)} KB gzip (teto ${ORCAMENTO_GZIP.fisicoquimica / 1024})`);
    if (fq.itens.length !== indice.itens.length || fq.fontes.length !== fq.itens.length) erros.push('físico-química: número de linhas diferente do índice');
    const noIndice = new Set(indice.itens.map((l) => l[0]));
    fq.itens.forEach((l, i) => {
      if (!noIndice.has(l[0])) erros.push(`físico-química: ${l[0]} fora do índice`);
      l.slice(1).forEach((v, j) => {
        const cod = fq.fontes[i][j];
        if (v != null && (cod < 0 || !fontes[fq.listaFontes[cod]])) erros.push(`físico-química: ${l[0]}.${fq.colunas[j].chave} sem fonte cadastrada`);
      });
    });
  }
  // Coordenadas 2D (estruturas.mjs): um arquivo por pacote, só ids do pacote, no teto.
  if (fs.existsSync(path.join(dir, '2d'))) {
    tam.maior2d = 0;
    for (let p = 0; p < indice.pacotes; p++) {
      const nn = String(p).padStart(2, '0');
      const arq = path.join(dir, '2d', `${nn}.json`);
      if (!fs.existsSync(arq)) { erros.push(`2d/${nn}.json ausente`); continue; }
      const b = fs.readFileSync(arq);
      tam.maior2d = Math.max(tam.maior2d, gz(b));
      if (gz(b) > ORCAMENTO_GZIP.estruturas) erros.push(`2d/${nn}.json acima do teto`);
      for (const [id, m] of Object.entries(JSON.parse(b).mol)) {
        if (ids.get(id) !== p) erros.push(`2d/${nn}.json: ${id} não é deste pacote`);
        if (RE_ID_MACRO.test(id)) erros.push(`2d/${nn}.json: ${id} é polímero ou mistura e não tem estrutura 2D`);
        const n = (m.e.match(/[A-Z][a-z]?/g) || []).length;
        if (m.c.length !== 2 * n || m.b.length % 3 || m.b.some((x, i) => i % 3 < 2 && x >= n)) erros.push(`2d/${nn}.json: ${id} malformado`);
      }
    }
  }
  return { erros, fichas, com3d, tam };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = validarCatalogo(process.argv[2] ? path.resolve(process.argv[2]) : DIR_CATALOGO);
  console.log(`fichas: ${r.fichas}; 3D: ${r.com3d}; índice ${Math.round(r.tam.indice / 1024)} KB gzip; maior pacote ${Math.round(r.tam.maiorPacote / 1024)} KB; maior 3D ${Math.round(r.tam.maior3d / 1024)} KB`);
  if (r.erros.length) {
    console.log(`${r.erros.length} erro(s):\n` + r.erros.slice(0, 80).join('\n'));
    process.exitCode = 1;
  }
}
