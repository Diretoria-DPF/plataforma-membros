#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * acervo.mjs — guarda o material bruto das fontes (conjuntos integrais, páginas de termos, robots.txt) no bucket R2
 * PRIVADO 'laift-acervo-fontes' (sem domínio público), para consulta restrita da Diretoria. Nada daqui vai ao site.
 *
 * Uso: CLOUDFLARE_API_TOKEN=... node tools/lab/catalogo/acervo.mjs <chave-no-bucket>=<arquivo local> [...]
 * Cada envio entra no manifesto (chave, tamanho, SHA-256, data); o manifesto vai ao bucket (MANIFESTO.json) e a uma cópia
 * em tools/lab/catalogo/externas/acervo-manifesto.json, que vai ao repositório (só metadados, nenhum conteúdo).
 * O token nunca é gravado nem impresso.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const MANIFESTO_LOCAL = path.join(AQUI, 'externas', 'acervo-manifesto.json');
const BUCKET = 'laift-acervo-fontes';
const API = 'https://api.cloudflare.com/client/v4';

async function cf(rota, opcoes = {}) {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error('falta CLOUDFLARE_API_TOKEN');
  const r = await fetch(API + rota, { ...opcoes, headers: { Authorization: `Bearer ${token}`, ...(opcoes.headers || {}) } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) throw new Error(`Cloudflare ${r.status}: ${JSON.stringify(d.errors || d).slice(0, 200)}`);
  return d.result;
}

async function conta() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const contas = await cf('/accounts');
  if (contas.length !== 1) throw new Error('defina CLOUDFLARE_ACCOUNT_ID (há mais de uma conta)');
  return contas[0].id;
}

const MIME = { '.json': 'application/json', '.csv': 'text/csv', '.tsv': 'text/tab-separated-values', '.tab': 'text/tab-separated-values',
  '.txt': 'text/plain', '.html': 'text/html', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.zip': 'application/zip' };

async function main() {
  const pares = process.argv.slice(2).map((a) => a.split('=')).filter((p) => p.length === 2);
  if (!pares.length) { console.error('uso: acervo.mjs <chave>=<arquivo> ...'); process.exit(2); }
  const id = await conta();
  const manifesto = fs.existsSync(MANIFESTO_LOCAL) ? JSON.parse(fs.readFileSync(MANIFESTO_LOCAL, 'utf8')) : { bucket: BUCKET, privado: true, arquivos: {} };
  for (const [chave, arq] of pares) {
    if (!/^[a-z0-9][a-z0-9._/-]*$/i.test(chave) || chave.includes('..')) throw new Error(`chave inválida: ${chave}`);
    const buf = fs.readFileSync(arq);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
    if (manifesto.arquivos[chave]?.sha256 === sha256) { console.log(`= ${chave} (sem mudança)`); continue; }
    await cf(`/accounts/${id}/r2/buckets/${BUCKET}/objects/${encodeURI(chave)}`, {
      method: 'PUT', body: buf, headers: { 'Content-Type': MIME[path.extname(arq).toLowerCase()] || 'application/octet-stream' },
    });
    manifesto.arquivos[chave] = { tamanho: buf.length, sha256, enviado: new Date().toISOString() };
    console.log(`+ ${chave} (${buf.length} bytes)`);
  }
  manifesto.atualizado = new Date().toISOString();
  const texto = JSON.stringify(manifesto, null, 1);
  await cf(`/accounts/${id}/r2/buckets/${BUCKET}/objects/MANIFESTO.json`, { method: 'PUT', body: texto, headers: { 'Content-Type': 'application/json' } });
  fs.writeFileSync(MANIFESTO_LOCAL, texto + '\n');
  console.log(`acervo: ${Object.keys(manifesto.arquivos).length} arquivos no manifesto`);
}

main().catch((e) => { console.error(`acervo: ${e.message}`); process.exit(1); });
