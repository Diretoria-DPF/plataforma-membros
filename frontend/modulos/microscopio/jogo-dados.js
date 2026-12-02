/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Microscópio (jogo de identificação ao microscópio, docs/planos/MICROSCOPIO-JOGO.md): dados da etapa M1, hematologia.
 * Dados puros: o que cada estrutura é, como reconhecer, tamanho em µm (para a régua e para os desenhos em escala),
 * artefatos do inventário e quando são desbloqueados, níveis, conquistas e casos clínicos. Textos próprios; as obras
 * (ids de anatomia-3d/data/atlas/fontes.json) indicam onde conferir. Valores marcados "conferir" aguardam a leitura no
 * exemplar e a revisão do farmacêutico.
 */
(function (raiz) {
  'use strict';

  var AREAS = [
    { id: 'hematologia', nome: 'Hematologia', descricao: 'Células do sangue no esfregaço corado (Giemsa ou Wright).', amostra: 'Esfregaço de sangue periférico' },
  ];

  // Leucócitos, hemácia e plaqueta. diametro em µm [mín, máx]; peso = frequência relativa num sangue normal (para os
  // campos gerados), coerente com as faixas de referência abaixo. cor = cor-chave do desenho (Giemsa).
  var ENTIDADES = [
    {
      id: 'neutrofilo', area: 'hematologia', nome: 'Neutrófilo', leucocito: true, diametro: [12, 15], peso: 60,
      pistas: ['Núcleo segmentado em 3 a 5 lóbulos ligados por filamentos finos.', 'Citoplasma rosado-claro com grânulos finos, quase invisíveis.', 'É o leucócito mais comum no adulto.'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Granulócitos: neutrófilos' }],
    },
    {
      id: 'linfocito', area: 'hematologia', nome: 'Linfócito', leucocito: true, diametro: [7, 12], peso: 30,
      pistas: ['Núcleo redondo e escuro que ocupa quase toda a célula.', 'Só uma borda fina de citoplasma azul-céu.', 'Do tamanho de uma hemácia a pouco maior (o pequeno).'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Linfócitos' }],
    },
    {
      id: 'monocito', area: 'hematologia', nome: 'Monócito', leucocito: true, diametro: [15, 20], peso: 6,
      pistas: ['O maior leucócito do sangue normal.', 'Núcleo em forma de rim ou ferradura, com cromatina mais frouxa.', 'Citoplasma azul-acinzentado, como vidro fosco, às vezes com vacúolos.'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Monócitos' }],
    },
    {
      id: 'eosinofilo', area: 'hematologia', nome: 'Eosinófilo', leucocito: true, diametro: [12, 17], peso: 3,
      pistas: ['Citoplasma cheio de grânulos grandes alaranjados ou vermelho-tijolo.', 'Núcleo em geral com 2 lóbulos (como óculos).', 'Aumenta em alergias e parasitoses.'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Granulócitos: eosinófilos' }],
    },
    {
      id: 'basofilo', area: 'hematologia', nome: 'Basófilo', leucocito: true, diametro: [10, 14], peso: 1,
      pistas: ['Grânulos grandes roxo-escuros que cobrem e escondem o núcleo.', 'É o leucócito mais raro: no máximo cerca de 1 em cada 100.'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Granulócitos: basófilos' }],
    },
    {
      id: 'hemacia', area: 'hematologia', nome: 'Hemácia', leucocito: false, diametro: [7, 8], peso: 0,
      pistas: ['Disco rosado sem núcleo.', 'Centro mais claro (palidez central) por ser bicôncavo.', 'É a célula mais numerosa do campo.'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Eritrócitos' }],
    },
    {
      id: 'plaqueta', area: 'hematologia', nome: 'Plaqueta', leucocito: false, diametro: [2, 3], peso: 0,
      pistas: ['Pequeno fragmento roxo com grânulos, bem menor que a hemácia.', 'Fica solta entre as hemácias, às vezes em grupinhos.'],
      fontes: [{ obraId: 'hoffbrand', tema: 'Plaquetas' }],
    },
  ];

  // Fórmula leucocitária relativa (%) do adulto, usada para comparar a contagem do jogador. conferir no exemplar.
  var REFERENCIA_LEUCOCITARIA = {
    fonte: { obraId: 'zago', tema: 'Hemograma: valores de referência do leucograma', conferir: true },
    faixas: { neutrofilo: [45, 70], linfocito: [20, 40], monocito: [2, 10], eosinofilo: [1, 5], basofilo: [0, 1] },
  };

  // Objetivas: diâmetro do campo visível na ocular (µm, reduzido para caber no celular; a proporção entre as objetivas
  // segue a do microscópio) e se o aumento já deixa identificar o tipo.
  var OBJETIVAS = [
    { id: 'obj10', nome: '10x', aumentoTotal: '100x', campoVisivel: 160, identifica: false, dica: 'Com 10x você escolhe a área boa do esfregaço, onde as hemácias não se sobrepõem.' },
    { id: 'obj40', nome: '40x', aumentoTotal: '400x', campoVisivel: 70, identifica: true, dica: 'Com 40x já dá para reconhecer a maioria dos leucócitos; na rotina, a contagem diferencial é feita na 100x com óleo.' },
    { id: 'obj100', nome: '100x (óleo)', aumentoTotal: '1000x', campoVisivel: 32, identifica: true, dica: 'Com 100x e óleo de imersão aparecem os grânulos e a cromatina.' },
  ];

  // Artefatos do inventário. nivel = nível em que é desbloqueado (1 = desde o início).
  var ARTEFATOS = [
    { id: 'objetivas', nome: 'Objetivas 10x, 40x e 100x', icone: '🔭', nivel: 1, descricao: 'Troca o aumento do microscópio.' },
    { id: 'regua', nome: 'Régua micrométrica', icone: '📏', nivel: 1, descricao: 'Ligada, tocar numa célula mostra o diâmetro em µm.' },
    { id: 'contador', nome: 'Contador manual', icone: '🧮', nivel: 1, descricao: 'Uma tecla por tipo de leucócito, até 100, para a fórmula leucocitária.' },
    { id: 'campo-claro', nome: 'Microscopia de luz, campo claro (Giemsa)', icone: '💡', nivel: 1, tecnica: true, descricao: 'O esfregaço corado como na rotina do laboratório.' },
    { id: 'atlas', nome: 'Atlas de bolso', icone: '📘', nivel: 2, descricao: 'Mostra as pistas de cada célula. 3 consultas por rodada.' },
    { id: 'imuno', nome: 'Imuno-histoquímica (Human Protein Atlas)', icone: '🧬', nivel: 3, tecnica: true, descricao: 'Na rodada de uma célula por vez, mostra a proteína típica daquela célula marcada em marrom, em foto real.' },
    { id: 'automacao', nome: 'Contador hematológico automático', icone: '🤖', nivel: 4, tecnica: true, descricao: 'Na contagem, a máquina dá a sua fórmula e sinaliza o que precisa de revisão; você confere no microscópio.' },
  ];

  var NIVEIS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];

  var CONQUISTAS = [
    { id: 'primeira', nome: 'Primeira identificação', descricao: 'Acertar a primeira célula.' },
    { id: 'sequencia10', nome: 'Olho treinado', descricao: 'Acertar 10 seguidas.' },
    { id: 'basofilo', nome: 'Raridade', descricao: 'Identificar um basófilo.' },
    { id: 'diferencial', nome: 'Contagem completa', descricao: 'Fechar uma contagem diferencial de 100 leucócitos.' },
    { id: 'diferencial-exato', nome: 'Contagem precisa', descricao: 'Fechar uma contagem com todos os tipos a até 3 pontos percentuais do real.' },
    { id: 'caso', nome: 'Primeiro laudo', descricao: 'Resolver um caso clínico.' },
    { id: 'relampago', nome: 'Rotina de plantão', descricao: 'Vencer um desafio cronometrado sem erros.' },
  ];

  // Casos clínicos: composição do sangue do caso (pesos por tipo) e a pergunta final. Textos próprios.
  var CASOS = [
    {
      id: 'parasitose', titulo: 'Dor de barriga, palidez e pés descalços', area: 'hematologia',
      historia: 'Criança de 8 anos, de área rural, que costuma andar descalça, com dor abdominal, cansaço, palidez e emagrecimento. O médico pede um hemograma.',
      composicao: { neutrofilo: 45, linfocito: 30, monocito: 5, eosinofilo: 19, basofilo: 1 },
      pergunta: 'Qual achado do esfregaço chama a atenção?',
      opcoes: [['eosinofilia', 'Aumento de eosinófilos (eosinofilia)'], ['neutrofilia', 'Aumento de neutrófilos (neutrofilia)'], ['linfocitose', 'Aumento de linfócitos (linfocitose)']],
      correta: 'eosinofilia',
      explicacao: 'Helmintos cujas larvas atravessam os tecidos, como os ancilostomídeos (que entram pela pele dos pés), o Ascaris e o Strongyloides, estimulam a produção de eosinófilos, que combatem larvas e vermes. O próximo passo é o exame parasitológico de fezes.',
      fontes: [{ obraId: 'hoffbrand', tema: 'Eosinofilia: causas' }],
    },
    {
      id: 'bacteriana', titulo: 'Febre alta e tosse com catarro', area: 'hematologia',
      historia: 'Adulto de 45 anos com febre de 39 °C há dois dias, tosse com catarro amarelado e dor ao respirar.',
      composicao: { neutrofilo: 85, linfocito: 10, monocito: 4, eosinofilo: 1, basofilo: 0 },
      pergunta: 'Qual achado do esfregaço combina com o quadro?',
      opcoes: [['neutrofilia', 'Aumento de neutrófilos (neutrofilia)'], ['eosinofilia', 'Aumento de eosinófilos (eosinofilia)'], ['linfocitose', 'Aumento de linfócitos (linfocitose)']],
      correta: 'neutrofilia',
      explicacao: 'Infecções bacterianas agudas, como a pneumonia, aumentam a produção e a liberação de neutrófilos pela medula.',
      fontes: [{ obraId: 'hoffbrand', tema: 'Neutrofilia: causas' }],
    },
    {
      id: 'viral', titulo: 'Garganta inflamada e ínguas no pescoço', area: 'hematologia',
      historia: 'Jovem de 19 anos com dor de garganta, febre, cansaço e gânglios aumentados no pescoço há uma semana.',
      composicao: { neutrofilo: 30, linfocito: 60, monocito: 8, eosinofilo: 2, basofilo: 0 },
      pergunta: 'Qual achado do esfregaço combina com o quadro?',
      opcoes: [['linfocitose', 'Aumento de linfócitos (linfocitose)'], ['neutrofilia', 'Aumento de neutrófilos (neutrofilia)'], ['eosinofilia', 'Aumento de eosinófilos (eosinofilia)']],
      correta: 'linfocitose',
      explicacao: 'Infecções virais, como a mononucleose infecciosa, aumentam os linfócitos (muitos deles ativados, chamados atípicos).',
      fontes: [{ obraId: 'hoffbrand', tema: 'Linfocitose e mononucleose infecciosa' }],
    },
  ];

  var API = { AREAS: AREAS, ENTIDADES: ENTIDADES, REFERENCIA_LEUCOCITARIA: REFERENCIA_LEUCOCITARIA, OBJETIVAS: OBJETIVAS, ARTEFATOS: ARTEFATOS, NIVEIS: NIVEIS, CONQUISTAS: CONQUISTAS, CASOS: CASOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (raiz) raiz.MicroscopioDados = API;
})(typeof window !== 'undefined' ? window : null);
