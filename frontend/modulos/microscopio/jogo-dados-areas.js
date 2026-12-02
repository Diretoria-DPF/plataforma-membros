/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Microscópio, etapas M2 a M4 (docs/planos/MICROSCOPIO-JOGO.md): parasitologia, urinálise, microbiologia e virologia.
 * Dados puros: cada estrutura com o tamanho do maior eixo (µm, ou nm na microscopia eletrônica), o campo visível do
 * desenho (para a régua), a técnica, as pistas de identificação e a obra onde conferir (ids de
 * anatomia-3d/data/atlas/fontes.json). Textos próprios. Casos clínicos curtos: a história, a imagem do achado e a
 * pergunta, sem conduta nem dose.
 */
(function (raiz) {
  'use strict';

  var AREAS = [
    { id: 'parasitologia', etapa: 'M2', nome: 'Parasitologia', amostra: 'Fezes (exame direto com lugol) e esfregaço de sangue (Giemsa)', descricao: 'Ovos, larvas, cistos e trofozoítos nas fezes; hemoparasitos no sangue.' },
    { id: 'urinalise', etapa: 'M3', nome: 'Urinálise', amostra: 'Sedimento urinário a fresco', descricao: 'Células, cilindros, cristais e microrganismos do sedimento.' },
    { id: 'microbiologia', etapa: 'M4', nome: 'Microbiologia e virologia', amostra: 'Bacterioscopia (Gram, Ziehl-Neelsen), exame direto e microscopia eletrônica', descricao: 'Bactérias pelo Gram e pelo Ziehl-Neelsen, fungos e leveduras, efeito citopático e vírus na microscopia eletrônica.' },
  ];

  // Obras citadas na tela (as fichas completas ficam em fontes.json).
  var OBRAS = {
    neves: 'Neves DP — Parasitologia Humana',
    strasinger: 'Strasinger SK, Di Lorenzo MS — Urinálise e Fluidos Corporais',
    tortoramicro: 'Tortora GJ, Funke BR, Case CL — Microbiologia',
    virologia: 'Santos NSO, Romanos MTV, Wigg MD — Virologia Humana',
  };

  // tamanho: [mín, máx] do maior eixo; campo: largura do campo desenhado (mesma unidade); tecnica: rótulo da imagem.
  var ESTRUTURAS = [
    // ---------------------------------------------------------------- M2 parasitologia
    { id: 'ascaris', area: 'parasitologia', nome: 'Ovo de Ascaris lumbricoides', tamanho: [45, 75], unidade: 'µm', campo: 130, tecnica: 'Fezes, lugol, 400x',
      pistas: ['Ovo grande e oval, castanho-amarelado (tingido pela bile).', 'Casca grossa com a camada externa rugosa, cheia de pequenas saliências (mamilonada).', 'Dentro, uma única célula ocupando quase todo o ovo.'],
      fontes: [{ obraId: 'neves', tema: 'Ascaris lumbricoides' }] },
    { id: 'ancilostomideo', area: 'parasitologia', nome: 'Ovo de ancilostomídeo', tamanho: [60, 75], unidade: 'µm', campo: 130, tecnica: 'Fezes, lugol, 400x',
      pistas: ['Ovo oval de casca fina, lisa e transparente.', 'Espaço claro entre a casca e o embrião, que já está dividido em 4 a 8 células.', 'Pelo ovo não se distingue Ancylostoma de Necator.'],
      fontes: [{ obraId: 'neves', tema: 'Ancilostomídeos' }] },
    { id: 'trichuris', area: 'parasitologia', nome: 'Ovo de Trichuris trichiura', tamanho: [50, 55], unidade: 'µm', campo: 130, tecnica: 'Fezes, lugol, 400x',
      pistas: ['Formato de barril ou de limão, castanho.', 'Um tampão claro e saliente em cada ponta (tampões polares).', 'Casca grossa e lisa.'],
      fontes: [{ obraId: 'neves', tema: 'Trichuris trichiura' }] },
    { id: 'enterobius', area: 'parasitologia', nome: 'Ovo de Enterobius vermicularis', tamanho: [50, 60], unidade: 'µm', campo: 130, tecnica: 'Fita adesiva perianal (método de Graham), 400x',
      pistas: ['Alongado, com um lado achatado e o outro curvo, como a letra D.', 'Casca fina, dupla e transparente, com uma larva dentro.', 'Procura-se com a fita adesiva na pele ao redor do ânus, de manhã; nas fezes aparece pouco.'],
      fontes: [{ obraId: 'neves', tema: 'Enterobius vermicularis' }] },
    { id: 'schistosoma', area: 'parasitologia', nome: 'Ovo de Schistosoma mansoni', tamanho: [115, 180], unidade: 'µm', campo: 220, tecnica: 'Fezes (Kato-Katz), 100x',
      pistas: ['Ovo muito grande e oval, amarelado.', 'Um espinho (espículo) saindo de um dos lados, perto de uma das pontas.', 'Dentro, a larva já formada (miracídio).'],
      fontes: [{ obraId: 'neves', tema: 'Schistosoma mansoni' }] },
    { id: 'taenia', area: 'parasitologia', nome: 'Ovo de Taenia sp.', tamanho: [30, 35], unidade: 'µm', campo: 80, tecnica: 'Fezes, lugol, 400x',
      pistas: ['Pequeno e quase redondo, castanho-escuro.', 'Casca grossa com estrias em raios (embrióforo).', 'Dentro, o embrião com 3 pares de ganchos; pelo ovo não se distingue T. solium de T. saginata.'],
      fontes: [{ obraId: 'neves', tema: 'Taenia solium e Taenia saginata' }] },
    { id: 'giardia-cisto', area: 'parasitologia', nome: 'Cisto de Giardia lamblia', tamanho: [8, 12], unidade: 'µm', campo: 30, tecnica: 'Fezes, lugol, 1000x',
      pistas: ['Oval, de parede lisa e fina.', 'Até 4 núcleos, com filamentos (axonemas) no meio.', 'Do tamanho de uma hemácia a pouco maior.'],
      fontes: [{ obraId: 'neves', tema: 'Giardia' }] },
    { id: 'giardia-trofozoito', area: 'parasitologia', nome: 'Trofozoíto de Giardia lamblia', tamanho: [10, 20], unidade: 'µm', campo: 30, tecnica: 'Fezes diarreicas a fresco, 1000x',
      pistas: ['Formato de pera ou gota, simétrico.', 'Dois núcleos lado a lado, que lembram um par de olhos.', 'Disco de fixação na face ventral e 4 pares de flagelos.'],
      fontes: [{ obraId: 'neves', tema: 'Giardia' }] },
    { id: 'entamoeba-cisto', area: 'parasitologia', nome: 'Cisto de Entamoeba histolytica/dispar', tamanho: [10, 20], unidade: 'µm', campo: 30, tecnica: 'Fezes, lugol, 1000x',
      pistas: ['Esférico, de parede lisa.', 'De 1 a 4 núcleos, cada um com um pequeno ponto central (cariossoma).', 'Às vezes, corpos cromatoides em forma de bastão de pontas arredondadas.'],
      fontes: [{ obraId: 'neves', tema: 'Entamoeba histolytica' }] },
    { id: 'strongyloides', area: 'parasitologia', nome: 'Larva rabditoide de Strongyloides stercoralis', tamanho: [180, 380], unidade: 'µm', campo: 420, tecnica: 'Fezes frescas (Baermann-Moraes), 100x',
      pistas: ['Larva viva e móvel nas fezes frescas (os outros vermes comuns saem como ovos).', 'Boca com vestíbulo curto.', 'Primórdio genital grande e visível no meio do corpo.'],
      fontes: [{ obraId: 'neves', tema: 'Strongyloides stercoralis' }] },
    { id: 'plasmodium', area: 'parasitologia', nome: 'Plasmodium falciparum (trofozoíto em anel)', tamanho: [7, 8], unidade: 'µm', campo: 30, tecnica: 'Esfregaço de sangue, Giemsa, 1000x',
      pistas: ['Anéis finos dentro das hemácias, com 1 ou 2 pontos de cromatina.', 'Mais de um anel na mesma hemácia é comum.', 'As hemácias parasitadas mantêm o tamanho normal.'],
      fontes: [{ obraId: 'neves', tema: 'Plasmodium e malária' }] },
    { id: 'trypanosoma', area: 'parasitologia', nome: 'Tripomastigota de Trypanosoma cruzi', tamanho: [15, 20], unidade: 'µm', campo: 30, tecnica: 'Esfregaço de sangue, Giemsa, 1000x',
      pistas: ['Fino e alongado, curvado em C ou em U entre as hemácias.', 'Cinetoplasto grande e redondo na ponta de trás.', 'Membrana ondulante e um flagelo livre na ponta da frente.'],
      fontes: [{ obraId: 'neves', tema: 'Trypanosoma cruzi e doença de Chagas' }] },

    // ---------------------------------------------------------------- M3 urinálise
    { id: 'hemacia-urina', area: 'urinalise', nome: 'Hemácia', tamanho: [7, 8], unidade: 'µm', campo: 60, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Disco pequeno, liso e sem núcleo.', 'Na urina pode aparecer murcha (crenada) ou vazia (fantasma).', 'Hemácias deformadas (dismórficas) sugerem sangramento no glomérulo.'],
      fontes: [{ obraId: 'strasinger', tema: 'Sedimento urinário: hemácias' }] },
    { id: 'leucocito-urina', area: 'urinalise', nome: 'Leucócito (piócito)', tamanho: [10, 12], unidade: 'µm', campo: 60, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Um pouco maior que a hemácia, de aspecto granuloso.', 'Núcleo lobulado, que aparece melhor com corante.', 'Muitos leucócitos (piúria) indicam inflamação ou infecção.'],
      fontes: [{ obraId: 'strasinger', tema: 'Sedimento urinário: leucócitos' }] },
    { id: 'epitelial-escamosa', area: 'urinalise', nome: 'Célula epitelial escamosa', tamanho: [30, 50], unidade: 'µm', campo: 90, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['A maior célula do sedimento: grande, achatada e de bordas angulosas.', 'Núcleo pequeno e central.', 'Vem da uretra e da vagina; muitas sugerem coleta contaminada.'],
      fontes: [{ obraId: 'strasinger', tema: 'Células epiteliais' }] },
    { id: 'cilindro-hialino', area: 'urinalise', nome: 'Cilindro hialino', tamanho: [50, 120], unidade: 'µm', campo: 160, tecnica: 'Sedimento a fresco, luz reduzida, 100x',
      pistas: ['Transparente e homogêneo, quase invisível com muita luz.', 'Lados paralelos e pontas arredondadas: é o molde de um túbulo do rim.', 'Poucos podem aparecer depois de exercício ou desidratação.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cilindros' }] },
    { id: 'cilindro-hematico', area: 'urinalise', nome: 'Cilindro hemático', tamanho: [50, 120], unidade: 'µm', campo: 160, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Cilindro com hemácias presas na matriz, alaranjado.', 'Mostra que o sangue veio do néfron.', 'Típico de glomerulonefrite.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cilindros' }] },
    { id: 'cilindro-granuloso', area: 'urinalise', nome: 'Cilindro granuloso', tamanho: [50, 120], unidade: 'µm', campo: 160, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Cilindro cheio de grânulos, finos ou grosseiros.', 'Os grânulos vêm de células dos túbulos que se desfizeram.', 'Em grande número, sugere lesão dos túbulos.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cilindros' }] },
    { id: 'oxalato', area: 'urinalise', nome: 'Cristal de oxalato de cálcio', tamanho: [10, 30], unidade: 'µm', campo: 60, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Incolor, em forma de envelope: um quadrado cruzado por um X (forma di-hidratada).', 'Aparece em urina ácida ou neutra.', 'Comum depois de alimentos ricos em oxalato; é o tipo mais frequente de cálculo renal.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cristais normais' }] },
    { id: 'acido-urico', area: 'urinalise', nome: 'Cristal de ácido úrico', tamanho: [20, 50], unidade: 'µm', campo: 90, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Amarelo a castanho-avermelhado.', 'Formas de losango, barril ou roseta.', 'Aparece em urina ácida e brilha na luz polarizada.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cristais normais' }] },
    { id: 'fosfato-triplo', area: 'urinalise', nome: 'Cristal de fosfato triplo (amoníaco-magnesiano)', tamanho: [30, 70], unidade: 'µm', campo: 110, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Prisma incolor com a forma de tampa de caixão.', 'Aparece em urina alcalina.', 'Associado a infecção por bactérias que produzem urease.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cristais normais' }] },
    { id: 'cistina', area: 'urinalise', nome: 'Cristal de cistina', tamanho: [30, 60], unidade: 'µm', campo: 110, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Placa incolor e hexagonal, às vezes em camadas.', 'Aparece em urina ácida.', 'Sempre anormal: indica cistinúria, causa de cálculos de repetição.'],
      fontes: [{ obraId: 'strasinger', tema: 'Cristais anormais' }] },
    { id: 'levedura-urina', area: 'urinalise', nome: 'Levedura (Candida)', tamanho: [3, 8], unidade: 'µm', campo: 40, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Pequenas, ovais e incolores, menores que a hemácia.', 'Brotamento: uma célula-filha saindo da célula-mãe.', 'Podem formar filamentos (pseudo-hifas); comuns no diabetes.'],
      fontes: [{ obraId: 'strasinger', tema: 'Leveduras' }] },
    { id: 'trichomonas', area: 'urinalise', nome: 'Trichomonas vaginalis', tamanho: [10, 30], unidade: 'µm', campo: 60, tecnica: 'Sedimento a fresco, 400x',
      pistas: ['Formato de pera, com flagelos na frente.', 'Membrana ondulante de um lado do corpo.', 'A fresco se move aos trancos; é transmitido por via sexual.'],
      fontes: [{ obraId: 'strasinger', tema: 'Parasitos no sedimento' }] },

    // ---------------------------------------------------------------- M4 microbiologia e virologia
    { id: 'cocos-cachos', area: 'microbiologia', nome: 'Cocos Gram-positivos em cachos', tamanho: [0.8, 1.2], unidade: 'µm', campo: 14, tecnica: 'Gram, 1000x',
      pistas: ['Esferas roxas (Gram-positivas).', 'Agrupadas em cachos irregulares, como uvas.', 'Padrão de Staphylococcus.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Morfologia e coloração de Gram' }] },
    { id: 'cocos-cadeias', area: 'microbiologia', nome: 'Cocos Gram-positivos em cadeias', tamanho: [0.8, 1], unidade: 'µm', campo: 14, tecnica: 'Gram, 1000x',
      pistas: ['Esferas roxas (Gram-positivas).', 'Enfileiradas em cadeias, como colar de contas.', 'Padrão de Streptococcus.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Morfologia e coloração de Gram' }] },
    { id: 'diplococos-neg', area: 'microbiologia', nome: 'Diplococos Gram-negativos intracelulares', tamanho: [0.6, 1], unidade: 'µm', campo: 14, tecnica: 'Gram, 1000x',
      pistas: ['Cocos rosados (Gram-negativos) aos pares, como grãos de café.', 'Dentro de neutrófilos.', 'Na secreção uretral, padrão de Neisseria gonorrhoeae.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Neisseria' }] },
    { id: 'bacilos-neg', area: 'microbiologia', nome: 'Bacilos Gram-negativos', tamanho: [1, 3], unidade: 'µm', campo: 14, tecnica: 'Gram, 1000x',
      pistas: ['Bastonetes curtos e rosados (Gram-negativos).', 'Soltos, sem arranjo definido.', 'Padrão de enterobactérias, como Escherichia coli.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Morfologia e coloração de Gram' }] },
    { id: 'bacilos-pos', area: 'microbiologia', nome: 'Bacilos Gram-positivos esporulados', tamanho: [3, 6], unidade: 'µm', campo: 14, tecnica: 'Gram, 1000x',
      pistas: ['Bastonetes grandes e roxos (Gram-positivos).', 'Alguns com um espaço claro dentro: o esporo.', 'Padrão de Bacillus e Clostridium.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Endósporos' }] },
    { id: 'baar', area: 'microbiologia', nome: 'Bacilos álcool-ácido resistentes (BAAR)', tamanho: [2, 4], unidade: 'µm', campo: 14, tecnica: 'Ziehl-Neelsen, 1000x',
      pistas: ['Bastonetes finos, vermelhos, sobre o fundo azul.', 'Às vezes curvos ou em pequenos grupos.', 'No escarro, sugerem Mycobacterium tuberculosis.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Coloração álcool-ácido resistente' }] },
    { id: 'candida', area: 'microbiologia', nome: 'Leveduras com pseudo-hifas', tamanho: [3, 6], unidade: 'µm', campo: 30, tecnica: 'Gram, 1000x',
      pistas: ['Células ovais roxas, bem maiores que as bactérias.', 'Brotamento e filamentos de células alongadas em fila (pseudo-hifas).', 'Padrão de Candida.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Fungos e leveduras' }] },
    { id: 'hifas', area: 'microbiologia', nome: 'Hifas septadas', tamanho: [3, 6], unidade: 'µm', campo: 60, tecnica: 'Exame direto com KOH, 400x',
      pistas: ['Filamentos longos e transparentes, de largura regular.', 'Divididos por paredes transversais (septos).', 'Ramificação em ângulo agudo: padrão de Aspergillus e de dermatófitos.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Fungos e leveduras' }] },
    { id: 'cryptococcus', area: 'microbiologia', nome: 'Cryptococcus (tinta da China)', tamanho: [4, 10], unidade: 'µm', campo: 40, tecnica: 'Líquor, tinta da China, 400x',
      pistas: ['Leveduras redondas sobre o fundo escuro da tinta.', 'Cada uma com um halo claro e largo em volta: a cápsula.', 'No líquor, sugere meningite criptocócica.'],
      fontes: [{ obraId: 'tortoramicro', tema: 'Micoses sistêmicas' }] },
    { id: 'sincicio', area: 'microbiologia', nome: 'Efeito citopático: sincício', tamanho: [40, 100], unidade: 'µm', campo: 160, tecnica: 'Cultura de células, contraste de fase, 100x',
      pistas: ['Uma célula enorme com muitos núcleos juntos.', 'Formada pela fusão de células vizinhas infectadas.', 'Típica de vírus como o sincicial respiratório e o do sarampo.'],
      fontes: [{ obraId: 'virologia', tema: 'Efeito citopático' }] },
    { id: 'arredondamento', area: 'microbiologia', nome: 'Efeito citopático: arredondamento e descolamento', tamanho: [10, 20], unidade: 'µm', campo: 160, tecnica: 'Cultura de células, contraste de fase, 100x',
      pistas: ['Células antes alongadas e coladas ficam redondas e brilhantes.', 'Soltam-se da superfície e deixam falhas na camada.', 'Típico de enterovírus e adenovírus.'],
      fontes: [{ obraId: 'virologia', tema: 'Efeito citopático' }] },
    { id: 'coronavirus', area: 'microbiologia', nome: 'Coronavírus (microscopia eletrônica)', tamanho: [80, 120], unidade: 'nm', campo: 600, tecnica: 'Microscopia eletrônica de transmissão, coloração negativa',
      pistas: ['Partículas redondas, medidas em nanômetros (mil vezes menores que uma bactéria).', 'Uma coroa de espículas em volta, que dá o nome.', 'Só a microscopia eletrônica mostra o vírus em si; no microscópio de luz se vê o efeito dele nas células.'],
      fontes: [{ obraId: 'virologia', tema: 'Coronavírus' }] },
  ];

  // Casos clínicos curtos das áreas: a imagem é a da estrutura `achado`; a pergunta pede o que ela é.
  var CASOS_AREAS = [
    { id: 'oxiurose', area: 'parasitologia', titulo: 'Coceira anal à noite', achado: 'enterobius',
      historia: 'Menino de 6 anos com coceira na região anal, pior à noite, e sono agitado. A irmã tem o mesmo. O exame de fezes veio negativo; o laboratório colheu a fita adesiva perianal de manhã.',
      explicacao: 'Os ovos de Enterobius ficam na pele ao redor do ânus, onde a fêmea põe os ovos à noite. Por isso a fita adesiva de manhã acha o que o exame de fezes não acha.' },
    { id: 'malaria', area: 'parasitologia', titulo: 'Febre depois da viagem à Amazônia', achado: 'plasmodium',
      historia: 'Adulto de 30 anos voltou há 12 dias de uma pescaria na Amazônia. Tem febre alta com calafrios, dor no corpo e cansaço. O médico pede a gota espessa e o esfregaço de sangue.',
      explicacao: 'Anéis finos dentro das hemácias, às vezes mais de um na mesma célula, são o trofozoíto jovem do Plasmodium falciparum. A malária é urgência: o resultado vai direto ao médico.' },
    { id: 'esquistossomose', area: 'parasitologia', titulo: 'Banho de lagoa e barriga grande', achado: 'schistosoma',
      historia: 'Agricultor de 40 anos, de cidade com lagoas cheias de caramujos, tem dor abdominal, diarreia de vez em quando e o fígado aumentado. Exame de fezes pelo método de Kato-Katz.',
      explicacao: 'O ovo grande com um espinho lateral é do Schistosoma mansoni. A pessoa se infecta na água doce onde vivem os caramujos que liberam as larvas.' },
    { id: 'itu', area: 'urinalise', titulo: 'Ardência ao urinar', achado: 'leucocito-urina',
      historia: 'Mulher de 25 anos com ardência ao urinar, vontade de urinar a toda hora e urina turva, sem febre. O sedimento mostra muitas células granulosas de núcleo lobulado e bactérias.',
      explicacao: 'Muitos leucócitos no sedimento (piúria), com bactérias, combinam com infecção do trato urinário. A urocultura confirma e identifica a bactéria.' },
    { id: 'gnda', area: 'urinalise', titulo: 'Urina cor de coca-cola depois da amigdalite', achado: 'cilindro-hematico',
      historia: 'Adolescente de 12 anos teve amigdalite há duas semanas. Agora tem urina escura, cor de coca-cola, inchaço no rosto de manhã e pressão alta.',
      explicacao: 'O cilindro hemático mostra que o sangue vem do glomérulo. Junto com a história, combina com glomerulonefrite depois de infecção por estreptococo.' },
    { id: 'cistinuria', area: 'urinalise', titulo: 'Cálculos de repetição num jovem', achado: 'cistina',
      historia: 'Rapaz de 19 anos já teve três crises de cólica renal com eliminação de cálculos. Os pais são primos. No sedimento aparecem placas incolores de seis lados.',
      explicacao: 'O cristal hexagonal de cistina é sempre anormal e indica cistinúria, doença hereditária que causa cálculos de repetição desde jovem.' },
    { id: 'gonorreia', area: 'microbiologia', titulo: 'Secreção uretral', achado: 'diplococos-neg',
      historia: 'Homem de 22 anos com ardência ao urinar e secreção amarelada pela uretra há três dias, depois de relação sexual sem preservativo. Feito o Gram da secreção.',
      explicacao: 'Diplococos Gram-negativos dentro de neutrófilos, na secreção uretral do homem, confirmam o diagnóstico presuntivo de gonorreia (Neisseria gonorrhoeae).' },
    { id: 'tuberculose', area: 'microbiologia', titulo: 'Tosse há mais de três semanas', achado: 'baar',
      historia: 'Homem de 35 anos com tosse há quatro semanas, febre no fim da tarde, suor à noite e perda de peso. O escarro é corado pelo Ziehl-Neelsen.',
      explicacao: 'Bacilos vermelhos sobre fundo azul resistem ao álcool-ácido: são BAAR. No escarro de quem tem esse quadro, sugerem tuberculose pulmonar.' },
    { id: 'criptococose', area: 'microbiologia', titulo: 'Dor de cabeça forte e imunidade baixa', achado: 'cryptococcus',
      historia: 'Pessoa de 38 anos que vive com HIV e parou o tratamento tem dor de cabeça forte há duas semanas, febre e náusea. O líquor é examinado com tinta da China.',
      explicacao: 'Leveduras redondas com um halo claro largo (a cápsula) na tinta da China são o Cryptococcus, causa importante de meningite em quem tem imunidade baixa.' },
  ];

  var CONQUISTAS_AREAS = [
    { id: 'area-parasitologia', area: 'parasitologia', nome: 'Olho de parasitologista', descricao: 'Acertar 8 ou mais numa rodada de parasitologia.' },
    { id: 'area-urinalise', area: 'urinalise', nome: 'Sedimento em dia', descricao: 'Acertar 8 ou mais numa rodada de urinálise.' },
    { id: 'area-microbiologia', area: 'microbiologia', nome: 'Gram de primeira', descricao: 'Acertar 8 ou mais numa rodada de microbiologia e virologia.' },
  ];

  var API = { AREAS: AREAS, OBRAS: OBRAS, ESTRUTURAS: ESTRUTURAS, CASOS_AREAS: CASOS_AREAS, CONQUISTAS_AREAS: CONQUISTAS_AREAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (raiz) raiz.MicroscopioAreas = API;
})(typeof window !== 'undefined' ? window : null);
