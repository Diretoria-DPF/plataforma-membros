/**
 * arvore.js — árvore única das escalas: um ramo por nível, com chave liga/desliga
 * no nível e em cada peça. Texto só por LaiftDom.h.
 */
import { pecaVisivel } from './regras.js';

/**
 * @param {Object} p
 * @param {Object} p.dados
 * @param {(nivel: string) => void} p.onChaveNivel
 * @param {(nivel: string, peca: string) => void} p.onChavePeca
 * @param {(indice: number) => void} p.onNivel
 * @param {(indice: number, peca: string) => void} p.onPeca
 */
export function criarArvore({ dados, onChaveNivel, onChavePeca, onNivel, onPeca }) {
  const { h } = window.LaiftDom;
  const ramos = [];
  const chave = (rotulo, aoMudar) => h('input', {
    type: 'checkbox', role: 'switch', className: 'escalas-chave', 'aria-label': rotulo, onChange: aoMudar,
  });

  function criarRamo(nivel, indice) {
    const idLista = `escalas-ramo-${nivel.id}`;
    const chaveNivel = chave(`Mostrar a escala ${nivel.nome}`, () => onChaveNivel(nivel.id));
    const abre = h('button', {
      type: 'button', className: 'escalas-abre', 'aria-controls': idLista, 'aria-label': `Peças de ${nivel.nome}`,
    });
    const nome = h('button', {
      type: 'button', className: 'escalas-no escalas-no-nivel', dataset: { nivel: nivel.id }, text: `${indice + 1}. ${nivel.nome}`,
      onClick: () => onNivel(indice),
    });
    const pecas = nivel.pecas.map((p) => {
      const c = chave(`Mostrar ${p.nome}`, () => onChavePeca(nivel.id, p.id));
      const b = h('button', { type: 'button', className: 'escalas-no', dataset: { peca: p.id }, text: p.nome, onClick: () => onPeca(indice, p.id) });
      return { id: p.id, chave: c, botao: b, item: h('li', { className: 'escalas-linha' }, [b, c]) };
    });
    const lista = h('ul', { id: idLista, className: 'escalas-pecas' }, pecas.map((p) => p.item));
    const abrir = (sim) => { lista.hidden = !sim; abre.setAttribute('aria-expanded', String(sim)); };
    abre.addEventListener('click', () => abrir(lista.hidden));
    ramos.push({ nivel, chaveNivel, nome, pecas, abrir });
    return h('li', {}, [h('div', { className: 'escalas-linha escalas-linha-nivel' }, [abre, nome, chaveNivel]), lista]);
  }

  const elemento = h('ul', { className: 'escalas-lista' }, dados.niveis.map(criarRamo));
  let nivelAtual = -1;

  return {
    elemento,
    atualizar({ chaves, nivel, peca }) {
      ramos.forEach((r, i) => {
        r.chaveNivel.checked = !!chaves.niveis[r.nivel.id];
        r.nome.setAttribute('aria-current', i === nivel ? 'step' : 'false');
        for (const p of r.pecas) {
          p.chave.checked = !!chaves.pecas[`${r.nivel.id}/${p.id}`];
          p.botao.setAttribute('aria-pressed', String(p.id === peca));
          p.item.classList.toggle('escalas-apagada', !pecaVisivel(chaves, r.nivel.id, p.id));
        }
        // Ao trocar de nível, abre o ramo dele e recolhe os outros.
        if (nivel !== nivelAtual) r.abrir(i === nivel);
      });
      nivelAtual = nivel;
    },
  };
}
