/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * LAIFT — banco de reações didáticas (plano docs/planos/QUIMICA-E-ATLAS-CELULAR.md, Q3). Dados puros, em português.
 * Cada espécie traz SMILES, nome IUPAC em português (nomePt) e em inglês (nomeEn). O inglês serve para conferir o nome
 * contra a estrutura no PubChem (tools/lab/verificar-reacoes.mjs); o balanço de átomos e cargas de cada equação é
 * conferido pelo RDKit nos testes (frontend/scripts/lab-reacoes.test.mjs).
 *
 * O estado editorial de cada reação fica em docs/laboratorio/REVISAO_REACOES.md (fora do site). As fontes citam o tema
 * do livro de referência; a página exata entra na conferência do farmacêutico.
 */
(function (raiz) {
  'use strict';

  const emNode = typeof module !== 'undefined' && module.exports;

  // Espécies reutilizadas (uma definição por substância).
  const E = {
    agua: { smiles: 'O', nomePt: 'água', nomeEn: 'water' },
    hcl: { smiles: 'Cl', nomePt: 'cloreto de hidrogênio (ácido clorídrico)', nomeEn: 'hydrogen chloride' },
    naoh: { smiles: '[Na+].[OH-]', nomePt: 'hidróxido de sódio', nomeEn: 'sodium hydroxide' },
    nacl: { smiles: '[Na+].[Cl-]', nomePt: 'cloreto de sódio', nomeEn: 'sodium chloride' },
    hidroxido: { smiles: '[OH-]', nomePt: 'íon hidróxido', nomeEn: 'hydroxide' },
    brometo: { smiles: '[Br-]', nomePt: 'íon brometo', nomeEn: 'bromide' },
    hbr: { smiles: 'Br', nomePt: 'brometo de hidrogênio', nomeEn: 'hydrogen bromide' },
    bromo: { smiles: 'BrBr', nomePt: 'bromo (dibromo)', nomeEn: 'dibromine' },
    h2: { smiles: '[H][H]', nomePt: 'hidrogênio (di-hidrogênio)', nomeEn: 'dihydrogen' },
    o2: { smiles: 'O=O', nomePt: 'oxigênio (dioxigênio)', nomeEn: 'oxygen' },
    co2: { smiles: 'O=C=O', nomePt: 'dióxido de carbono', nomeEn: 'carbon dioxide' },
    amonia: { smiles: 'N', nomePt: 'amônia (azano)', nomeEn: 'ammonia' },
    metano: { smiles: 'C', nomePt: 'metano', nomeEn: 'methane' },
    etanol: { smiles: 'CCO', nomePt: 'etanol', nomeEn: 'ethanol' },
    etanal: { smiles: 'CC=O', nomePt: 'etanal (acetaldeído)', nomeEn: 'acetaldehyde' },
    acidoAcetico: { smiles: 'CC(=O)O', nomePt: 'ácido etanoico (ácido acético)', nomeEn: 'acetic acid' },
    acetatoEtila: { smiles: 'CCOC(C)=O', nomePt: 'etanoato de etila (acetato de etila)', nomeEn: 'ethyl acetate' },
    acetatoSodio: { smiles: 'CC(=O)[O-].[Na+]', nomePt: 'etanoato de sódio (acetato de sódio)', nomeEn: 'sodium acetate' },
    anidridoAcetico: { smiles: 'CC(=O)OC(C)=O', nomePt: 'anidrido etanoico (anidrido acético)', nomeEn: 'acetic anhydride' },
    acidoSalicilico: { smiles: 'O=C(O)c1ccccc1O', nomePt: 'ácido 2-hidroxibenzoico (ácido salicílico)', nomeEn: 'salicylic acid' },
    aas: { smiles: 'CC(=O)Oc1ccccc1C(=O)O', nomePt: 'ácido 2-acetoxibenzoico (ácido acetilsalicílico)', nomeEn: 'aspirin' },
    aminofenol: { smiles: 'Nc1ccc(O)cc1', nomePt: '4-aminofenol', nomeEn: '4-aminophenol' },
    paracetamol: { smiles: 'CC(=O)Nc1ccc(O)cc1', nomePt: 'N-(4-hidroxifenil)acetamida (paracetamol)', nomeEn: 'acetaminophen' },
    cloretoAcetila: { smiles: 'CC(Cl)=O', nomePt: 'cloreto de etanoíla (cloreto de acetila)', nomeEn: 'acetyl chloride' },
    acetamida: { smiles: 'CC(N)=O', nomePt: 'etanamida (acetamida)', nomeEn: 'acetamide' },
    eteno: { smiles: 'C=C', nomePt: 'eteno (etileno)', nomeEn: 'ethylene' },
    etano: { smiles: 'CC', nomePt: 'etano', nomeEn: 'ethane' },
    propeno: { smiles: 'C=CC', nomePt: 'propeno', nomeEn: 'propene' },
    bromopropano2: { smiles: 'CC(C)Br', nomePt: '2-bromopropano', nomeEn: '2-bromopropane' },
    benzeno: { smiles: 'c1ccccc1', nomePt: 'benzeno', nomeEn: 'benzene' },
    propanona: { smiles: 'CC(C)=O', nomePt: 'propanona (acetona)', nomeEn: 'acetone' },
    glicose: { smiles: 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O', nomePt: 'β-D-glicopiranose (glicose)', nomeEn: 'beta-D-glucopyranose' },
  };

  // Atalho para um participante: espécie + coeficiente estequiométrico.
  const p = (especie, coef = 1) => Object.assign({ coef }, especie);
  const LIVRO_ORG = 'Solomons, Fryhle e Snyder — Química Orgânica';
  const LIVRO_BIOQ = 'Nelson e Cox — Princípios de Bioquímica de Lehninger';
  const LIVRO_GERAL = 'Química geral (referência a definir na revisão)';
  const LIVRO_INORG = 'J. D. Lee — Química Inorgânica não tão Concisa';
  const LIVRO_MED = 'Barreiro e Fraga — Química Medicinal: as bases moleculares da ação dos fármacos (3ª ed.)';
  const fonte = (livro, tema) => ({ tipo: 'livro', livro, tema });

  const CATEGORIAS = Object.freeze([
    { id: 'acido_base', nome: 'Ácido-base e sais' },
    { id: 'precipitacao', nome: 'Precipitação' },
    { id: 'oxirreducao', nome: 'Oxirredução' },
    { id: 'combustao', nome: 'Combustão' },
    { id: 'decomposicao', nome: 'Decomposição e gases' },
    { id: 'complexacao', nome: 'Complexação' },
    { id: 'acila', nome: 'Substituição na carbonila (acila)' },
    { id: 'hidrolise', nome: 'Hidrólise' },
    { id: 'substituicao', nome: 'Substituição nucleofílica (SN1 e SN2)' },
    { id: 'eliminacao', nome: 'Eliminação' },
    { id: 'adicao', nome: 'Adição a alcenos' },
    { id: 'redox_organica', nome: 'Oxidação e redução de orgânicos' },
    { id: 'aromatica', nome: 'Substituição eletrofílica aromática' },
    { id: 'carbonila', nome: 'Adição e condensação na carbonila' },
    { id: 'pericíclica', nome: 'Reações pericíclicas' },
    { id: 'bioquimica', nome: 'Bioquímica' },
  ]);

  const R = [
    // ---------------------------------------------------------------- Ácido-base e sais
    {
      id: 'neutralizacao-hcl-naoh', nome: 'Neutralização de ácido forte por base forte', categoria: 'acido_base', nivel: 'básico',
      reagentes: [p(E.hcl), p(E.naoh)], produtos: [p(E.nacl), p(E.agua)],
      condicoes: 'Solução aquosa, temperatura ambiente; libera calor.',
      etapas: [
        { titulo: 'Ionização', texto: 'Em água, o HCl doa o próton e fica como Cl⁻; o NaOH já está dissociado em Na⁺ e OH⁻.' },
        { titulo: 'Encontro H⁺ + OH⁻', texto: 'O próton (como H₃O⁺) se liga ao hidróxido e forma água: é a reação que de fato acontece.', especies: ['[OH-]', 'O'] },
        { titulo: 'Íons espectadores', texto: 'Na⁺ e Cl⁻ continuam livres; ao evaporar a água, formam o cloreto de sódio.' },
      ],
      relevancia: 'Base das titulações ácido-base do controle de qualidade e da correção de pH em formulações.',
      fontes: [fonte(LIVRO_GERAL, 'Ácidos, bases e neutralização')],
    },
    {
      id: 'bicarbonato-hcl', sinonimos: ['antiácido', 'efervescente'], nome: 'Bicarbonato com ácido (efervescência)', categoria: 'acido_base', nivel: 'básico',
      reagentes: [p({ smiles: '[Na+].OC([O-])=O', nomePt: 'hidrogenocarbonato de sódio (bicarbonato de sódio)', nomeEn: 'sodium bicarbonate' }), p(E.hcl)],
      produtos: [p(E.nacl), p(E.agua), p(E.co2)],
      condicoes: 'Solução aquosa; borbulhamento de CO₂.',
      etapas: [
        { titulo: 'Protonação', texto: 'O íon bicarbonato recebe o próton e vira ácido carbônico.', especies: ['OC(O)=O'] },
        { titulo: 'Decomposição', texto: 'O ácido carbônico é instável e se desfaz em água e dióxido de carbono, que escapa como gás.', especies: ['O', 'O=C=O'] },
      ],
      relevancia: 'É o que acontece nos antiácidos e nos comprimidos efervescentes.',
      fontes: [fonte(LIVRO_GERAL, 'Ácidos e bases; equilíbrio do ácido carbônico')],
    },
    {
      id: 'cloridrato-lidocaina', sinonimos: ['anestésico local', 'sal de fármaco'], nome: 'Formação de sal de fármaco (cloridrato)', categoria: 'acido_base', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CCN(CC)CC(=O)Nc1c(C)cccc1C', nomePt: '2-(dietilamino)-N-(2,6-dimetilfenil)acetamida (lidocaína)', nomeEn: 'lidocaine' }), p(E.hcl)],
      produtos: [p({ smiles: 'CC[NH+](CC)CC(=O)Nc1c(C)cccc1C.[Cl-]', nomePt: 'cloridrato de lidocaína', nomeEn: 'lidocaine hydrochloride' })],
      condicoes: 'Solvente polar; a base livre reage com HCl.',
      etapas: [
        { titulo: 'Protonação da amina', texto: 'O par de elétrons livre da amina terciária captura o próton do HCl.' },
        { titulo: 'Par iônico', texto: 'Forma-se o íon amônio com o contraíon cloreto: o sal é muito mais solúvel em água que a base.' },
      ],
      relevancia: 'Por isso tantos fármacos são vendidos como cloridratos: o sal dissolve bem na água das injeções.',
      fontes: [fonte(LIVRO_ORG, 'Aminas: basicidade e sais de amônio')],
    },
    // ---------------------------------------------------------------- Precipitação
    {
      id: 'precipitacao-agcl', nome: 'Precipitação do cloreto de prata', categoria: 'precipitacao', nivel: 'básico',
      reagentes: [p({ smiles: '[Ag+].[O-][N+](=O)[O-]', nomePt: 'nitrato de prata', nomeEn: 'silver nitrate' }), p(E.nacl)],
      produtos: [p({ smiles: 'Cl[Ag]', nomePt: 'cloreto de prata', nomeEn: 'silver chloride' }), p({ smiles: '[Na+].[O-][N+](=O)[O-]', nomePt: 'nitrato de sódio', nomeEn: 'sodium nitrate' })],
      condicoes: 'Solução aquosa; precipitado branco.',
      etapas: [
        { titulo: 'Íons em solução', texto: 'Os dois sais estão dissociados: Ag⁺, NO₃⁻, Na⁺ e Cl⁻.' },
        { titulo: 'Formação do sólido', texto: 'Ag⁺ e Cl⁻ formam AgCl, quase insolúvel, que turva a solução e decanta.' },
      ],
      relevancia: 'Teste de identificação de cloretos e base da argentometria (doseamento de cloreto).',
      fontes: [fonte(LIVRO_GERAL, 'Solubilidade e precipitação')],
    },
    // ---------------------------------------------------------------- Oxirredução
    {
      id: 'zinco-sulfato-cobre', nome: 'Deslocamento: zinco reduz o cobre', categoria: 'oxirreducao', nivel: 'básico',
      reagentes: [p({ smiles: '[Zn]', nomePt: 'zinco', nomeEn: 'zinc' }), p({ smiles: '[Cu+2].[O-]S(=O)(=O)[O-]', nomePt: 'sulfato de cobre(II)', nomeEn: 'copper(II) sulfate' })],
      produtos: [p({ smiles: '[Zn+2].[O-]S(=O)(=O)[O-]', nomePt: 'sulfato de zinco', nomeEn: 'zinc sulfate' }), p({ smiles: '[Cu]', nomePt: 'cobre', nomeEn: 'copper' })],
      condicoes: 'Placa de zinco em solução azul de CuSO₄.',
      etapas: [
        { titulo: 'Oxidação', texto: 'O zinco metálico perde dois elétrons: Zn → Zn²⁺ + 2e⁻.' },
        { titulo: 'Redução', texto: 'O íon cobre(II) recebe os dois elétrons: Cu²⁺ + 2e⁻ → Cu, que se deposita avermelhado.' },
        { titulo: 'Resultado visível', texto: 'A cor azul da solução enfraquece porque o Cu²⁺ é consumido.' },
      ],
      relevancia: 'Mostra a escala de reatividade dos metais e o princípio das pilhas.',
      fontes: [fonte(LIVRO_GERAL, 'Oxirredução e série de reatividade')],
    },
    {
      id: 'permanganato-ferro', nome: 'Titulação permanganométrica do ferro(II)', categoria: 'oxirreducao', nivel: 'avançado',
      reagentes: [p({ smiles: '[Fe+2]', nomePt: 'íon ferro(II)', nomeEn: 'iron(2+)' }, 5), p({ smiles: '[O-][Mn](=O)(=O)=O', nomePt: 'íon permanganato', nomeEn: 'permanganate' }), p({ smiles: '[H+]', nomePt: 'íon hidrogênio', nomeEn: 'hydron' }, 8)],
      produtos: [p({ smiles: '[Fe+3]', nomePt: 'íon ferro(III)', nomeEn: 'iron(3+)' }, 5), p({ smiles: '[Mn+2]', nomePt: 'íon manganês(II)', nomeEn: 'manganese(2+)' }), p(E.agua, 4)],
      condicoes: 'Meio ácido (H₂SO₄); o permanganato é o próprio indicador (roxo → incolor).',
      etapas: [
        { titulo: 'Oxidação do ferro', texto: 'Cada Fe²⁺ perde um elétron e vira Fe³⁺.' },
        { titulo: 'Redução do manganês', texto: 'O manganês do permanganato passa de +7 a +2, recebendo cinco elétrons; os oxigênios saem como água com os prótons do meio.' },
        { titulo: 'Ponto final', texto: 'Quando todo Fe²⁺ acaba, a primeira gota de permanganato a mais deixa a solução rosada.' },
      ],
      relevancia: 'Doseamento de sulfato ferroso em comprimidos antianêmicos.',
      fontes: [fonte(LIVRO_GERAL, 'Titulações de oxirredução (permanganometria)')],
    },
    // ---------------------------------------------------------------- Combustão
    {
      id: 'combustao-metano', nome: 'Combustão completa do metano', categoria: 'combustao', nivel: 'básico',
      reagentes: [p(E.metano), p(E.o2, 2)], produtos: [p(E.co2), p(E.agua, 2)],
      condicoes: 'Chama, excesso de oxigênio; muito exotérmica.',
      etapas: [
        { titulo: 'Iniciação', texto: 'O calor da chama quebra ligações e gera radicais, que mantêm a reação em cadeia.' },
        { titulo: 'Oxidação total', texto: 'Todo o carbono termina como CO₂ e todo o hidrogênio como água, liberando energia.' },
      ],
      relevancia: 'É a reação do bico de Bunsen do laboratório.',
      fontes: [fonte(LIVRO_GERAL, 'Combustão e termoquímica')],
    },
    // ---------------------------------------------------------------- Decomposição
    {
      id: 'decomposicao-peroxido', sinonimos: ['água oxigenada', 'catalase'], nome: 'Decomposição da água oxigenada', categoria: 'decomposicao', nivel: 'básico',
      reagentes: [p({ smiles: 'OO', nomePt: 'peróxido de hidrogênio (água oxigenada)', nomeEn: 'hydrogen peroxide' }, 2)],
      produtos: [p(E.agua, 2), p(E.o2)],
      condicoes: 'Catalisada por MnO₂ ou pela enzima catalase; espuma de O₂.',
      etapas: [
        { titulo: 'Ligação fraca', texto: 'A ligação O–O do peróxido é fraca e se rompe com facilidade no catalisador.' },
        { titulo: 'Desproporcionamento', texto: 'Parte do oxigênio é reduzida (vira água) e parte é oxidada (vira O₂).' },
      ],
      relevancia: 'A espuma ao aplicar água oxigenada num ferimento é a catalase do sangue agindo.',
      fontes: [fonte(LIVRO_GERAL, 'Decomposição e catálise'), fonte(LIVRO_BIOQ, 'Enzimas: catalase')],
    },
    // ---------------------------------------------------------------- Complexação
    {
      id: 'complexo-tetra-amin-cobre', nome: 'Formação do complexo tetra-aminocobre(II)', categoria: 'complexacao', nivel: 'intermediário',
      reagentes: [p({ smiles: '[Cu+2]', nomePt: 'íon cobre(II)', nomeEn: 'copper(2+)' }), p(E.amonia, 4)],
      produtos: [p({ smiles: 'N->[Cu+2](<-N)(<-N)<-N', nomePt: 'íon tetra-aminocobre(II)', nomeEn: 'tetraamminecopper(II)' })],
      condicoes: 'Solução aquosa com excesso de amônia; azul intenso.',
      etapas: [
        { titulo: 'Ligantes', texto: 'Cada molécula de amônia usa o par de elétrons livre do nitrogênio para se ligar ao cobre.' },
        { titulo: 'Complexo', texto: 'Quatro amônias envolvem o íon cobre; a mudança para azul-escuro mostra a nova espécie.' },
      ],
      relevancia: 'Mostra a química dos quelantes, a mesma usada em antídotos para metais (como o EDTA).',
      fontes: [fonte(LIVRO_GERAL, 'Compostos de coordenação')],
    },
    // ---------------------------------------------------------------- Substituição na carbonila
    {
      id: 'esterificacao-fischer', nome: 'Esterificação de Fischer', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p(E.acidoAcetico), p(E.etanol)], produtos: [p(E.acetatoEtila), p(E.agua)],
      condicoes: 'Catalisador ácido (H₂SO₄), aquecimento; equilíbrio deslocado retirando a água.',
      etapas: [
        { titulo: 'Ativação', texto: 'O ácido sulfúrico protona o oxigênio da carbonila e deixa o carbono mais positivo.' },
        { titulo: 'Ataque do álcool', texto: 'O oxigênio do etanol ataca o carbono da carbonila e forma um intermediário tetraédrico.', especies: ['CCOC(C)(O)O'] },
        { titulo: 'Saída da água', texto: 'Após transferências de próton, uma hidroxila sai como água e a carbonila se refaz: nasce o éster.', especies: ['CCOC(C)=O', 'O'] },
      ],
      relevancia: 'Origem de aromas, solventes e de pró-fármacos ésteres.',
      fontes: [fonte(LIVRO_ORG, 'Ácidos carboxílicos e derivados: esterificação de Fischer')],
    },
    {
      id: 'sintese-aas', sinonimos: ['aspirina', 'AAS'], nome: 'Síntese do ácido acetilsalicílico (acetilação do fenol)', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p(E.acidoSalicilico), p(E.anidridoAcetico)], produtos: [p(E.aas), p(E.acidoAcetico)],
      condicoes: 'Gotas de H₂SO₄ ou H₃PO₄, aquecimento brando (cerca de 85 °C); recristalização.',
      etapas: [
        { titulo: 'Anidrido ativado', texto: 'O ácido protona uma carbonila do anidrido acético, que fica mais suscetível ao ataque.' },
        { titulo: 'Ataque do fenol', texto: 'O oxigênio da hidroxila fenólica ataca a carbonila e forma um intermediário tetraédrico.' },
        { titulo: 'Saída do acetato', texto: 'A carbonila se refaz e expulsa o ácido acético: o fenol virou éster (grupo acetila).', especies: ['CC(=O)Oc1ccccc1C(=O)O', 'CC(=O)O'] },
      ],
      relevancia: 'A síntese clássica do AAS; o fenol livre restante é o principal controle de pureza (teste com FeCl₃).',
      fontes: [fonte(LIVRO_ORG, 'Fenóis e reações de acilação')],
    },
    {
      id: 'sintese-paracetamol', sinonimos: ['acetaminofeno'], nome: 'Síntese do paracetamol (acetilação da amina)', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p(E.aminofenol), p(E.anidridoAcetico)], produtos: [p(E.paracetamol), p(E.acidoAcetico)],
      condicoes: 'Água ou meio aquoso morno; a amina reage antes do fenol.',
      etapas: [
        { titulo: 'Nucleófilo mais forte', texto: 'O nitrogênio da amina é mais nucleofílico que o oxigênio do fenol, então ataca primeiro a carbonila do anidrido.' },
        { titulo: 'Intermediário tetraédrico', texto: 'Forma-se o intermediário com o nitrogênio ligado ao carbono.' },
        { titulo: 'Amida', texto: 'O acetato sai e fica a amida: o fenol permanece livre.', especies: ['CC(=O)Nc1ccc(O)cc1'] },
      ],
      relevancia: 'Mostra a seletividade amina × fenol, chave na síntese de fármacos.',
      fontes: [fonte(LIVRO_ORG, 'Aminas: acilação e formação de amidas')],
    },
    {
      id: 'amida-cloreto-acila', nome: 'Formação de amida a partir de cloreto de acila', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p(E.cloretoAcetila), p(E.amonia)], produtos: [p(E.acetamida), p(E.hcl)],
      condicoes: 'Frio; reação rápida e exotérmica (na prática usa-se excesso de amônia para capturar o HCl).',
      etapas: [
        { titulo: 'Ataque', texto: 'A amônia ataca o carbono da carbonila do cloreto de acila.' },
        { titulo: 'Eliminação do cloreto', texto: 'A carbonila se refaz e o cloreto sai, um ótimo grupo de saída.' },
        { titulo: 'Desprotonação', texto: 'O nitrogênio perde um próton e fica a amida neutra.' },
      ],
      relevancia: 'É a forma mais direta de fazer ligações amida, presentes em muitos fármacos.',
      fontes: [fonte(LIVRO_ORG, 'Derivados de ácido: reatividade dos cloretos de acila')],
    },
    // ---------------------------------------------------------------- Hidrólise
    {
      id: 'saponificacao-acetato-etila', nome: 'Hidrólise básica de éster (saponificação)', categoria: 'hidrolise', nivel: 'intermediário',
      reagentes: [p(E.acetatoEtila), p(E.naoh)], produtos: [p(E.acetatoSodio), p(E.etanol)],
      condicoes: 'NaOH aquoso, aquecimento; irreversível porque o ácido vira sal.',
      etapas: [
        { titulo: 'Ataque do hidróxido', texto: 'O OH⁻ ataca a carbonila do éster e forma o intermediário tetraédrico.', especies: ['CCOC(C)([O-])O'] },
        { titulo: 'Saída do etóxido', texto: 'A carbonila se refaz e o etóxido sai.' },
        { titulo: 'Troca de próton', texto: 'O etóxido pega o próton do ácido: ficam o acetato (sal) e o etanol.', especies: ['CC(=O)[O-]', 'CCO'] },
      ],
      relevancia: 'Explica por que ésteres se degradam em meio básico (estabilidade de formulações).',
      fontes: [fonte(LIVRO_ORG, 'Hidrólise de ésteres (saponificação)')],
    },
    {
      id: 'hidrolise-aas', sinonimos: ['aspirina', 'AAS', 'degradação'], nome: 'Hidrólise do ácido acetilsalicílico (degradação)', categoria: 'hidrolise', nivel: 'intermediário',
      reagentes: [p(E.aas), p(E.agua)], produtos: [p(E.acidoSalicilico), p(E.acidoAcetico)],
      condicoes: 'Umidade e calor; acelera em meio ácido ou básico.',
      etapas: [
        { titulo: 'Ataque da água', texto: 'A água ataca a carbonila do éster fenólico.' },
        { titulo: 'Quebra do éster', texto: 'Saem o ácido salicílico e o ácido acético: daí o cheiro de vinagre em comprimidos velhos.' },
      ],
      relevancia: 'É o motivo do controle de umidade e do teste de ácido salicílico livre no AAS.',
      fontes: [fonte(LIVRO_ORG, 'Hidrólise de ésteres')],
    },
    {
      id: 'hidrolise-amida', nome: 'Hidrólise ácida de amida', categoria: 'hidrolise', nivel: 'intermediário',
      reagentes: [p(E.acetamida), p(E.agua), p(E.hcl)],
      produtos: [p(E.acidoAcetico), p({ smiles: '[NH4+].[Cl-]', nomePt: 'cloreto de amônio', nomeEn: 'ammonium chloride' })],
      condicoes: 'Ácido forte e aquecimento prolongado (amidas são estáveis).',
      etapas: [
        { titulo: 'Protonação', texto: 'O oxigênio da carbonila é protonado e o carbono fica mais eletrofílico.' },
        { titulo: 'Ataque da água', texto: 'A água ataca e forma o intermediário tetraédrico.' },
        { titulo: 'Saída da amônia', texto: 'O nitrogênio, protonado, sai como amônio; sobra o ácido carboxílico.' },
      ],
      relevancia: 'Mostra por que a ligação amida (e a peptídica) resiste: precisa de condições fortes ou de enzimas.',
      fontes: [fonte(LIVRO_ORG, 'Hidrólise de amidas')],
    },
    // ---------------------------------------------------------------- Substituição nucleofílica
    {
      id: 'sn2-bromometano', nome: 'SN2: bromometano e hidróxido', categoria: 'substituicao', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CBr', nomePt: 'bromometano', nomeEn: 'bromomethane' }), p(E.hidroxido)],
      produtos: [p({ smiles: 'CO', nomePt: 'metanol', nomeEn: 'methanol' }), p(E.brometo)],
      condicoes: 'Solvente polar aprótico favorece; uma única etapa.',
      etapas: [
        { titulo: 'Ataque pelas costas', texto: 'O OH⁻ ataca o carbono pelo lado oposto ao bromo.' },
        { titulo: 'Estado de transição', texto: 'Por um instante o carbono fica com cinco ligações parciais: a ligação C–O se forma enquanto a C–Br se rompe.' },
        { titulo: 'Inversão', texto: 'O brometo sai e o carbono inverte a configuração, como um guarda-chuva virando.' },
      ],
      relevancia: 'Mecanismo de muitos agentes alquilantes, incluindo quimioterápicos.',
      fontes: [fonte(LIVRO_ORG, 'Reações de substituição nucleofílica: SN2')],
    },
    {
      id: 'sn1-terc-butila', nome: 'SN1: brometo de terc-butila e água', categoria: 'substituicao', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CC(C)(C)Br', nomePt: '2-bromo-2-metilpropano', nomeEn: '2-bromo-2-methylpropane' }), p(E.agua)],
      produtos: [p({ smiles: 'CC(C)(C)O', nomePt: '2-metilpropan-2-ol', nomeEn: 'tert-butanol' }), p(E.hbr)],
      condicoes: 'Solvente polar prótico (água); duas etapas.',
      etapas: [
        { titulo: 'Saída do brometo', texto: 'O bromo sai sozinho e deixa um carbocátion terciário, estabilizado pelos três grupos metila.', especies: ['C[C+](C)C', '[Br-]'] },
        { titulo: 'Ataque da água', texto: 'A água ataca o carbocátion plano por qualquer lado.', especies: ['CC(C)(C)[OH2+]'] },
        { titulo: 'Desprotonação', texto: 'O oxigênio perde um próton e fica o álcool.' },
      ],
      relevancia: 'Mostra por que carbocátions estáveis mudam o caminho da reação.',
      fontes: [fonte(LIVRO_ORG, 'Reações de substituição nucleofílica: SN1')],
    },
    // ---------------------------------------------------------------- Eliminação
    {
      id: 'e2-bromopropano', nome: 'Eliminação E2: 2-bromopropano a propeno', categoria: 'eliminacao', nivel: 'intermediário',
      reagentes: [p(E.bromopropano2), p(E.hidroxido)], produtos: [p(E.propeno), p(E.agua), p(E.brometo)],
      condicoes: 'Base forte, aquecimento, solvente etanólico.',
      etapas: [
        { titulo: 'Tudo ao mesmo tempo', texto: 'A base retira um hidrogênio vizinho enquanto o brometo sai e a dupla ligação se forma, em uma etapa só.' },
      ],
      relevancia: 'Concorre com a substituição; a escolha de base e temperatura decide o produto.',
      fontes: [fonte(LIVRO_ORG, 'Reações de eliminação: E2')],
    },
    {
      id: 'desidratacao-etanol', nome: 'Desidratação do etanol a eteno', categoria: 'eliminacao', nivel: 'intermediário',
      reagentes: [p(E.etanol)], produtos: [p(E.eteno), p(E.agua)],
      condicoes: 'H₂SO₄ concentrado a cerca de 170 °C.',
      etapas: [
        { titulo: 'Protonação', texto: 'O ácido protona a hidroxila, que vira um bom grupo de saída (água).', especies: ['CC[OH2+]'] },
        { titulo: 'Saída da água', texto: 'A água sai e um hidrogênio vizinho é removido, formando a dupla ligação.' },
      ],
      relevancia: 'O inverso da hidratação: mostra como temperatura e concentração escolhem o lado do equilíbrio.',
      fontes: [fonte(LIVRO_ORG, 'Desidratação de álcoois')],
    },
    // ---------------------------------------------------------------- Adição
    {
      id: 'markovnikov-hbr', nome: 'Adição de HBr ao propeno (regra de Markovnikov)', categoria: 'adicao', nivel: 'intermediário',
      reagentes: [p(E.propeno), p(E.hbr)], produtos: [p(E.bromopropano2)],
      condicoes: 'Sem peróxidos; temperatura ambiente.',
      etapas: [
        { titulo: 'Próton na dupla', texto: 'O H⁺ se liga ao carbono da ponta, formando o carbocátion secundário, mais estável.', especies: ['C[CH+]C', '[Br-]'] },
        { titulo: 'Ataque do brometo', texto: 'O Br⁻ ataca o carbocátion: o bromo fica no carbono do meio.' },
      ],
      relevancia: 'Regra prática para prever onde o grupo entra numa dupla ligação.',
      fontes: [fonte(LIVRO_ORG, 'Alcenos: adição de haletos de hidrogênio')],
    },
    {
      id: 'hidrogenacao-eteno', nome: 'Hidrogenação catalítica do eteno', categoria: 'adicao', nivel: 'básico',
      reagentes: [p(E.eteno), p(E.h2)], produtos: [p(E.etano)],
      condicoes: 'Catalisador metálico (Pd, Pt ou Ni).',
      etapas: [
        { titulo: 'Adsorção', texto: 'H₂ e eteno se prendem à superfície do metal; a ligação H–H se rompe.' },
        { titulo: 'Entrega dos hidrogênios', texto: 'Os dois hidrogênios entram pelo mesmo lado da dupla (adição syn) e o alcano se solta.' },
      ],
      relevancia: 'É como óleos vegetais viram gordura sólida (e como surgem gorduras trans).',
      fontes: [fonte(LIVRO_ORG, 'Alcenos: hidrogenação catalítica')],
    },
    {
      id: 'hidratacao-eteno', nome: 'Hidratação do eteno', categoria: 'adicao', nivel: 'básico',
      reagentes: [p(E.eteno), p(E.agua)], produtos: [p(E.etanol)],
      condicoes: 'Catalisador ácido, pressão e aquecimento (processo industrial).',
      etapas: [
        { titulo: 'Protonação', texto: 'O ácido entrega um próton à dupla ligação e forma o carbocátion.', especies: ['C[CH2+]'] },
        { titulo: 'Ataque da água', texto: 'A água ataca o carbocátion; depois perde um próton e fica o álcool.' },
      ],
      relevancia: 'Rota industrial do etanol sintético.',
      fontes: [fonte(LIVRO_ORG, 'Alcenos: hidratação catalisada por ácido')],
    },
    {
      id: 'bromacao-eteno', nome: 'Adição de bromo ao eteno', categoria: 'adicao', nivel: 'básico',
      reagentes: [p(E.eteno), p(E.bromo)], produtos: [p({ smiles: 'BrCCBr', nomePt: '1,2-dibromoetano', nomeEn: '1,2-dibromoethane' })],
      condicoes: 'Temperatura ambiente; a cor vermelho-castanha do bromo desaparece.',
      etapas: [
        { titulo: 'Íon bromônio', texto: 'A dupla ligação ataca o Br₂ e forma um anel de três átomos com bromo positivo.', especies: ['C1C[Br+]1', '[Br-]'] },
        { titulo: 'Abertura do anel', texto: 'O Br⁻ ataca pelo lado oposto e abre o anel (adição anti).' },
      ],
      relevancia: 'Teste clássico de insaturação: a descoloração do bromo indica duplas ligações.',
      fontes: [fonte(LIVRO_ORG, 'Alcenos: adição de halogênios')],
    },
    // ---------------------------------------------------------------- Oxidação e redução de orgânicos
    {
      id: 'desidrogenacao-etanol', nome: 'Oxidação do etanol a etanal (desidrogenação)', categoria: 'redox_organica', nivel: 'intermediário',
      reagentes: [p(E.etanol)], produtos: [p(E.etanal), p(E.h2)],
      condicoes: 'Catalisador de cobre aquecido. No fígado, a álcool desidrogenase faz a mesma oxidação usando NAD⁺.',
      etapas: [
        { titulo: 'Perda de dois hidrogênios', texto: 'Saem o hidrogênio da hidroxila e um do carbono vizinho.' },
        { titulo: 'Carbonila', texto: 'O carbono passa de álcool a aldeído: o número de oxidação dele sobe.', especies: ['CC=O'] },
      ],
      relevancia: 'O etanal é o responsável pela ressaca; o dissulfiram bloqueia a etapa seguinte.',
      fontes: [fonte(LIVRO_ORG, 'Oxidação de álcoois'), fonte(LIVRO_BIOQ, 'Metabolismo do etanol')],
    },
    {
      id: 'oxidacao-etanal', nome: 'Oxidação do etanal a ácido acético', categoria: 'redox_organica', nivel: 'intermediário',
      reagentes: [p(E.etanal, 2), p(E.o2)], produtos: [p(E.acidoAcetico, 2)],
      condicoes: 'Oxigênio do ar com catalisador; no organismo, a aldeído desidrogenase.',
      etapas: [
        { titulo: 'Oxidação da carbonila', texto: 'O aldeído ganha um oxigênio e vira ácido carboxílico.' },
      ],
      relevancia: 'Segunda etapa do metabolismo do álcool; também o que acontece no vinho que vira vinagre.',
      fontes: [fonte(LIVRO_ORG, 'Oxidação de aldeídos'), fonte(LIVRO_BIOQ, 'Metabolismo do etanol')],
    },
    {
      id: 'reducao-propanona', nome: 'Redução da propanona a propan-2-ol', categoria: 'redox_organica', nivel: 'básico',
      reagentes: [p(E.propanona), p(E.h2)], produtos: [p({ smiles: 'CC(C)O', nomePt: 'propan-2-ol (isopropanol)', nomeEn: 'isopropanol' })],
      condicoes: 'Hidrogenação catalítica; no laboratório, também com boro-hidreto de sódio.',
      etapas: [
        { titulo: 'Hidreto na carbonila', texto: 'Um hidrogênio entra no carbono da carbonila.' },
        { titulo: 'Protonação', texto: 'O oxigênio recebe o outro hidrogênio e fica o álcool secundário.' },
      ],
      relevancia: 'Cetona → álcool secundário; o isopropanol é antisséptico.',
      fontes: [fonte(LIVRO_ORG, 'Redução de aldeídos e cetonas')],
    },
    // ---------------------------------------------------------------- Aromática
    {
      id: 'nitracao-benzeno', nome: 'Nitração do benzeno', categoria: 'aromatica', nivel: 'avançado',
      reagentes: [p(E.benzeno), p({ smiles: 'O[N+](=O)[O-]', nomePt: 'ácido nítrico', nomeEn: 'nitric acid' })],
      produtos: [p({ smiles: 'O=[N+]([O-])c1ccccc1', nomePt: 'nitrobenzeno', nomeEn: 'nitrobenzene' }), p(E.agua)],
      condicoes: 'Mistura sulfonítrica (HNO₃ + H₂SO₄), cerca de 50 °C.',
      etapas: [
        { titulo: 'Íon nitrônio', texto: 'O ácido sulfúrico tira água do ácido nítrico e gera o eletrófilo NO₂⁺.', especies: ['O=[N+]=O'] },
        { titulo: 'Ataque do anel', texto: 'Os elétrons do anel atacam o NO₂⁺ e formam um intermediário carregado (complexo sigma), sem aromaticidade.' },
        { titulo: 'Aromaticidade de volta', texto: 'Um próton sai e o anel volta a ser aromático, agora com o grupo nitro.' },
      ],
      relevancia: 'Primeira etapa da rota industrial do paracetamol (nitro → amina).',
      fontes: [fonte(LIVRO_ORG, 'Substituição eletrofílica aromática: nitração')],
    },
    {
      id: 'bromacao-benzeno', nome: 'Bromação do benzeno', categoria: 'aromatica', nivel: 'avançado',
      reagentes: [p(E.benzeno), p(E.bromo)], produtos: [p({ smiles: 'Brc1ccccc1', nomePt: 'bromobenzeno', nomeEn: 'bromobenzene' }), p(E.hbr)],
      condicoes: 'Catalisador FeBr₃ (o anel aromático não reage com Br₂ sozinho, ao contrário dos alcenos).',
      etapas: [
        { titulo: 'Eletrófilo', texto: 'O FeBr₃ polariza o Br₂ e deixa um bromo com caráter positivo.' },
        { titulo: 'Complexo sigma', texto: 'O anel ataca esse bromo e perde a aromaticidade por um instante.' },
        { titulo: 'Restauração', texto: 'Sai um próton (como HBr) e o anel aromático se refaz: é substituição, não adição.' },
      ],
      relevancia: 'Mostra por que o benzeno é muito mais estável que um alceno.',
      fontes: [fonte(LIVRO_ORG, 'Substituição eletrofílica aromática: halogenação')],
    },
    {
      id: 'friedel-crafts-acilacao', nome: 'Acilação de Friedel-Crafts', categoria: 'aromatica', nivel: 'avançado',
      reagentes: [p(E.benzeno), p(E.cloretoAcetila)], produtos: [p({ smiles: 'CC(=O)c1ccccc1', nomePt: '1-feniletan-1-ona (acetofenona)', nomeEn: 'acetophenone' }), p(E.hcl)],
      condicoes: 'AlCl₃ como catalisador, meio anidro.',
      etapas: [
        { titulo: 'Íon acílio', texto: 'O AlCl₃ retira o cloro e gera o íon acílio, eletrófilo forte.', especies: ['CC#[O+]'] },
        { titulo: 'Ataque do anel', texto: 'O benzeno ataca o íon acílio e forma o complexo sigma.' },
        { titulo: 'Restauração', texto: 'Sai um próton e o anel aromático, agora com a cetona, se refaz.' },
      ],
      relevancia: 'Etapa de sínteses industriais, como a do ibuprofeno.',
      fontes: [fonte(LIVRO_ORG, 'Substituição eletrofílica aromática: reações de Friedel-Crafts')],
    },
    // ---------------------------------------------------------------- Carbonila
    {
      id: 'formacao-imina', nome: 'Formação de imina (base de Schiff)', categoria: 'carbonila', nivel: 'intermediário',
      reagentes: [p({ smiles: 'O=Cc1ccccc1', nomePt: 'benzaldeído', nomeEn: 'benzaldehyde' }), p({ smiles: 'CN', nomePt: 'metanamina (metilamina)', nomeEn: 'methylamine' })],
      produtos: [p({ smiles: 'CN=Cc1ccccc1', nomePt: 'N-metil-1-fenilmetanimina', nomeEn: 'N-methyl-1-phenylmethanimine' }), p(E.agua)],
      condicoes: 'Leve acidez (pH ~5); a água é retirada para deslocar o equilíbrio.',
      etapas: [
        { titulo: 'Ataque da amina', texto: 'O nitrogênio ataca a carbonila e forma um carbinolamina (intermediário com OH e NH no mesmo carbono).', especies: ['CNC(O)c1ccccc1'] },
        { titulo: 'Saída da água', texto: 'A hidroxila é protonada, sai como água e forma-se a dupla C=N.' },
      ],
      relevancia: 'É como o fosfato de piridoxal (vitamina B6) se liga aos aminoácidos nas enzimas.',
      fontes: [fonte(LIVRO_ORG, 'Aldeídos e cetonas: adição de aminas'), fonte(LIVRO_BIOQ, 'Piridoxal fosfato e transaminação')],
    },
    {
      id: 'aldol-etanal', nome: 'Adição aldólica do etanal', categoria: 'carbonila', nivel: 'avançado',
      reagentes: [p(E.etanal, 2)], produtos: [p({ smiles: 'CC(O)CC=O', nomePt: '3-hidroxibutanal (aldol)', nomeEn: '3-hydroxybutanal' })],
      condicoes: 'Base diluída, frio.',
      etapas: [
        { titulo: 'Enolato', texto: 'A base retira um hidrogênio do carbono vizinho à carbonila e forma o enolato, um nucleófilo de carbono.', especies: ['[CH2-]C=O'] },
        { titulo: 'Nova ligação C–C', texto: 'O enolato ataca a carbonila de outra molécula de etanal.' },
        { titulo: 'Protonação', texto: 'O oxigênio negativo recebe um próton e fica o aldol: um aldeído com uma hidroxila.' },
      ],
      relevancia: 'Monta esqueletos de carbono; a natureza usa a mesma ideia na gliconeogênese (aldolase).',
      fontes: [fonte(LIVRO_ORG, 'Reações de enolatos: adição aldólica'), fonte(LIVRO_BIOQ, 'Aldolase na glicólise')],
    },
    // ---------------------------------------------------------------- Pericíclica
    {
      id: 'diels-alder', nome: 'Reação de Diels-Alder', categoria: 'pericíclica', nivel: 'avançado',
      reagentes: [p({ smiles: 'C=CC=C', nomePt: 'buta-1,3-dieno', nomeEn: '1,3-butadiene' }), p(E.eteno)], produtos: [p({ smiles: 'C1=CCCCC1', nomePt: 'ciclo-hexeno', nomeEn: 'cyclohexene' })],
      condicoes: 'Aquecimento; uma única etapa, sem intermediários.',
      etapas: [
        { titulo: 'Anel de seis', texto: 'Seis elétrons se rearranjam ao mesmo tempo: formam-se duas ligações C–C novas e uma dupla muda de lugar.' },
      ],
      relevancia: 'Forma anéis de uma só vez; usada em sínteses de produtos naturais e esteroides.',
      fontes: [fonte(LIVRO_ORG, 'Dienos conjugados: reação de Diels-Alder')],
    },
    // ---------------------------------------------------------------- Bioquímica
    {
      id: 'ciclizacao-glicose', nome: 'Ciclização da glicose (formação do hemiacetal)', categoria: 'bioquimica', nivel: 'intermediário',
      reagentes: [p({ smiles: 'O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO', nomePt: 'D-glicose (forma aberta)', nomeEn: 'aldehydo-D-glucose' })],
      produtos: [p(E.glicose)],
      condicoes: 'Espontânea em água; em solução, mais de 99% está na forma de anel.',
      etapas: [
        { titulo: 'Dobra da cadeia', texto: 'A hidroxila do carbono 5 se aproxima da carbonila do carbono 1.' },
        { titulo: 'Hemiacetal', texto: 'O oxigênio ataca a carbonila e fecha o anel de seis átomos; o carbono 1 ganha uma hidroxila nova (anômera).' },
      ],
      relevancia: 'É por isso que a glicose aparece em anel nos livros e nas ligações dos polissacarídeos.',
      fontes: [fonte(LIVRO_BIOQ, 'Carboidratos: monossacarídeos e formas cíclicas')],
    },
    {
      id: 'ligacao-peptidica', sinonimos: ['proteína', 'peptídeo'], nome: 'Formação da ligação peptídica (glicina + alanina)', categoria: 'bioquimica', nivel: 'intermediário',
      reagentes: [p({ smiles: 'NCC(=O)O', nomePt: 'glicina (ácido aminoetanoico)', nomeEn: 'glycine' }), p({ smiles: 'C[C@H](N)C(=O)O', nomePt: 'L-alanina', nomeEn: 'L-alanine' })],
      produtos: [p({ smiles: 'C[C@H](NC(=O)CN)C(=O)O', nomePt: 'glicil-L-alanina (dipeptídeo)', nomeEn: 'glycyl-L-alanine' }), p(E.agua)],
      condicoes: 'No ribossomo, com aminoácidos ativados (aminoacil-tRNA); a reação direta não é favorável.',
      etapas: [
        { titulo: 'Ativação', texto: 'Na célula, a carboxila da glicina chega ativada, ligada ao tRNA.' },
        { titulo: 'Ataque do grupo amino', texto: 'O nitrogênio da alanina ataca a carbonila da glicina.' },
        { titulo: 'Ligação peptídica', texto: 'Forma-se a amida entre os dois aminoácidos e sai o equivalente a uma água.' },
      ],
      relevancia: 'É a ligação que monta todas as proteínas.',
      fontes: [fonte(LIVRO_BIOQ, 'Aminoácidos, peptídeos e síntese proteica')],
    },
    {
      id: 'hidrolise-atp', sinonimos: ['energia', 'ATP'], nome: 'Hidrólise do ATP', categoria: 'bioquimica', nivel: 'intermediário',
      reagentes: [p({ smiles: 'Nc1ncnc2c1ncn2[C@@H]1O[C@H](COP(=O)(O)OP(=O)(O)OP(=O)(O)O)[C@@H](O)[C@H]1O', nomePt: 'adenosina-5′-trifosfato (ATP)', nomeEn: "adenosine 5'-triphosphate" }), p(E.agua)],
      produtos: [p({ smiles: 'Nc1ncnc2c1ncn2[C@@H]1O[C@H](COP(=O)(O)OP(=O)(O)O)[C@@H](O)[C@H]1O', nomePt: 'adenosina-5′-difosfato (ADP)', nomeEn: "adenosine 5'-diphosphate" }), p({ smiles: 'OP(=O)(O)O', nomePt: 'ácido fosfórico (fosfato)', nomeEn: 'phosphoric acid' })],
      condicoes: 'Catalisada por ATPases; libera cerca de 30,5 kJ/mol em condições padrão.',
      etapas: [
        { titulo: 'Ataque da água', texto: 'A água ataca o fósforo terminal (gama).' },
        { titulo: 'Quebra do anidrido fosfórico', texto: 'A ligação entre os fosfatos se rompe e saem ADP e fosfato inorgânico.' },
      ],
      relevancia: 'É a "moeda de energia" que paga contração muscular, transporte e síntese.',
      fontes: [fonte(LIVRO_BIOQ, 'Bioenergética: ATP')],
    },
    {
      id: 'fermentacao-alcoolica', nome: 'Fermentação alcoólica (equação global)', categoria: 'bioquimica', nivel: 'básico',
      reagentes: [p(E.glicose)], produtos: [p(E.etanol, 2), p(E.co2, 2)],
      condicoes: 'Leveduras, sem oxigênio.',
      etapas: [
        { titulo: 'Glicólise', texto: 'A glicose é quebrada em duas moléculas de piruvato, gerando ATP.', especies: ['CC(=O)C(=O)O'] },
        { titulo: 'Descarboxilação', texto: 'Cada piruvato perde CO₂ e vira etanal.', especies: ['CC=O', 'O=C=O'] },
        { titulo: 'Redução', texto: 'O etanal é reduzido a etanol, regenerando o NAD⁺ que a glicólise precisa.' },
      ],
      relevancia: 'Pão, bebidas e produção de etanol; mostra o metabolismo sem oxigênio.',
      fontes: [fonte(LIVRO_BIOQ, 'Glicólise e fermentação')],
    },
    {
      id: 'respiracao-celular', sinonimos: ['mitocôndria', 'Krebs'], nome: 'Respiração celular (equação global)', categoria: 'bioquimica', nivel: 'básico',
      reagentes: [p(E.glicose), p(E.o2, 6)], produtos: [p(E.co2, 6), p(E.agua, 6)],
      condicoes: 'No citoplasma (glicólise) e na mitocôndria (ciclo de Krebs e cadeia respiratória).',
      etapas: [
        { titulo: 'Glicólise', texto: 'No citoplasma, a glicose vira dois piruvatos.' },
        { titulo: 'Ciclo de Krebs', texto: 'Na mitocôndria, os carbonos saem como CO₂ e os elétrons vão para NADH e FADH₂.' },
        { titulo: 'Cadeia respiratória', texto: 'Os elétrons chegam ao oxigênio, que vira água; a energia gera a maior parte do ATP.' },
      ],
      relevancia: 'É o mesmo balanço da combustão, mas em etapas controladas que guardam a energia como ATP.',
      fontes: [fonte(LIVRO_BIOQ, 'Ciclo do ácido cítrico e fosforilação oxidativa')],
    },
    {
      id: 'saponificacao-triglicerideo', sinonimos: ['sabão', 'gordura'], nome: 'Saponificação de triglicerídeo (sabão)', categoria: 'bioquimica', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CCCCCCCCCCCCCCCC(=O)OCC(COC(=O)CCCCCCCCCCCCCCC)OC(=O)CCCCCCCCCCCCCCC', nomePt: 'propano-1,2,3-triil trihexadecanoato (tripalmitina)', nomeEn: 'tripalmitin' }), p(E.naoh, 3)],
      produtos: [p({ smiles: 'OCC(O)CO', nomePt: 'propano-1,2,3-triol (glicerol)', nomeEn: 'glycerol' }), p({ smiles: 'CCCCCCCCCCCCCCCC(=O)[O-].[Na+]', nomePt: 'hexadecanoato de sódio (palmitato de sódio)', nomeEn: 'sodium palmitate' }, 3)],
      condicoes: 'Gordura com NaOH a quente.',
      etapas: [
        { titulo: 'Três ésteres', texto: 'Cada um dos três ésteres do triglicerídeo é atacado pelo hidróxido, como na saponificação de qualquer éster.' },
        { titulo: 'Sabão e glicerina', texto: 'Saem o glicerol e três sais de ácido graxo: o sabão, com uma ponta que gosta de água e outra de gordura.' },
      ],
      relevancia: 'Fabricação de sabões e base para entender as lipases da digestão.',
      fontes: [fonte(LIVRO_BIOQ, 'Lipídeos: triacilgliceróis'), fonte(LIVRO_ORG, 'Saponificação')],
    },

    // ---------------------------------------------------------------- Ampliação de 01/12/2026
    {
      id: 'sodio-agua', sinonimos: ['metal alcalino e água'], nome: 'Sódio metálico com água', categoria: 'oxirreducao', nivel: 'básico',
      reagentes: [p({ smiles: '[Na]', nomePt: 'sódio (metal)', nomeEn: 'sodium' }, 2), p(E.agua, 2)], produtos: [p(E.naoh, 2), p(E.h2)],
      condicoes: 'Temperatura ambiente; só pedaços pequenos, com proteção facial (a reação é violenta).',
      etapas: [
        { titulo: 'O metal cede elétrons', texto: 'Cada átomo de sódio perde um elétron e vira Na⁺; o sódio é oxidado.' },
        { titulo: 'A água recebe', texto: 'Os elétrons reduzem a água: sai gás hidrogênio e sobra o íon hidróxido.', especies: ['[H][H]', '[OH-]'] },
        { titulo: 'Base forte', texto: 'Na⁺ e OH⁻ ficam em solução: hidróxido de sódio. O calor liberado pode inflamar o H₂.' },
      ],
      relevancia: 'Exemplo clássico da reatividade dos metais alcalinos (grupo 1); explica por que eles são guardados em óleo.',
      fontes: [fonte(LIVRO_INORG, 'Grupo 1: metais alcalinos e reação com a água')],
    },
    {
      id: 'sintese-nacl', sinonimos: ['sal de cozinha'], nome: 'Sódio com cloro: formação do cloreto de sódio', categoria: 'oxirreducao', nivel: 'básico',
      reagentes: [p({ smiles: '[Na]', nomePt: 'sódio (metal)', nomeEn: 'sodium' }, 2), p({ smiles: 'ClCl', nomePt: 'cloro (dicloro)', nomeEn: 'dichlorine' })], produtos: [p(E.nacl, 2)],
      condicoes: 'Reação direta, muito exotérmica (chama amarela). Demonstração apenas em capela.',
      etapas: [
        { titulo: 'Transferência de elétrons', texto: 'O sódio (eletronegatividade 0,93) cede um elétron ao cloro (3,16): a diferença grande forma ligação iônica.' },
        { titulo: 'Rede cristalina', texto: 'Na⁺ e Cl⁻ se organizam num cristal cúbico; a energia de rede liberada torna a reação muito favorável.' },
      ],
      relevancia: 'Mostra a ligação iônica entre metal e não metal; o produto é o sal do soro fisiológico.',
      fontes: [fonte(LIVRO_INORG, 'Ligação iônica e energia de rede; halogênios')],
    },
    {
      id: 'calcinacao-calcario', sinonimos: ['cal virgem'], nome: 'Calcinação do calcário (decomposição térmica)', categoria: 'decomposicao', nivel: 'básico',
      reagentes: [p({ smiles: '[Ca+2].[O-]C([O-])=O', nomePt: 'carbonato de cálcio', nomeEn: 'calcium carbonate' })],
      produtos: [p({ smiles: '[Ca+2].[O-2]', nomePt: 'óxido de cálcio (cal virgem)', nomeEn: 'calcium oxide' }), p(E.co2)],
      condicoes: 'Forno a cerca de 900 °C.',
      etapas: [
        { titulo: 'Calor quebra o carbonato', texto: 'O íon carbonato perde um oxigênio para o cálcio e sai como CO₂ gasoso.' },
        { titulo: 'O gás sai do sistema', texto: 'Com o CO₂ indo embora, o equilíbrio é deslocado para os produtos.' },
      ],
      relevancia: 'Produção de cal para construção e tratamento de água; exemplo de decomposição que depende de temperatura.',
      fontes: [fonte(LIVRO_INORG, 'Grupo 2: carbonatos e sua estabilidade térmica')],
    },
    {
      id: 'cal-agua', sinonimos: ['cal hidratada', 'óxido básico'], nome: 'Cal virgem com água (óxido básico forma base)', categoria: 'acido_base', nivel: 'básico',
      reagentes: [p({ smiles: '[Ca+2].[O-2]', nomePt: 'óxido de cálcio (cal virgem)', nomeEn: 'calcium oxide' }), p(E.agua)],
      produtos: [p({ smiles: '[Ca+2].[OH-].[OH-]', nomePt: 'hidróxido de cálcio (cal hidratada)', nomeEn: 'calcium hydroxide' })],
      condicoes: 'Temperatura ambiente; esquenta muito.',
      etapas: [
        { titulo: 'O óxido recebe um próton', texto: 'O íon óxido (O²⁻) é uma base muito forte: tira um H⁺ da água e as duas espécies viram OH⁻.' },
        { titulo: 'Base', texto: 'Fica hidróxido de cálcio, pouco solúvel (a "água de cal").' },
      ],
      relevancia: 'Regra geral: óxidos de metal com água formam bases. Também é a base do teste de CO₂ com água de cal.',
      fontes: [fonte(LIVRO_INORG, 'Óxidos básicos do grupo 2')],
    },
    {
      id: 'chuva-acida-so3', sinonimos: ['óxido ácido', 'ácido sulfúrico'], nome: 'Trióxido de enxofre com água (óxido ácido forma ácido)', categoria: 'acido_base', nivel: 'básico',
      reagentes: [p({ smiles: 'O=S(=O)=O', nomePt: 'trióxido de enxofre', nomeEn: 'sulfur trioxide' }), p(E.agua)],
      produtos: [p({ smiles: 'OS(=O)(=O)O', nomePt: 'ácido sulfúrico', nomeEn: 'sulfuric acid' })],
      condicoes: 'Muito exotérmica; na indústria o SO₃ é absorvido em ácido sulfúrico, não direto em água.',
      etapas: [
        { titulo: 'Ataque da água', texto: 'O oxigênio da água ataca o enxofre, que é muito deficiente em elétrons.' },
        { titulo: 'Rearranjo dos prótons', texto: 'Um H passa para um dos oxigênios e forma-se o H₂SO₄.' },
      ],
      relevancia: 'Regra geral: óxidos de não metal com água formam ácidos. É a origem da chuva ácida.',
      fontes: [fonte(LIVRO_INORG, 'Grupo 16: óxidos de enxofre e ácido sulfúrico')],
    },
    {
      id: 'precipitacao-baso4', sinonimos: ['contraste radiológico'], nome: 'Precipitação do sulfato de bário', categoria: 'precipitacao', nivel: 'básico',
      reagentes: [p({ smiles: '[Ba+2].[Cl-].[Cl-]', nomePt: 'cloreto de bário', nomeEn: 'barium chloride' }), p({ smiles: '[Na+].[Na+].[O-]S([O-])(=O)=O', nomePt: 'sulfato de sódio', nomeEn: 'sodium sulfate' })],
      produtos: [p({ smiles: '[Ba+2].[O-]S([O-])(=O)=O', nomePt: 'sulfato de bário', nomeEn: 'barium sulfate' }), p(E.nacl, 2)],
      condicoes: 'Soluções aquosas, temperatura ambiente.',
      etapas: [
        { titulo: 'Íons livres', texto: 'Em água, os dois sais estão separados em íons.' },
        { titulo: 'Encontro Ba²⁺ + SO₄²⁻', texto: 'Esse par forma um sal muito pouco solúvel, que precipita como sólido branco.' },
      ],
      relevancia: 'O BaSO₄ é tão insolúvel que pode ser ingerido como contraste radiológico; já o íon Ba²⁺ livre é tóxico.',
      fontes: [fonte(LIVRO_INORG, 'Grupo 2: solubilidade dos sulfatos')],
    },
    {
      id: 'salicilato-metila', sinonimos: ['óleo de gaultéria', 'pomada analgésica'], nome: 'Síntese do salicilato de metila (esterificação)', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p(E.acidoSalicilico), p({ smiles: 'CO', nomePt: 'metanol', nomeEn: 'methanol' })],
      produtos: [p({ smiles: 'COC(=O)c1ccccc1O', nomePt: '2-hidroxibenzoato de metila (salicilato de metila)', nomeEn: 'methyl salicylate' }), p(E.agua)],
      condicoes: 'H₂SO₄ concentrado como catalisador, refluxo; excesso de metanol desloca o equilíbrio.',
      etapas: [
        { titulo: 'Carbonila ativada', texto: 'O ácido protona a carbonila do ácido salicílico.' },
        { titulo: 'Ataque do metanol', texto: 'O metanol ataca e forma o intermediário tetraédrico.' },
        { titulo: 'Sai água', texto: 'Uma hidroxila protonada sai como água e fica o éster metílico, de cheiro característico.', especies: ['COC(=O)c1ccccc1O'] },
      ],
      relevancia: 'Mesmo ácido salicílico do AAS, mas agora é a carboxila que vira éster (no AAS é o fenol). Usado em pomadas analgésicas.',
      fontes: [fonte(LIVRO_ORG, 'Esterificação de Fischer'), fonte(LIVRO_MED, 'Ácido acetilsalicílico e salicilatos (cap. 4)')],
    },
    {
      id: 'sintese-benzocaina', sinonimos: ['anestésico local'], nome: 'Síntese da benzocaína (esterificação do PABA)', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p({ smiles: 'Nc1ccc(cc1)C(=O)O', nomePt: 'ácido 4-aminobenzoico (PABA)', nomeEn: '4-aminobenzoic acid' }), p(E.etanol)],
      produtos: [p({ smiles: 'CCOC(=O)c1ccc(N)cc1', nomePt: '4-aminobenzoato de etila (benzocaína)', nomeEn: 'benzocaine' }), p(E.agua)],
      condicoes: 'Etanol em excesso com H₂SO₄, refluxo; neutraliza-se com carbonato para precipitar o produto.',
      etapas: [
        { titulo: 'A amina é protonada', texto: 'No meio ácido, o grupo NH₂ vira NH₃⁺ e não compete como nucleófilo.' },
        { titulo: 'Esterificação de Fischer', texto: 'O etanol ataca a carbonila ativada; sai água e forma-se o éster etílico.' },
        { titulo: 'Neutralização', texto: 'Com base fraca, a amina volta a NH₂ e a benzocaína precipita.', especies: ['CCOC(=O)c1ccc(N)cc1'] },
      ],
      relevancia: 'Anestésico local de uso tópico; mostra como proteger um grupo (a amina) só pelo pH.',
      fontes: [fonte(LIVRO_ORG, 'Esterificação de Fischer'), fonte(LIVRO_MED, 'Grupos funcionais dos fármacos sintéticos (cap. 3)')],
    },
    {
      id: 'williamson-eter', sinonimos: ['éter etílico', 'síntese de Williamson'], nome: 'Síntese de éter de Williamson', categoria: 'substituicao', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CC[O-].[Na+]', nomePt: 'etóxido de sódio', nomeEn: 'sodium ethoxide' }), p({ smiles: 'CCBr', nomePt: 'bromoetano', nomeEn: 'bromoethane' })],
      produtos: [p({ smiles: 'CCOCC', nomePt: 'etoxietano (éter dietílico)', nomeEn: 'diethyl ether' }), p({ smiles: '[Na+].[Br-]', nomePt: 'brometo de sódio', nomeEn: 'sodium bromide' })],
      condicoes: 'Etanol anidro; haleto primário (com haleto terciário predomina a eliminação).',
      etapas: [
        { titulo: 'Nucleófilo forte', texto: 'O íon etóxido tem carga negativa no oxigênio.' },
        { titulo: 'SN2', texto: 'Ele ataca o carbono ligado ao bromo pelo lado oposto, num só passo, e o brometo sai.', especies: ['CCOCC', '[Br-]'] },
      ],
      relevancia: 'Método geral de preparar éteres; o éter dietílico foi um dos primeiros anestésicos gerais.',
      fontes: [fonte(LIVRO_ORG, 'Éteres: síntese de Williamson (SN2)')],
    },
    {
      id: 'reducao-nitrobenzeno', sinonimos: ['anilina'], nome: 'Redução do nitrobenzeno a anilina', categoria: 'redox_organica', nivel: 'intermediário',
      reagentes: [p({ smiles: 'O=[N+]([O-])c1ccccc1', nomePt: 'nitrobenzeno', nomeEn: 'nitrobenzene' }), p(E.h2, 3)],
      produtos: [p({ smiles: 'Nc1ccccc1', nomePt: 'anilina (benzenamina)', nomeEn: 'aniline' }), p(E.agua, 2)],
      condicoes: 'H₂ com catalisador de paládio ou níquel (ou ferro e HCl, no método clássico).',
      etapas: [
        { titulo: 'Nitroso', texto: 'O grupo nitro recebe hidrogênio e perde um oxigênio como água: forma-se o nitrosobenzeno.', especies: ['O=Nc1ccccc1'] },
        { titulo: 'Hidroxilamina', texto: 'Mais hidrogênio leva à N-fenil-hidroxilamina.', especies: ['ONc1ccccc1'] },
        { titulo: 'Amina', texto: 'O último oxigênio sai como água e fica a anilina.' },
      ],
      relevancia: 'Caminho industrial das aminas aromáticas (corantes, sulfas, paracetamol). No organismo, a redução de grupos nitro passa pelos mesmos intermediários reativos.',
      fontes: [fonte(LIVRO_ORG, 'Aminas: redução de nitrocompostos'), fonte(LIVRO_MED, 'Metabolismo: redução (cap. 2)')],
    },
    {
      id: 'hidrolise-nitrila', nome: 'Hidrólise ácida de nitrila', categoria: 'hidrolise', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CC#N', nomePt: 'etanonitrila (acetonitrila)', nomeEn: 'acetonitrile' }), p(E.agua, 2)],
      produtos: [p(E.acidoAcetico), p(E.amonia)],
      condicoes: 'Ácido forte aquoso e aquecimento prolongado (a amônia sai como sal de amônio no meio ácido).',
      etapas: [
        { titulo: 'Amida', texto: 'A água se adiciona à tripla ligação C≡N e forma uma amida.', especies: ['CC(N)=O'] },
        { titulo: 'Ácido', texto: 'A amida hidrolisa e libera o ácido carboxílico e a amônia.' },
      ],
      relevancia: 'Converte nitrila em ácido carboxílico, ganhando um carbono a partir de cianeto na síntese.',
      fontes: [fonte(LIVRO_ORG, 'Nitrilas: hidrólise')],
    },
    {
      id: 'sulfonacao-benzeno', nome: 'Sulfonação do benzeno', categoria: 'aromatica', nivel: 'avançado',
      reagentes: [p(E.benzeno), p({ smiles: 'O=S(=O)=O', nomePt: 'trióxido de enxofre', nomeEn: 'sulfur trioxide' })],
      produtos: [p({ smiles: 'OS(=O)(=O)c1ccccc1', nomePt: 'ácido benzenossulfônico', nomeEn: 'benzenesulfonic acid' })],
      condicoes: 'Ácido sulfúrico fumegante (H₂SO₄ com SO₃), aquecimento; reversível.',
      etapas: [
        { titulo: 'Eletrófilo', texto: 'O SO₃ (ou HSO₃⁺) é o eletrófilo.' },
        { titulo: 'Complexo sigma', texto: 'O anel ataca o enxofre e perde temporariamente a aromaticidade.' },
        { titulo: 'Rearomatização', texto: 'Sai um H⁺ do anel e a aromaticidade volta.' },
      ],
      relevancia: 'Base de detergentes e das sulfonamidas (sulfas).',
      fontes: [fonte(LIVRO_ORG, 'Substituição eletrofílica aromática: sulfonação')],
    },
    {
      id: 'transesterificacao-biodiesel', sinonimos: ['biodiesel'], nome: 'Transesterificação de triglicerídeo (biodiesel)', categoria: 'acila', nivel: 'intermediário',
      reagentes: [p({ smiles: 'CCCCCCCCCCCCCCCC(=O)OCC(COC(=O)CCCCCCCCCCCCCCC)OC(=O)CCCCCCCCCCCCCCC', nomePt: 'propano-1,2,3-triil trihexadecanoato (tripalmitina)', nomeEn: 'tripalmitin' }), p({ smiles: 'CO', nomePt: 'metanol', nomeEn: 'methanol' }, 3)],
      produtos: [p({ smiles: 'OCC(O)CO', nomePt: 'propano-1,2,3-triol (glicerol)', nomeEn: 'glycerol' }), p({ smiles: 'CCCCCCCCCCCCCCCC(=O)OC', nomePt: 'hexadecanoato de metila (palmitato de metila)', nomeEn: 'methyl palmitate' }, 3)],
      condicoes: 'Catalisador básico (metóxido de sódio), cerca de 60 °C; excesso de metanol.',
      etapas: [
        { titulo: 'Metóxido', texto: 'A base gera o metóxido, que ataca a carbonila de um dos ésteres.' },
        { titulo: 'Troca de álcool', texto: 'O éster passa a ser metílico e a glicerina vai sendo liberada, um braço por vez.' },
      ],
      relevancia: 'Produção de biodiesel; mesma lógica da saponificação, mas com metanol no lugar da água.',
      fontes: [fonte(LIVRO_ORG, 'Derivados de ácido: transesterificação')],
    },
    {
      id: 'combustao-etanol', sinonimos: ['álcool combustível'], nome: 'Combustão completa do etanol', categoria: 'combustao', nivel: 'básico',
      reagentes: [p(E.etanol), p(E.o2, 3)], produtos: [p(E.co2, 2), p(E.agua, 3)],
      condicoes: 'Ignição; chama azulada com oxigênio suficiente.',
      etapas: [
        { titulo: 'Quebra das ligações', texto: 'O calor da ignição rompe ligações C-H, C-C e O=O e forma radicais.' },
        { titulo: 'Produtos estáveis', texto: 'Todos os carbonos terminam em CO₂ e os hidrogênios em água, liberando muita energia.' },
      ],
      relevancia: 'Combustível renovável; com pouco oxigênio forma CO, tóxico.',
      fontes: [fonte(LIVRO_GERAL, 'Combustão e entalpia de combustão')],
    },
    {
      id: 'fermentacao-acetica', sinonimos: ['vinagre'], nome: 'Fermentação acética (vinagre)', categoria: 'bioquimica', nivel: 'básico',
      reagentes: [p(E.etanol), p(E.o2)], produtos: [p(E.acidoAcetico), p(E.agua)],
      condicoes: 'Bactérias do gênero Acetobacter, com ar.',
      etapas: [
        { titulo: 'Etanol a etanal', texto: 'A álcool-desidrogenase da bactéria oxida o etanol a etanal.', especies: ['CC=O'] },
        { titulo: 'Etanal a ácido', texto: 'A aldeído-desidrogenase oxida o etanal a ácido acético; os elétrons vão para o oxigênio.' },
      ],
      relevancia: 'Produção de vinagre; no fígado humano o etanol segue a mesma sequência.',
      fontes: [fonte(LIVRO_BIOQ, 'Oxidação do etanol; desidrogenases')],
    },
    {
      id: 'fotossintese', nome: 'Fotossíntese (balanço global)', categoria: 'bioquimica', nivel: 'básico',
      reagentes: [p(E.co2, 6), p(E.agua, 6)], produtos: [p(E.glicose), p(E.o2, 6)],
      condicoes: 'Luz, clorofila, nos cloroplastos.',
      etapas: [
        { titulo: 'Fase clara', texto: 'A luz quebra a água: sai O₂ e formam-se ATP e NADPH.' },
        { titulo: 'Ciclo de Calvin', texto: 'O CO₂ é fixado e, com ATP e NADPH, vira açúcar.' },
      ],
      relevancia: 'Inverso da respiração celular; todo o oxigênio liberado vem da água.',
      fontes: [fonte(LIVRO_BIOQ, 'Fotossíntese e ciclo de Calvin')],
    },
    {
      id: 'inversao-sacarose', sinonimos: ['açúcar invertido'], nome: 'Hidrólise da sacarose (açúcar invertido)', categoria: 'hidrolise', nivel: 'intermediário',
      reagentes: [p({ smiles: 'OC[C@H]1O[C@@](CO)(O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@@H]1O', nomePt: 'sacarose', nomeEn: 'sucrose' }), p(E.agua)],
      produtos: [p({ smiles: 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O', nomePt: 'α-D-glicopiranose (glicose)', nomeEn: 'alpha-D-glucopyranose' }), p({ smiles: 'OC[C@@]1(O)O[C@H](CO)[C@@H](O)[C@@H]1O', nomePt: 'β-D-frutofuranose (frutose)', nomeEn: 'beta-D-fructofuranose' })],
      condicoes: 'Ácido diluído e calor, ou a enzima invertase (sacarase).',
      etapas: [
        { titulo: 'Ligação glicosídica', texto: 'A sacarose une glicose e frutose por um acetal; o ácido protona o oxigênio dessa ligação.' },
        { titulo: 'Água entra', texto: 'A ligação se rompe e a água completa as duas metades: glicose e frutose.' },
      ],
      relevancia: 'Mel e xaropes; no intestino, a sacarase faz o mesmo antes da absorção.',
      fontes: [fonte(LIVRO_BIOQ, 'Dissacarídeos e ligação glicosídica')],
    },
  ];

  const REACOES = Object.freeze(R.map((r) => Object.freeze(r)));

  const API = { CATEGORIAS, REACOES, ESPECIES: E };
  if (emNode) module.exports = API;
  if (raiz) raiz.LabReacoesDados = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
