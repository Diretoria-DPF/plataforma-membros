/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// C1, mapa em níveis (docs/planos/QUIMICA-E-ATLAS-CELULAR.md): corpo → sistema → órgão → tecido → tipo celular, com as
// organelas que se destacam em cada célula. Dados puros e textos próprios; a histologia confere com Junqueira
// (Histologia Básica, id "junqueira" em anatomia-3d/data/atlas/fontes.json). Cada nó pode ligar ao que já existe:
// `lamina` (id do quiz de lâminas, com foto real), `sangue` (id da árvore das células do sangue), `organelas` (ids da
// célula interativa), `micro` (área do Microscópio) e `atlas` (sid do Atlas 3D, aberto por #sid=).
(function (root) {
  'use strict';

  var NIVEIS = { corpo: 'Corpo', sistema: 'Sistema', orgao: 'Órgão', tecido: 'Tecido', celula: 'Tipo celular' };

  var NOS = {
    corpo: { nivel: 'corpo', nome: 'Corpo humano', texto: 'O corpo se organiza em níveis: sistemas formados por órgãos, órgãos formados por tecidos, tecidos formados por células, e cada célula com as suas organelas. Escolha um sistema para descer de nível.',
      filhos: ['sis-sangue', 'sis-cardio', 'sis-resp', 'sis-digest', 'sis-urin', 'sis-nervoso', 'sis-muscular', 'sis-tegumentar'] },

    // ------------------------------------------------------------ sistemas
    'sis-sangue': { nivel: 'sistema', nome: 'Sistema hematopoético e imune', texto: 'Produz as células do sangue na medula óssea e defende o corpo. O sangue circula por todos os órgãos levando oxigênio, defesa e coagulação.', filhos: ['org-medula', 'org-sangue'], micro: 'hematologia' },
    'sis-cardio': { nivel: 'sistema', nome: 'Sistema cardiovascular', texto: 'O coração bombeia o sangue, e os vasos o levam a todos os tecidos e o trazem de volta.', filhos: ['org-coracao', 'org-vasos'] },
    'sis-resp': { nivel: 'sistema', nome: 'Sistema respiratório', texto: 'Leva o ar até os alvéolos dos pulmões, onde o oxigênio passa para o sangue e o gás carbônico sai.', filhos: ['org-pulmao'] },
    'sis-digest': { nivel: 'sistema', nome: 'Sistema digestório', texto: 'Digere os alimentos e absorve os nutrientes; o fígado processa o que foi absorvido e muitos medicamentos.', filhos: ['org-intestino', 'org-figado'], micro: 'parasitologia' },
    'sis-urin': { nivel: 'sistema', nome: 'Sistema urinário', texto: 'Os rins filtram o sangue e formam a urina, que a bexiga guarda até ser eliminada.', filhos: ['org-rim', 'org-bexiga'], micro: 'urinalise' },
    'sis-nervoso': { nivel: 'sistema', nome: 'Sistema nervoso', texto: 'Recebe, conduz e integra sinais: o encéfalo e a medula espinhal comandam e coordenam o corpo.', filhos: ['org-medula-espinhal'] },
    'sis-muscular': { nivel: 'sistema', nome: 'Sistema muscular', texto: 'Os músculos ligados aos ossos movem o corpo, por contração voluntária.', filhos: ['org-musculo'] },
    'sis-tegumentar': { nivel: 'sistema', nome: 'Sistema tegumentar', texto: 'A pele protege contra atrito, perda de água e microrganismos, e ajuda a regular a temperatura.', filhos: ['org-pele'] },

    // ------------------------------------------------------------ órgãos
    'org-medula': { nivel: 'orgao', atlas: { sid: 'za:femur-r', rotulo: 'Fêmur (a medula óssea fica dentro dos ossos)' }, nome: 'Medula óssea', texto: 'Tecido mole dentro dos ossos onde nascem todas as células do sangue, a partir de uma célula-tronco.', filhos: ['tec-hematopoetico'] },
    'org-sangue': { nivel: 'orgao', nome: 'Sangue circulante', texto: 'Tecido líquido: plasma com hemácias, leucócitos e plaquetas. No laboratório, é visto no esfregaço corado.', filhos: ['tec-sangue'] },
    'org-coracao': { nivel: 'orgao', atlas: { sid: 'za:left-ventricle', rotulo: 'Ventrículo esquerdo' }, nome: 'Coração', texto: 'Bomba muscular de quatro câmaras; a parede é quase toda de músculo cardíaco (miocárdio).', filhos: ['tec-cardiaco'] },
    'org-vasos': { nivel: 'orgao', nome: 'Vasos sanguíneos', texto: 'Artérias, veias e capilares. Por dentro, revestidos por endotélio; na parede das artérias, músculo liso.', filhos: ['tec-endotelio', 'tec-liso-vaso'] },
    'org-pulmao': { nivel: 'orgao', atlas: { sid: 'za:superior-lobe-of-right-lung', rotulo: 'Lobo superior do pulmão direito' }, nome: 'Pulmão', texto: 'Milhões de alvéolos de parede fina, cercados de capilares, onde acontece a troca de gases.', filhos: ['tec-alveolo'] },
    'org-intestino': { nivel: 'orgao', atlas: { sid: 'za:duodenum', rotulo: 'Duodeno (início do intestino delgado)' }, nome: 'Intestino delgado', texto: 'Tubo longo onde a maior parte dos nutrientes é absorvida, pela mucosa cheia de vilosidades.', filhos: ['tec-colunar', 'tec-liso-intestino'] },
    'org-figado': { nivel: 'orgao', atlas: { sid: 'za:liver', rotulo: 'Fígado' }, nome: 'Fígado', texto: 'Maior glândula do corpo: produz bile, guarda glicogênio, fabrica proteínas do sangue e metaboliza fármacos.', filhos: ['tec-hepatico'] },
    'org-rim': { nivel: 'orgao', atlas: { sid: 'za:vh-m-kidney-capsule-r', rotulo: 'Rim direito' }, nome: 'Rim', texto: 'Formado por cerca de um milhão de néfrons: o glomérulo filtra o sangue e os túbulos ajustam o que vira urina. Os cilindros do sedimento urinário são moldes desses túbulos.', filhos: ['tec-nefron'] },
    'org-bexiga': { nivel: 'orgao', atlas: { sid: 'za:urinary-bladder', rotulo: 'Bexiga urinária' }, nome: 'Bexiga urinária', texto: 'Bolsa que guarda a urina; a parede de músculo liso contrai para esvaziá-la.', filhos: ['tec-liso-bexiga'] },
    'org-medula-espinhal': { nivel: 'orgao', atlas: { sid: 'za:vh-m-first-thoracic-spinal-cord-segment', rotulo: 'Medula espinal' }, nome: 'Medula espinhal', texto: 'Cordão de tecido nervoso dentro da coluna, que leva e traz sinais entre o encéfalo e o corpo.', filhos: ['tec-nervoso'] },
    'org-musculo': { nivel: 'orgao', atlas: { sid: 'za:short-head-of-biceps-brachii-r', rotulo: 'Bíceps braquial' }, nome: 'Músculo esquelético', texto: 'Músculos como o bíceps, presos aos ossos por tendões, de contração voluntária e rápida.', filhos: ['tec-esqueletico'] },
    'org-pele': { nivel: 'orgao', atlas: { sid: 'za:vh-f-skin', rotulo: 'Pele' }, nome: 'Pele', texto: 'Epiderme por fora, derme por baixo. A epiderme se renova o tempo todo e descama na superfície.', filhos: ['tec-epiderme'] },

    // ------------------------------------------------------------ tecidos
    'tec-hematopoetico': { nivel: 'tecido', nome: 'Tecido hematopoético', texto: 'Células em todas as fases de maturação, entre gordura e uma rede de sustentação, perto de vasos largos.', filhos: ['cel-tronco'] },
    'tec-sangue': { nivel: 'tecido', nome: 'Sangue periférico (esfregaço)', texto: 'No esfregaço corado, muitas hemácias sem núcleo, alguns leucócitos de núcleo roxo e plaquetas pequenas.', lamina: 'sangue-periferico', filhos: ['cel-hemacia', 'cel-neutrofilo', 'cel-linfocito', 'cel-monocito', 'cel-eosinofilo', 'cel-basofilo', 'cel-plaqueta'], micro: 'hematologia' },
    'tec-cardiaco': { nivel: 'tecido', nome: 'Músculo estriado cardíaco', texto: 'Fibras ramificadas e estriadas, com um núcleo central, unidas pelos discos intercalares.', lamina: 'musculo-estriado-cardiaco', filhos: ['cel-cardiomiocito'] },
    'tec-endotelio': { nivel: 'tecido', nome: 'Endotélio (epitélio simples pavimentoso)', texto: 'Uma camada única de células achatadas revestindo o vaso por dentro: deixa passar gases e nutrientes.', lamina: 'epitelio-simples-pavimentoso', filhos: ['cel-endotelial'] },
    'tec-liso-vaso': { nivel: 'tecido', nome: 'Músculo liso da parede do vaso', texto: 'Células fusiformes sem estrias que contraem e relaxam, mudando o calibre das artérias.', lamina: 'musculo-liso', filhos: ['cel-liso'] },
    'tec-alveolo': { nivel: 'tecido', nome: 'Epitélio alveolar (simples pavimentoso)', texto: 'Parede do alvéolo muito fina, de células achatadas, colada aos capilares: o caminho curto do oxigênio.', lamina: 'epitelio-simples-pavimentoso', filhos: ['cel-pneumocito1', 'cel-pneumocito2', 'cel-macrofago'] },
    'tec-colunar': { nivel: 'tecido', nome: 'Epitélio simples colunar com células caliciformes', texto: 'Células altas com microvilosidades no topo, que absorvem, e células em forma de taça, que fazem muco.', lamina: 'epitelio-colunar-caliciforme', filhos: ['cel-enterocito', 'cel-caliciforme'] },
    'tec-liso-intestino': { nivel: 'tecido', nome: 'Músculo liso da parede intestinal', texto: 'Camadas de músculo liso que fazem os movimentos peristálticos, empurrando o conteúdo.', lamina: 'musculo-liso', filhos: ['cel-liso'] },
    'tec-hepatico': { nivel: 'tecido', nome: 'Parênquima hepático', texto: 'Placas de hepatócitos entre capilares largos (sinusoides), por onde passa o sangue vindo do intestino.', filhos: ['cel-hepatocito'] },
    'tec-nefron': { nivel: 'tecido', nome: 'Glomérulos e túbulos renais', texto: 'O glomérulo é um novelo de capilares que filtra o sangue; os túbulos, de epitélio cúbico, reabsorvem água e sais.', filhos: ['cel-tubular'], micro: 'urinalise' },
    'tec-liso-bexiga': { nivel: 'tecido', nome: 'Músculo liso da bexiga', texto: 'Feixes de músculo liso em várias direções na parede da bexiga.', lamina: 'musculo-liso', filhos: ['cel-liso'] },
    'tec-nervoso': { nivel: 'tecido', nome: 'Tecido nervoso', texto: 'Neurônios, que conduzem os sinais, e células da glia, que os sustentam e protegem.', lamina: 'tecido-nervoso', filhos: ['cel-neuronio', 'cel-glia'] },
    'tec-esqueletico': { nivel: 'tecido', nome: 'Músculo estriado esquelético', texto: 'Fibras longas e cilíndricas, com estrias transversais e muitos núcleos na periferia.', lamina: 'musculo-estriado-esqueletico', filhos: ['cel-fibra-esqueletica'] },
    'tec-epiderme': { nivel: 'tecido', nome: 'Epitélio estratificado pavimentoso queratinizado', texto: 'Várias camadas de células que se achatam até a superfície, coberta de queratina.', lamina: 'epitelio-estratificado', filhos: ['cel-queratinocito'] },

    // ------------------------------------------------------------ tipos celulares
    'cel-tronco': { nivel: 'celula', nome: 'Célula-tronco hematopoética', texto: 'Origem de todas as células do sangue: se renova e se diferencia nas linhagens mieloide e linfoide.', sangue: 'celula_tronco', organelas: ['nucleo', 'ribossomo'] },
    'cel-hemacia': { nivel: 'celula', nome: 'Hemácia', texto: 'Disco bicôncavo sem núcleo e sem organelas, cheio de hemoglobina para levar oxigênio.', sangue: 'hemacia', organelas: ['membrana', 'citoesqueleto'] },
    'cel-neutrofilo': { nivel: 'celula', nome: 'Neutrófilo', texto: 'Leucócito mais comum: chega primeiro na infecção bacteriana e engole as bactérias.', sangue: 'neutrofilo', organelas: ['lisossomo', 'vesicula'] },
    'cel-linfocito': { nivel: 'celula', nome: 'Linfócito', texto: 'Célula da imunidade específica: os B fazem anticorpos e os T comandam e matam células infectadas.', sangue: 'linfocito', organelas: ['nucleo', 'ribossomo'] },
    'cel-monocito': { nivel: 'celula', nome: 'Monócito', texto: 'Maior leucócito do sangue; nos tecidos vira macrófago.', sangue: 'monocito', organelas: ['lisossomo', 'vesicula'] },
    'cel-eosinofilo': { nivel: 'celula', nome: 'Eosinófilo', texto: 'Leucócito de grânulos alaranjados: atua contra parasitos e nas alergias.', sangue: 'eosinofilo', organelas: ['vesicula', 'lisossomo'] },
    'cel-basofilo': { nivel: 'celula', nome: 'Basófilo', texto: 'Leucócito mais raro, de grânulos roxos com histamina, que participam das reações alérgicas.', sangue: 'basofilo', organelas: ['vesicula'] },
    'cel-plaqueta': { nivel: 'celula', nome: 'Plaqueta', texto: 'Fragmento do megacariócito, sem núcleo, que tampa o vaso lesado e inicia a coagulação.', sangue: 'plaqueta', organelas: ['vesicula', 'citoesqueleto'] },
    'cel-cardiomiocito': { nivel: 'celula', nome: 'Cardiomiócito', texto: 'Célula muscular do coração, ramificada, com muitas mitocôndrias para contrair sem parar.', organelas: ['mitocondria', 'rel', 'citoesqueleto', 'nucleo'] },
    'cel-endotelial': { nivel: 'celula', nome: 'Célula endotelial', texto: 'Célula achatada que reveste os vasos e controla a passagem de substâncias e de leucócitos.', organelas: ['membrana', 'vesicula'] },
    'cel-liso': { nivel: 'celula', nome: 'Célula muscular lisa', texto: 'Fusiforme, de um núcleo central; contrai devagar e sem cansar, fora do controle da vontade.', organelas: ['citoesqueleto', 'mitocondria', 'nucleo'] },
    'cel-pneumocito1': { nivel: 'celula', nome: 'Pneumócito tipo I', texto: 'Célula muito achatada que forma quase toda a parede do alvéolo, por onde passam os gases.', organelas: ['membrana', 'vesicula'] },
    'cel-pneumocito2': { nivel: 'celula', nome: 'Pneumócito tipo II', texto: 'Célula cúbica que produz o surfactante, guardado em corpos lamelares, que impede o alvéolo de colabar.', organelas: ['rer', 'golgi', 'vesicula'] },
    'cel-macrofago': { nivel: 'celula', nome: 'Macrófago alveolar', texto: 'Vem do monócito e limpa o alvéolo, engolindo poeira e microrganismos.', sangue: 'macrofago', organelas: ['lisossomo', 'vesicula'] },
    'cel-enterocito': { nivel: 'celula', nome: 'Enterócito', texto: 'Célula absortiva do intestino, com microvilosidades que aumentam muito a superfície.', organelas: ['membrana', 'mitocondria', 'citoesqueleto'] },
    'cel-caliciforme': { nivel: 'celula', nome: 'Célula caliciforme', texto: 'Célula em forma de taça que produz e libera muco, que lubrifica e protege a mucosa.', organelas: ['rer', 'golgi', 'vesicula'] },
    'cel-hepatocito': { nivel: 'celula', nome: 'Hepatócito', texto: 'Célula do fígado, rica em retículo e mitocôndrias: fabrica proteínas, guarda glicogênio e metaboliza fármacos.', organelas: ['rer', 'rel', 'mitocondria', 'peroxissomo'] },
    'cel-tubular': { nivel: 'celula', nome: 'Célula do túbulo renal', texto: 'Célula cúbica com muitas mitocôndrias, que gasta energia para reabsorver água, sais e glicose.', organelas: ['mitocondria', 'membrana'] },
    'cel-neuronio': { nivel: 'celula', nome: 'Neurônio', texto: 'Corpo celular com dendritos e axônio; o retículo rugoso forma os corpúsculos de Nissl, que fazem as proteínas da célula.', organelas: ['rer', 'mitocondria', 'citoesqueleto'] },
    'cel-glia': { nivel: 'celula', nome: 'Células da glia', texto: 'Astrócitos, oligodendrócitos e micróglia: sustentam, isolam e defendem os neurônios.', organelas: ['nucleo', 'citoesqueleto'] },
    'cel-fibra-esqueletica': { nivel: 'celula', nome: 'Fibra muscular esquelética', texto: 'Célula muito longa, com muitos núcleos; o retículo sarcoplasmático guarda o cálcio que dispara a contração.', organelas: ['rel', 'mitocondria', 'citoesqueleto', 'nucleo'] },
    'cel-queratinocito': { nivel: 'celula', nome: 'Queratinócito', texto: 'Célula da epiderme que se enche de filamentos de queratina e, na superfície, morre e descama.', organelas: ['citoesqueleto', 'ribossomo'] },
  };

  var FONTE = 'Junqueira LC, Carneiro J — Histologia Básica';

  var D = { NIVEIS: NIVEIS, NOS: NOS, FONTE: FONTE, RAIZ: 'corpo' };
  if (typeof module !== 'undefined' && module.exports) module.exports = D;
  else root.LaiftLaminasMapaDados = D;
})(typeof window !== 'undefined' ? window : globalThis);
