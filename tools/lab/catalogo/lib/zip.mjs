/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * zip.mjs — leitor mínimo de ZIP e de planilhas .xlsx, sem dependências (catálogo do Laboratório, E1).
 * Usado para a lista DCB da Anvisa (.xlsx) e o pacote da FDA IID (.zip com .xlsx). Só lê: entradas
 * "stored" (0) e "deflate" (8), pelo diretório central.
 */
import zlib from 'node:zlib';

/** Lista as entradas do ZIP: Map nome → Buffer descompactado. */
export function lerZip(buf) {
  const fim = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (fim < 0) throw new Error('ZIP sem diretório central');
  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  const out = new Map();
  for (let i = 0; i < total; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP: entrada central inválida');
    const metodo = buf.readUInt16LE(p + 10);
    const tamComp = buf.readUInt32LE(p + 20);
    const nLen = buf.readUInt16LE(p + 28);
    const xLen = buf.readUInt16LE(p + 30);
    const cLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.subarray(p + 46, p + 46 + nLen).toString('utf8');
    const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dado = buf.subarray(ini, ini + tamComp);
    if (metodo === 0) out.set(nome, Buffer.from(dado));
    else if (metodo === 8) out.set(nome, zlib.inflateRawSync(dado));
    p += 46 + nLen + xLen + cLen;
  }
  return out;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export function desescapar(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e.toLowerCase()];
  });
}

/** "B12" → 1 (índice de coluna, base 0). */
export function colunaIndice(ref) {
  const letras = String(ref).match(/^[A-Z]+/)[0];
  let n = 0;
  for (const c of letras) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Lê a primeira planilha de um .xlsx: matriz de linhas (strings; célula vazia = ''). */
export function lerXlsx(buf) {
  const z = lerZip(buf);
  const shared = [];
  const ss = z.get('xl/sharedStrings.xml');
  if (ss) {
    for (const si of ss.toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const partes = [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => desescapar(m[1]));
      shared.push(partes.join(''));
    }
  }
  const nomeFolha = [...z.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  const xml = z.get(nomeFolha).toString('utf8');
  const linhas = [];
  for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const linha = [];
    for (const c of row[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = (attrs.match(/r="([A-Z]+\d+)"/) || [])[1];
      const tipo = (attrs.match(/t="(\w+)"/) || [])[1];
      const corpo = c[2] || '';
      let v = '';
      if (tipo === 'inlineStr') v = desescapar((corpo.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || '');
      else {
        const raw = (corpo.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        if (raw != null) v = tipo === 's' ? shared[Number(raw)] : desescapar(raw);
      }
      const idx = ref ? colunaIndice(ref) : linha.length;
      while (linha.length < idx) linha.push('');
      linha[idx] = String(v).trim();
    }
    linhas.push(linha);
  }
  return linhas;
}
