/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Coletor por país do Bulário: até 25 fontes (notícias + artigos/diretrizes/teses) e indicadores da OMS.
// Só APIs abertas, sem chave; guarda título, link, data e origem (nunca o texto da matéria). Retomável.
// Uso: node tools/bulario/coletar-paises.mjs <pasta-de-saída> [ISO3 ...]   (SEM_NOTICIAS=1 pula o GDELT, que limita pedidos)
import fs from 'node:fs';
import path from 'node:path';

const SAIDA = process.argv[2];
if (!SAIDA) throw new Error('informe a pasta de saída');
const SO = process.argv.slice(3);
const ALVO = 25, MAX_NOTICIAS = 15;
const DOENCAS = '(hypertension OR diabetes OR cholesterol OR depression OR asthma OR "back pain")';
const TEMAS = ['hypertension', 'diabetes', 'dyslipidemia', 'depression', 'asthma', '"back pain"', 'COPD', '"heart failure"', '"chronic kidney disease"', 'osteoporosis', '"rheumatoid arthritis"', 'obesity', 'smoking', 'epilepsy', '"coronary artery disease"'];
const RODADA = 2;
// Nomes que a OMS usa de um jeito e as afiliações ou o GDELT escrevem de outro. O primeiro vale para as notícias.
const APELIDOS = {
  USA: ['United States', 'USA'], GBR: ['United Kingdom', 'UK'], VNM: ['Vietnam', 'Viet Nam'], TUR: ['Turkey', 'Turkiye'], IRN: ['Iran'], RUS: ['Russia', 'Russian Federation'],
  KOR: ['South Korea', 'Korea'], PRK: ['North Korea'], VEN: ['Venezuela'], BOL: ['Bolivia'], TZA: ['Tanzania'], SYR: ['Syria'], LAO: ['Laos'], MDA: ['Moldova'],
  CIV: ["Cote d'Ivoire", 'Ivory Coast'], COD: ['Democratic Republic of the Congo'], CZE: ['Czech Republic', 'Czechia'], NLD: ['Netherlands'], PSE: ['Palestine'],
  CPV: ['Cape Verde', 'Cabo Verde'], SWZ: ['Eswatini', 'Swaziland'], MKD: ['North Macedonia', 'Macedonia'], BRN: ['Brunei'], FSM: ['Micronesia'],
};
const nomes = (p) => APELIDOS[p.Code] || [p.Title];
const INDICADORES = { expectativa_de_vida: 'WHOSIS_000001', hipertensao_prevalencia: 'NCD_HYP_PREVALENCE_A', diabetes_prevalencia: 'NCD_DIABETES_PREVALENCE_AGESTD' };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(url, tentativas = 3) {
  for (let i = 1; i <= tentativas; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(40000), headers: { 'user-agent': 'coletor-educativo/1.0' } });
      const txt = await r.text();
      if (r.ok && txt.trim().startsWith('{')) return { dados: JSON.parse(txt) };
      if (i === tentativas) return { erro: `HTTP ${r.status}: ${txt.slice(0, 80)}` };
    } catch (e) { if (i === tentativas) return { erro: e.message }; }
    await espera(8000 * i);
  }
}

const q = encodeURIComponent;
let ultimaGdelt = 0;
async function noticias(nome) {
  await espera(Math.max(0, 20000 - (Date.now() - ultimaGdelt))); // o GDELT pede 1 consulta a cada 5 s
  const pais = nome.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
  const r = await json(`https://api.gdeltproject.org/api/v2/doc/doc?query=${q(`${DOENCAS} sourcecountry:${pais}`)}&mode=artlist&maxrecords=60&sort=datedesc&timespan=3m&format=json`);
  ultimaGdelt = Date.now();
  if (r.erro) return { itens: [], erro: r.erro };
  const vistos = new Set(), porSite = {};
  const itens = (r.dados.articles || []).filter((a) => {
    const t = a.title.toLowerCase().replace(/\W+/g, ' ');
    porSite[a.domain] = (porSite[a.domain] || 0) + 1;
    if (vistos.has(t) || porSite[a.domain] > 3) return false;
    return vistos.add(t);
  }).slice(0, MAX_NOTICIAS).map((a) => ({ tipo: 'noticia', titulo: a.title.replace(/\s+/g, ' '), url: a.url, data: a.seendate.slice(0, 8), origem: a.domain, idioma: a.language }));
  return { itens };
}

async function consultar(consulta, quantos) {
  const r = await json(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${q(consulta)}&format=json&resultType=lite&pageSize=${quantos}`);
  if (r.erro) return { itens: [], erro: r.erro };
  return { itens: (r.dados.resultList?.result || []).map((a) => ({ tipo: 'artigo', titulo: a.title, url: a.doi ? `https://doi.org/${a.doi}` : `https://europepmc.org/article/${a.source}/${a.id}`, data: a.firstPublicationDate || String(a.pubYear), origem: a.journalTitle || a.source || 'Europe PMC', classe: a.pubType })) };
}

// Primeiro diretrizes e revisões; se faltar, amplia para outros estudos sobre os temas (autor ou título do país).
async function literatura(lista, quantos) {
  const aff = lista.map((n) => `AFF:"${n}"`).join(' OR '), tit = lista.map((n) => `TITLE:"${n}"`).join(' OR ');
  const temas = TEMAS.map((t) => `TITLE:${t}`).join(' OR ');
  const periodo = 'FIRST_PDATE:[2019-01-01 TO 2026-12-31]';
  const vistos = new Set(), itens = [];
  const juntar = (r) => r.itens.forEach((x) => { const k = (x.titulo || '').toLowerCase(); if (k && !vistos.has(k) && itens.length < quantos) { vistos.add(k); itens.push(x); } });
  const um = await consultar(`(${aff}) AND (TITLE:guideline OR TITLE:guidelines OR TITLE:consensus OR TITLE:protocol OR PUB_TYPE:"systematic review") AND (${temas}) AND ${periodo}`, quantos);
  juntar(um);
  let erro = um.erro;
  if (itens.length < quantos) {
    const dois = await consultar(`((${tit}) AND (${temas}) AND ${periodo}) OR ((${aff}) AND (TITLE:treatment OR TITLE:management OR TITLE:prevalence) AND (${temas}) AND ${periodo})`, quantos);
    juntar(dois);
    erro = erro || dois.erro;
  }
  return { itens, erro };
}

async function indicadores() {
  const saida = {};
  for (const [nome, cod] of Object.entries(INDICADORES)) {
    const r = await json(`https://ghoapi.azureedge.net/api/${cod}`);
    saida[nome] = {};
    if (r.erro) { console.log('indicador falhou', nome, r.erro); continue; }
    for (const v of r.dados.value) {
      if (v.SpatialDimType !== 'COUNTRY' || v.NumericValue == null) continue;
      if (v.Dim1 && !['SEX_BTSX'].includes(v.Dim1)) continue;
      const a = saida[nome][v.SpatialDim];
      if (!a || v.TimeDim > a.ano) saida[nome][v.SpatialDim] = { valor: Math.round(v.NumericValue * 10) / 10, ano: v.TimeDim, codigo: cod };
    }
  }
  return saida;
}

fs.mkdirSync(path.join(SAIDA, 'paises'), { recursive: true });
const lista = await json('https://ghoapi.azureedge.net/api/DIMENSION/COUNTRY/DimensionValues');
if (lista.erro) throw new Error(lista.erro);
const paises = lista.dados.value.filter((p) => p.ParentCode && (!SO.length || SO.includes(p.Code)));
const ind = await indicadores();
let n = 0;
for (const p of paises) {
  n++;
  const arq = path.join(SAIDA, 'paises', `${p.Code}.json`);
  const antes = fs.existsSync(arq) ? JSON.parse(fs.readFileSync(arq, 'utf8')) : null;
  if (antes && !antes.erros.length && (antes.rodada === RODADA || antes.total >= ALVO)) continue;
  const tidas = (antes?.fontes || []).filter((f) => f.tipo === 'noticia');
  const not = tidas.length ? { itens: tidas } : process.env.SEM_NOTICIAS ? { itens: [], erro: 'não consultadas (limite do serviço)' } : await noticias(nomes(p)[0]);
  const lit = await literatura(nomes(p), ALVO - not.itens.length);
  const fontes = [...not.itens, ...lit.itens];
  const erros = [not.erro && `noticias: ${not.erro}`, lit.erro && `literatura: ${lit.erro}`].filter(Boolean);
  const indic = Object.fromEntries(Object.entries(ind).filter(([, m]) => m[p.Code]).map(([k, m]) => [k, m[p.Code]]));
  fs.writeFileSync(arq, JSON.stringify({ iso3: p.Code, nome: p.Title, regiao: p.ParentTitle, coletadoEm: new Date().toISOString(), rodada: RODADA, total: fontes.length, indicadores: indic, erros, fontes }, null, 1));
  console.log(`${n}/${paises.length} ${p.Code} noticias=${not.itens.length} artigos=${lit.itens.length}${erros.length ? ' ERRO ' + erros.join(' | ') : ''}`);
}

// Índice (para o mapa) e títulos repetidos entre países.
const todos = fs.readdirSync(path.join(SAIDA, 'paises')).map((f) => JSON.parse(fs.readFileSync(path.join(SAIDA, 'paises', f), 'utf8')));
const rep = new Map();
for (const p of todos) for (const f of p.fontes) {
  const k = f.titulo.toLowerCase().replace(/\W+/g, ' ').trim();
  const v = rep.get(k) || { titulo: f.titulo, url: f.url, paises: [] };
  if (!v.paises.includes(p.iso3)) v.paises.push(p.iso3);
  rep.set(k, v);
}
const repetidos = [...rep.values()].filter((v) => v.paises.length > 1).sort((a, b) => b.paises.length - a.paises.length);
fs.writeFileSync(path.join(SAIDA, 'repetidos.json'), JSON.stringify(repetidos, null, 1));
const indice = todos.map((p) => ({ iso3: p.iso3, nome: p.nome, regiao: p.regiao, total: p.total, noticias: p.fontes.filter((f) => f.tipo === 'noticia').length, completo: p.total >= ALVO, erros: p.erros.length, indicadores: p.indicadores }));
fs.writeFileSync(path.join(SAIDA, 'indice.json'), JSON.stringify(indice, null, 1));
console.log(`FIM paises=${indice.length} com25=${indice.filter((x) => x.completo).length} semfonte=${indice.filter((x) => !x.total).length} fontes=${indice.reduce((s, x) => s + x.total, 0)} comErro=${indice.filter((x) => x.erros).length} repetidos=${repetidos.length}`);
