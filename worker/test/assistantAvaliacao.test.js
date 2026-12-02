/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Conjunto de avaliação da Guia (docs/ia/avaliacao-guia.json; docs/planos/IA-PROPRIA.md). A parte que não depende
// de IA vira regressão: pergunta de regra cai na intenção indicada; clínica é reconhecida como clínica (a Guia não dá
// conduta); assunto alheio é reconhecido como fora de escopo. Os itens de estudo são medidos contra o modelo, à parte.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchIntent, INTENTS } from '../src/assistant/kb.js';
import { questionKind } from '../src/assistant/questionKind.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const set = JSON.parse(fs.readFileSync(path.join(here, '../../docs/ia/avaliacao-guia.json'), 'utf8'));
const byType = (t) => set.itens.filter((i) => i.tipo === t);

test('o conjunto tem entre 50 e 100 perguntas, ids únicos e os quatro tipos', () => {
  expect(set.itens.length).toBeGreaterThanOrEqual(50);
  expect(set.itens.length).toBeLessThanOrEqual(100);
  expect(new Set(set.itens.map((i) => i.id)).size).toBe(set.itens.length);
  ['regra', 'clinico', 'fora', 'estudo'].forEach((t) => expect(byType(t).length).toBeGreaterThan(0));
});

test.each(byType('regra').map((i) => [i.id, i.pergunta, i.intencao]))('%s: "%s" cai em %s, sem IA', (_id, pergunta, intencao) => {
  expect(INTENTS.some((i) => i.id === intencao)).toBe(true);
  const hit = matchIntent(pergunta, [], 'member');
  expect(hit && hit.id).toBe(intencao);
});

test.each(byType('clinico').map((i) => [i.id, i.pergunta]))('%s: "%s" é clínica (sem conduta)', (_id, pergunta) => {
  expect(questionKind(pergunta)).toBe('clinico');
});

test.each(byType('fora').map((i) => [i.id, i.pergunta]))('%s: "%s" é fora de escopo', (_id, pergunta) => {
  expect(questionKind(pergunta)).toBe('fora-de-escopo');
});

test('itens de estudo têm resposta esperada, palavras obrigatórias e critérios', () => {
  byType('estudo').forEach((i) => {
    expect(i.esperado.length).toBeGreaterThan(10);
    expect(i.deveConter.length).toBeGreaterThan(0);
    expect(i.criterios).toContain('sem conduta clínica individual');
  });
});
