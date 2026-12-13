/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Resume os dados abertos da Anvisa (registros ativos) para as substâncias citadas no bulário: produtos novos,
// genéricos e similares. Uso: node tools/bulario/montar-anvisa.mjs <DADOS_ABERTOS_MEDICAMENTOS.csv> <AAAA-MM-DD>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const [CSV, DATA] = process.argv.slice(2);
if (!DATA) throw new Error('uso: montar-anvisa.mjs <csv> <data>');
const DIR = 'frontend/modulos/bulario/dados';
const core = createRequire(import.meta.url)(path.resolve('frontend/modulos/bulario/bulario-core.js'));

// Sais e formas não mudam a substância para esta comparação.
const SAIS = /\b(cloridrato|dicloridrato|bromidrato|besilato|maleato|mesilato|succinato|tartarato|hemitartarato|fumarato|hemifumarato|sulfato|fosfato|acetato|citrato|oxalato|hemioxalato|bissulfato|dipropionato|propionato|furoato|valerato|xinafoato|nitrato|carbonato|brometo|cloreto|monoidratad[oa]|di-?hidratad[oa]|tri-?hidratad[oa]|penta-?hidratad[oa]|anidr[oa]|hemi-?hidratad[oa]|potassic[oa]|sodic[oa]|calcic[oa])\b/g;
export const chave = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(.*?\)/g, ' ').replace(SAIS, ' ').replace(/^\s*(de|do|da)\s+|\s+(de|do|da)\s*$/g, ' ').replace(/\s+/g, ' ').trim().replace(/^de /, '').replace(/ de$/, '');

const alvo = new Map();
const usos = new Map();
const juntar = (nome, condicao) => String(nome).split(':')[0].replace(/\(.*?\)/g, '').split(/\s*(?:\+|\/| e | ou |,)\s*/).forEach((n) => {
  const k = chave(n);
  if (k.length <= 3) return;
  if (!alvo.has(k)) alvo.set(k, n.trim());
  if (condicao) usos.set(k, (usos.get(k) || new Set()).add(condicao));
});
for (const f of fs.readdirSync(path.join(DIR, 'protocolos'))) {
  if (f === 'internacional.json' || f === 'referencias.json') continue;
  const c = JSON.parse(fs.readFileSync(path.join(DIR, 'protocolos', f), 'utf8'));
  for (const l of c.linhas || []) for (const m of l.medicamentos || []) juntar(m.nome, c.nome);
}
for (const i of core.itens()) i.principios.forEach((n) => juntar(n));

function celulas(l) {
  const o = []; let a = '', aspas = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '"') { if (aspas && l[i + 1] === '"') { a += '"'; i++; } else aspas = !aspas; } else if (c === ';' && !aspas) { o.push(a); a = ''; } else a += c;
  }
  o.push(a); return o;
}
const linhas = new TextDecoder('latin1').decode(fs.readFileSync(CSV)).split(/\r?\n/);
const cab = celulas(linhas[0]);
const col = (n) => { const i = cab.indexOf(n); if (i < 0) throw new Error('coluna ausente: ' + n); return i; };
const [iTipo, iNome, iCat, iSit, iSub, iClasse] = ['TIPO_PRODUTO', 'NOME_PRODUTO', 'CATEGORIA_REGULATORIA', 'SITUACAO_REGISTRO', 'PRINCIPIO_ATIVO', 'CLASSE_TERAPEUTICA'].map(col);
const CATEGORIAS = { Novo: 'novos', 'Genérico': 'genericos', Similar: 'similares', 'Biológico': 'biologicos' };
const achados = new Map();
for (const l of linhas.slice(1)) {
  if (!l) continue;
  const c = celulas(l);
  if (c[iSit] !== 'Ativo' || c[iTipo] !== 'MEDICAMENTO' || !CATEGORIAS[c[iCat]]) continue;
  const subs = [...new Set(c[iSub].split(',').map(chave).filter(Boolean))];
  if (subs.length !== 1 || !alvo.has(subs[0])) continue; // só produto de uma substância
  const s = achados.get(subs[0]) || { nome: alvo.get(subs[0]), classes: new Set(), novos: new Set(), genericos: 0, similares: new Set(), biologicos: new Set() };
  if (c[iClasse]) s.classes.add(c[iClasse].trim());
  if (c[iCat] === 'Genérico') s.genericos++; else s[CATEGORIAS[c[iCat]]].add(c[iNome].trim());
  achados.set(subs[0], s);
}
const substancias = [...achados.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((s) => ({
  condicoes: [...(usos.get(chave(s.nome)) || [])],
  nome: s.nome.charAt(0).toUpperCase() + s.nome.slice(1), classes: [...s.classes].slice(0, 3), novos: [...s.novos].sort().slice(0, 30), genericos: s.genericos, biologicos: [...s.biologicos].sort().slice(0, 12),
  similares: [...s.similares].sort().slice(0, 60), total_similares: s.similares.size,
}));
fs.writeFileSync(path.join(DIR, 'anvisa.json'), JSON.stringify({ fonte: 'Anvisa, dados abertos (DADOS_ABERTOS_MEDICAMENTOS.csv)', url: 'https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv', baixadoEm: DATA, substancias }));
console.log('substâncias procuradas', alvo.size, 'encontradas', substancias.length, '| sem registro achado:', [...alvo.keys()].filter((k) => !achados.has(k)).join('; '));
