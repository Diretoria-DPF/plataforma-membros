/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Leva a coleta por país para o Mapa de saúde: camadas de prevalência (OMS) e, por país, diretrizes, estudos e
// notícias triadas. Só título, link, data e origem. Uso: node tools/bulario/montar-mapa.mjs <pasta-da-coleta> <noticias-aceitas.json> <noticias-ids.json>
import fs from 'node:fs';
import path from 'node:path';

const [COLETA, ACEITAS, IDS] = process.argv.slice(2);
if (!IDS) throw new Error('uso: montar-mapa.mjs <coleta> <noticias-aceitas.json> <noticias-ids.json>');
const ler = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const DADOS = 'frontend/modulos/mapa/dados';
const agora = new Date().toISOString();

const CAMADAS = [
  { id: 'hipertensao', arquivo: 'doencas-hipertensao.json', nome: 'Pressão alta (30 a 79 anos, padronizada por idade)', codigo: 'NCD_HYP_PREVALENCE_A', idade: null },
  { id: 'diabetes', arquivo: 'doencas-diabetes.json', nome: 'Diabetes (18 anos ou mais, padronizada por idade)', codigo: 'NCD_DIABETES_PREVALENCE_AGESTD', idade: 'AGEGROUP_YEARS18-PLUS' },
];
const indice = ler(path.join(DADOS, 'indice.json'));
const conhecidos = new Set(ler(path.join(DADOS, 'fronteiras.json')).paises.map((p) => p.iso3));

for (const c of CAMADAS) {
  const url = `https://ghoapi.azureedge.net/api/${c.codigo}`;
  const r = await fetch(url + "?$filter=Dim1%20eq%20'SEX_BTSX'", { signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(c.codigo + ' HTTP ' + r.status);
  const valores = {};
  for (const v of (await r.json()).value) {
    if (v.SpatialDimType !== 'COUNTRY' || v.NumericValue == null || (v.Dim2 || null) !== c.idade) continue;
    const a = valores[v.SpatialDim];
    if (!a || v.TimeDim > a.ano) valores[v.SpatialDim] = { valor: Math.round(v.NumericValue * 10) / 10, ano: v.TimeDim };
  }
  const anos = Object.values(valores).map((v) => v.ano);
  const ano = anos.sort((a, b) => anos.filter((x) => x === b).length - anos.filter((x) => x === a).length)[0];
  fs.writeFileSync(path.join(DADOS, c.arquivo), JSON.stringify({ indicador: c.id, grupo: 'doencas', nome: c.nome, codigo: c.codigo, unidade: '%', casas: 1, ano, fonte: 'OMS, Global Health Observatory', url, licenca: 'CC BY-NC-SA 3.0 IGO (OMS)', baixadoEm: agora, status: 'ok', valores }));
  if (!indice.indicadores.some((i) => i.id === c.id)) indice.indicadores.push({ id: c.id, grupo: 'doencas', arquivo: c.arquivo, nome: c.nome, status: 'ok' });
  console.log(c.id, Object.keys(valores).length, 'países; BRA', JSON.stringify(valores.BRA));
}
fs.writeFileSync(path.join(DADOS, 'indice.json'), JSON.stringify(indice));

// Entidades nacionais da comparação internacional. OMS, ESC, ESC/EAS e GINA valem para várias nações e ficam fora.
const ORGAOS = [[/chile/i, 'CHL'], [/nova zel/i, 'NZL'], [/canad/i, 'CAN'], [/reino unido|^SIGN|esc[oó]cia/i, 'GBR'], [/estados unidos|EUA|AHA|^ACC|ADA\)|American|CDC|NAEPP/, 'USA'], [/japan|jap[aã]o|japon/i, 'JPN'],
  [/chin/i, 'CHN'], [/india|RSSDI/i, 'IND'], [/South Afric|SA Heart|África do Sul/i, 'ZAF'], [/brasil/i, 'BRA'], [/korean/i, 'KOR'], [/alemanha/i, 'DEU'], [/espanha/i, 'ESP'], [/austr[aá]lia/i, 'AUS'], [/irlanda/i, 'IRL'], [/fran[cç]/i, 'FRA']];
const NOMES = { hipertensao: 'Pressão alta', 'dor-cronica': 'Dor crônica', dislipidemia: 'Colesterol', depressao: 'Depressão', 'diabetes-tipo-2': 'Diabetes tipo 2', 'doenca-coronariana': 'Doenças do coração', asma: 'Asma', dpoc: 'DPOC', 'insuficiencia-cardiaca': 'Insuficiência cardíaca', 'doenca-renal-cronica': 'Doença renal', osteoporose: 'Osteoporose', 'artrite-reumatoide': 'Artrite reumatoide', obesidade: 'Obesidade', tabagismo: 'Tabagismo', epilepsia: 'Epilepsia' };
const diretrizes = {};
for (const [cond, lista] of Object.entries(ler('frontend/modulos/bulario/dados/protocolos/internacional.json'))) {
  for (const e of lista) {
    const achado = ORGAOS.find(([re]) => re.test(e.pais_ou_orgao));
    if (!achado) continue;
    (diretrizes[achado[1]] ||= []).push({ condicao: NOMES[cond], orgao: e.pais_ou_orgao, ano: e.ano || null, diverge: e.tipo === 'diverge', url: e.url || null });
  }
}

const idsNoticias = ler(IDS);
const aceitas = new Set(ler(ACEITAS).map((i) => idsNoticias[i]));
const coleta = fs.readdirSync(path.join(COLETA, 'paises')).map((f) => ler(path.join(COLETA, 'paises', f)));
const emQuantos = new Map();
const chave = (t) => t.toLowerCase().replace(/\W+/g, ' ').trim();
for (const p of coleta) for (const k of new Set(p.fontes.map((f) => chave(f.titulo)))) emQuantos.set(k, (emQuantos.get(k) || 0) + 1);

const web = (u) => /^https?:\/\//.test(u || '');
const item = (f) => ({ titulo: f.titulo.replace(/<[^>]+>/g, ''), url: f.url, data: f.data, origem: f.origem, paises: emQuantos.get(chave(f.titulo)) });
const paises = {};
for (const p of coleta) {
  if (!conhecidos.has(p.iso3)) continue;
  const artigos = p.fontes.filter((f) => f.tipo === 'artigo' && web(f.url)).map(item)
    .sort((a, b) => a.paises - b.paises || String(b.data).localeCompare(String(a.data))).slice(0, 6);
  const noticias = p.fontes.filter((f) => f.tipo === 'noticia' && web(f.url) && aceitas.has(f.url)).map(item)
    .sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 5);
  const dir = diretrizes[p.iso3] || [];
  if (artigos.length || noticias.length || dir.length) paises[p.iso3] = { diretrizes: dir, artigos, noticias };
}
fs.writeFileSync(path.join(DADOS, 'saude-por-pais.json'), JSON.stringify({ coletadoEm: agora.slice(0, 10), paises }));
const soma = (k) => Object.values(paises).reduce((s, x) => s + x[k].length, 0);
console.log('países', Object.keys(paises).length, 'artigos', soma('artigos'), 'noticias', soma('noticias'), 'diretrizes', soma('diretrizes'));
