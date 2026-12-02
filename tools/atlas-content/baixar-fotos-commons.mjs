#!/usr/bin/env node
/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Fotos reais de microscopia (esfregaço de sangue e cortes histológicos) do Wikimedia Commons para o módulo Lâminas.
 * Para cada item da lista (arquivo JSON passado na linha de comando), lê na API do Commons a licença, o autor e o
 * endereço da imagem; RECUSA o que não for licença aberta (CC0, domínio público, CC BY, CC BY-SA); baixa a imagem
 * em 1920 px (tamanho padrão do servidor de miniaturas), reduz para até 1600 px, aplica o recorte opcional, grava em WebP e escreve os metadados de crédito ao lado.
 *
 *   NODE_USE_ENV_PROXY=1 node tools/atlas-content/baixar-fotos-commons.mjs <lista.json> <pasta-destino> <saida.json>
 *
 * lista.json: [{ "id": "neutrofilo", "arquivo": "File:....jpg", "recorte": [x, y, largura, altura] (em fração 0-1,
 *   opcional), "legenda": "...", "coloracao": "Wright", "aumento": "1000x" }]
 * Requer o ImageMagick (convert). O Commons limita o ritmo: o script espera entre as chamadas.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const API = 'https://commons.wikimedia.org/w/api.php';
const UA = { 'User-Agent': 'LAIFT-plataforma-educativa/1.0 (https://laift.com.br/licencas)' };
const ACEITAS = /^(CC0|Public domain|CC BY(-SA)? [0-9.]+)$/i;
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const semTags = (t) => String(t || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function api(params) {
  const u = `${API}?format=json&${new URLSearchParams(params)}`;
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(u, { headers: UA });
      return JSON.parse(await r.text());
    } catch { await espera((i + 1) * 30000); } // limite de ritmo (texto em vez de JSON) ou conexão recusada

  }
  throw new Error('Commons indisponível (limite de requisições)');
}

async function info(arquivo) {
  const j = await api({ action: 'query', titles: arquivo, prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1920',
    iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist|Credit|AttributionRequired|ImageDescription' });
  const p = Object.values(j.query.pages)[0];
  if (!p.imageinfo) throw new Error(`${arquivo}: não encontrado`);
  const ii = p.imageinfo[0];
  const m = ii.extmetadata || {};
  return {
    licenca: semTags((m.LicenseShortName || {}).value),
    licencaUrl: (m.LicenseUrl || {}).value || null,
    autor: semTags((m.Artist || {}).value) || semTags((m.Credit || {}).value) || 'Autor indicado na página do arquivo',
    pagina: ii.descriptionurl,
    url: ii.thumburl || ii.url,
    descricao: semTags((m.ImageDescription || {}).value).slice(0, 300),
    largura: ii.width,
    altura: ii.height,
  };
}

const [lista, pasta, saida] = process.argv.slice(2);
const itens = JSON.parse(fs.readFileSync(lista, 'utf8'));
fs.mkdirSync(pasta, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'commons-'));
const fotos = [];
for (const it of itens) {
  try {
    const i = await info(it.arquivo);
    if (!ACEITAS.test(i.licenca)) { console.log(`✘ ${it.id}: licença "${i.licenca}" fora das aceitas`); continue; }
    await espera(90000);
    let r = null;
    for (let t = 0; t < 5 && !(r && r.ok); t++) {
      try { r = await fetch(i.url, { headers: UA }); } catch { r = null; }
      if (!(r && r.ok)) await espera((t + 1) * 120000);
    }
    if (!(r && r.ok)) { console.log(`✘ ${it.id}: imagem HTTP ${r ? r.status : 'sem resposta'}`); continue; }
    const bruto = path.join(tmp, it.id);
    fs.writeFileSync(bruto, Buffer.from(await r.arrayBuffer()));
    const destino = path.join(pasta, `${it.id}.webp`);
    const args = [bruto, '-auto-orient'];
    if (it.recorte) {
      const [w, h] = execFileSync('identify', ['-format', '%w %h', bruto]).toString().split(' ').map(Number);
      const [x, y, rw, rh] = it.recorte;
      args.push('-crop', `${Math.round(rw * w)}x${Math.round(rh * h)}+${Math.round(x * w)}+${Math.round(y * h)}`, '+repage');
    }
    args.push('-strip', '-resize', '1600x1600>', '-quality', '74', destino);
    execFileSync('convert', args);
    const alteracoes = (it.recorte ? 'recortada, ' : '') + 'reduzida e convertida para WebP pela LAIFT';
    fotos.push({ ...it, arquivoLocal: path.basename(destino), autor: i.autor, licenca: i.licenca,
      licencaUrl: i.licencaUrl || (i.licenca.startsWith('CC0') ? 'https://creativecommons.org/publicdomain/zero/1.0/' : null),
      pagina: i.pagina, fonte: 'Wikimedia Commons', alteracoes });
    console.log(`✔ ${it.id}: ${i.licenca} · ${i.autor.slice(0, 40)} · ${(fs.statSync(destino).size / 1024).toFixed(0)} KB`);
    if (i.descricao) console.log(`  descrição no Commons (conferir coloração e aumento): ${i.descricao}`);
    await espera(90000);
  } catch (e) {
    console.log(`✘ ${it.id}: ${e.message}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
fs.writeFileSync(saida, JSON.stringify({ versao: 1, fonte: 'Wikimedia Commons (licença conferida na API do Commons por arquivo)', baixadoEm: new Date().toISOString().slice(0, 10), fotos }, null, 1) + '\n');
console.log(`${fotos.length} de ${itens.length} gravadas`);
