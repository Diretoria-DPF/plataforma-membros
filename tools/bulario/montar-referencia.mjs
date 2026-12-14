/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Gera dados/referencia.json (nota do adulto de referência) a partir do recorte de parâmetros, fora do repositório.
// Sem licença confirmada, o número não é copiado: altura MÉDIA (NCD-RisC) e idade mediana MUNDIAL (ONU); a tela
// mostra só o link. Nada é calculado nem estimado.
// Uso: node tools/bulario/montar-referencia.mjs <pasta com bulario-parametros.json>
import fs from 'node:fs';
import path from 'node:path';

const pasta = process.argv[2];
if (!pasta) throw new Error('Informe a pasta do recorte.');
const bruto = JSON.parse(fs.readFileSync(path.join(pasta, 'bulario-parametros.json'), 'utf8'));
const fontes = [];
const f = (r) => {
  if (!r.fonte?.url || !r.ano) throw new Error(`Número sem fonte ou ano: ${r.local} ${r.indicador}`);
  const i = fontes.findIndex((x) => x.url === r.fonte.url && x.titulo === r.fonte.titulo);
  return i >= 0 ? i : fontes.push({ titulo: r.fonte.titulo, url: r.fonte.url }) - 1;
};
const locais = {};
for (const r of bruto.registros) {
  if (r.valor === null || r.indicador === 'altura_media' || r.indicador === 'peso_medio') continue;
  if (r.local === 'global' && r.indicador === 'idade_mediana') continue;
  const l = (locais[r.local] ??= { nome: r.nome, idade: null, imc: {}, faixas: {} });
  if (r.indicador === 'idade_mediana') l.idade = [r.valor, r.ano, f(r)];
  else if (r.indicador === 'imc_medio') l.imc[r.sexo] = [r.valor, r.ano, f(r)];
  else {
    const linhas = (l.faixas[r.sexo] ??= []);
    let linha = linhas.find((x) => x[0] === r.faixa_etaria);
    if (!linha) linhas.push((linha = [r.faixa_etaria, null, null, r.ano, f(r)]));
    linha[r.indicador === 'peso_mediano' ? 1 : 2] = r.valor;
  }
}
const destino = new URL('../../frontend/modulos/bulario/dados/referencia.json', import.meta.url);
fs.writeFileSync(destino, JSON.stringify({ icrp89: bruto.referencia.icrp89, fontes, locais }) + '\n');
console.log(Object.keys(locais).length, 'locais,', fs.statSync(destino).size, 'bytes');
