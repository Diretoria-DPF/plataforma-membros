/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * Registro único dos créditos e licenças de terceiros em uso na plataforma. Daqui sai a página pública
 * /licencas (scripts/gerar-licencas.mjs escreve o conteúdo em licencas.html; o teste scripts/licencas.test.mjs
 * cobra que ela esteja atualizada). Inventário de trabalho, com o que falta conferir: docs/CREDITOS_TERCEIROS.md.
 *
 * Regra: só aparece "licenca" quando ela foi lida na fonte oficial ou no arquivo de licença do próprio pacote
 * (campo "conferidaEm" diz onde). Quando não foi possível ler, o item mostra só o link dos termos da fonte
 * ("termosUrl"), sem afirmar uma licença.
 */
(function (root) {
  'use strict';

  var CC_BY_4 = 'https://creativecommons.org/licenses/by/4.0/';
  var CC_BY_SA_4 = 'https://creativecommons.org/licenses/by-sa/4.0/';
  var CC_BY_SA_3 = 'https://creativecommons.org/licenses/by-sa/3.0/';
  var CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
  var MIT = 'https://opensource.org/license/mit';
  var BSD3 = 'https://opensource.org/license/bsd-3-clause';
  var APACHE2 = 'https://www.apache.org/licenses/LICENSE-2.0';

  var SECOES = [
    {
      id: 'imagens-modelos',
      titulo: 'Imagens e modelos 3D',
      intro: 'Fotos e modelos de terceiros aparecem com crédito no próprio lugar onde são exibidos.',
      itens: [
        {
          nome: 'Human Protein Atlas', site: 'https://www.proteinatlas.org/',
          licenca: 'CC BY 4.0', licencaUrl: CC_BY_4, conferidaEm: 'proteinatlas.org/about/licence (01/12/2026)',
          uso: 'Fotos de microscopia na aba Células do sangue do módulo Lâminas e célula (recortadas e reduzidas pela LAIFT).',
          credito: 'Na legenda de cada foto: "Crédito da imagem: Human Protein Atlas", anticorpo, link direto para a imagem na versão 26 do atlas e licença. Citação: Uhlén M. et al. Tissue-based map of the human proteome. Science, 2015. DOI 10.1126/science.1260419.',
        },
        {
          nome: 'Acervo PBC de células do sangue (Acevedo et al., Hospital Clínic de Barcelona)', site: 'https://data.mendeley.com/datasets/snkd93bnjr/1',
          licenca: 'CC BY 4.0', licencaUrl: CC_BY_4, conferidaEm: 'página do conjunto no Mendeley Data e artigo em Data in Brief (02/12/2026)',
          uso: 'Fotos reais de células do sangue (analisador digital CellaVision DM96, coloração May Grünwald-Giemsa) no módulo Microscópio. 144 fotos selecionadas e convertidas para WebP pela LAIFT, sem outras mudanças.',
          credito: 'Na legenda da foto: equipamento, coloração, autores, link do acervo e licença. Citação: Acevedo A. et al. A dataset of microscopic peripheral blood cell images for development of automatic recognition systems. Data in Brief, 2020. DOI 10.1016/j.dib.2020.105474.',
        },
        {
          nome: 'Berkshire Community College Bioscience Image Library (via Wikimedia Commons)', site: 'https://commons.wikimedia.org/wiki/Category:Berkshire_Community_College_Bioscience_Image_Library',
          licenca: 'CC0 1.0 (domínio público)', licencaUrl: CC0, conferidaEm: 'API do Wikimedia Commons, arquivo por arquivo (02/12/2026)',
          uso: 'Fotos reais de microscopia (epitélio colunar, músculo liso, músculo esquelético, neurônio motor e esfregaço de sangue) no módulo Lâminas. Reduzidas e convertidas para WebP pela LAIFT.',
          credito: 'Na legenda da foto: autor, link da página do arquivo no Commons e licença.',
        },
        {
          nome: 'Dr. S. Girod e Anton Becker (via Wikimedia Commons)', site: 'https://commons.wikimedia.org/wiki/File:Glanzstreifen.jpg',
          licenca: 'CC BY 2.5', licencaUrl: 'https://creativecommons.org/licenses/by/2.5/', conferidaEm: 'API do Wikimedia Commons (02/12/2026)',
          uso: 'Foto real do músculo estriado cardíaco (discos intercalares) no módulo Lâminas. Convertida para WebP pela LAIFT.',
          credito: 'Na legenda da foto: autores, link da página do arquivo no Commons e licença.',
        },
        {
          nome: 'Kilbad e Mikael Häggström (via Wikimedia Commons)', site: 'https://commons.wikimedia.org/wiki/File:Epidermis,_papillary_dermis_and_reticular_dermis.png',
          licenca: 'CC0 1.0 (domínio público)', licencaUrl: CC0, conferidaEm: 'API do Wikimedia Commons (02/12/2026)',
          uso: 'Foto real da pele (epitélio estratificado pavimentoso queratinizado, H&E) no módulo Lâminas. Recortada sem os rótulos e convertida para WebP pela LAIFT.',
          credito: 'Na legenda da foto: autores, link da página do arquivo no Commons e licença.',
        },
        {
          nome: 'Yale Rosen (via Wikimedia Commons)', site: 'https://commons.wikimedia.org/wiki/File:Normal_lung_Alveoli_(3678762542).jpg',
          licenca: 'CC BY-SA 2.0', licencaUrl: 'https://creativecommons.org/licenses/by-sa/2.0/', conferidaEm: 'API do Wikimedia Commons (02/12/2026)',
          uso: 'Foto real dos alvéolos pulmonares (epitélio simples pavimentoso) no módulo Lâminas. Convertida para WebP pela LAIFT; a versão convertida segue a mesma licença.',
          credito: 'Na legenda da foto: autor, link da página do arquivo no Commons e licença.',
        },
        {
          nome: 'Fotos de parasitologia, urinálise e microbiologia (via Wikimedia Commons)', site: 'https://commons.wikimedia.org/',
          licenca: 'CC BY 4.0, CC BY-SA 4.0, CC BY-SA 3.0, CC BY 2.0, CC0 e domínio público, por arquivo', licencaUrl: CC_BY_SA_4, conferidaEm: 'API do Wikimedia Commons, arquivo por arquivo (03/12/2026)',
          uso: 'Fotos reais no Microscópio (parasitologia, urinálise e microbiologia): Ajay Kumar Chaurasiya (ovos de Ascaris e Enterobius, cilindros, oxalato de cálcio e piócitos), Joel Mills (ovo de ancilostomídeo), Rian Kabir (cilindro hemático), Dr Graham Beards (P. falciparum em anel) CDC/PHIL (ovo de Schistosoma mansoni, domínio público), Dr Graham Beards (estafilococos, E. coli, gonococo e Candida no Gram), Ajay Kumar Chaurasiya (BAAR e estreptococos), Lance Wheeler (cristais de cistina), Doruk Salancı (fosfato triplo), Y tambe (efeito citopático), Stefan Walkowski (cisto de Entamoeba), Mediocreclementine (levedura na urina, CC0) e NIAID (SARS-CoV-2 na microscopia eletrônica, CC BY 2.0). Reduzidas e convertidas para WebP pela LAIFT; as versões convertidas das obras CC BY-SA seguem a mesma licença.',
          credito: 'Na legenda da foto: autor e licença; o link da página do arquivo aparece depois da resposta.',
        },
        {
          nome: 'Z-Anatomy (Lluís Vinent)', site: 'https://github.com/Z-Anatomy/Models-of-human-anatomy',
          licenca: 'CC BY-SA 4.0', licencaUrl: CC_BY_SA_4, conferidaEm: 'declaração do projeto, registrada em models/LICENSES/ATTRIBUTION.md',
          uso: 'Modelos 3D dos sistemas do corpo no Atlas 3D. As versões adaptadas (mais leves) seguem a mesma licença.',
          credito: 'Painel de créditos do Atlas 3D.',
        },
        {
          nome: 'Human Reference Atlas (HuBMAP)', site: 'https://humanatlas.io/',
          licenca: 'CC BY 4.0', licencaUrl: CC_BY_4, conferidaEm: 'declaração da biblioteca de objetos 3D, registrada em models/LICENSES/ATTRIBUTION.md',
          uso: 'Modelos 3D de órgãos no Atlas 3D.',
          credito: 'Painel de créditos do Atlas 3D: "Human Reference Atlas 3D Reference Object Library (CC BY 4.0), humanatlas.io".',
        },
      ],
    },
    {
      id: 'textos-dados',
      titulo: 'Textos, ontologias e bases de dados',
      intro: 'Termos científicos e identificadores vêm de bases abertas; os textos explicativos são próprios da LAIFT, salvo indicação.',
      itens: [
        {
          nome: 'Wikipédia em português', site: 'https://pt.wikipedia.org/',
          licenca: 'CC BY-SA 4.0', licencaUrl: CC_BY_SA_4, conferidaEm: 'NOTICE.md do projeto',
          uso: 'Textos de parte das fichas do Atlas 3D, adaptados. Os trechos derivados seguem a mesma licença.',
          credito: 'Fonte indicada na ficha.',
        },
        {
          nome: 'Wikidata', site: 'https://www.wikidata.org/',
          licenca: 'CC0 1.0 (domínio público)', licencaUrl: CC0, conferidaEm: 'NOTICE.md do projeto',
          uso: 'Dados de apoio do Atlas 3D e número CAS no Laboratório.',
          credito: 'Não exige crédito; citado aqui por boa prática.',
        },
        {
          nome: 'Cell Ontology', site: 'https://obophenotype.github.io/cell-ontology/',
          licenca: 'CC BY 4.0', licencaUrl: CC_BY_4, conferidaEm: 'registro do Bioregistry (01/12/2026)',
          uso: 'Nomes e identificadores dos tipos celulares na aba Células do sangue.',
          credito: 'Rodapé de créditos da ficha de cada célula, com o termo e o link.',
        },
        {
          nome: 'Gene Ontology', site: 'https://geneontology.org/',
          licenca: 'CC BY 4.0', licencaUrl: CC_BY_4, conferidaEm: 'geneontology.org/docs/go-citation-policy (01/12/2026)',
          uso: 'Organelas e estruturas celulares na aba Células do sangue.',
          credito: 'Rodapé de créditos da ficha de cada célula.',
        },
        {
          nome: 'ChEBI (EMBL-EBI)', site: 'https://www.ebi.ac.uk/chebi/',
          licenca: 'CC BY 4.0', licencaUrl: CC_BY_4, conferidaEm: 'ebi.ac.uk/chebi, seção sobre a base (01/12/2026)',
          uso: 'Papel biológico de substâncias no Quiz e no Laboratório; conferência das estruturas das reações químicas.',
          credito: 'Citação pedida pelo ChEBI: Malik A. et al. ChEBI: re-engineered for a sustainable future. Nucleic Acids Research, 2025. DOI 10.1093/nar/gkaf1271.',
        },
        {
          nome: 'ChEMBL (EMBL-EBI)', site: 'https://www.ebi.ac.uk/chembl/',
          licenca: 'CC BY-SA 3.0', licencaUrl: CC_BY_SA_3, conferidaEm: 'ebi.ac.uk/chembl (01/12/2026)',
          uso: 'Atividades biológicas de moléculas no Estúdio 3D.',
          credito: 'Citação: Zdrazil B. et al. The ChEMBL Database in 2023. Nucleic Acids Research, 2024. DOI 10.1093/nar/gkad1004.',
        },
        {
          nome: 'UniChem (EMBL-EBI)', site: 'https://www.ebi.ac.uk/unichem/',
          termosUrl: 'https://www.ebi.ac.uk/about/terms-of-use',
          uso: 'Identificadores cruzados de moléculas no Estúdio 3D.',
          credito: 'Segue os termos de uso do EMBL-EBI, que pedem atribuição conforme a boa prática científica.',
        },
      ],
    },
    {
      id: 'servicos',
      titulo: 'Serviços consultados ao vivo',
      intro: 'Consultas feitas na hora, pelo navegador ou pelo servidor da plataforma. Valem os termos de uso de cada serviço.',
      itens: [
        { nome: 'PubChem (NCBI/NIH)', site: 'https://pubchem.ncbi.nlm.nih.gov/', termosUrl: 'https://www.ncbi.nlm.nih.gov/home/about/policies/', uso: 'Nomes, estruturas e propriedades de substâncias no Laboratório, no Quiz e no Estúdio 3D.' },
        { nome: 'Chemical Identifier Resolver (NCI/CADD)', site: 'https://cactus.nci.nih.gov/', termosUrl: 'https://cactus.nci.nih.gov/', uso: 'Estrutura e imagem de reserva de substâncias no Laboratório e no Estúdio 3D.' },
        { nome: 'RxNav e RxClass (NLM)', site: 'https://lhncbc.nlm.nih.gov/RxNav/', termosUrl: 'https://lhncbc.nlm.nih.gov/RxNav/TermsofService.html', uso: 'Classe terapêutica e identificadores de fármacos no Quiz.' },
        { nome: 'openFDA', site: 'https://open.fda.gov/', termosUrl: 'https://open.fda.gov/terms/', uso: 'Alertas de segurança no módulo Toxicologia.' },
        { nome: 'RCSB Protein Data Bank', site: 'https://www.rcsb.org/', termosUrl: 'https://www.rcsb.org/pages/usage-policy', uso: 'Estruturas de proteínas no Atlas 3D.' },
        { nome: 'Europe PMC', site: 'https://europepmc.org/', termosUrl: 'https://europepmc.org/Copyright', uso: 'Metadados de artigos na Biblioteca LAIFT.' },
        { nome: 'OpenAlex', site: 'https://openalex.org/', termosUrl: 'https://openalex.org/', uso: 'Metadados de artigos na Biblioteca LAIFT.' },
        { nome: 'Crossref', site: 'https://www.crossref.org/', termosUrl: 'https://www.crossref.org/documentation/retrieve-metadata/rest-api/', uso: 'Metadados de artigos (DOI) na Biblioteca LAIFT.' },
      ],
    },
    {
      id: 'bibliotecas',
      titulo: 'Bibliotecas de código',
      intro: 'Software livre que vai junto com o site. Os avisos de licença completos acompanham cada pacote.',
      itens: [
        { nome: 'three.js', versao: '0.186.1', site: 'https://threejs.org/', licenca: 'MIT', licencaUrl: MIT, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Atlas 3D.' },
        { nome: 'Draco (Google)', site: 'https://github.com/google/draco', licenca: 'Apache-2.0', licencaUrl: APACHE2, conferidaEm: 'página do projeto (01/12/2026)', uso: 'Descompactação dos modelos do Atlas 3D.' },
        { nome: 'meshoptimizer (Arseny Kapoulkine)', site: 'https://github.com/zeux/meshoptimizer', licenca: 'MIT', licencaUrl: MIT, conferidaEm: 'cabeçalho do arquivo distribuído', uso: 'Descompactação dos modelos do Atlas 3D.' },
        { nome: '3Dmol.js', versao: '2.5.5', site: 'https://3dmol.org/', licenca: 'BSD-3-Clause', licencaUrl: BSD3, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Moléculas em 3D no Atlas, no Laboratório, no Estúdio 3D e nas Reações químicas.' },
        { nome: 'Chart.js', versao: '4.5.1', site: 'https://www.chartjs.org/', licenca: 'MIT', licencaUrl: MIT, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Gráficos de farmacocinética no Atlas 3D.' },
        { nome: 'SmilesDrawer', versao: '2.1.7 e 2.3.0', site: 'https://github.com/reymond-group/smilesDrawer', licenca: 'MIT', licencaUrl: MIT, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Estruturas 2D no Laboratório e no Quiz.' },
        { nome: 'OpenChemLib', versao: '8.6.0', site: 'https://github.com/cheminfo/openchemlib-js', licenca: 'BSD-3-Clause', licencaUrl: BSD3, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Edição de moléculas no Estúdio 3D; cálculo dos modelos 3D das Reações químicas.' },
        { nome: 'RDKit (MinimalLib)', versao: '2026.3.6', site: 'https://www.rdkit.org/', licenca: 'BSD-3-Clause', licencaUrl: BSD3, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Química no Estúdio 3D; desenhos e grupos funcionais das Reações químicas.' },
        { nome: 'html5-qrcode', versao: '2.3.8', site: 'https://github.com/mebjas/html5-qrcode', licenca: 'Apache-2.0', licencaUrl: APACHE2, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Leitura de QR code no terminal de presença.' },
        { nome: 'qrcode-generator (Kazuhiko Arase)', site: 'https://github.com/kazuhikoarase/qrcode-generator', licenca: 'MIT', licencaUrl: MIT, conferidaEm: 'cabeçalho do arquivo distribuído', uso: 'QR code do crachá.' },
        { nome: '@neondatabase/serverless', versao: '1.2.1', site: 'https://github.com/neondatabase/serverless', licenca: 'MIT', licencaUrl: MIT, conferidaEm: 'arquivo LICENSE do pacote', uso: 'Conexão do servidor da plataforma com o banco de dados.' },
      ],
    },
  ];

  var NOTA_OBRAS = 'Livros e artigos usados como referência são citados em cada ficha (autor, título e edição). Os textos da plataforma são escritos pela LAIFT; as obras são citadas, não copiadas.';

  var API = { SECOES: SECOES, NOTA_OBRAS: NOTA_OBRAS, ATUALIZADO_EM: '2026-12-01' };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (root) root.LaiftLicencas = API;
})(typeof window !== 'undefined' ? window : null);
