/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * pubchem.mjs — extratores puros do catálogo do Laboratório (E2): PUG View (com filtro de licença por fonte),
 * GHS, SDF 3D e conversões. Nada aqui faz rede; coletar.mjs busca e guarda só o que estas funções devolvem.
 *
 * Regra de licença (docs/PLANO_CATALOGO_LAB.md §3): só entra valor de fonte aberta. O PUG View cita, em cada
 * valor, a referência original (SourceName e LicenseURL); valor de fonte fora da lista abaixo é descartado
 * (ex.: DrugBank e HMDB são NC; Haz-Map é "todos os direitos reservados").
 */

/** Fontes aceitas: [padrão do SourceName, chave curta, nome exibido, licença]. */
export const FONTES_ABERTAS = [
  [/^Hazardous Substances Data Bank/i, 'hsdb', 'HSDB (NLM/PubChem)', 'domínio público'],
  [/^CAMEO Chemicals/i, 'cameo', 'CAMEO Chemicals (NOAA)', 'domínio público'],
  [/^ChemIDplus/i, 'chemidplus', 'ChemIDplus (NLM)', 'domínio público'],
  [/^(EPA |U\.?S\.? Environmental Protection Agency|Environmental Protection Agency)/i, 'epa', 'EPA (EUA)', 'domínio público'],
  // "The National Institute…" (com "The") ficava de fora por engano até 04/12/2026.
  [/^(The )?(NIOSH|Occupational Safety and Health Administration|National Institute for Occupational Safety)/i, 'niosh', 'NIOSH/OSHA (EUA)', 'domínio público'],
  // Órgãos federais dos EUA: obra do governo federal, domínio público (17 U.S.C. §105), como EPA, FDA e NIOSH.
  // Fichas Internacionais de Segurança Química (OIT/OMS): uso autorizado pela Diretoria em 04/12/2026, citando a fonte.
  [/^ILO-WHO International Chemical Safety Cards/i, 'icsc', 'Fichas de Segurança Química ICSC (OIT/OMS)', 'uso autorizado pela Diretoria, com citação da OIT/OMS'],
  [/^PAC Chemical Database/i, 'doe-pac', 'PAC Chemical Database (Depto. de Energia, EUA)', 'domínio público'],
  [/^National Drug Code \(NDC\) Directory/i, 'fda', 'FDA (EUA)', 'domínio público'],
  [/^NCI Investigational Drugs/i, 'nci', 'NCI (NIH, EUA)', 'domínio público'],
  [/^LiverTox/i, 'livertox', 'LiverTox (NIH)', 'domínio público'],
  [/^(DailyMed|FDA Pharm Classes|Food and Drug Administration|FDA )/i, 'fda', 'FDA (EUA)', 'domínio público'],
  [/^(Medical Subject Headings|MeSH)/i, 'mesh', 'MeSH (NLM)', 'domínio público'],
  [/^NCI Thesaurus/i, 'ncit', 'NCI Thesaurus', 'CC BY 4.0'],
  [/^European Chemicals Agency/i, 'echa', 'ECHA (C&L Inventory)', 'reuso com citação da fonte'],
  [/^ChEBI/i, 'chebi', 'ChEBI (EMBL-EBI)', 'CC BY 4.0'],
  [/^Wikidata/i, 'wikidata', 'Wikidata', 'CC0'],
];
const CC_ABERTA = /creativecommons\.org\/(licenses\/by(-sa)?\/|publicdomain\/)/i;
const NAO_COMERCIAL = /-nc|noncommercial|non-commercial/i;

/** Referência do PUG View → {chave, nome, licenca, url} ou null (fonte fora da lista aberta). */
export function fonteAberta(ref) {
  if (!ref) return null;
  const nome = String(ref.SourceName || '');
  const lic = String(ref.LicenseURL || ref.LicenseNote || '');
  if (NAO_COMERCIAL.test(lic)) return null;
  for (const [re, chave, exibido, licenca] of FONTES_ABERTAS) {
    if (re.test(nome)) return { chave, nome: exibido, licenca, url: ref.URL || '' };
  }
  if (CC_ABERTA.test(lic)) {
    const licenca = /publicdomain/i.test(lic) ? 'CC0' : /by-sa/i.test(lic) ? 'CC BY-SA' : 'CC BY';
    if (licenca === 'CC BY-SA') return null; // BY-SA só no pacote separado do ChEMBL
    const chave = 'cc-' + nome.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
    return { chave, nome, licenca, url: ref.URL || '' };
  }
  return null;
}

function textoDe(info) {
  const v = info?.Value || {};
  if (v.StringWithMarkup) return v.StringWithMarkup.map((s) => s.String).join(' ').replace(/\s+/g, ' ').trim();
  if (v.Number) return v.Number.join(', ') + (v.Unit ? ' ' + v.Unit : '');
  return '';
}

/** Percorre a árvore de seções e devolve as seções com o TOCHeading pedido. */
export function secoes(record, heading) {
  const out = [];
  const visitar = (s) => {
    if (!s) return;
    if (s.TOCHeading === heading) out.push(s);
    for (const f of s.Section || []) visitar(f);
  };
  for (const s of record?.Section || []) visitar(s);
  return out;
}

/**
 * Valores de um heading do PUG View, só de fontes abertas, com a fonte de cada um.
 * @returns {{texto:string, fonte:string}[]} (no máximo `max`, sem textos repetidos, cada um com até `corte` caracteres)
 */
export function valoresAbertos(record, heading, { max = 3, corte = 300, fontes, recusadas } = {}) {
  const refs = new Map((record?.Reference || []).map((r) => [r.ReferenceNumber, r]));
  const out = [];
  const vistos = new Set();
  for (const s of secoes(record, heading)) {
    for (const info of s.Information || []) {
      const ref = refs.get(info.ReferenceNumber);
      const f = fonteAberta(ref);
      if (!f) {
        // Relatório das fontes recusadas (nome + licença declarada), para a Diretoria avaliar fontes novas.
        if (recusadas && ref) {
          const k = heading + '\t' + String(ref.SourceName || '?') + '\t' + String(ref.LicenseURL || ref.LicenseNote || '').slice(0, 120);
          recusadas.set(k, (recusadas.get(k) || 0) + 1);
        }
        continue;
      }
      let t = textoDe(info);
      if (!t || vistos.has(t.toLowerCase())) continue;
      vistos.add(t.toLowerCase());
      if (t.length > corte) t = t.slice(0, corte - 1).replace(/\s+\S*$/, '') + '…';
      if (fontes) fontes[f.chave] = f;
      out.push({ texto: t, fonte: f.chave });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** "168 °C", "336 to 342 °F (NTP, 1992)", "168-172" → °C (média de faixa; °F convertido); null se não der. */
export function temperaturaC(texto) {
  const s = String(texto || '').replace(/−/g, '-');
  const m = s.match(/(-?\d+(?:\.\d+)?)(?:\s*(?:-|to|–)\s*(-?\d+(?:\.\d+)?))?\s*°?\s*(deg\s*)?([CF])\b/i)
    || s.match(/^\s*(-?\d+(?:\.\d+)?)(?:\s*(?:-|–)\s*(-?\d+(?:\.\d+)?))?\s*$/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] != null ? Number(m[2]) : a;
  let v = (a + b) / 2;
  if ((m[4] || '').toUpperCase() === 'F') v = ((v - 32) * 5) / 9;
  return Math.round(v * 10) / 10;
}

const PICTO = /GHS0\d/;

/**
 * GHS: o primeiro bloco de fonte aberta (no PubChem, o agregado do ECHA C&L vem antes). Frases H sem a
 * porcentagem de notificadores; pictogramas pelo código GHS0n.
 */
export function extrairGhs(record, fontes) {
  const refs = new Map((record?.Reference || []).map((r) => [r.ReferenceNumber, r]));
  for (const s of secoes(record, 'GHS Classification')) {
    const porRef = new Map();
    for (const info of s.Information || []) {
      if (!porRef.has(info.ReferenceNumber)) porRef.set(info.ReferenceNumber, []);
      porRef.get(info.ReferenceNumber).push(info);
    }
    for (const [num, infos] of porRef) {
      const f = fonteAberta(refs.get(num));
      if (!f) continue;
      const ghs = { pictogramas: [], palavra: '', frases_h: [], fonte: f.chave };
      for (const info of infos) {
        const sm = info.Value?.StringWithMarkup || [];
        if (info.Name === 'Pictogram(s)') {
          for (const x of sm) for (const mk of x.Markup || []) {
            const c = (String(mk.URL || '').match(PICTO) || [])[0];
            if (c && !ghs.pictogramas.includes(c)) ghs.pictogramas.push(c);
          }
        } else if (info.Name === 'Signal') ghs.palavra = /danger/i.test(sm[0]?.String || '') ? 'Perigo' : /warning/i.test(sm[0]?.String || '') ? 'Atenção' : '';
        else if (info.Name === 'GHS Hazard Statements') {
          for (const x of sm) {
            const h = (String(x.String).match(/^(H\d{3}[A-Za-z]?(?:\+H\d{3}[A-Za-z]?)*)/) || [])[1];
            if (h && !ghs.frases_h.includes(h)) ghs.frases_h.push(h);
          }
        }
      }
      if (ghs.pictogramas.length || ghs.frases_h.length || ghs.palavra) {
        if (fontes) fontes[f.chave] = f;
        return ghs;
      }
    }
  }
  return null;
}

/** Nomes do MeSH (classe farmacológica): o "Name" de cada Information de fonte aberta. */
export function classesMesh(record, fontes) {
  const refs = new Map((record?.Reference || []).map((r) => [r.ReferenceNumber, r]));
  const out = [];
  for (const s of secoes(record, 'MeSH Pharmacological Classification')) {
    for (const info of s.Information || []) {
      const f = fonteAberta(refs.get(info.ReferenceNumber));
      if (!f || !info.Name || out.includes(info.Name)) continue;
      if (fontes) fontes[f.chave] = f;
      out.push(info.Name);
    }
  }
  return out.slice(0, 6);
}

/**
 * SDF (vários registros) → Map CID → {e: elementos, x: coordenadas [x,y,z,...] com 3 casas, b: [i, j, ordem, ...]}.
 * Índices dos átomos começam em 0.
 */
export function lerSdf(texto) {
  const out = new Map();
  for (const bloco of String(texto || '').split(/\$\$\$\$\r?\n?/)) {
    const linhas = bloco.split(/\r?\n/);
    if (linhas.length < 4) continue;
    const cid = Number(linhas[0].trim());
    const cont = linhas[3];
    const na = Number(cont.slice(0, 3));
    const nb = Number(cont.slice(3, 6));
    if (!cid || !na) continue;
    const e = [];
    const x = [];
    for (let i = 0; i < na; i++) {
      const l = linhas[4 + i];
      x.push(Number(l.slice(0, 10)), Number(l.slice(10, 20)), Number(l.slice(20, 30)));
      e.push(l.slice(31, 34).trim());
    }
    const b = [];
    for (let i = 0; i < nb; i++) {
      const l = linhas[4 + na + i];
      b.push(Number(l.slice(0, 3)) - 1, Number(l.slice(3, 6)) - 1, Number(l.slice(6, 9)));
    }
    out.set(cid, { e, x: x.map((v) => Math.round(v * 1000) / 1000), b });
  }
  return out;
}

/**
 * Página de anotações do PUG View (annotations/heading) → só as que citam algum CID do conjunto, reduzidas ao
 * necessário para os extratores: {cids, fonte: {SourceName, LicenseURL, URL}, dados: [{Name, Value}]}.
 */
export function filtrarAnotacoes(anotacoes, conjunto) {
  const out = [];
  for (const a of anotacoes || []) {
    const cids = (a.LinkedRecords?.CID || []).filter((c) => conjunto.has(c));
    if (!cids.length) continue;
    out.push({
      cids,
      fonte: { SourceName: a.SourceName, LicenseURL: a.LicenseURL || a.LicenseNote || '', URL: a.URL || '' },
      dados: (a.Data || []).map((d) => ({ Name: d.Name, Value: d.Value })),
    });
  }
  return out;
}

/** Acrescenta uma anotação ao "record" sintético do CID (mesmo formato do PUG View por composto). */
export function juntarAnotacao(records, cid, heading, a) {
  if (!records.has(cid)) records.set(cid, { Reference: [], Section: [] });
  const rec = records.get(cid);
  const num = rec.Reference.length + 1;
  rec.Reference.push({ ReferenceNumber: num, ...a.fonte });
  let sec = rec.Section.find((s) => s.TOCHeading === heading);
  if (!sec) { sec = { TOCHeading: heading, Information: [] }; rec.Section.push(sec); }
  for (const d of a.dados) sec.Information.push({ ReferenceNumber: num, ...(d.Name ? { Name: d.Name } : {}), Value: d.Value });
}
