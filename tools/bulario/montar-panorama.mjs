/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Converte o recorte de saúde da população (fora do repositório) em dados/panorama.json, mais compacto.
// Não calcula nem estima nada: registro sem valor fica de fora e a tela diz "sem dado".
// Uso: node tools/bulario/montar-panorama.mjs <pasta com bulario-por-condicao.json e bulario-lacunas.json>
import fs from 'node:fs';
import path from 'node:path';

const pasta = process.argv[2];
if (!pasta) throw new Error('Informe a pasta do recorte.');
const ler = (n) => JSON.parse(fs.readFileSync(path.join(pasta, n), 'utf8'));
const textos = [];
const t = (v) => { const i = textos.indexOf(v); return i >= 0 ? i : textos.push(v) - 1; };
const dados = {};
for (const r of ler('bulario-por-condicao.json')) {
  if (r.valor === null) continue;
  if (!r.fonte?.url || !r.ano || !r.unidade) throw new Error(`Número sem fonte, ano ou unidade: ${r.condicao} ${r.local}`);
  const local = ((dados[r.condicao] ??= {})[r.local] ??= {});
  local[r.indicador] = [r.valor, r.ano, t(r.unidade), t(r.populacao), t(r.faixa_etaria), t(r.fonte.titulo), t(r.fonte.url)];
}
const lacunas = ler('bulario-lacunas.json');
const destino = new URL('../../frontend/modulos/bulario/dados/panorama.json', import.meta.url);
fs.writeFileSync(destino, JSON.stringify({ textos, motivos: lacunas.motivo_por_condicao, motivosMundo: lacunas.motivo_global, dados }) + '\n');
console.log(Object.keys(dados).length, 'condições,', fs.statSync(destino).size, 'bytes');
