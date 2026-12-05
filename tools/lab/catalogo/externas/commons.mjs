/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * commons.mjs — fotos abertas das substâncias do catálogo (Wikimedia Commons, imagem P18 do Wikidata).
 *
 * Só usa caminhos permitidos pelo robots.txt para o agente genérico ("*"):
 *   - https://www.wikidata.org/wiki/Special:EntityData/<QID>.json
 *   - https://commons.wikimedia.org/wiki/File:<nome>      (página HTML do arquivo)
 *   - https://upload.wikimedia.org/...                     (miniatura de 330 px)
 * NUNCA usa /w/ (api.php, index.php), Special:FilePath nem query.wikidata.org/sparql.
 * O script confere o robots.txt ao iniciar (e antes de cada requisição só admite esses três padrões).
 *
 * Fases (retomáveis; tudo que já está no cache não é baixado de novo):
 *   1  QIDs -> P18 (cache/wd/<QID>.json)
 *   2  páginas File: -> licença, autor, original, classificação (cache/pag/<hash>.html)
 *   3  miniaturas das fotos aceitas -> fotos/<InChIKey>.jpg (via commons_img.py, Pillow) + fotos.json
 *
 * Uso (Node 22+):
 *   NODE_USE_ENV_PROXY=1 node commons.mjs [--catalogo <dir>] [--cache <dir>] [--fase 1|2|3|todas]
 *
 * Ritmo: no máximo 1 requisição por segundo por host; em 429/503 espera 30 s e repete até 3 vezes.
 * Nada de contornar bloqueio. User-Agent genérico. Páginas/imagens baixadas são tratadas como dados não
 * confiáveis: só são lidas como texto ou decodificadas pelo Pillow, nunca executadas.
 * Aceita só domínio público, CC0, CC BY x.x e CC BY-SA x.x (marca bysa); recusa NC/ND/GFDL-só/FAL/desconhecida.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..', '..', '..', '..');
const UA = 'Mozilla/5.0 (compatible; pesquisa-academica)';
const FONTE = 'Wikimedia Commons (imagem P18 do Wikidata)';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const CATALOGO = path.resolve(opt('catalogo', path.join(RAIZ, 'frontend/modulos/laboratorio/catalogo')));
const CACHE = path.resolve(opt('cache', path.join(os.tmpdir(), 'commons-cache')));
const FASE = opt('fase', 'todas');
const PARCIAL = args.includes('--parcial'); // grava fotos.json só com o que já está no cache (sem rede para o que falta)

// ---------------------------------------------------------------- robots.txt e limites de caminho
const HOSTS = ['www.wikidata.org', 'commons.wikimedia.org', 'upload.wikimedia.org'];
const REGRAS = {};

function parseRobots(txt) {
  const regras = []; let grupoCoringa = false, emGrupo = false;
  for (const linha of txt.split(/\r?\n/)) {
    const l = linha.replace(/#.*/, '').trim(); if (!l) { continue; }
    const m = l.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') { if (!emGrupo) grupoCoringa = false; emGrupo = true; if (v === '*') grupoCoringa = true; }
    else if (k === 'allow' || k === 'disallow') { emGrupo = false; if (grupoCoringa && v) regras.push({ allow: k === 'allow', p: v }); }
    else emGrupo = false;
  }
  return regras;
}
function casa(p, caminho) {
  const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return re.test(caminho);
}
function robotsPermite(host, caminho) {
  let melhor = null;
  for (const r of REGRAS[host] || []) {
    if (!casa(r.p, caminho)) continue;
    if (!melhor || r.p.length > melhor.p.length || (r.p.length === melhor.p.length && r.allow)) melhor = r;
  }
  return !melhor || melhor.allow;
}
// Padrões que este script aceita pedir (além de o robots.txt precisar permitir).
function permitido(url) {
  let u; try { u = new URL(url); } catch { return false; }
  if (u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) return false;
  const p = decodeURIComponent(u.pathname);
  if (u.hostname === 'www.wikidata.org' && !/^\/wiki\/Special:EntityData\/Q\d+\.json$/.test(p)) return false;
  if (u.hostname === 'commons.wikimedia.org' && !/^\/wiki\/File:[^]+$/.test(p)) return false;
  if (u.hostname === 'upload.wikimedia.org' && !p.startsWith('/wikipedia/commons/')) return false;
  if (/^\/w\//.test(p) || /Special:FilePath/i.test(p)) return false;
  return robotsPermite(u.hostname, u.pathname);
}
async function carregarRobots() {
  for (const h of HOSTS) {
    const r = await fetch(`https://${h}/robots.txt`, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`robots.txt de ${h}: HTTP ${r.status}`);
    REGRAS[h] = parseRobots(await r.text());
  }
  const testes = [
    ['https://www.wikidata.org/wiki/Special:EntityData/Q2270.json', true],
    ['https://commons.wikimedia.org/wiki/File:Aspirin.jpg', true],
    ['https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/330px-X.jpg', true],
    ['https://www.wikidata.org/w/api.php', false],
    ['https://commons.wikimedia.org/w/index.php', false],
    ['https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg', false],
  ];
  for (const [u, esperado] of testes) {
    const x = new URL(u);
    const ok = esperado ? permitido(u) : (!permitido(u));
    if (!ok) throw new Error('robots.txt mudou ou verificação falhou para ' + u + '; parando.');
  }
}

// ---------------------------------------------------------------- HTTP com ritmo e tentativas
const ultimo = {};
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
async function ritmo(host) {
  const agora = Date.now(), prox = (ultimo[host] || 0) + (host === 'upload.wikimedia.org' ? 5000 : 1000);
  ultimo[host] = Math.max(agora, prox);
  if (prox > agora) await dormir(prox - agora);
}
/** Devolve { status, buf, tipo } (status 404/410 sem repetir); lança após 3 tentativas em 429/503/erro de rede. */
async function baixar(url, { aceita } = {}) {
  let atual = url;
  for (let salto = 0; salto < 4; salto++) {
    if (!permitido(atual)) throw new Error('caminho não permitido: ' + atual);
    const host = new URL(atual).hostname;
    let resp = null;
    for (let t = 0; t <= 3; t++) {
      await ritmo(host);
      try {
        resp = await fetch(atual, { headers: { 'User-Agent': UA, ...(aceita ? { Accept: aceita } : {}) }, redirect: 'manual' });
      } catch (e) { resp = null; if (t === 3) throw e; await dormir(30000); continue; }
      if (resp.status === 429 || resp.status === 503) {
        if (t === 3) throw new Error(`HTTP ${resp.status} persistente em ${atual}`);
        await resp.arrayBuffer().catch(() => {}); await dormir(30000); continue;
      }
      break;
    }
    if (resp.status >= 300 && resp.status < 400 && resp.headers.get('location')) {
      atual = new URL(resp.headers.get('location'), atual).href; await resp.arrayBuffer().catch(() => {}); continue;
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    return { status: resp.status, buf, tipo: resp.headers.get('content-type') || '', url: atual };
  }
  throw new Error('redirecionamentos demais: ' + url);
}

// ---------------------------------------------------------------- utilitários de texto/HTML
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodificar = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return ''; } }
  return ENT[e.toLowerCase()] ?? m;
});
const textoPuro = (h) => decodificar(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const lerJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const gravarJson = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(o)); fs.renameSync(f + '.tmp', f); };

// ---------------------------------------------------------------- catálogo
function lerCatalogo() {
  const dir = path.join(CATALOGO, 'p');
  const itens = []; // { ik, qid, nome }
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const j = lerJson(path.join(dir, f));
    for (const fi of j.fichas || []) {
      const q = fi.ids && fi.ids.wikidata;
      if (/^Q\d+$/.test(q || '')) itens.push({ ik: fi.id, qid: q, nome: (fi.nome && (fi.nome.pt || fi.nome.en)) || fi.id });
    }
  }
  return itens;
}

// ---------------------------------------------------------------- fase 1: P18
async function fase1(itens) {
  const qids = [...new Set(itens.map((i) => i.qid))];
  const dir = path.join(CACHE, 'wd');
  let feitos = 0, novos = 0;
  for (const q of qids) {
    const arq = path.join(dir, q + '.json');
    feitos++;
    if (fs.existsSync(arq)) continue;
    const r = await baixar(`https://www.wikidata.org/wiki/Special:EntityData/${q}.json`, { aceita: 'application/json' });
    let reg;
    if (r.status === 404 || r.status === 410) reg = { qid: q, status: r.status, p18: [] };
    else if (r.status !== 200) { console.error('fase1', q, 'HTTP', r.status); continue; }
    else {
      let j; try { j = JSON.parse(r.buf.toString('utf8')); } catch { console.error('fase1', q, 'JSON inválido'); continue; }
      const e = j.entities && (j.entities[q] || Object.values(j.entities)[0]);
      const cl = (e && e.claims && e.claims.P18) || [];
      const p18 = cl.filter((c) => c.mainsnak && c.mainsnak.snaktype === 'value' && typeof c.mainsnak.datavalue.value === 'string' && c.rank !== 'deprecated')
        .map((c) => ({ f: c.mainsnak.datavalue.value, r: c.rank }))
        .sort((a, b) => (b.r === 'preferred') - (a.r === 'preferred'));
      reg = { qid: q, status: 200, p18 };
    }
    gravarJson(arq, reg); novos++;
    if (novos % 100 === 0) console.log(`fase1: ${feitos}/${qids.length} QIDs (${novos} novos)`);
  }
  console.log(`fase1: concluída, ${qids.length} QIDs`);
}

// ---------------------------------------------------------------- fase 2: páginas File:
export function analisarPagina(html, nomeArquivo) {
  const h = html.replace(/&#95;/g, '_');
  // licenças: sequência dos metadados de máquina licensetpl_* (cada licença começa em licensetpl_short;
  // licensetpl_link vem antes dela). O contêiner varia (table/div), então lê-se a sequência de spans.
  const licencas = [];
  let atual = null, linkPendente = '';
  const reTok = /<span class="licensetpl_(short|long|link_req|attr_req|link|attr)"[^>]*>([\s\S]*?)<\/span>(?=\s*(?:<span class="licensetpl_|<\/(?:div|td|table)|<!--|<(?:div|table)\b|$))/g;
  for (const m of h.matchAll(reTok)) {
    const k = m[1], v = textoPuro(m[2]);
    if (k === 'short') { atual = { curta: v, longa: '', url: linkPendente, atribReq: false, atrib: '', visto: false }; linkPendente = ''; licencas.push(atual); }
    else if (k === 'link') { if (atual && !atual.visto) atual.url = atual.url || v; else linkPendente = v; }
    else if (!atual) continue;
    else if (k === 'long') atual.longa = v;
    else if (k === 'attr_req') { atual.atribReq = /^true$/i.test(v); atual.visto = true; }
    else if (k === 'attr') atual.atrib = v;
  }
  if (!licencas.length) { // modelo sem metadados de máquina: deduz da URL oficial da licença
    for (const m of h.matchAll(/<(?:table|div)[^>]*class="[^"]*\blicensetpl\b[^"]*"[^>]*>([\s\S]*?)<\/(?:table|div)>/g)) {
      const b = m[1];
      const cc = b.match(/https?:\/\/creativecommons\.org\/(?:licenses\/([a-z-]+)\/(\d\.\d)|publicdomain\/(zero)\/1\.0)[^"\s<]*/i);
      if (cc) { const nome = cc[3] ? 'CC0 1.0' : `CC ${cc[1].toUpperCase()} ${cc[2]}`; licencas.push({ curta: nome, longa: nome, url: decodificar(cc[0]), atribReq: !cc[3], atrib: '' }); }
      else if (/GNU Free Documentation|GFDL/i.test(b)) licencas.push({ curta: 'GFDL', longa: 'GFDL', url: '', atribReq: true, atrib: '' });
      else if (/public domain|domínio público/i.test(textoPuro(b))) licencas.push({ curta: 'Public domain', longa: 'Public domain', url: '', atribReq: false, atrib: '' });
    }
  }
  // autor
  let autor = '';
  const a = h.match(/id="fileinfotpl_aut"[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/);
  if (a) autor = textoPuro(a[1]);
  if (/^no machine-readable author provided/i.test(autor)) autor = autor.replace(/^no machine-readable author provided\.?\s*/i, '').replace(/\s*assumed\b.*$/i, '').trim();
  // descrição (para classificar)
  let desc = '';
  const d = h.match(/id="fileinfotpl_desc"[^>]*>[\s\S]*?<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/);
  if (d) desc = textoPuro(d[1]).slice(0, 400);
  // original
  let original = '';
  const o = h.match(/class="fullMedia"[^>]*>\s*(?:<bdi[^>]*>)?\s*<a href="([^"]+)"/);
  if (o) original = decodificar(o[1]).split('?')[0];
  // dimensões
  const dim = h.match(/<div class="fullImageLink"[\s\S]*?data-file-width="(\d+)"\s+data-file-height="(\d+)"/);
  // categorias (visíveis e ocultas)
  const cats = [...new Set([...h.matchAll(/href="\/wiki\/Category:([^"#?]+)"/g)].map((x) => decodeURIComponent(x[1]).replace(/_/g, ' ')))];
  return { licencas, autor, desc, original, larg: dim ? +dim[1] : null, alt: dim ? +dim[2] : null, cats, nome: nomeArquivo };
}

export function escolherLicenca(licencas) {
  // preferência: PD/CC0 > CC BY > CC BY-SA
  const motivos = [];
  const aceitas = [];
  for (const l of licencas) {
    const s = (l.curta || l.longa || '').trim();
    if (!s) { motivos.push('licença sem nome'); continue; }
    if (/\b(NC|ND)\b|noncommercial|noderiv/i.test(s)) { motivos.push('NC/ND: ' + s); continue; }
    if (/^(public domain|pd\b|pd-|cc0|cc[- ]zero)/i.test(s) && !/\bfair use|non-free|not\b/i.test(s)) { aceitas.push({ rank: 0, l, nome: s, bysa: false }); continue; }
    if (/^CC[ -]BY(-SA)?[ -]\d\.\d/i.test(s)) { const sa = /^CC[ -]BY-SA/i.test(s); aceitas.push({ rank: sa ? 2 : 1, l, nome: s, bysa: sa }); continue; }
    motivos.push((/GFDL/i.test(s) ? 'GFDL/outra: ' : /FAL|free art/i.test(s) ? 'FAL: ' : 'licença não aceita: ') + s);
  }
  aceitas.sort((a, b) => a.rank - b.rank);
  if (aceitas.length) return { ok: true, ...aceitas[0] };
  return { ok: false, motivo: motivos.length ? [...new Set(motivos)].join('; ') : 'licença desconhecida' };
}

const RE_ESTRUTURA = /\b(structures?|struktur|skeletal|formulae?|formel|f[óo]rmula|lewis|ball[- _]*(and|&)?[- _]*stick|stick|spacefill|space[- _]filling|3d|mechanism|synthesis|reactions?|scheme|chemdraw|isomers?|stereo\w*|enantiomers?|wedge|conformers?|diagram|orbitals?|resonance|tautomers?|biosynthesis|pathway|haworth|fischer|newman|unit cell|lattice|sketch|drawing|icon|symbol)\b/i;
const RE_ESTRUTURA_CAT = /(skeletal formula|structural formula|chemical structure|3d model|ball-and-stick|space-filling|stereochem|molecular model|chemical diagram|chemical reaction|lewis structure|chemical formula|spectr|crystal structure)/i;
const RE_OUTRO = /\b(plants?|planta|flowers?|bl[uü]te|leaf|leaves|folha|trees?|fruits?|seeds?|bark|herbs?|mushrooms?|fung\w*|animals?|insects?|birds?|fish|butterfl\w*|maps?|karte|mapa|logo|portrait|porträt|persons?|man|woman|scientists?|chemists?|laborator\w*|buildings?|factory|mines?|mining|quarry|pipeline|tank|truck|apparatus|reactor|graphs?|charts?|plot|spectrum|nmr|ir|uv[- ]?vis|labels?|warning|hazard|signs?|poster|flag|stamp|coin|banknote|painting|illustration|cartoon|taxon|habitus|inflorescence|botanical|cultivar|garden|forest|landscape|sunset|sea|ocean|river|lake|volcano|glacier|crater|cave|city|street|museum|statue|monument|grave|book|cover|title page|periodic table|larvae|herbarium|erbario|buttons|cells?|stain\w*|microscop\w*|histolog\w*|tissue)\b/i;
const RE_OUTRO_CAT = /\b(plants|flowers|taxa|trees|fruits|fungi|animals|insects|birds|maps|logos|portraits|people|buildings|factories|mines|chemists|scientists|illustrations|diagrams|graphs|spectra|periodic table|botanical|habitats|landscapes|microscopy|histology)\b/i;
const RE_MINERAL = /(crystal|cristal|kristall|mineral|specimen|powder|sample|solid|vial|bottle|flask|ampoule|pellet|tablet|granule|lump|chunk|crystalline|precipitate|ingot|flakes|salt|pure|metal|nugget)/i;
const RE_FOTO_CAT = /(photograph|samples? of|crystals?|minerals?|chemical elements? samples|powders?|liquid |solid )/i;

export function classificar(p) {
  const nome = p.nome.replace(/_/g, ' ');
  const ext = (nome.match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase();
  const catTxt = p.cats.join(' | ');
  const pistas = `${nome} ${p.desc}`;
  if (ext === 'svg') return { tipo: 'estrutura', motivo: 'SVG' };
  if (!['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'gif'].includes(ext)) return { tipo: 'outro', motivo: 'formato ' + ext };
  if (RE_ESTRUTURA.test(nome) || RE_ESTRUTURA_CAT.test(catTxt)) return { tipo: 'estrutura', motivo: 'nome/categoria de estrutura' };
  const minCrist = RE_MINERAL.test(pistas) || /(mineral|crystal|chemical element samples|chemical compounds|powders|salts)/i.test(catTxt);
  const fotoCat = RE_FOTO_CAT.test(catTxt) || /(taken with|photographs? by|photographs? of)/i.test(catTxt);
  if (RE_OUTRO.test(nome)) return /\b(crystals?|crystalline|kristall|mineral|specimen|sample|powder)\b/i.test(nome) && !/\b(apparatus|cells?|plants?|flowers?|herbarium|erbario|larvae)\b/i.test(nome) ? { tipo: 'foto', motivo: 'mineral/cristal' } : { tipo: 'outro', motivo: 'nome não é a substância' };
  if (RE_OUTRO_CAT.test(catTxt)) return fotoCat && minCrist ? { tipo: 'foto', motivo: 'mineral/cristal' } : { tipo: 'outro', motivo: 'categoria não é a substância' };
  if (/\.(png|gif)$/i.test(nome) && !fotoCat) return { tipo: 'outro', motivo: 'PNG sem indício de fotografia (possível desenho)' };
  return { tipo: 'foto', motivo: minCrist || fotoCat ? 'cristal/amostra' : 'raster sem indício contrário' };
}

const urlPagina = (f) => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f.replace(/ /g, '_'));

function arquivosP18(itens) {
  const m = new Map(); // arquivo -> true
  for (const it of itens) {
    const a = path.join(CACHE, 'wd', it.qid + '.json');
    if (!fs.existsSync(a)) continue;
    for (const x of lerJson(a).p18) m.set(x.f.replace(/_/g, ' '), true);
  }
  return [...m.keys()];
}

async function fase2(itens) {
  const arqs = arquivosP18(itens);
  let n = 0, novos = 0;
  for (const f of arqs) {
    n++;
    const arq = path.join(CACHE, 'pag', sha(f) + '.html');
    if (fs.existsSync(arq)) continue;
    const r = await baixar(urlPagina(f), { aceita: 'text/html' });
    if (r.status === 404 || r.status === 410) { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, `<!--HTTP ${r.status}-->`); novos++; continue; }
    if (r.status !== 200) { console.error('fase2', f, 'HTTP', r.status); continue; }
    fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, r.buf); novos++;
    if (novos % 50 === 0) console.log(`fase2: ${n}/${arqs.length} páginas (${novos} novas)`);
  }
  console.log(`fase2: concluída, ${arqs.length} arquivos`);
}

function avaliar(f) {
  const arq = path.join(CACHE, 'pag', sha(f) + '.html');
  if (!fs.existsSync(arq)) return { ok: false, motivo: 'página não baixada' };
  const html = fs.readFileSync(arq, 'utf8');
  if (html.startsWith('<!--HTTP')) return { ok: false, motivo: 'página inexistente' };
  const p = analisarPagina(html, f);
  const lic = escolherLicenca(p.licencas);
  const cl = classificar(p);
  const base = { p, cl };
  if (!lic.ok) return { ...base, ok: false, motivo: lic.motivo };
  if (!p.original) return { ...base, ok: false, motivo: 'sem URL do original' };
  if (cl.tipo !== 'foto') return { ...base, lic, ok: false, motivo: 'tipo ' + cl.tipo };
  return { ...base, lic, ok: true };
}

// ---------------------------------------------------------------- fase 3: miniaturas
export function urlMiniatura(original, larg) {
  const m = original.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+)$/);
  if (!m) return null;
  const [, base, a, ab, nome] = m;
  if (larg && larg <= 330) return original;
  const ext = (nome.match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase();
  if (ext === 'tif' || ext === 'tiff') return `${base}/thumb/${a}/${ab}/${nome}/lossy-page1-330px-${nome}.jpg`;
  return `${base}/thumb/${a}/${ab}/${nome}/330px-${nome}`;
}

async function fase3(itens) {
  const saida = path.join(CATALOGO, 'fotos');
  fs.mkdirSync(saida, { recursive: true });
  const dirImg = path.join(CACHE, 'img');
  fs.mkdirSync(dirImg, { recursive: true });
  const aval = new Map();
  const recusas = []; // { ik, arquivo, motivo }
  const itensOut = {};
  const feitoIk = new Set();
  let bloqueado = false;
  for (const it of itens) {
    if (bloqueado && !PARCIAL) break;
    if (feitoIk.has(it.ik)) continue;
    const a = path.join(CACHE, 'wd', it.qid + '.json');
    if (!fs.existsSync(a)) continue;
    for (const x of lerJson(a).p18) {
      const f = x.f.replace(/_/g, ' ');
      if (!aval.has(f)) aval.set(f, avaliar(f));
      const v = aval.get(f);
      if (!v.ok) { recusas.push({ ik: it.ik, arquivo: f, motivo: v.motivo, tipo: v.cl && v.cl.tipo, licenca: v.p && (v.p.licencas[0] || {}).curta }); continue; }
      // baixa a miniatura
      const url = urlMiniatura(v.p.original, v.p.larg);
      if (!url) { recusas.push({ ik: it.ik, arquivo: f, motivo: 'URL do original fora do padrão' }); continue; }
      const bruto = path.join(dirImg, sha(f) + '.bin');
      if (!fs.existsSync(bruto) && bloqueado) { recusas.push({ ik: it.ik, arquivo: f, motivo: 'miniatura pendente (429 persistente do upload.wikimedia.org)' }); continue; }
      if (!fs.existsSync(bruto)) {
        let r;
        try { r = await baixar(url, { aceita: 'image/*' }); }
        catch (e) { console.error('fase3: bloqueio/erro persistente, interrompendo para retomar depois:', e.message); bloqueado = true; break; }
        if (r.status !== 200 || /text\/html/i.test(r.tipo)) { recusas.push({ ik: it.ik, arquivo: f, motivo: `miniatura HTTP ${r.status} ${r.tipo}` }); continue; }
        fs.writeFileSync(bruto, r.buf);
      }
      const jpg = path.join(saida, it.ik + '.jpg');
      let dims;
      try { dims = execFileSync('python3', ['-I', path.join(AQUI, 'commons_img.py'), bruto, jpg], { encoding: 'utf8' }).trim().split(' ').map(Number); }
      catch { recusas.push({ ik: it.ik, arquivo: f, motivo: 'imagem inválida' }); try { fs.unlinkSync(bruto); } catch {} continue; }
      const l = v.lic;
      const atrib = l.l.atribReq ? (l.l.atrib || `${v.p.autor || 'autor desconhecido'}, ${l.nome}`) : '';
      itensOut[it.ik] = {
        arquivo: `fotos/${it.ik}.jpg`, pagina: urlPagina(f), titulo: 'File:' + f,
        licenca: l.nome, licenca_url: l.l.url || '', autor: v.p.autor || '', atribuicao: atrib, bysa: l.bysa,
        largura: dims[0], altura: dims[1],
      };
      feitoIk.add(it.ik);
      break;
    }
  }
  if (bloqueado && !PARCIAL) { console.error('fase3 incompleta: rode de novo mais tarde, ou com --parcial para gravar só o que já está no cache (o cache é reaproveitado); fotos.json não foi regravado.'); process.exit(2); }
  const ordenado = Object.fromEntries(Object.keys(itensOut).sort().map((k) => [k, itensOut[k]]));
  fs.writeFileSync(path.join(CATALOGO, 'fotos.json'), JSON.stringify({ v: 1, fonte: FONTE, itens: ordenado }, null, 1) + '\n');
  gravarJson(path.join(CACHE, 'recusas.json'), recusas);
  console.log(`fase3: ${Object.keys(ordenado).length} fotos gravadas; ${recusas.length} recusas (cache/recusas.json)`);
}

// ---------------------------------------------------------------- principal
async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  await carregarRobots();
  const itens = lerCatalogo();
  console.log(`catálogo: ${itens.length} substâncias com QID; cache ${CACHE}`);
  if (FASE === '1' || FASE === 'todas') await fase1(itens);
  if (FASE === '2' || FASE === 'todas') await fase2(itens);
  if (FASE === '3' || FASE === 'todas') await fase3(itens);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
