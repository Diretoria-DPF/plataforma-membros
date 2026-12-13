/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Gera dados/indicacoes.json: para cada ficha do Bulário, em quais protocolos brasileiros já reunidos a substância
// aparece, em que etapa, por quê (texto da própria etapa) e qual é o primeiro passo com remédio daquele protocolo.
// Nada é escrito aqui: tudo sai de dados/protocolos/. Uso: node tools/bulario/montar-indicacoes.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const base = new URL('../../frontend/modulos/bulario/', import.meta.url);
const B = createRequire(import.meta.url)(fileURLToPath(new URL('bulario-core.js', base)));
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\b(cloridrato|besilato|maleato|sodica|potassica|humana|de)\b/g, ' ').replace(/\s+/g, ' ').trim();
const nomesDe = (m) => norm(m.nome.replace(/\(.*?\)/g, '').split(':')[0]).split(' + ');

export function montar() {
  const dir = new URL('dados/protocolos/', base);
  const protocolos = fs.readdirSync(dir).filter((f) => !/^(internacional|referencias)\.json$/.test(f)).sort()
    .map((f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')));
  const saida = {};
  for (const item of B.itens()) {
    const principios = B.principios(item.id).map(norm);
    saida[item.id] = [];
    for (const p of protocolos) {
      const etapas = p.linhas.filter((l) => (l.medicamentos || []).some((m) => nomesDe(m).some((n) => principios.includes(n))));
      if (!etapas.length) continue;
      const primeiro = p.linhas.find((l) => (l.medicamentos || []).length);
      saida[item.id].push({
        condicao: p.id, nome: p.nome,
        etapas: etapas.map((l) => ({ etapa: l.etapa, texto: l.texto })),
        primeiro: { etapa: primeiro.etapa, remedios: primeiro.medicamentos.map((m) => m.nome.split(':')[0]) },
        fonte: { titulo: p.fontes[0].titulo, url: p.fontes[0].url },
      });
    }
  }
  return saida;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const saida = montar();
  fs.writeFileSync(new URL('dados/indicacoes.json', base), JSON.stringify(saida, null, 1) + '\n');
  console.log(Object.entries(saida).map(([k, v]) => `${k}:${v.length}`).join(' '));
}
