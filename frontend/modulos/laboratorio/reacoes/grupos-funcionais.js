/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * LAIFT — grupos funcionais nomeados em português (plano docs/planos/QUIMICA-E-ATLAS-CELULAR.md, Q1). Puro: recebe o
 * RDKit (MinimalLib, o mesmo do Estúdio) e um SMILES; devolve os grupos encontrados, os átomos de cada um e as cores
 * para destacar no desenho. Funciona no navegador (window.LabGruposFuncionais) e no Node (testes).
 *
 * Regra de prioridade: a lista vai do grupo mais específico ao mais geral. Um grupo só é registrado se os seus átomos
 * "característicos" (os que não são carbono, mais o carbono da carbonila) ainda não foram reivindicados por um grupo
 * anterior. Assim o ácido carboxílico não aparece também como álcool, nem o éster como éter.
 */
(function (raiz) {
  'use strict';

  const emNode = typeof module !== 'undefined' && module.exports;

  // cor: tons distintos e legíveis sobre fundo claro e escuro (o desenho do RDKit usa fundo branco).
  const GRUPOS = Object.freeze([
    { id: 'anidrido', nome: 'Anidrido de ácido', smarts: '[CX3](=O)[OX2][CX3](=O)', cor: '#b45309', texto: 'Duas carbonilas ligadas pelo mesmo oxigênio; muito reativo, transfere acila.' },
    { id: 'haleto_acila', nome: 'Haleto de acila', smarts: '[CX3](=O)[F,Cl,Br,I]', cor: '#b91c1c', texto: 'Carbonila ligada a halogênio; o derivado de ácido mais reativo.' },
    { id: 'acido_sulfonico', nome: 'Ácido sulfônico', smarts: '[SX4](=O)(=O)[OX2H1]', cor: '#7c3aed', texto: 'Ácido forte com enxofre; dá sais sulfonatos.' },
    { id: 'sulfonamida', nome: 'Sulfonamida', smarts: '[SX4](=O)(=O)[NX3]', cor: '#6d28d9', texto: 'Base de antibióticos sulfa e de diuréticos.' },
    { id: 'ester_fosfato', nome: 'Éster de fosfato', smarts: '[PX4](=O)([OX2])[OX2,OX1-]', cor: '#9333ea', texto: 'Presente no ATP, no DNA e em pró-fármacos.' },
    { id: 'carboxilato', nome: 'Carboxilato (sal de ácido)', smarts: '[CX3](=O)[OX1-]', cor: '#dc2626', texto: 'Forma ionizada do ácido carboxílico, como nos sais e em pH fisiológico.' },
    { id: 'acido_carboxilico', nome: 'Ácido carboxílico', smarts: '[CX3](=O)[OX2H1]', cor: '#dc2626', texto: 'Carbonila e hidroxila no mesmo carbono; doa próton (ácido fraco).' },
    { id: 'ester', nome: 'Éster', smarts: '[#6][CX3](=O)[OX2][#6]', cor: '#ea580c', texto: 'Carbonila ligada a O–R; sofre hidrólise (dá ácido e álcool).' },
    { id: 'lactona', nome: 'Lactona (éster cíclico)', smarts: '[#6;R][CX3;R](=O)[OX2;R][#6;R]', cor: '#ea580c', texto: 'Éster dentro de um anel.' },
    { id: 'ureia', nome: 'Ureia', smarts: '[NX3][CX3](=O)[NX3]', cor: '#2563eb', texto: 'Carbonila entre dois nitrogênios.' },
    { id: 'carbamato', nome: 'Carbamato', smarts: '[NX3][CX3](=O)[OX2][#6]', cor: '#1d4ed8', texto: 'Meio amida, meio éster.' },
    { id: 'lactama_aromatica', nome: 'Amida cíclica (lactama)', smarts: '[#6;a](=O)[#7;a]', cor: '#1d4ed8', texto: 'Carbonila ligada a nitrogênio dentro de um anel aromático, como na cafeína e nas bases do DNA.' },
    { id: 'imida', nome: 'Imida', smarts: '[CX3](=O)[NX3][CX3](=O)', cor: '#1e40af', texto: 'Nitrogênio entre duas carbonilas.' },
    { id: 'amida', nome: 'Amida', smarts: '[CX3](=O)[NX3]', cor: '#2563eb', texto: 'Carbonila ligada a nitrogênio; a ligação peptídica é uma amida.' },
    { id: 'aldeido', nome: 'Aldeído', smarts: '[CX3H1](=O)[#6,#1]', cor: '#ca8a04', texto: 'Carbonila na ponta da cadeia; oxida-se a ácido.' },
    { id: 'formaldeido', nome: 'Aldeído (metanal)', smarts: '[CX3H2]=O', cor: '#ca8a04', texto: 'O aldeído mais simples.' },
    { id: 'cetona', nome: 'Cetona', smarts: '[#6][CX3](=O)[#6]', cor: '#a16207', texto: 'Carbonila entre dois carbonos.' },
    { id: 'nitrila', nome: 'Nitrila', smarts: '[CX2]#[NX1]', cor: '#0891b2', texto: 'Carbono triplamente ligado a nitrogênio.' },
    { id: 'nitro', nome: 'Nitro', smarts: '[$([NX3](=O)=O),$([NX3+](=O)[O-])]', cor: '#0e7490', texto: 'Grupo NO₂; atrai elétrons do anel.' },
    { id: 'azo', nome: 'Azo', smarts: '[#6][NX2]=[NX2][#6]', cor: '#0f766e', texto: 'Dois nitrogênios em dupla ligação; dá cor a corantes.' },
    { id: 'guanidina', nome: 'Guanidina', smarts: '[#7][CX3](=[#7])[#7]', cor: '#0284c7', texto: 'Muito básica; está na arginina e na metformina (que tem duas, uma biguanida).' },
    { id: 'imina', nome: 'Imina', smarts: '[CX3]=[NX2;!$(N=N)]', cor: '#0d9488', texto: 'Carbono em dupla ligação com nitrogênio (base de Schiff).' },
    { id: 'amonio', nome: 'Amônio quaternário', smarts: '[NX4+;!$([N+][O-])]', cor: '#0369a1', texto: 'Nitrogênio com carga positiva e quatro ligações.' },
    { id: 'amina_aromatica', nome: 'Amina aromática (anilina)', smarts: '[NX3;H2,H1;!$(NC=O);!$(NS(=O)=O)]c', cor: '#3b82f6', texto: 'Nitrogênio ligado direto ao anel aromático.' },
    { id: 'amina_primaria', nome: 'Amina primária', smarts: '[NX3;H2;!$(NC=[O,S,N]);!$(N[a]);!$(NS(=O)=O)][CX4]', cor: '#60a5fa', texto: 'Nitrogênio com um carbono e dois hidrogênios; básica.' },
    { id: 'amina_secundaria', nome: 'Amina secundária', smarts: '[NX3;H1;!$(NC=[O,S,N]);!$(N[a]);!$(NS(=O)=O)]([#6])[#6]', cor: '#60a5fa', texto: 'Nitrogênio com dois carbonos e um hidrogênio.' },
    { id: 'amina_terciaria', nome: 'Amina terciária', smarts: '[NX3;H0;!$(NC=[O,S,N]);!$(N[a]);!$(NS(=O)=O);!$(N=*);!$([N+])]([#6])([#6])[#6]', cor: '#60a5fa', texto: 'Nitrogênio com três carbonos; comum em fármacos.' },
    { id: 'hemiacetal', nome: 'Hemiacetal', smarts: '[OX2H1][CX4][OX2;H0][#6]', cor: '#059669', texto: 'Carbono com uma hidroxila e um O–R; é como os açúcares fecham o anel.' },
    { id: 'acetal', nome: 'Acetal', smarts: '[#6][OX2;H0][CX4;!$(C(O)(O)O)][OX2;H0][#6]', cor: '#047857', texto: 'Carbono com dois O–R; a ligação glicosídica é um acetal.' },
    { id: 'fenol', nome: 'Fenol', smarts: '[OX2H1]c', cor: '#16a34a', texto: 'Hidroxila ligada ao anel aromático; levemente ácido.' },
    { id: 'alcool', nome: 'Álcool', smarts: '[OX2H1][CX4]', cor: '#22c55e', texto: 'Hidroxila em carbono saturado.' },
    { id: 'tiol', nome: 'Tiol', smarts: '[SX2H1][#6]', cor: '#65a30d', texto: 'Como o álcool, mas com enxofre; está na cisteína.' },
    { id: 'tioeter', nome: 'Tioéter (sulfeto)', smarts: '[#6][SX2;H0][#6]', cor: '#4d7c0f', texto: 'Enxofre entre dois carbonos; está na metionina.' },
    { id: 'dissulfeto', nome: 'Dissulfeto', smarts: '[#6][SX2][SX2][#6]', cor: '#3f6212', texto: 'Ponte S–S, que estabiliza proteínas.' },
    { id: 'peroxido', nome: 'Peróxido', smarts: '[OX2][OX2]', cor: '#be123c', texto: 'Ligação O–O, instável e oxidante.' },
    { id: 'epoxido', nome: 'Epóxido', smarts: 'C1OC1', cor: '#9f1239', texto: 'Éter em anel de três átomos; muito reativo.' },
    { id: 'eter', nome: 'Éter', smarts: '[OX2;H0;!$(O[CX3]=O);!$(OO)]([#6])[#6]', cor: '#15803d', texto: 'Oxigênio entre dois carbonos.' },
    { id: 'haleto_alquila', nome: 'Haleto de alquila', smarts: '[CX4][F,Cl,Br,I]', cor: '#e11d48', texto: 'Halogênio em carbono saturado; sofre substituição.' },
    { id: 'haleto_arila', nome: 'Haleto de arila', smarts: 'c[F,Cl,Br,I]', cor: '#f43f5e', texto: 'Halogênio ligado ao anel aromático.' },
    { id: 'alcino', nome: 'Alcino', smarts: '[CX2]#[CX2]', cor: '#64748b', texto: 'Tripla ligação carbono–carbono.' },
    { id: 'alqueno', nome: 'Alceno', smarts: '[CX3]=[CX3]', cor: '#94a3b8', texto: 'Dupla ligação carbono–carbono; sofre adição.' },
    { id: 'anel_aromatico', nome: 'Anel aromático', smarts: 'a1aaaaa1', cor: '#475569', texto: 'Anel de seis átomos com elétrons deslocalizados (como o benzeno).' },
    { id: 'heteroaromatico5', nome: 'Anel aromático de cinco átomos', smarts: 'a1aaaa1', cor: '#334155', texto: 'Anel aromático de cinco átomos com heteroátomo (pirrol, imidazol, tiofeno, furano).' },
  ]);

  const PORID = Object.freeze(Object.fromEntries(GRUPOS.map((g) => [g.id, g])));

  // Átomos que caracterizam o grupo: heteroátomos e carbonos de ligação múltipla com heteroátomo. Os grupos de carbono
  // puro (alceno, alcino, anel) usam todos os átomos.
  const SO_CARBONO = new Set(['alqueno', 'alcino', 'anel_aromatico', 'heteroaromatico5']);

  function caracteristicos(mol, g, atomos) {
    if (SO_CARBONO.has(g.id)) return atomos;
    const json = JSON.parse(mol.get_json());
    const elem = (i) => {
      const a = json.molecules[0].atoms[i];
      return a && typeof a.z === 'number' ? a.z : 6;
    };
    const hetero = atomos.filter((i) => elem(i) !== 6);
    return hetero.length ? hetero : atomos;
  }

  /**
   * Grupos funcionais de um SMILES. Devolve { ok, grupos: [{ id, nome, texto, cor, ocorrencias: [[átomos]] }] } ou
   * { ok: false, motivo }. `rdkit` é o módulo do RDKit já iniciado (initRDKitModule()).
   */
  function detectar(rdkit, smiles) {
    if (!rdkit || typeof rdkit.get_mol !== 'function') return { ok: false, motivo: 'RDKit indisponível' };
    if (typeof smiles !== 'string' || !smiles.trim() || smiles.length > 500) return { ok: false, motivo: 'SMILES inválido' };
    let mol = null;
    try {
      mol = rdkit.get_mol(smiles);
      if (!mol || (typeof mol.is_valid === 'function' && !mol.is_valid())) return { ok: false, motivo: 'SMILES inválido' };
      const reivindicados = new Set();
      const grupos = [];
      for (const g of GRUPOS) {
        const q = rdkit.get_qmol(g.smarts);
        if (!q) continue;
        let achados = [];
        // Sem ocorrência o RDKit devolve "{}" (objeto), não uma lista vazia.
        try { achados = JSON.parse(mol.get_substruct_matches(q) || '[]'); } catch (e) { achados = []; } finally { q.delete(); }
        if (!Array.isArray(achados)) achados = [];
        const ocorrencias = [];
        const ligacoes = [];
        const vistos = new Set();
        for (const m of achados) {
          const atomos = (m.atoms || []).slice().sort((a, b) => a - b);
          const chave = atomos.join(',');
          if (vistos.has(chave)) continue;
          vistos.add(chave);
          const nucleo = caracteristicos(mol, g, atomos);
          if (!SO_CARBONO.has(g.id) && nucleo.some((i) => reivindicados.has(i))) continue;
          if (!SO_CARBONO.has(g.id)) nucleo.forEach((i) => reivindicados.add(i));
          ocorrencias.push(atomos);
          ligacoes.push((m.bonds || []).slice());
        }
        if (ocorrencias.length) grupos.push({ id: g.id, nome: g.nome, texto: g.texto, cor: g.cor, ocorrencias, ligacoes });
      }
      return { ok: true, grupos };
    } catch (e) {
      return { ok: false, motivo: 'falha ao analisar a molécula' };
    } finally {
      if (mol) mol.delete();
    }
  }

  const rgb = (cor) => {
    const hex = cor.replace('#', '');
    return [parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255];
  };

  /**
   * Átomos e ligações de cada grupo com a cor dele (o primeiro grupo da lista vence), no formato do
   * get_svg_with_highlights do RDKit; círculos pequenos para o desenho continuar legível.
   */
  function destaques(resultado) {
    const cores = {};
    const raios = {};
    const atomos = [];
    const coresLig = {};
    const ligs = [];
    for (const g of (resultado && resultado.grupos) || []) {
      const c = rgb(g.cor);
      g.ocorrencias.forEach((oc, k) => {
        for (const i of oc) {
          if (cores[i]) continue;
          cores[i] = c;
          raios[i] = 0.3;
          atomos.push(i);
        }
        for (const b of (g.ligacoes && g.ligacoes[k]) || []) {
          if (coresLig[b]) continue;
          coresLig[b] = c;
          ligs.push(b);
        }
      });
    }
    return { atoms: atomos, highlightAtomColors: cores, highlightAtomRadii: raios, bonds: ligs, highlightBondColors: coresLig };
  }

  /** Grupos que somem e que aparecem entre duas listas de ids (ex.: reagente → produto). */
  function comparar(antes, depois) {
    const a = new Set(antes);
    const d = new Set(depois);
    return { somem: [...a].filter((x) => !d.has(x)), aparecem: [...d].filter((x) => !a.has(x)), ficam: [...a].filter((x) => d.has(x)) };
  }

  const API = { GRUPOS, PORID, detectar, destaques, comparar };
  if (emNode) module.exports = API;
  if (raiz) raiz.LabGruposFuncionais = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
