/**
 * ============================================================================
 * LAIFT — ESTÚDIO DE PROJEÇÃO & MODELAGEM MOLECULAR 3D
 * Arquivo: studio/studio.js
 * Versão: 4.5 FINAL ENGINEERING — ARQUIVO ÚNICO COMENTADO
 * ============================================================================
 *
 * ARQUITETURA EM CAMADAS:
 *   L1 Apresentação   → index.html + studio.css
 *   L2 Orquestração   → este arquivo (eventos, seleção, render, boot)
 *   L3 Serviços       → Engine, ChemInfo, Atom, SDF, Edit, Bio, Analysis, Render
 *   L4 Dados Estáticos→ TABELA_PERIODICA, REACOES_BIOISOSTERISMO, ALERTAS_ESTRUTURAIS (chem-core.js)
 *   L5 Integrações    → IndexedDB, BroadcastChannel, Web Worker, localStorage
 *
 * PIPELINE QUÍMICO 3D (8 níveis de fallback):
 *   [Custom SDF] → [Monoatômico] → [IndexedDB] → [OpenChemLib]
 *   → [RDKit ETKDG] → [PubChem SMILES] → [CACTUS NIH] → [PubChem Nome EN]
 *
 * MOTORES QUIMIOINFORMÁTICOS:
 *   - OpenChemLib  → geração 3D local (JS puro)
 *   - RDKit WASM   → descritores, SMARTS, fingerprints, scaffold
 *   - SmilesDrawer → renderização 2D vetorial
 *   - 3Dmol.js     → renderização 3D WebGL
 *
 * OTIMIZAÇÕES v4.5:
 *   - Lazy load do RDKit (não pré-carrega no boot)
 *   - Debounce CADD (300ms após seleção)
 *   - Pré-filtro de SMILES triviais
 *   - Reuso de viewer WebGL (evita GL_OUT_OF_MEMORY)
 *   - Pausa animações quando aba inativa
 *   - Device Profile adaptativo (mobile/low-end)
 *   - WebGLManager (LRU de contextos)
 * ============================================================================
 */

const STUDIO_VERSION = '4.5';
const STUDIO_BUILD = '2025-FINAL';

console.log(
  '%c[Studio] 🧬 LAIFT v' + STUDIO_VERSION + ' (build ' + STUDIO_BUILD + ')',
  'color:#00e5ff;font-weight:bold;font-size:14px;text-shadow:0 0 8px #00e5ff'
);
console.log(
  '%c[Studio] Arquitetura L2–L5 | Dupla engine (OCL + RDKit) | Pipeline 3D de 8 níveis',
  'color:#94a3b8;font-size:11px'
);

(function () {
  'use strict';

  // animate() do 3Dmol troca quadros com passo fracionado: em modelo de um quadro só, setFrame(0.35) deixa
  // model.atoms indefinido e o render seguinte lança "reading 'length'" (GLModel.selectedAtoms). Girar = spin().
  function iniciarRotacao3D(v) {
    if (!v) return;
    try { v.spin('y', 0.35); } catch (e) {}
  }
  function pararRotacao3D(v) {
    if (!v) return;
    try { v.spin(false); } catch (e) {}
    try { v.stopAnimate(); } catch (e) {}
  }


  // DOM seguro (../../shared/safe-dom.js). Nomes de moléculas criadas pelo
  // usuário, dados do ChEMBL/UniChem/PubChem e do IndexedDB entram só por
  // html`` (escapa toda interpolação) ou textContent — o Estúdio roda na
  // mesma origem da plataforma. Handlers inline viraram data-action.
  const html = LaiftDom.html;
  const setHtml = LaiftDom.setHtml;
  const MSG_VAZIA = function (texto, tom) {
    return html`<div class="studio-empty-msg${tom ? ' is-' + tom : ''}">${texto}</div>`;
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.0 — ESTADO GLOBAL (STATE MODULE) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  const STATE = {
    // Barramento inter-abas
    labBroadcast: null,

    // Visualização
    studioViewer: null,
    modeloCarregadoAtivo: false,
    modoExibicaoAtual: '3D',
    modeloAtual: 'ballstick',
    autoRotacaoAtiva: false,
    modoMedicaoAtivo: false,
    atomosSelecionadosParaMedicao: [],

    // Catálogo
    compostosIndexados: [],
    compostosFiltrados: [],
    compostoSelecionado: null,
    currentRenderedIndex: 0,

    // SDF ativo
    sdfCacheLocal: null,
    _lastSDF: null,              // ✅ NOVO v4.5 — usado em construirCena3D para skip

    // Motores químicos
    RDKitModuleInstance: null,
    rdkitPromise: null,
    rdkitFalhou: false,
    OCLDisponivel: false,

    // Análise
    ultimoDossieCADD: null,
    atomoAtivoInspecionado: null,
    elementoPTableSelecionado: null,
    atomHighlightShape: null,

    // Comparação
    cmpViewerA: null,
    cmpViewerB: null,

    // Web Worker
    indexerWorker: null,

    // Históricos
    historicoNavegacao: { itens: [], indice: -1, max: 30 },
    edicaoHistory: { undo: [], redo: [], max: 30 },

    // Favoritos
    favoritos: new Set(),

    // Timers
    debounceBuscaTimer: null,
    resizeTimer: null
  };

  const ITEMS_PER_CHUNK = 40;

  // ✅ NOVO v4.5 — timer global para debounce do CADD
  let _caddTimer = null;

  const STORAGE_KEYS = {
    prefs: 'laift_studio_prefs_v4',
    favoritos: 'laift_studio_favoritos_v4',
    notas: 'laift_studio_notas_v4'
  };

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      STATE.labBroadcast = new BroadcastChannel('laift_molecular_bus');
    }
  } catch (e) {
    console.warn('[Studio] BroadcastChannel indisponível.');
  }
  // ››› FIM: STATE — estado global centralizado.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L0 — PERFIL DE DISPOSITIVO (performance adaptativa) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  var DEVICE_PROFILE = (function () {
    var mem = navigator.deviceMemory || 4;
    var cores = navigator.hardwareConcurrency || 4;
    var isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    var isLowEnd = mem <= 2 || cores <= 2;

    var profile = {
      isMobile: isMobile,
      isLowEnd: isLowEnd,
      maxWebGLContexts: isLowEnd ? 2 : (isMobile ? 3 : 6),
      renderQuality: isLowEnd ? 'low' : (isMobile ? 'medium' : 'high'),
      enableAutoRotation: !isLowEnd,
      maxAtoms: isLowEnd ? 150 : (isMobile ? 300 : 1000)
    };

    console.log('[Device] Perfil:', profile);
    return profile;
  })();
  // ››› FIM: DEVICE_PROFILE — capacidades de hardware detectadas.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L0.1 — GERENCIADOR DE CONTEXTOS WEBGL (LRU) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  var WebGLManager = (function () {
    var activeContexts = [];

    return {
      registrar: function (viewer, id) {
        activeContexts.push({ viewer: viewer, id: id, timestamp: Date.now() });
        while (activeContexts.length > DEVICE_PROFILE.maxWebGLContexts) {
          var antigo = activeContexts.shift();
          try {
            pararRotacao3D(antigo.viewer);
            antigo.viewer.clear();
            console.log('[WebGL] Contexto descartado:', antigo.id);
          } catch (e) {}
        }
      },
      destruir: function (id) {
        for (var i = activeContexts.length - 1; i >= 0; i--) {
          if (activeContexts[i].id === id) {
            pararRotacao3D(activeContexts[i].viewer);
            try { activeContexts[i].viewer.clear(); } catch (e) {}
            activeContexts.splice(i, 1);
          }
        }
      },
      total: function () { return activeContexts.length; }
    };
  })();
  // ››› FIM: WebGLManager — LRU de contextos WebGL.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L4.1 — TABELA PERIÓDICA (118 elementos) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  const TP_RAW = [
    [1,'H','Hidrogênio',1.008,2.20,37,[1],'nao-metal',1,1,'Essencial em pontes de H; bioisosterismo H↔F para bloquear oxidação por CYP450.'],
    [2,'He','Hélio',4.003,null,32,[0],'gas-nobre',18,1,'Gás nobre inerte; atmosferas controladas em síntese.'],
    [3,'Li','Lítio',6.94,0.98,152,[1],'alcalino',1,2,'Íon terapêutico em transtorno bipolar; inibe inositol monofosfatase (IMPase).'],
    [4,'Be','Berílio',9.012,1.57,112,[2],'alcalino-terroso',2,2,'Altamente tóxico; mimetiza magnésio causando inibição enzimática irreversível.'],
    [5,'B','Boro',10.81,2.04,85,[3,4],'metaloide',13,2,'Ácido borônico (-B(OH)₂) inibidor reversível de proteassoma (Bortezomibe).'],
    [6,'C','Carbono',12.011,2.55,77,[4],'nao-metal',14,2,'Espinha dorsal da química orgânica; sp³/sp²/sp; quiralidade tetraédrica.'],
    [7,'N','Nitrogênio',14.007,3.04,75,[3,4],'nao-metal',15,2,'Centros básicos protonáveis (aminas); núcleo de heterociclos.'],
    [8,'O','Oxigênio',15.999,3.44,73,[2],'nao-metal',16,2,'Aceptor de pontes de H; hidroxilas, carbonilas, éteres, ésteres.'],
    [9,'F','Flúor',18.998,3.98,71,[1],'halogenio',17,2,'Bioisóstero de H; aumenta lipofilicidade e bloqueia CYP450.'],
    [10,'Ne','Neônio',20.18,null,69,[0],'gas-nobre',18,2,'Gás nobre quimicamente inerte.'],
    [11,'Na','Sódio',22.99,0.93,186,[1],'alcalino',1,3,'Contraíon de sais hidrossolúveis (Dipirona Sódica, Diclofenaco Sódico).'],
    [12,'Mg','Magnésio',24.305,1.31,160,[2],'alcalino-terroso',2,3,'Cofator de quinases; estabiliza ATP e DNA polimerases.'],
    [13,'Al','Alumínio',26.982,1.61,143,[3],'metal-pos-transicao',13,3,'Antiácido gástrico; adjuvante imunológico em vacinas.'],
    [14,'Si','Silício',28.085,1.90,111,[4],'metaloide',14,3,'Bioisóstero tetravalente de C (sila-substituição); eleva LogP.'],
    [15,'P','Fósforo',30.974,2.19,106,[3,5],'nao-metal',15,3,'Profármacos fosfatados; antivirais nucleotídeos (Sofosbuvir).'],
    [16,'S','Enxofre',32.06,2.58,102,[2,4,6],'nao-metal',16,3,'Bioisóstero divalente de oxigênio; sulfonamidas antibacterianas.'],
    [17,'Cl','Cloro',35.45,3.16,99,[1,3,5,7],'halogenio',17,3,'Preenche bolsões hidrofóbicos; forma cloridratos solúveis.'],
    [18,'Ar','Argônio',39.948,null,97,[0],'gas-nobre',18,3,'Inerte; atmosfera protetora em reações sensíveis.'],
    [19,'K','Potássio',39.098,0.82,227,[1],'alcalino',1,4,'Principal cátion intracelular; forma sais de rápida dissolução oral.'],
    [20,'Ca','Cálcio',40.078,1.00,197,[2],'alcalino-terroso',2,4,'Segundo mensageiro; alvo de bloqueadores de canal (Amlodipino).'],
    [21,'Sc','Escândio',44.956,1.36,162,[3],'metal-transicao',3,4,'Terras raras; catalisadores industriais.'],
    [22,'Ti','Titânio',47.867,1.54,147,[2,3,4],'metal-transicao',4,4,'Implantes biocompatíveis; catálise.'],
    [23,'V','Vanádio',50.942,1.63,134,[2,3,4,5],'metal-transicao',5,4,'Catálise industrial; mimetiza fosfato em sistemas biológicos.'],
    [24,'Cr','Cromo',51.996,1.66,128,[2,3,6],'metal-transicao',6,4,'Cr(III) cofator de insulina; Cr(VI) carcinogênico.'],
    [25,'Mn','Manganês',54.938,1.55,127,[2,4,7],'metal-transicao',7,4,'Cofator da SOD; contraste em MRI.'],
    [26,'Fe','Ferro',55.845,1.83,126,[2,3],'metal-transicao',8,4,'Centro redox da hemoglobina e CYP450 hepáticas.'],
    [27,'Co','Cobalto',58.933,1.88,125,[2,3],'metal-transicao',9,4,'Centro da vitamina B12; ativa HIF em hipóxia.'],
    [28,'Ni','Níquel',58.693,1.91,124,[2,3],'metal-transicao',10,4,'Catálise (Raney, hidrogenação); alergênico.'],
    [29,'Cu','Cobre',63.546,1.90,128,[1,2],'metal-transicao',11,4,'Cofator da citocromo c oxidase e SOD.'],
    [30,'Zn','Zinco',65.38,1.65,134,[2],'metal-transicao',12,4,'Anidrase carbônica; dedos de zinco (fatores de transcrição).'],
    [31,'Ga','Gálio',69.723,1.81,135,[3],'metal-pos-transicao',13,4,'Contraste; Ga-68 em PET oncológico.'],
    [32,'Ge','Germânio',72.63,2.01,122,[4],'metaloide',14,4,'Semicondutores; análogo de Si.'],
    [33,'As','Arsênio',74.922,2.18,119,[3,5],'metaloide',15,4,'Compostos organoarsenicais (Salvarsan); antileucêmico (Trisulfeto de Arsênio).'],
    [34,'Se','Selênio',78.96,2.55,116,[2,4,6],'nao-metal',16,4,'Selenocisteína; antioxidante (glutationa peroxidase).'],
    [35,'Br','Bromo',79.904,2.96,114,[1,3,5,7],'halogenio',17,4,'Ligações de halogênio direcionadas com carbonilas proteicas.'],
    [36,'Kr','Criptônio',83.798,3.00,110,[0,2],'gas-nobre',18,4,'KrF2 existe; inerte em biologia.'],
    [37,'Rb','Rubídio',85.468,0.82,248,[1],'alcalino',1,5,'Rb-82 PET em cardiologia.'],
    [38,'Sr','Estrôncio',87.62,0.95,215,[2],'alcalino-terroso',2,5,'Sr-89 para paliação de dor óssea metastática.'],
    [39,'Y','Ítrio',88.906,1.22,180,[3],'metal-transicao',3,5,'Y-90 radioembolização hepática.'],
    [40,'Zr','Zircônio',91.224,1.33,160,[4],'metal-transicao',4,5,'MOFs; Zr-89 imunoPET.'],
    [41,'Nb','Nióbio',92.906,1.6,146,[3,5],'metal-transicao',5,5,'Supercondutores; ligas biocompatíveis.'],
    [42,'Mo','Molibdênio',95.95,2.16,139,[4,6],'metal-transicao',6,5,'Cofator de xantina oxidase e nitrogenase.'],
    [43,'Tc','Tecnécio',98,null,136,[4,7],'metal-transicao',7,5,'Tc-99m: principal radiofármaco diagnóstico.'],
    [44,'Ru','Rutênio',101.07,2.2,134,[3,4],'metal-transicao',8,5,'Complexos antitumorais (NAMI-A).'],
    [45,'Rh','Ródio',102.906,2.28,134,[3],'metal-transicao',9,5,'Catálise; complexos metálicos terapêuticos.'],
    [46,'Pd','Paládio',106.42,2.20,137,[2,4],'metal-transicao',10,5,'Catálise cruzada (Suzuki, Heck).'],
    [47,'Ag','Prata',107.868,1.93,144,[1],'metal-transicao',11,5,'Antibacteriano (AgNO3); arginina-prata.'],
    [48,'Cd','Cádmio',112.414,1.69,151,[2],'metal-transicao',12,5,'Tóxico; quantum dots em imageamento.'],
    [49,'In','Índio',114.818,1.78,167,[3],'metal-pos-transicao',13,5,'In-111 radiofármaco; ligas de solda.'],
    [50,'Sn','Estanho',118.71,1.96,158,[2,4],'metal-pos-transicao',14,5,'Organoestânicos; Sn-117m terapia óssea.'],
    [51,'Sb','Antimônio',121.76,2.05,141,[3,5],'metaloide',15,5,'Antileishmania (Glucantime); pentavalente ativo.'],
    [52,'Te','Telúrio',127.60,2.1,137,[2,4,6],'metaloide',16,5,'Semicondutor; tóxico em humanos.'],
    [53,'I','Iodo',126.904,2.66,133,[1,3,5,7],'halogenio',17,5,'Hormônios tireoidianos (T3/T4); contrastes iodados.'],
    [54,'Xe','Xenônio',131.293,2.6,130,[0,2,4,6],'gas-nobre',18,5,'Xe-133 ventilação pulmonar; anestésico; XeF4.'],
    [55,'Cs','Césio',132.905,0.79,265,[1],'alcalino',1,6,'Cs-137 radioisótopo; relógios atômicos.'],
    [56,'Ba','Bário',137.327,0.89,217,[2],'alcalino-terroso',2,6,'Contraste gastrointestinal (BaSO4).'],
    [57,'La','Lantânio',138.905,1.10,187,[3],'lantanideo',3,6,'Contrastes MRI; catalisadores FCC.'],
    [58,'Ce','Cério',140.116,1.12,182,[3,4],'lantanideo',3,6,'Óxido polidor; Ce-144 radioisótopo.'],
    [59,'Pr','Praseodímio',140.908,1.13,182,[3],'lantanideo',3,6,'Ímãs de alta coercividade; corantes.'],
    [60,'Nd','Neodímio',144.242,1.14,181,[3],'lantanideo',3,6,'Ímãs NdFeB (motores elétricos, HDs).'],
    [61,'Pm','Promécio',145,null,183,[3],'lantanideo',3,6,'Radioativo; baterias nucleares.'],
    [62,'Sm','Samário',150.36,1.17,180,[2,3],'lantanideo',3,6,'Sm-153 para dor óssea metastática.'],
    [63,'Eu','Európio',151.964,null,180,[2,3],'lantanideo',3,6,'Fluorescência (ensaios TR-FRET); Eu-152 rastreador.'],
    [64,'Gd','Gadolínio',157.25,1.20,180,[3],'lantanideo',3,6,'Contraste MRI (DTPA-Gd, DOTA-Gd).'],
    [65,'Tb','Térbio',158.925,null,177,[3,4],'lantanideo',3,6,'Fósforos verdes em displays.'],
    [66,'Dy','Disprósio',162.500,1.22,178,[3],'lantanideo',3,6,'Ímãs de alta temperatura.'],
    [67,'Ho','Hólmio',164.930,1.23,176,[3],'lantanideo',3,6,'Ho-166 terapia hepática (microesferas).'],
    [68,'Er','Érbio',167.259,1.24,176,[3],'lantanideo',3,6,'Lasers médicos (dermatologia, oftalmologia).'],
    [69,'Tm','Túlio',168.934,1.25,176,[2,3],'lantanideo',3,6,'Fontes portáteis de raio-X.'],
    [70,'Yb','Itérbio',173.045,null,176,[2,3],'lantanideo',3,6,'Lasers; relógios atômicos.'],
    [71,'Lu','Lutécio',174.967,1.27,174,[3],'lantanideo',3,6,'Lu-177 terapia tumoral (PSMA, DOTATATE).'],
    [72,'Hf','Háfnio',178.49,1.3,159,[4],'metal-transicao',4,6,'HfO2 dielétrico; ligas biocompatíveis.'],
    [73,'Ta','Tântalo',180.948,1.5,146,[5],'metal-transicao',5,6,'Capacitores; implantes cirúrgicos.'],
    [74,'W','Tungstênio',183.84,2.36,139,[4,6],'metal-transicao',6,6,'Filamentos incandescentes; catalisadores.'],
    [75,'Re','Rênio',186.207,1.9,137,[4,7],'metal-transicao',7,6,'Re-186/188 terapia óssea.'],
    [76,'Os','Ósmio',190.23,2.2,135,[4,8],'metal-transicao',8,6,'OsO4 fixador histológico (microscopia eletrônica).'],
    [77,'Ir','Irídio',192.217,2.20,136,[3,4],'metal-transicao',9,6,'Complexos antitumorais (Ir(III)); catálise.'],
    [78,'Pt','Platina',195.084,2.28,139,[2,4],'metal-transicao',10,6,'Cisplatina, carboplatina, oxaliplatina — cross-link no DNA.'],
    [79,'Au','Ouro',196.967,2.54,144,[1,3],'metal-transicao',11,6,'Auranofina (artrite); Au-198 terapia.'],
    [80,'Hg','Mercúrio',200.592,2.00,149,[1,2],'metal-transicao',12,6,'Timolol (preservante); extremamente tóxico.'],
    [81,'Tl','Tálio',204.38,1.62,148,[1,3],'metal-pos-transicao',13,6,'Tl-201 cintilografia cardíaca.'],
    [82,'Pb','Chumbo',207.2,2.33,146,[2,4],'metal-pos-transicao',14,6,'Pb-212 terapia alfa; neurotóxico.'],
    [83,'Bi','Bismuto',208.980,2.02,148,[3,5],'metal-pos-transicao',15,6,'Subsalicilato (Pepto-Bismol); Bi-213 terapia alfa.'],
    [84,'Po','Polônio',209,2.0,140,[2,4],'metaloide',16,6,'Altamente radioativo e tóxico.'],
    [85,'At','Astato',210,2.2,150,[1],'halogenio',17,6,'At-211 terapia alfa em câncer.'],
    [86,'Rn','Radônio',222,null,150,[0,2],'gas-nobre',18,6,'Radioativo; causa câncer pulmonar.'],
    [87,'Fr','Frâncio',223,0.7,260,[1],'alcalino',1,7,'Radioativo; Fr-223 terapia.'],
    [88,'Ra','Rádio',226,0.9,221,[2],'alcalino-terroso',2,7,'Ra-223 terapia óssea (Xofigo).'],
    [89,'Ac','Actínio',227,1.1,195,[3],'actinideo',3,7,'Ac-225 terapia alfa (mieloma, próstata).'],
    [90,'Th','Tório',232.038,1.3,180,[4],'actinideo',3,7,'Th-227 terapia alfa (PSMA).'],
    [91,'Pa','Protactínio',231.036,1.5,180,[4,5],'actinideo',3,7,'Radioativo natural.'],
    [92,'U','Urânio',238.029,1.38,175,[4,6],'actinideo',3,7,'U-235 fissão nuclear; U-238 radioisótopo.'],
    [93,'Np','Netúnio',237,1.36,175,[5,6],'actinideo',3,7,'Radioativo artificial.'],
    [94,'Pu','Plutônio',244,1.28,175,[3,4,5,6],'actinideo',3,7,'Pu-238 baterias espaciais; Pu-239 armas nucleares.'],
    [95,'Am','Amerício',243,1.13,175,[3],'actinideo',3,7,'Detectores de fumaça (Am-241).'],
    [96,'Cm','Cúrio',247,1.28,176,[3],'actinideo',3,7,'Radioativo; fontes de raio-X.'],
    [97,'Bk','Berquélio',247,1.3,170,[3,4],'actinideo',3,7,'Radioativo artificial.'],
    [98,'Cf','Califórnio',251,1.3,169,[3,4],'actinideo',3,7,'Cf-252 fonte de nêutrons; reator de partida.'],
    [99,'Es','Einstênio',252,1.3,168,[3],'actinideo',3,7,'Radioativo artificial.'],
    [100,'Fm','Férmio',257,1.3,167,[3],'actinideo',3,7,'Radioativo artificial.'],
    [101,'Md','Mendelévio',258,1.3,166,[2,3],'actinideo',3,7,'Radioativo artificial.'],
    [102,'No','Nobélio',259,1.3,165,[2,3],'actinideo',3,7,'Radioativo artificial.'],
    [103,'Lr','Laurêncio',262,null,164,[3],'actinideo',3,7,'Radioativo artificial.'],
    [104,'Rf','Rutherfórdio',267,null,null,[4],'metal-transicao',4,7,'Sintético (transurânico).'],
    [105,'Db','Dúbnio',268,null,null,[5],'metal-transicao',5,7,'Sintético.'],
    [106,'Sg','Seabórgio',269,null,null,[6],'metal-transicao',6,7,'Sintético.'],
    [107,'Bh','Bóhrio',270,null,null,[7],'metal-transicao',7,7,'Sintético.'],
    [108,'Hs','Hássio',269,null,null,[8],'metal-transicao',8,7,'Sintético.'],
    [109,'Mt','Meitnério',278,null,null,[3],'metal-transicao',9,7,'Sintético.'],
    [110,'Ds','Darmstádtio',281,null,null,[4],'metal-transicao',10,7,'Sintético.'],
    [111,'Rg','Roentgênio',282,null,null,[3],'metal-transicao',11,7,'Sintético.'],
    [112,'Cn','Copernício',285,null,null,[2],'metal-transicao',12,7,'Sintético.'],
    [113,'Nh','Nihônio',286,null,null,[1,3],'metal-pos-transicao',13,7,'Sintético.'],
    [114,'Fl','Fleróvio',289,null,null,[2,4],'metal-pos-transicao',14,7,'Sintético.'],
    [115,'Mc','Moscóvio',290,null,null,[1,3],'metal-pos-transicao',15,7,'Sintético.'],
    [116,'Lv','Livermório',293,null,null,[2,4],'metal-pos-transicao',16,7,'Sintético.'],
    [117,'Ts','Tenesso',294,null,null,[1],'halogenio',17,7,'Sintético (poucos átomos produzidos).'],
    [118,'Og','Oganessônio',294,null,null,[0,2],'gas-nobre',18,7,'Sintético (poucos átomos produzidos).']
  ];

  const TABELA_PERIODICA = TP_RAW.map(function (a) {
    return {
      z: a[0], sym: a[1], nome: a[2], massa: a[3],
      eletron: a[4], raio: a[5], valencias: a[6],
      cat: a[7], grupo: a[8], periodo: a[9], pharma: a[10]
    };
  });
  // ››› FIM: TABELA_PERIODICA — 118 elementos IUPAC.

  const POSICOES_PTABLE = (function () {
    const pos = {};
    TABELA_PERIODICA.forEach(function (e) {
      if (e.z >= 57 && e.z <= 71) {
        pos[e.sym] = { r: 8, c: 3 + (e.z - 57) };
      } else if (e.z >= 89 && e.z <= 103) {
        pos[e.sym] = { r: 9, c: 3 + (e.z - 89) };
      } else {
        pos[e.sym] = { r: e.periodo, c: e.grupo };
      }
    });
    return pos;
  })();
  // ››› FIM: POSICOES_PTABLE — coordenadas na grade.

  // Regras químicas puras (bioisosterismo por reação estrutural, valência por
  // soma das ordens, alertas estruturais, fórmula/massa sem RDKit) ficam em
  // chem-core.js, testadas em Node com o RDKit (scripts/estudio-quimica.test.mjs).
  const Core = window.LaiftChemCore;

  /**
   * Portão da Descoberta (O7): toda edição que gera derivado (substituição, adição,
   * bioisosterismo) passa por aqui. Sem o módulo ou sem o seed, nega (falha fechada).
   */
  async function podeGerarDerivados() {
    const ui = window.LaiftDescobertaUI;
    if (!ui) return false;
    const r = await ui.verificarPermissao(STATE.compostoSelecionado);
    if (!r.permitido) mostrarNotificacao(r.motivo, 'warning', 6000);
    return r.permitido;
  }
  const REACOES_BIOISOSTERISMO = Core.REACOES_BIOISOSTERISMO;
  const SMILES_CORRIGIDOS = window.LaiftSmilesCorrigidos || {};
  // ››› FIM: REACOES_BIOISOSTERISMO — reações SMARTS (chem-core.js).

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.1 — TOASTS ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function mostrarNotificacao(mensagem, tipo, duracaoMs) {
    tipo = tipo || 'info';
    duracaoMs = duracaoMs || 3000;

    const toast = document.createElement('div');
    toast.className = 'toast toast-' + tipo;
    toast.textContent = mensagem;
    document.body.appendChild(toast);

    setTimeout(function () {
      if (toast.parentNode) toast.remove();
    }, duracaoMs);
  }
  window.mostrarNotificacao = mostrarNotificacao;
  // ››› FIM: mostrarNotificacao() — feedback visual não bloqueante.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.2 — PERSISTÊNCIA ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function salvarPreferencias() {
    try {
      const categoriaAtiva = document.querySelector('.category-pill.active');
      localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify({
        modoExibicaoAtual: STATE.modoExibicaoAtual,
        modeloAtual: STATE.modeloAtual,
        autoRotacaoAtiva: STATE.autoRotacaoAtiva,
        categoriaAtiva: categoriaAtiva ? categoriaAtiva.dataset.cat : 'todas'
      }));
    } catch (e) {}
  }

  function carregarPreferencias() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.prefs);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p.modoExibicaoAtual) setStudioModoVisual(p.modoExibicaoAtual);
      if (p.modeloAtual) setModelo3D(p.modeloAtual);
      if (p.autoRotacaoAtiva && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) toggleAutoRotacao3D();
      if (p.categoriaAtiva && p.categoriaAtiva !== 'todas') {
        filtrarCategoriaStudio(p.categoriaAtiva);
      }
    } catch (e) {}
  }

  function carregarFavoritos() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.favoritos);
      if (raw) {
        const arr = JSON.parse(raw);
        STATE.favoritos = new Set(Array.isArray(arr) ? arr : []);
      }
    } catch (e) {
      STATE.favoritos = new Set();
    }
  }

  function salvarFavoritos() {
    try {
      localStorage.setItem(STORAGE_KEYS.favoritos, JSON.stringify(Array.from(STATE.favoritos)));
    } catch (e) {}
  }

  function atualizarBotaoFavorito() {
    const btn = document.getElementById('btnFavoriteCurrent');
    if (!btn || !STATE.compostoSelecionado) return;
    btn.style.display = 'inline-flex';
    const isFav = STATE.favoritos.has(STATE.compostoSelecionado.id);
    btn.classList.toggle('is-active', isFav);
    btn.textContent = isFav ? '★' : '☆';
    btn.title = isFav ? 'Remover dos favoritos' : 'Adicionar aos favoritos';
  }

  window.alternarFavoritoAtual = function () {
    if (!STATE.compostoSelecionado) return;
    if (STATE.favoritos.has(STATE.compostoSelecionado.id)) {
      STATE.favoritos.delete(STATE.compostoSelecionado.id);
      mostrarNotificacao('Removido dos favoritos.', 'info');
    } else {
      STATE.favoritos.add(STATE.compostoSelecionado.id);
      mostrarNotificacao('Adicionado aos favoritos.', 'success');
    }
    salvarFavoritos();
    atualizarBotaoFavorito();
    renderizarListaCompostos(true);
  };
  // ››› FIM: Persistência — preferências + favoritos.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.3 — UNDO / REDO ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function atualizarBotoesUndoRedo() {
    const bU = document.getElementById('btnUndo');
    const bR = document.getElementById('btnRedo');
    if (bU) bU.disabled = STATE.edicaoHistory.undo.length === 0;
    if (bR) bR.disabled = STATE.edicaoHistory.redo.length === 0;
  }

  function pushEdicaoSnapshot(composto, sdf, motivo) {
    STATE.edicaoHistory.undo.push({
      composto: JSON.parse(JSON.stringify(composto)),
      sdf: sdf,
      motivo: motivo,
      timestamp: Date.now()
    });
    if (STATE.edicaoHistory.undo.length > STATE.edicaoHistory.max) {
      STATE.edicaoHistory.undo.shift();
    }
    STATE.edicaoHistory.redo = [];
    atualizarBotoesUndoRedo();
  }

  window.desfazerEdicao = function () {
    if (STATE.edicaoHistory.undo.length < 2) {
      mostrarNotificacao('Nada para desfazer.', 'info');
      return;
    }
    const atual = STATE.edicaoHistory.undo.pop();
    STATE.edicaoHistory.redo.push(atual);
    const anterior = STATE.edicaoHistory.undo[STATE.edicaoHistory.undo.length - 1];
    STATE.compostoSelecionado = anterior.composto;
    STATE.sdfCacheLocal = anterior.sdf;
    if (STATE.sdfCacheLocal) construirCena3D(STATE.sdfCacheLocal, true);
    atualizarBotoesUndoRedo();
    mostrarNotificacao('Ação desfeita: ' + (atual.motivo || ''), 'info');
  };

  window.refazerEdicao = function () {
    if (STATE.edicaoHistory.redo.length === 0) {
      mostrarNotificacao('Nada para refazer.', 'info');
      return;
    }
    const prox = STATE.edicaoHistory.redo.pop();
    STATE.edicaoHistory.undo.push(prox);
    STATE.compostoSelecionado = prox.composto;
    STATE.sdfCacheLocal = prox.sdf;
    if (STATE.sdfCacheLocal) construirCena3D(STATE.sdfCacheLocal, true);
    atualizarBotoesUndoRedo();
    mostrarNotificacao('Ação refeita: ' + (prox.motivo || ''), 'info');
  };
  // ››› FIM: Undo/Redo — pilhas duplas com snapshots completos.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.4 — HISTÓRICO DE NAVEGAÇÃO ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function pushNavegacao(comp) {
    if (!comp) return;
    const itens = STATE.historicoNavegacao.itens;
    const ultimo = itens[itens.length - 1];
    if (ultimo && ultimo.id === comp.id) return;
    itens.push({ id: comp.id, nome: comp.nome, ref: comp });
    if (itens.length > STATE.historicoNavegacao.max) itens.shift();
    STATE.historicoNavegacao.indice = itens.length - 1;
  }

  window.irParaAnterior = function () {
    if (STATE.historicoNavegacao.indice <= 0) {
      mostrarNotificacao('Início do histórico.', 'info');
      return;
    }
    STATE.historicoNavegacao.indice--;
    const alvo = STATE.historicoNavegacao.itens[STATE.historicoNavegacao.indice].ref;
    selecionarCompostoStudio(alvo, null, false);
  };

  window.irParaProximo = function () {
    if (STATE.historicoNavegacao.indice >= STATE.historicoNavegacao.itens.length - 1) {
      mostrarNotificacao('Fim do histórico.', 'info');
      return;
    }
    STATE.historicoNavegacao.indice++;
    const alvo = STATE.historicoNavegacao.itens[STATE.historicoNavegacao.indice].ref;
    selecionarCompostoStudio(alvo, null, false);
  };
  // ››› FIM: Histórico — navegação ◀ ▶.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.5 — MODO APRESENTAÇÃO ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.alternarModoApresentacao = function () {
    const ativo = document.body.classList.toggle('presentation-mode');
    const hint = document.getElementById('presentationExitHint');
    if (hint) hint.style.display = ativo ? 'block' : 'none';
    if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
      setTimeout(function () {
        STATE.studioViewer.resize();
        STATE.studioViewer.render();
      }, 250);
    }
    if (ativo && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(function () {});
    } else if (!ativo && document.exitFullscreen && document.fullscreenElement) {
      document.exitFullscreen();
    }
  };
  // ››› FIM: Modo Apresentação — fullscreen limpo.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L5.1 — WEB WORKER ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function inicializarWorker() {
    if (STATE.indexerWorker) return STATE.indexerWorker;
    try {
      STATE.indexerWorker = new Worker('workers/indexer.worker.js');
      STATE.indexerWorker.onmessage = function (e) {
        const data = e.data;
        const tipo = data.tipo;
        if (tipo === 'PROGRESSO') {
          exibirStatusRDKit(true, (data.etapa || '') + ' ' + (data.percentual || 0) + '%');
        } else if (tipo === 'INDEXADO') {
          exibirStatusRDKit(false);
          STATE.compostosIndexados = prepararAcervo(data.compostos);
          STATE.compostosFiltrados = STATE.compostosIndexados.slice();
          const badge = document.getElementById('studioTotalBadge');
          if (badge) badge.textContent = STATE.compostosIndexados.length + ' Espécies';
          renderizarListaCompostos(true);
          carregarPreferencias();
          if (STATE.compostosIndexados.length > 0 && !STATE.compostoSelecionado && !STATE.abrindoCatalogo) {
            const primeiroEl = document.querySelector('.compound-item');
            selecionarCompostoStudio(STATE.compostosIndexados[0], primeiroEl);
          }
        } else if (tipo === 'ERRO') {
          exibirStatusRDKit(false);
          console.warn('[Worker] Erro:', data.mensagem);
          indexarAcervoCompletoFallback();
        }
      };
      STATE.indexerWorker.onerror = function () {
        indexarAcervoCompletoFallback();
      };
      return STATE.indexerWorker;
    } catch (e) {
      return null;
    }
  }
  // ››› FIM: Web Worker — indexação assíncrona.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L5.2 — INGESTÃO DE DADOS ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function obterFontesDeDados() {
    const labDb =
      window.LAB_DATABASE ||
      (window.parent && window.parent.LAB_DATABASE) ||
      (window.opener && window.opener.LAB_DATABASE) || null;
    const synthDb =
      window.BANCO_SINTESES_LAIFT ||
      (window.parent && window.parent.BANCO_SINTESES_LAIFT) ||
      (window.opener && window.opener.BANCO_SINTESES_LAIFT) || null;
    const expandidoDb =
      window.BANCO_COMPOSTOS_EXPANDIDO ||
      (window.parent && window.parent.BANCO_COMPOSTOS_EXPANDIDO) ||
      (window.opener && window.opener.BANCO_COMPOSTOS_EXPANDIDO) || null;
    return { labDb: labDb, synthDb: synthDb, expandidoDb: expandidoDb };
  }

  const ACERVO_RESERVA = [
    { id: 'AAS', chaveOriginal: 'AAS_s', nome: 'Ácido Acetilsalicílico (Aspirina)', formula: 'C9H8O4', molarMass: 180.16, smiles: 'CC(=O)OC1=CC=CC=C1C(=O)O', categoria: 'farmacos', pubchemQuery: 'Aspirin' },
    { id: 'Paracetamol', chaveOriginal: 'Paracetamol_s', nome: 'Paracetamol (Acetaminofeno)', formula: 'C8H9NO2', molarMass: 151.16, smiles: 'CC(=O)NC1=CC=C(O)C=C1', categoria: 'farmacos', pubchemQuery: 'Acetaminophen' },
    { id: 'Dipirona', chaveOriginal: 'Dipirona_s', nome: 'Dipirona Sódica (Metamizol)', formula: 'C13H16N3NaO4S', molarMass: 333.34, smiles: 'CC1=C(C(=O)N(N1C)C2=CC=CC=C2)N(C)CS(=O)(=O)[O-].[Na+]', categoria: 'farmacos', pubchemQuery: 'Metamizole' },
    { id: 'Ibuprofeno', chaveOriginal: 'Ibuprofeno_s', nome: 'Ibuprofeno', formula: 'C13H18O2', molarMass: 206.28, smiles: 'CC(C)CC1=CC=C(C=C1)C(C)C(=O)O', categoria: 'farmacos', pubchemQuery: 'Ibuprofen' },
    { id: 'Cafeina', chaveOriginal: 'Cafeina_s', nome: 'Cafeína', formula: 'C8H10N4O2', molarMass: 194.19, smiles: 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C', categoria: 'farmacos', pubchemQuery: 'Caffeine' },
    { id: 'AcidoSalicilico', chaveOriginal: 'AcidoSalicilico_s', nome: 'Ácido Salicílico', formula: 'C7H6O3', molarMass: 138.12, smiles: 'O=C(O)C1=CC=CC=C1O', categoria: 'reagentes', pubchemQuery: 'Salicylic acid' },
    { id: 'AnidridoAcetico', chaveOriginal: 'AnidridoAcetico_l', nome: 'Anidrido Acético', formula: 'C4H6O3', molarMass: 102.09, smiles: 'CC(=O)OC(=O)C', categoria: 'reagentes', pubchemQuery: 'Acetic anhydride' },
    { id: 'pAminofenol', chaveOriginal: 'pAminofenol_s', nome: '4-Aminofenol', formula: 'C6H7NO', molarMass: 109.13, smiles: 'NC1=CC=C(O)C=C1', categoria: 'reagentes', pubchemQuery: '4-Aminophenol' },
    { id: 'Etanol', chaveOriginal: 'Etanol_l', nome: 'Etanol Absoluto', formula: 'C2H6O', molarMass: 46.07, smiles: 'CCO', categoria: 'solventes', pubchemQuery: 'Ethanol' },
    { id: 'Metanol', chaveOriginal: 'Metanol_l', nome: 'Metanol', formula: 'CH4O', molarMass: 32.04, smiles: 'CO', categoria: 'solventes', pubchemQuery: 'Methanol' },
    { id: 'Acetona', chaveOriginal: 'Acetona_l', nome: 'Acetona', formula: 'C3H6O', molarMass: 58.08, smiles: 'CC(=O)C', categoria: 'solventes', pubchemQuery: 'Acetone' },
    { id: 'Hexano', chaveOriginal: 'Hexano_l', nome: 'Hexano', formula: 'C6H14', molarMass: 86.18, smiles: 'CCCCCC', categoria: 'solventes', pubchemQuery: 'Hexane' },
    { id: 'Cloroformio', chaveOriginal: 'Cloroformio_l', nome: 'Clorofórmio', formula: 'CHCl3', molarMass: 119.38, smiles: 'ClC(Cl)Cl', categoria: 'solventes', pubchemQuery: 'Chloroform' },
    { id: 'Benzeno', chaveOriginal: 'Benzeno_l', nome: 'Benzeno', formula: 'C6H6', molarMass: 78.11, smiles: 'c1ccccc1', categoria: 'solventes', pubchemQuery: 'Benzene' },
    { id: 'AcetatoEtila', chaveOriginal: 'AcetatoEtila_l', nome: 'Acetato de Etila', formula: 'C4H8O2', molarMass: 88.11, smiles: 'CCOC(=O)C', categoria: 'solventes', pubchemQuery: 'Ethyl acetate' },
    { id: 'Na', chaveOriginal: 'Na_s', nome: 'Sódio Metálico', formula: 'Na', molarMass: 22.99, smiles: '[Na]', categoria: 'reagentes', pubchemQuery: 'Sodium' }
  ];

  /**
   * Passa o acervo por duas correções, sem alterar os objetos originais:
   *  1) SMILES verificados no lugar dos SMILES errados do catálogo (LAB-04);
   *  2) fórmula e massa preenchidas a partir do SMILES quando faltam.
   */
  function prepararAcervo(lista) {
    return (lista || []).map(function (comp) {
      const corr = SMILES_CORRIGIDOS[comp.chaveOriginal] || SMILES_CORRIGIDOS[comp.id];
      const smiles = corr ? corr.smiles : comp.smiles;
      const semFormula = !comp.formula || comp.formula === '--';
      const semMassa = !comp.molarMass || comp.molarMass === '--';
      const info = (semFormula || semMassa) && smiles && smiles !== '--' && smiles.indexOf('RADICAL_') !== 0
        ? Core.analisarSmiles(smiles) : null;
      if (!corr && !info) return comp;
      return Object.assign({}, comp, {
        smiles: smiles,
        formula: semFormula && info ? info.formula : comp.formula,
        molarMass: semMassa && info ? info.massa : comp.molarMass
      });
    });
  }

  function indexarAcervoCompletoFallback() {
    const mapaUnico = new Map();
    const fontes = obterFontesDeDados();

    if (fontes.labDb && fontes.labDb.species) {
      Object.keys(fontes.labDb.species).forEach(function (chave) {
        const dados = fontes.labDb.species[chave];
        const id = chave.replace(/_s|_l|_aq|_g/g, '');
        mapaUnico.set(id.toLowerCase(), {
          id: id, chaveOriginal: chave, nome: dados.label || id,
          formula: dados.formula || '--', molarMass: dados.molarMass || '--',
          smiles: dados.smiles || '--', categoria: classificarCategoria(chave, dados.label),
          pubchemQuery: dados.pubchemQuery || dados.label || id
        });
      });
    }

    if (fontes.synthDb && Array.isArray(fontes.synthDb)) {
      fontes.synthDb.forEach(function (synth) {
        if (!synth || !synth.nomeComposto) return;
        const id = synth.produtoId || synth.id || synth.nomeComposto;
        const norm = id.toLowerCase();
        if (!mapaUnico.has(norm)) {
          mapaUnico.set(norm, {
            id: id, chaveOriginal: synth.produtoId || synth.id,
            nome: synth.nomeComposto, formula: synth.formula || '--',
            molarMass: synth.molarMass || '--', smiles: synth.smiles || '--',
            categoria: 'farmacos', pubchemQuery: synth.pubchemQuery || synth.nomeComposto
          });
        }
      });
    }

    if (fontes.expandidoDb && Array.isArray(fontes.expandidoDb)) {
      fontes.expandidoDb.forEach(function (c) {
        if (!c || !c.nome) return;
        const norm = (c.id || c.nome).toLowerCase();
        if (!mapaUnico.has(norm)) {
          mapaUnico.set(norm, {
            id: c.id || c.nome, chaveOriginal: c.chave || c.id || c.nome,
            nome: c.nome, formula: c.formula || '--', molarMass: c.molarMass || '--',
            smiles: c.smiles || '--', categoria: c.categoria || 'reagentes',
            pubchemQuery: c.pubchemQuery || c.nome
          });
        }
      });
    }

    ACERVO_RESERVA.forEach(function (comp) {
      const norm = comp.id.toLowerCase();
      if (!mapaUnico.has(norm)) mapaUnico.set(norm, comp);
    });

    STATE.compostosIndexados = prepararAcervo(Array.from(mapaUnico.values())).sort(function (a, b) {
      return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
    });
    STATE.compostosFiltrados = STATE.compostosIndexados.slice();

    const badge = document.getElementById('studioTotalBadge');
    if (badge) badge.textContent = STATE.compostosIndexados.length + ' Espécies';
    renderizarListaCompostos(true);
    carregarPreferencias();
    // O padrão (primeiro do acervo) só entra se nada foi aberto antes, por exemplo ?catalogo=<InChIKey>.
    if (STATE.compostosIndexados.length > 0 && !STATE.compostoSelecionado && !STATE.abrindoCatalogo) {
      const primeiroEl = document.querySelector('.compound-item');
      selecionarCompostoStudio(STATE.compostosIndexados[0], primeiroEl);
    }
  }

  function classificarCategoria(chave, label) {
    const txt = ((chave || '') + ' ' + (label || '')).toLowerCase();
    if (/custom|derivado|editado|análogo|scaffold_/.test(txt)) return 'custom';
    if (/estricnina|toxina|cianeto|arsênio|fentanil/.test(txt)) return 'toxicos';
    if (/agua|etanol|metanol|acetona|hexano|cloroformio|dmso|thf|tolueno|benzeno/.test(txt)) return 'solventes';
    if (/acido|hidroxido|cloreto|sulfato|nitrato|anidrido|sodio|potassio|carbonato|fosfato/.test(txt)) return 'reagentes';
    return 'farmacos';
  }
  // ››› FIM: Ingestão — dados + ACERVO_RESERVA + indexação + classificação.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.6 — LISTA VIRTUALIZADA ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function renderizarListaCompostos(reset) {
    if (reset === undefined) reset = true;
    const listContainer = document.getElementById('studioCompoundList');
    if (!listContainer) return;

    if (reset) {
      LaiftDom.clear(listContainer);
      STATE.currentRenderedIndex = 0;
      listContainer.scrollTop = 0;
    }

    const fatia = STATE.compostosFiltrados.slice(
      STATE.currentRenderedIndex,
      STATE.currentRenderedIndex + ITEMS_PER_CHUNK
    );

    atualizarContadorVisiveis();

    if (fatia.length === 0 && reset) {
      setHtml(listContainer, MSG_VAZIA('Nenhum composto localizado. Limpe a busca ou escolha outra categoria.'));
      return;
    }

    const fragment = document.createDocumentFragment();

    fatia.forEach(function (comp) {
      const isFav = STATE.favoritos.has(comp.id);
      const isUnstable = comp.unstable === true;
      const isCustom = comp.categoria === 'custom';
      const isSelected = STATE.compostoSelecionado && STATE.compostoSelecionado.id === comp.id;

      const itemEl = document.createElement('div');
      itemEl.className = 'compound-item' +
        (isSelected ? ' selected' : '') +
        (isUnstable ? ' unstable' : '');
      // Item da lista acionável por teclado (Enter/Espaço), como um botão.
      itemEl.setAttribute('role', 'option');
      itemEl.setAttribute('tabindex', '0');
      itemEl.setAttribute('aria-selected', isSelected ? 'true' : 'false');

      itemEl.onclick = function () {
        selecionarCompostoStudio(comp, itemEl);
      };
      itemEl.onkeydown = function (evt) {
        if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); selecionarCompostoStudio(comp, itemEl); }
      };

      const massaDisplay = comp.molarMass !== '--' && comp.molarMass
        ? parseFloat(comp.molarMass).toFixed(1)
        : '--';

      setHtml(itemEl, html`${isFav ? html`<span class="comp-favorite-star" aria-label="Favorito">★</span>` : ''}${isUnstable ? html`<span class="comp-unstable-flag" title="Estrutura instável">⚠️</span>` : ''}<div class="comp-info-main"><span class="comp-name" title="${comp.nome}">${isCustom ? '🧬 ' : ''}${comp.nome}</span><span class="comp-formula">${comp.formula}</span></div><span class="comp-badge-mass">${massaDisplay}</span>`);

      fragment.appendChild(itemEl);
    });

    listContainer.appendChild(fragment);
    STATE.currentRenderedIndex += fatia.length;

  }

  function atualizarContadorVisiveis() {
    const countEl = document.getElementById('studioFilteredCount');
    if (!countEl) return;
    const n = STATE.compostosFiltrados.length;
    countEl.textContent = n === 0 ? 'Nenhum composto visível' : n + (n === 1 ? ' composto visível' : ' compostos visíveis');
  }

  window.handleStudioScroll = function () {
    const listContainer = document.getElementById('studioCompoundList');
    if (!listContainer) return;
    const limite = listContainer.scrollHeight - listContainer.clientHeight - 70;
    if (listContainer.scrollTop >= limite) {
      if (STATE.currentRenderedIndex < STATE.compostosFiltrados.length) {
        renderizarListaCompostos(false);
      }
    }
  };

  window.filtrarCompostosStudio = function (termo) {
    clearTimeout(STATE.debounceBuscaTimer);
    STATE.debounceBuscaTimer = setTimeout(function () {
      const q = (termo || '').trim().toLowerCase();
      const catAtivaEl = document.querySelector('.category-pill.active');
      const cat = catAtivaEl ? catAtivaEl.dataset.cat : 'todas';

      STATE.compostosFiltrados = STATE.compostosIndexados.filter(function (c) {
        const mQ =
          c.nome.toLowerCase().indexOf(q) >= 0 ||
          (c.formula || '').toLowerCase().indexOf(q) >= 0 ||
          (c.smiles || '').toLowerCase().indexOf(q) >= 0;
        const mC =
          cat === 'todas' ||
          (cat === 'favoritos' && STATE.favoritos.has(c.id)) ||
          c.categoria === cat;
        return mQ && mC;
      });

      renderizarListaCompostos(true);
      acrescentarDoCatalogo(q, cat);
    }, 120);
  };

  /**
   * Catálogo ampliado (substancias/lab-catalogo.js): acrescenta à lista até 20 substâncias do índice local que casam com a busca
   * e ainda não estão no acervo do Estúdio. Selecionar uma delas busca a ficha (SMILES) e o 3D do pacote local.
   */
  function acrescentarDoCatalogo(q, cat) {
    const C = window.LabCatalogo;
    if (!C || !q || q.length < 2 || (cat && cat !== 'todas' && cat !== 'catalogo')) return;
    C.carregarIndice().then(function (ind) {
      const input = document.getElementById('studioSearchInput');
      if (input && input.value.trim().toLowerCase() !== q) return; // a busca mudou enquanto o índice carregava
      const nomes = new Set(STATE.compostosFiltrados.map(function (c) { return C.normalizar(c.nome); }));
      const extras = C.buscar(ind.itens, q, { limite: 20 }).filter(function (it) {
        // Polímero e mistura não têm estrutura única: o PubChem devolveria o 3D do monômero ou de um componente.
        return !it.tipo && !nomes.has(C.normalizar(C.nomeExibido(it)));
      }).map(function (it) {
        return {
          id: 'cat_' + it.id, chaveOriginal: null, nome: C.nomeExibido(it), formula: it.formula || '', molarMass: '--',
          smiles: null, categoria: 'catalogo', pubchemQuery: it.nomeEn || it.nomePt, catalogoId: it.id, inchiKey: it.id
        };
      });
      if (!extras.length) return;
      STATE.compostosFiltrados = STATE.compostosFiltrados.concat(extras);
      renderizarListaCompostos(true);
    }).catch(function () { /* sem índice (sem rede na 1ª visita): a lista local continua */ });
  }

  /** Completa um composto do catálogo com a ficha (SMILES, fórmula, massa) antes de abrir. */
  async function completarDoCatalogo(comp) {
    if (!comp || !comp.catalogoId || comp.smiles || !window.LabCatalogo) return comp;
    try {
      const f = await window.LabCatalogo.obterFicha(comp.catalogoId);
      if (f) {
        comp.smiles = f.estrutura.smiles || '';
        comp.formula = f.estrutura.formula || comp.formula;
        if (f.calculadas && f.calculadas.massa_molar) comp.molarMass = f.calculadas.massa_molar.v;
        comp.nome = f.nome.pt || comp.nome;
      }
    } catch (e) { /* sem rede: segue com o que o índice tem */ }
    return comp;
  }

  window.filtrarCategoriaStudio = function (cat) {
    document.querySelectorAll('.category-pill').forEach(function (b) {
      b.classList.toggle('active', b.dataset.cat === cat);
    });
    const input = document.getElementById('studioSearchInput');
    const q = (input ? input.value : '').trim().toLowerCase();
    STATE.compostosFiltrados = STATE.compostosIndexados.filter(function (c) {
      const mC =
        cat === 'todas' ||
        (cat === 'favoritos' && STATE.favoritos.has(c.id)) ||
        c.categoria === cat;
      const mQ =
        !q ||
        c.nome.toLowerCase().indexOf(q) >= 0 ||
        (c.formula || '').toLowerCase().indexOf(q) >= 0 ||
        (c.smiles || '').toLowerCase().indexOf(q) >= 0;
      return mC && mQ;
    });
    renderizarListaCompostos(true);
    salvarPreferencias();
  };
  // ››› FIM: Lista virtualizada — render + scroll + filtros.

  // ►►► FIM DA PARTE 1/2 ◄◄◄
  // ►►► A PARTE 2/2 COMEÇA AQUI, NO MESMO ARQUIVO studio.js, SEM PARAR O IIFE ◄◄◄
   // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.1 — ENGINE (RDKit + OpenChemLib) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * ✅ v4.5 OTIMIZADO: aguarda window.__rdkitReady do index.html
   * em vez de fazer polling próprio. Elimina race condition.
   */
  function carregarRDKitSobDemanda() {
    if (STATE.RDKitModuleInstance) return Promise.resolve(STATE.RDKitModuleInstance);
    if (STATE.rdkitFalhou) return Promise.resolve(null);
    if (STATE.rdkitPromise) return STATE.rdkitPromise;

    STATE.rdkitPromise = new Promise(function (resolve) {
      exibirStatusRDKit(true, 'Carregando RDKit WASM...');
      console.log('[RDKit] Iniciando carregamento...');

      var resolvido = false;
      function terminar(valor) {
        if (resolvido) return;
        resolvido = true;
        exibirStatusRDKit(false);
        resolve(valor);
      }

      // Timeout global de segurança (30s) — NUNCA deixa a promise pendurada
      var timeoutGlobal = setTimeout(function () {
        console.warn('[RDKit] ⏱️ Timeout global 30s — prosseguindo sem RDKit');
        STATE.rdkitFalhou = true;
        mostrarNotificacao('⚠️ RDKit demorou demais — funcionalidades limitadas', 'warning', 4000);
        terminar(null);
      }, 30000);

      function timeoutCurto(ms) {
        return new Promise(function (_, rej) {
          setTimeout(function () { rej(new Error('Timeout ' + ms + 'ms')); }, ms);
        });
      }

      // ✅ v4.5 — Aguarda window.__rdkitReady do index.html (promessa global)
      var readyPromise = (typeof window.__rdkitReady !== 'undefined')
        ? window.__rdkitReady
        : Promise.resolve(typeof window.initRDKitModule === 'function' ? window.initRDKitModule : null);

      readyPromise.then(function (initFn) {
        // Fallback: se __rdkitReady não existir (index.html antigo), pega direto
        if (!initFn && typeof window.initRDKitModule === 'function') {
          initFn = window.initRDKitModule;
        }

        if (!initFn) {
          STATE.rdkitFalhou = true;
          clearTimeout(timeoutGlobal);
          if (window.LAIFT_RDKIT_BLOQUEADO_PELA_CSP) {
            // A CSP do Estúdio libera 'unsafe-eval' desde a Onda 3 (docs/SECURITY.md);
            // isto só dispara se essa política mudar de novo (ver studio-loader.js).
            mostrarNotificacao('ℹ️ Descritores estimados (RDKit desativado pela política de segurança)', 'info', 3500);
          } else {
            console.warn('[RDKit] ❌ initRDKitModule indisponível após aguardar');
            mostrarNotificacao('⚠️ RDKit offline — usando heurísticas', 'warning', 4000);
          }
          terminar(null);
          return;
        }

        // ─── Tentativa: jsDelivr ──────────────────────────────────────
        // (a antiga cópia local em vendor/rdkit/ era uma página HTML salva
        // por engano, não a biblioteca — sempre falhava; foi removida)
        Promise.race([
          // O .wasm vem da MESMA versão do RDKit_minimal.js e com SRI próprio
          // (window.LAIFT_RDKIT_OPCOES em studio-loader.js).
          initFn(window.LAIFT_RDKIT_OPCOES()),
          timeoutCurto(15000)
        ])
          .then(function (mod) {
            if (mod && typeof mod.get_mol === 'function') {
              STATE.RDKitModuleInstance = mod;
              console.log('[RDKit] ✅ Carregado via jsDelivr');
              mostrarNotificacao('✅ RDKit ativo', 'success', 2000);
              clearTimeout(timeoutGlobal);
              terminar(mod);
            } else {
              throw new Error('Módulo local inválido');
            }
          })
          .catch(function (errLocal) {
            console.warn('[RDKit] jsDelivr falhou:', errLocal.message);

            if (typeof window.initRDKitModule !== 'function') {
              console.warn('[RDKit] ❌ initRDKitModule desapareceu antes do CDN');
              STATE.rdkitFalhou = true;
              clearTimeout(timeoutGlobal);
              terminar(null);
              return;
            }

            // ─── Segunda tentativa (mesma versão pinada) ──────────────
            Promise.race([
              window.initRDKitModule(window.LAIFT_RDKIT_OPCOES()),
              timeoutCurto(15000)
            ])
              .then(function (mod) {
                if (mod && typeof mod.get_mol === 'function') {
                  STATE.RDKitModuleInstance = mod;
                  console.log('[RDKit] ✅ Carregado via CDN');
                  clearTimeout(timeoutGlobal);
                  terminar(mod);
                } else {
                  throw new Error('Módulo CDN inválido');
                }
              })
              .catch(function (errCdn) {
                console.warn('[RDKit] ❌ CDN falhou:', errCdn.message);
                STATE.rdkitFalhou = true;
                clearTimeout(timeoutGlobal);
                mostrarNotificacao('⚠️ RDKit offline — funcionalidades limitadas', 'warning', 4000);
                terminar(null);
              });
          });
      });
    });

    return STATE.rdkitPromise;
  }
  // ››› FIM: carregarRDKitSobDemanda() — v4.5 SEMPRE resolve a promise.
  // ››› FEEDBACK: aguarda window.__rdkitReady do index.html; timeout global 30s.

  async function carregarOCL() {
  if (STATE.OCLDisponivel) return true;

  if (typeof window.carregarOCL !== 'function') {
    console.warn('[OCL] window.carregarOCL não definida no index.html');
    return false;
  }

  try {
    await window.carregarOCL();
    STATE.OCLDisponivel = true;
    console.log('[OCL] ✅ OpenChemLib disponível (via lazy load)');
    return true;
  } catch (e) {
    console.warn('[OCL] ❌ Falha ao carregar:', e.message);
    return false;
  }
}

  function exibirStatusRDKit(visivel, texto) {
    texto = texto || '';
    const ind = document.getElementById('rdkitIndicator');
    const txt = document.getElementById('rdkitIndicatorText');
    if (txt) txt.textContent = texto;
    if (ind) ind.style.display = visivel ? 'flex' : 'none';
  }

  async function gerar3DComOCL(smiles) {
  const oclOk = await carregarOCL();
  if (!oclOk) return null;
  try {
    const mol = OCL.Molecule.fromSmiles(smiles);
      if (!mol) return null;

      const gen = new OCL.ConformerGenerator(0);
      const conformer = gen.getOneConformerAsMolecule(mol);
      if (!conformer) return null;

      let molfile = conformer.toMolfile();
      if (!molfile || molfile.length < 50) return null;
      if (molfile.indexOf('M  END') < 0) return null;

      return molfile + '\n$$$$\n';
    } catch (e) {
      console.warn('[OCL] Falha:', e.message);
      return null;
    }
  }
  // ››› FIM: Engine — RDKit + OCL.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.2 — CHEMINFO ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function extrairSmilesPrincipal(smiles) {
    if (!smiles || smiles === '--') return null;
    if (smiles.indexOf('RADICAL_') === 0) return null;
    if (smiles.indexOf('.') < 0) return smiles;
    const partes = smiles.split('.').filter(function (p) {
      return p && p.length > 1 && !/^\[(Na|K|Li|Ca|Mg|Cl|Br|NH4)[+-]?\]$/.test(p);
    });
    if (partes.length === 0) return null;
    return partes.sort(function (a, b) { return b.length - a.length; })[0];
  }

  async function calcularPropriedadesMoleculares(smiles, molarMass) {
    // Pré-filtro: pula o RDKit para SMILES triviais
    if (!smiles || smiles === '--' || smiles.length < 2) {
      return calcularPropriedadesFallback(smiles, molarMass);
    }
    // Compostos monoatômicos não precisam de RDKit
    if (/^[[A-Z][a-z]?]$/.test(smiles)) {
      return calcularPropriedadesFallback(smiles, molarMass);
    }

    const rdkit = await carregarRDKitSobDemanda();
    const smilesLimpo = extrairSmilesPrincipal(smiles);

    if (!rdkit || !smilesLimpo) return calcularPropriedadesFallback(smiles, molarMass);

    try {
      const mol = rdkit.get_mol(smilesLimpo);
      if (!mol) return calcularPropriedadesFallback(smiles, molarMass);

      let desc = {};
      try { desc = JSON.parse(mol.get_descriptors()); } catch (e) {}

      // Massa média (amw) quando o catálogo não traz a massa molar; a massa
      // exata (exactmw) é monoisotópica e diverge da massa molar tabelada.
      const mw = (typeof molarMass === 'number' && molarMass > 0)
        ? molarMass
        : (desc.amw || desc.exactmw || 0);
      const logp = desc.CrippenClogP !== undefined ? desc.CrippenClogP : (desc.clogp || 0);
      const mr = desc.CrippenMR !== undefined ? desc.CrippenMR : 0;
      const tpsa = desc.tpsa !== undefined ? desc.tpsa : 0;
      const hbd = desc.lipinskiHBD !== undefined ? desc.lipinskiHBD : (desc.NumHBD || 0);
      const hba = desc.lipinskiHBA !== undefined ? desc.lipinskiHBA : (desc.NumHBA || 0);
      const rotb = desc.NumRotatableBonds !== undefined ? desc.NumRotatableBonds : 0;
      const heavyAtoms = desc.NumHeavyAtoms !== undefined ? desc.NumHeavyAtoms : 0;
      const csp3 = desc.FractionCSP3 !== undefined ? desc.FractionCSP3 : 0;

      let totalAtoms = heavyAtoms;
      try {
        const mh = rdkit.get_mol(smilesLimpo);
        if (mh) { mh.add_hs(); totalAtoms = mh.get_num_atoms(); mh.delete(); }
      } catch (e) {}

      const alertasEstruturais = Core.alertasEstruturais(rdkit, mol);
      mol.delete();

      const fl = [], fv = [], fg = [];
      if (mw > 500) fl.push('MW>500');
      if (logp > 5) fl.push('LogP>5');
      if (hbd > 5) fl.push('HBD>5');
      if (hba > 10) fl.push('HBA>10');
      if (rotb > 10) fv.push('RotB>10');
      if (tpsa > 140) fv.push('TPSA>140');
      if (mw < 160 || mw > 480) fg.push('MW');
      if (logp < -0.4 || logp > 5.6) fg.push('LogP');
      if (mr < 40 || mr > 130) fg.push('MR');
      if (totalAtoms < 20 || totalAtoms > 70) fg.push('Atoms');

      return {
        mw: mw, logp: logp, mr: mr, tpsa: tpsa,
        hbd: hbd, hba: hba, rotb: rotb,
        heavyAtoms: heavyAtoms, totalAtoms: totalAtoms, csp3: csp3,
        falhasLipinski: fl, falhasVeber: fv, falhasGhose: fg,
        alertasEstruturais: alertasEstruturais
      };
    } catch (e) {
      return calcularPropriedadesFallback(smiles, molarMass);
    }
  }

  /**
   * Sem RDKit só se informa o que é calculável de fato (massa e contagem de
   * átomos, por SMILES ou fórmula). logP, TPSA, HBD/HBA e as regras de
   * Lipinski/Veber/Ghose ficam indisponíveis, nunca estimados (LAB-15).
   */
  function calcularPropriedadesFallback(smiles, molarMass, formula) {
    return Core.propriedadesSemRDKit(smiles, molarMass, formula);
  }

  const ROTULO_SEM_DESCRITORES = 'Indisponível sem o RDKit';

  async function avaliarQuimiometriaCompleta(smiles, molarMass, nome) {
    const bL = document.getElementById('badgeLipinski');
    const bV = document.getElementById('badgeVeber');
    const bG = document.getElementById('badgeGhose');
    const bA = document.getElementById('badgeAlertas');
    if (!bL || !bV || !bG || !bA) return;

    const pendente = function (texto, titulo) {
      [bL, bV, bG, bA].forEach(function (b) { b.className = 'cadd-badge badge-pending'; });
      bL.textContent = 'L: ' + texto;
      bV.textContent = 'V: ' + texto;
      bG.textContent = 'G: ' + texto;
      bA.textContent = 'A: ' + texto;
      [bL, bV, bG, bA].forEach(function (b) { if (titulo) b.title = titulo; });
    };

    if (!smiles || smiles === '--') {
      pendente('N/A');
      STATE.ultimoDossieCADD = null;
      return;
    }

    // O1: o RDKit (js + 7,3 MB de wasm) só é pedido quando a pessoa abre o CADD ou usa um recurso que o exige.
    if (!STATE.RDKitModuleInstance && !STATE.caddSolicitado) {
      pendente('abrir CADD', 'Os descritores são calculados sob demanda: abra o CADD.');
      STATE.ultimoDossieCADD = null;
      return;
    }

    const p = await calcularPropriedadesMoleculares(smiles, molarMass);
    if (!p) {
      pendente('N/A');
      STATE.ultimoDossieCADD = null;
      return;
    }
    if (p._semDescritores) {
      pendente('--', ROTULO_SEM_DESCRITORES);
      STATE.ultimoDossieCADD = Object.assign({}, p, { nome: nome, smiles: smiles });
      return;
    }

    bL.title = 'Regra de Lipinski'; bV.title = 'Regra de Veber'; bG.title = 'Filtro de Ghose';
    bA.title = 'Alertas estruturais (triagem, não é veredito)';

    bL.className = 'cadd-badge ' + (p.falhasLipinski.length === 0 ? 'badge-approved' : p.falhasLipinski.length === 1 ? 'badge-warning' : 'badge-rejected');
    bL.textContent = p.falhasLipinski.length === 0 ? 'L: OK' : 'L: ' + p.falhasLipinski.length;

    bV.className = 'cadd-badge ' + (p.falhasVeber.length === 0 ? 'badge-approved' : 'badge-rejected');
    bV.textContent = p.falhasVeber.length === 0 ? 'V: OK' : 'V: ' + p.falhasVeber.length;

    bG.className = 'cadd-badge ' + (p.falhasGhose.length === 0 ? 'badge-approved' : 'badge-rejected');
    bG.textContent = p.falhasGhose.length === 0 ? 'G: OK' : 'G: ' + p.falhasGhose.length;

    bA.className = 'cadd-badge ' + (p.alertasEstruturais.length === 0 ? 'badge-approved' : 'badge-rejected');
    bA.textContent = p.alertasEstruturais.length === 0 ? 'A: OK' : 'A: ' + p.alertasEstruturais.length;

    STATE.ultimoDossieCADD = Object.assign({}, p, { nome: nome, smiles: smiles });
  }
  // ››› FIM: ChemInfo — descritores + CADD.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.3 — ATOM (Inspeção Atômica) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function selecionarEInspecionarAtomo(atom) {
    if (!STATE.studioViewer || !atom) return;
    STATE.atomoAtivoInspecionado = atom;

    try {
      if (STATE.atomHighlightShape) STATE.studioViewer.removeShape(STATE.atomHighlightShape);
      STATE.atomHighlightShape = STATE.studioViewer.addSphere({
        center: { x: atom.x, y: atom.y, z: atom.z },
        radius: 0.42, color: '#00e5ff', opacity: 0.55
      });
      STATE.studioViewer.render();
    } catch (e) {}

    const sym = (atom.elem || 'C').toUpperCase();
    const ed = TABELA_PERIODICA.find(function (e) { return e.sym.toUpperCase() === sym; })
      || { z: '?', sym: sym, nome: 'Elemento', massa: '--', eletron: '--', raio: '--', valencias: [1] };

    const viz = [];
    const nLig = atom.bonds ? atom.bonds.length : 0;
    if (atom.bonds && Array.isArray(atom.bonds)) {
      const all = STATE.studioViewer.selectedAtoms({}) || [];
      atom.bonds.forEach(function (bIdx) {
        const v = all.find(function (a) { return a.serial === bIdx || a.index === bIdx; });
        if (v) viz.push(v.elem + '#' + ((v.serial || v.index || 0) + 1));
      });
    }

    const hud = document.getElementById('atomInspectorHud');
    if (hud) {
      document.getElementById('hudAtomBadge').textContent = ed.sym;
      document.getElementById('hudAtomTitle').textContent =
        ed.nome + ' (' + ed.sym + ') — #' + ((atom.serial || atom.index || 0) + 1);
      document.getElementById('hudAtomSub').textContent =
        '(' + atom.x.toFixed(2) + ', ' + atom.y.toFixed(2) + ', ' + atom.z.toFixed(2) + ') • ' + nLig + ' lig.';
      document.getElementById('hudAtomEletron').textContent = ed.eletron ? String(ed.eletron) : 'Inerte';
      document.getElementById('hudAtomRaio').textContent = ed.raio ? ed.raio + ' pm' : '--';
      document.getElementById('hudAtomNeighbors').textContent = viz.length > 0 ? viz.join(', ') : 'Isolado';
      hud.style.display = 'flex';
    }

    const l = document.getElementById('studioLastMeasurement');
    if (l) l.textContent = ed.nome + ' (' + ed.sym + ') • ' + nLig + ' ligações';
  }

  window.fecharInspectorAtomo = function () {
    const hud = document.getElementById('atomInspectorHud');
    if (hud) hud.style.display = 'none';
    if (STATE.studioViewer && STATE.atomHighlightShape) {
      try {
        STATE.studioViewer.removeShape(STATE.atomHighlightShape);
        STATE.atomHighlightShape = null;
        STATE.studioViewer.render();
      } catch (e) {}
    }
  };

  window.substituirAtomoClicadoViaTabela = function () {
    if (!STATE.atomoAtivoInspecionado) return;
    window.abrirTabelaPeriodica(STATE.atomoAtivoInspecionado);
  };
  // ››› FIM: Atom — inspeção + HUD.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.4 — SDF ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  // Leitura do molfile (átomos, ligações e cargas): chem-core.js.
  const parseSDF_Simples = Core.parseSDF;

  function reconstruirSDF(parsed, atoms, bonds, marcarInstavel) {
    const L = [];
    L.push(parsed.linhas[0] || 'LAIFT-MODIFIED');
    L.push(parsed.linhas[1] || '  LAIFT 3D EDITOR');
    L.push(parsed.linhas[2] || '');
    L.push(
      String(atoms.length).padStart(3, ' ') +
      String(bonds.length).padStart(3, ' ') +
      '  0  0  0  0  0  0  0  0999 V2000'
    );

    atoms.forEach(function (a) {
      const x = a.x.toFixed(4).padStart(10, ' ');
      const y = a.y.toFixed(4).padStart(10, ' ');
      const z = a.z.toFixed(4).padStart(10, ' ');
      const el = (a.elem || 'C').padEnd(3, ' ').substring(0, 3);
      L.push(x + y + z + ' ' + el + ' 0  0  0  0  0  0  0  0  0  0  0  0');
    });

    bonds.forEach(function (b) {
      L.push(
        String(b.a1).padStart(3, ' ') +
        String(b.a2).padStart(3, ' ') +
        String(b.tipo || 1).padStart(3, ' ') +
        '  0  0  0  0'
      );
    });

    L.push('M  END');
    if (marcarInstavel) {
      L.push('>  <INSTABILITY>');
      L.push('Valência excedida');
      L.push('');
    }
    L.push('$$$$');
    return L.join('\n');
  }

  function calcularPosicaoNovoAtomo(parent, vizinhos) {
    const BL = 1.5;
    if (!vizinhos || vizinhos.length === 0) {
      return { x: parent.x + BL, y: parent.y, z: parent.z };
    }
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < vizinhos.length; i++) {
      const v = vizinhos[i];
      sx += (v.x - parent.x);
      sy += (v.y - parent.y);
      sz += (v.z - parent.z);
    }
    const mag = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (mag < 0.01) return { x: parent.x + BL, y: parent.y, z: parent.z };
    return {
      x: parent.x + (-sx / mag) * BL,
      y: parent.y + (-sy / mag) * BL,
      z: parent.z + (-sz / mag) * BL
    };
  }
  // ››› FIM: SDF — parse, reconstrução, geometria.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.5 — PTABLE UI ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.abrirTabelaPeriodica = function (atomoContexto) {
    if (atomoContexto) STATE.atomoAtivoInspecionado = atomoContexto;
    const modal = document.getElementById('periodicTableModal');
    const matrix = document.getElementById('ptableMatrix');
    const sub = document.getElementById('ptableSubHeader');
    if (!modal || !matrix) return;

    if (sub) {
      if (STATE.atomoAtivoInspecionado) {
        const nLig = STATE.atomoAtivoInspecionado.bonds ? STATE.atomoAtivoInspecionado.bonds.length : 0;
        setHtml(sub, html`Âncora: <strong>${STATE.atomoAtivoInspecionado.elem}#${(STATE.atomoAtivoInspecionado.serial || STATE.atomoAtivoInspecionado.index || 0) + 1}</strong> (${nLig} lig.)`);
      } else {
        sub.textContent = 'Clique em um elemento para análise.';
      }
    }

    renderizarMatrizTabelaPeriodica('todas');

    if (STATE.atomoAtivoInspecionado) {
      const eM = TABELA_PERIODICA.find(function (e) {
        return e.sym.toUpperCase() === (STATE.atomoAtivoInspecionado.elem || '').toUpperCase();
      });
      if (eM) selecionarElementoNaTabela(eM);
    } else {
      const c = TABELA_PERIODICA.find(function (e) { return e.sym === 'C'; });
      if (c) selecionarElementoNaTabela(c);
    }

    modal.style.display = 'flex';
  };

  window.fecharTabelaPeriodica = function () {
    const m = document.getElementById('periodicTableModal');
    if (m) m.style.display = 'none';
  };

  window.filtrarElementosPTable = function (cat) {
    document.querySelectorAll('.ptable-pill').forEach(function (b) {
      b.classList.toggle('active', b.dataset.cat === cat);
    });
    renderizarMatrizTabelaPeriodica(cat);
  };

  /** Molfile atual já interpretado (guardado para não reler a cada elemento da tabela). */
  function sdfAtualInterpretado() {
    if (!STATE.sdfCacheLocal) return null;
    if (!STATE._sdfInterpretado || STATE._sdfInterpretado.texto !== STATE.sdfCacheLocal) {
      STATE._sdfInterpretado = { texto: STATE.sdfCacheLocal, parsed: parseSDF_Simples(STATE.sdfCacheLocal) };
    }
    return STATE._sdfInterpretado.parsed;
  }

  function indiceAtomoAtivo() {
    const at = STATE.atomoAtivoInspecionado;
    if (!at) return -1;
    return at.index !== undefined ? at.index : (at.serial - 1);
  }

  /**
   * O átomo ativo comporta o elemento `elem`? Usa a SOMA DAS ORDENS de ligação
   * (C=O soma 2, não 1) e não o número de vizinhos (LAB-07). Sem o molfile,
   * recorre aos vizinhos do 3Dmol (subestima ordens múltiplas).
   */
  function avaliarSubstituicaoAtiva(elem) {
    const at = STATE.atomoAtivoInspecionado;
    if (!at) return null;
    const parsed = sdfAtualInterpretado();
    const idx = indiceAtomoAtivo();
    if (parsed && parsed.atoms[idx]) return Core.comportaSubstituicao(parsed, idx, elem.sym, elem.valencias);
    const n = at.bonds ? at.bonds.length : 0;
    const v = Core.avaliarValencia(elem.sym, 0, new Array(n).fill(1), elem.valencias);
    return { soma: v.soma, maxima: v.maxima, compativel: !v.excedida && v.maxima > 0 };
  }

  function renderizarMatrizTabelaPeriodica(filtroCat) {
    const matrix = document.getElementById('ptableMatrix');
    if (!matrix) return;
    LaiftDom.clear(matrix);

    const mkP = function (txt, r, c) {
      const el = document.createElement('div');
      el.className = 'ptable-tile ptable-placeholder';
      el.style.gridRow = r;
      el.style.gridColumn = c;
      el.textContent = txt;
      matrix.appendChild(el);
    };
    mkP('57-71', 6, 3);
    mkP('89-103', 7, 3);

    TABELA_PERIODICA.forEach(function (elem) {
      const pos = POSICOES_PTABLE[elem.sym];
      if (!pos) return;

      const tile = document.createElement('div');
      tile.className = 'ptable-tile cat-' + elem.cat;
      tile.style.gridRow = pos.r;
      tile.style.gridColumn = pos.c;

      const avTile = avaliarSubstituicaoAtiva(elem);
      if (avTile) tile.classList.add(avTile.compativel ? 'compatible' : 'incompatible');
      if (filtroCat !== 'todas' && elem.cat !== filtroCat) tile.style.opacity = '0.15';
      if (STATE.elementoPTableSelecionado && STATE.elementoPTableSelecionado.sym === elem.sym) {
        tile.classList.add('selected');
      }

      tile.onclick = function () { selecionarElementoNaTabela(elem, tile); };
      tile.title = elem.nome + ' (Z=' + elem.z + ')';
      tile.setAttribute('role', 'button');
      tile.setAttribute('tabindex', '0');
      tile.setAttribute('aria-label', elem.nome + ', número atômico ' + elem.z);
      tile.onkeydown = function (evt) {
        if (evt.key === 'Enter' || evt.key === ' ') { evt.preventDefault(); selecionarElementoNaTabela(elem, tile); }
      };

      const mt = elem.massa < 100 ? elem.massa.toFixed(1) : Math.round(elem.massa);
      setHtml(tile, html`<span class="ptable-z">${elem.z}</span><span class="ptable-sym">${elem.sym}</span><span class="ptable-mass">${mt}</span>`);

      matrix.appendChild(tile);
    });
  }

  function selecionarElementoNaTabela(elem, tileEl) {
    STATE.elementoPTableSelecionado = elem;
    document.querySelectorAll('.ptable-tile').forEach(function (t) { t.classList.remove('selected'); });
    if (tileEl) tileEl.classList.add('selected');

    const sidebar = document.getElementById('ptableDetailContent');
    if (!sidebar) return;

    let htmlVal = '', podeSubst = false;

    const avSel = avaliarSubstituicaoAtiva(elem);
    if (STATE.atomoAtivoInspecionado && avSel) {
      const valMax = Math.max.apply(null, elem.valencias);
      if (elem.sym === STATE.atomoAtivoInspecionado.elem) {
        htmlVal = html`<div class="ptable-valence-check valence-valid">ℹ️ Já é <strong>${elem.nome}</strong>.</div>`;
      } else if (valMax === 0) {
        htmlVal = html`<div class="ptable-valence-check valence-invalid">⚠️ Gás nobre — sem ligações covalentes estáveis.</div>`;
      } else if (!avSel.compativel) {
        htmlVal = html`<div class="ptable-valence-check valence-invalid">⚠️ <strong>Valência excedida:</strong> soma das ordens de ligação ${avSel.soma} &gt; ${avSel.maxima}.</div>`;
      } else {
        podeSubst = true;
        htmlVal = html`<div class="ptable-valence-check valence-valid">✅ <strong>Compatível:</strong> comporta soma de ligações ${avSel.soma}.</div>`;
      }
    } else {
      htmlVal = html`<div class="ptable-valence-check valence-idle">Clique em um átomo no 3D para ativar.</div>`;
    }

    let htmlDiagAdd = '';
    if (STATE.atomoAtivoInspecionado) htmlDiagAdd = renderizarDiagnosticoAdicao(elem);

    const acoes = STATE.atomoAtivoInspecionado
      ? html`<div class="ptable-action-buttons"><button type="button" class="btn-execute-atom-swap" data-action="executarSubstituicaoElementar" data-arg="${elem.sym}"${podeSubst ? '' : html` disabled`}>⚡ Substituir</button><button type="button" class="btn-execute-atom-add" data-action="executarAdicaoAtomo" data-arg="${elem.sym}">➕ Adicionar</button></div>${htmlDiagAdd}`
      : '';

    setHtml(sidebar, html`<div class="ptable-hero-card"><div class="ptable-hero-badge"><span class="hero-z">${elem.z}</span><span class="hero-sym">${elem.sym}</span></div><div class="ptable-hero-info"><span class="ptable-hero-name">${elem.nome}</span><span class="ptable-hero-family">${elem.cat.replace(/-/g, ' ')} • G${elem.grupo}</span></div></div><div class="ptable-params-list"><div class="ptable-param-row"><span>Z:</span><strong>${elem.z}</strong></div><div class="ptable-param-row"><span>Massa:</span><strong>${elem.massa} g/mol</strong></div><div class="ptable-param-row"><span>Eletroneg.:</span><strong>${elem.eletron || 'Inerte'}</strong></div><div class="ptable-param-row"><span>Raio:</span><strong>${elem.raio ? elem.raio + ' pm' : '--'}</strong></div><div class="ptable-param-row"><span>Valências:</span><strong>${elem.valencias.join(', ')}</strong></div></div><div class="ptable-pharma-box"><strong class="ptable-pharma-title">Química Medicinal:</strong>${elem.pharma}</div>${htmlVal}${acoes}`);
  }

  function renderizarDiagnosticoAdicao(elemAlvo) {
    if (!STATE.atomoAtivoInspecionado || !STATE.sdfCacheLocal) return '';
    const parsed = parseSDF_Simples(STATE.sdfCacheLocal);
    if (!parsed) return '';

    const parentIdx = STATE.atomoAtivoInspecionado.index !== undefined
      ? STATE.atomoAtivoInspecionado.index
      : (STATE.atomoAtivoInspecionado.serial - 1);

    const d = Core.diagnosticoAdicao(parsed, parentIdx, (TABELA_PERIODICA.find(function (e) { return e.sym === parsed.atoms[parentIdx].elem; }) || {}).valencias);
    if (!d) return '';

    const status = d.status === 'ok'
      ? html`<div class="diag-status diag-ok">✅ Adição direta possível.</div>`
      : d.status === 'remover_h'
        ? html`<div class="diag-status diag-warning">⚠️ Saturado — H será removido automaticamente.</div>`
        : html`<div class="diag-status diag-error">⚠️ Valência excedida: sem H para remover, a adição passa da valência usual.</div>`;
    return html`<div class="ptable-add-diagnostic"><div class="diag-row"><span>Conexões livres:</span><strong>${d.livres} (soma das ordens ${d.soma} de ${d.maxima})</strong></div>${status}</div>`;
  }
  // ››› FIM: PTABLE UI — matriz + dossiê + ações.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.6 — EDIT (Substituição e Adição) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.executarSubstituicaoElementar = async function (novoSimbolo) {
    console.log('[EDIT-SUB] ▶ Início substituição:', novoSimbolo);
    if (!(await podeGerarDerivados())) return;

    if (!STATE.atomoAtivoInspecionado) {
      console.warn('[EDIT-SUB] ❌ Nenhum átomo foi clicado antes');
      mostrarNotificacao('Clique em um átomo no 3D antes de substituir.', 'warning', 4000);
      return;
    }
    if (!STATE.compostoSelecionado) {
      console.warn('[EDIT-SUB] ❌ Nenhum composto selecionado');
      mostrarNotificacao('Selecione um composto no painel lateral.', 'warning', 4000);
      return;
    }
    if (!STATE.sdfCacheLocal) {
      console.warn('[EDIT-SUB] ❌ SDF não carregado');
      mostrarNotificacao('Estrutura 3D ainda não foi carregada. Aguarde.', 'warning', 4000);
      return;
    }

    const elemAntigo = STATE.atomoAtivoInspecionado.elem;
    const atomIdx = STATE.atomoAtivoInspecionado.index !== undefined
      ? STATE.atomoAtivoInspecionado.index
      : (STATE.atomoAtivoInspecionado.serial - 1);

    console.log('[EDIT-SUB] Átomo:', elemAntigo, '#', atomIdx + 1, '(idx:', atomIdx + ')');

    const linhas = STATE.sdfCacheLocal.split('\n');
    let linhaIdx = -1, contador = 0;
    for (let i = 4; i < linhas.length; i++) {
      const l = linhas[i];
      if (l.indexOf('M  END') >= 0 || l.indexOf('$$$$') >= 0) break;
      if (l.length >= 31) {
        if (contador === atomIdx) { linhaIdx = i; break; }
        contador++;
      }
    }

    if (linhaIdx === -1) {
      console.error('[EDIT-SUB] ❌ Linha do átomo não encontrada no SDF');
      mostrarNotificacao('Não foi possível localizar o átomo no arquivo 3D.', 'error', 4000);
      return;
    }

    const orig = linhas[linhaIdx];
    linhas[linhaIdx] = orig.substring(0, 31) + novoSimbolo.padEnd(3, ' ') + orig.substring(34);
    const novoSdf = linhas.join('\n');

    console.log('[EDIT-SUB] Linha original:  "' + orig.substring(31, 34) + '"');
    console.log('[EDIT-SUB] Linha modificada: "' + novoSimbolo + '"');

    let novoSmiles = null;
    let rdkit = null;

    try {
      rdkit = await carregarRDKitSobDemanda();
    } catch (e) {
      console.warn('[EDIT-SUB] RDKit load falhou:', e.message);
    }

    if (rdkit) {
      try {
        const mol = rdkit.get_mol(novoSdf);
        if (mol) {
          novoSmiles = mol.get_smiles();
          mol.delete();
          console.log('[EDIT-SUB] ✅ RDKit validou. SMILES:', novoSmiles);
        } else {
          console.warn('[EDIT-SUB] ⚠️ RDKit rejeitou a estrutura (mol=null)');
          mostrarNotificacao(
            'Substituição ' + elemAntigo + '→' + novoSimbolo + ' cria valência inválida.',
            'error', 5000
          );
          return;
        }
      } catch (e) {
        console.warn('[EDIT-SUB] RDKit exceção:', e.message);
      }
    }

    if (!novoSmiles) {
      console.warn('[EDIT-SUB] ⚠️ Sem validação RDKit — aceitando modificação não-validada');
      novoSmiles = 'EDIT_SUB_' + elemAntigo + '_' + novoSimbolo + '_' + Date.now();
      mostrarNotificacao('⚠️ Modificação aplicada sem validação (RDKit offline)', 'warning', 4000);
    }

    pushEdicaoSnapshot(STATE.compostoSelecionado, STATE.sdfCacheLocal, 'Sub ' + elemAntigo + '→' + novoSimbolo);

    const idD = 'sub_' + Date.now();
    const nomeD = STATE.compostoSelecionado.nome + ' (' + elemAntigo + '→' + novoSimbolo + ')';
    const novoComp = {
      id: idD, chaveOriginal: idD, nome: nomeD,
      formula: (Core.analisarSmiles(novoSmiles) || {}).formula || 'Mod. Atômica', molarMass: (Core.analisarSmiles(novoSmiles) || {}).massa || '--',
      smiles: novoSmiles, categoria: 'custom', pubchemQuery: nomeD,
      sdfModificado: novoSdf
    };

    console.log('[EDIT-SUB] Criado composto:', nomeD);

    STATE.compostosIndexados.unshift(novoComp);
    STATE.compostosFiltrados.unshift(novoComp);
    renderizarListaCompostos(true);
    selecionarCompostoStudio(novoComp);

    window.fecharTabelaPeriodica();
    window.fecharInspectorAtomo();

    console.log('[EDIT-SUB] ✅ Concluído');
    mostrarNotificacao('✅ ' + nomeD, 'success', 3500);
  };

  window.executarAdicaoAtomo = async function (novoSimbolo) {
    console.log('[EDIT-ADD] ▶ Início adição:', novoSimbolo);
    if (!(await podeGerarDerivados())) return;

    if (!STATE.atomoAtivoInspecionado) {
      console.warn('[EDIT-ADD] ❌ Nenhum átomo foi clicado antes');
      mostrarNotificacao('Clique em um átomo no 3D antes de adicionar.', 'warning', 4000);
      return;
    }
    if (!STATE.compostoSelecionado) {
      console.warn('[EDIT-ADD] ❌ Nenhum composto selecionado');
      mostrarNotificacao('Selecione um composto no painel lateral.', 'warning', 4000);
      return;
    }
    if (!STATE.sdfCacheLocal) {
      console.warn('[EDIT-ADD] ❌ SDF não carregado');
      mostrarNotificacao('Estrutura 3D ainda não foi carregada. Aguarde.', 'warning', 4000);
      return;
    }

    const parsed = parseSDF_Simples(STATE.sdfCacheLocal);
    if (!parsed) {
      console.error('[EDIT-ADD] ❌ SDF inválido');
      mostrarNotificacao('Não foi possível interpretar o arquivo 3D.', 'error', 4000);
      return;
    }

    const parentIdx = STATE.atomoAtivoInspecionado.index !== undefined
      ? STATE.atomoAtivoInspecionado.index
      : (STATE.atomoAtivoInspecionado.serial - 1);

    if (parentIdx < 0 || parentIdx >= parsed.atoms.length) {
      console.error('[EDIT-ADD] ❌ Índice atômico inválido:', parentIdx);
      mostrarNotificacao('Índice do átomo âncora inválido.', 'error', 4000);
      return;
    }

    const parent = parsed.atoms[parentIdx];
    const eP = TABELA_PERIODICA.find(function (e) { return e.sym === parent.elem; });
    // Valência pela SOMA DAS ORDENS de ligação (LAB-07), não pelo número de vizinhos.
    const diagAdd = Core.diagnosticoAdicao(parsed, parentIdx, eP ? eP.valencias : null);
    const valP = diagAdd.maxima;
    const eN = TABELA_PERIODICA.find(function (e) { return e.sym === novoSimbolo; });

    if (!eN) {
      console.error('[EDIT-ADD] ❌ Elemento inválido:', novoSimbolo);
      mostrarNotificacao('Elemento desconhecido.', 'error');
      return;
    }

    console.log('[EDIT-ADD] Pai:', parent.elem, '#', parentIdx + 1,
                '| Valência máx:', valP,
                '| Novo:', novoSimbolo);

    const bondsP = parsed.bonds.filter(function (b) {
      return b.a1 === parentIdx + 1 || b.a2 === parentIdx + 1;
    });
    const somaLig = diagAdd.soma;

    let acao = 'direto';
    let hIdxRem = -1;
    let instavel = false;

    if (diagAdd.livres < 1) {
      for (let i = 0; i < bondsP.length; i++) {
        const b = bondsP[i];
        const vIdx = (b.a1 === parentIdx + 1) ? (b.a2 - 1) : (b.a1 - 1);
        if (parsed.atoms[vIdx] && parsed.atoms[vIdx].elem === 'H') { hIdxRem = vIdx; break; }
      }

      if (hIdxRem >= 0) {
        acao = 'remover_h';
        console.log('[EDIT-ADD] Pai saturado, H#' + hIdxRem + ' será removido');
      } else {
        const msg =
          '⚠️ ADIÇÃO GERA ESTRUTURA INSTÁVEL\n\n' +
          'Átomo âncora: ' + parent.elem + '#' + (parentIdx + 1) + '\n' +
          'Soma das ordens de ligação: ' + somaLig + ' (valência usual máxima: ' + valP + ')\n' +
          'Hidrogênios disponíveis: 0\n\n' +
          'Adicionar ' + novoSimbolo + ' deixará o átomo com valência excedida.\n\n' +
          'Deseja continuar?';
        if (!(await window.LaiftDialog.confirm(msg, { title: 'Adição gera valência excedida', okLabel: 'Continuar' }))) {
          console.log('[EDIT-ADD] Usuário cancelou');
          mostrarNotificacao('Adição cancelada.', 'info');
          return;
        }
        acao = 'forcar_instavel';
        instavel = true;
        console.log('[EDIT-ADD] Modo forçado instável');
      }
    }

    let atoms = parsed.atoms.map(function (a) { return Object.assign({}, a); });
    let bonds = parsed.bonds.map(function (b) { return Object.assign({}, b); });

    if (acao === 'remover_h' && hIdxRem >= 0) {
      atoms.splice(hIdxRem, 1);
      bonds = bonds
        .filter(function (b) { return (b.a1 - 1) !== hIdxRem && (b.a2 - 1) !== hIdxRem; })
        .map(function (b) {
          return Object.assign({}, b, {
            a1: (b.a1 - 1) > hIdxRem ? b.a1 - 1 : b.a1,
            a2: (b.a2 - 1) > hIdxRem ? b.a2 - 1 : b.a2
          });
        });
    }

    const pIdxFinal = (acao === 'remover_h' && hIdxRem >= 0 && parentIdx > hIdxRem)
      ? parentIdx - 1 : parentIdx;
    const parentFinal = atoms[pIdxFinal];

    if (!parentFinal) {
      console.error('[EDIT-ADD] ❌ Átomo pai desapareceu após remoção de H');
      mostrarNotificacao('Erro interno: âncora perdida.', 'error');
      return;
    }

    const bPF = bonds.filter(function (b) {
      return b.a1 === pIdxFinal + 1 || b.a2 === pIdxFinal + 1;
    });
    const viz = bPF.map(function (b) {
      const vIdx = (b.a1 === pIdxFinal + 1) ? (b.a2 - 1) : (b.a1 - 1);
      return atoms[vIdx];
    }).filter(Boolean);

    const posNova = calcularPosicaoNovoAtomo(parentFinal, viz);

    atoms.push({ x: posNova.x, y: posNova.y, z: posNova.z, elem: novoSimbolo });
    bonds.push({ a1: pIdxFinal + 1, a2: atoms.length, tipo: 1 });

    const novoSdf = reconstruirSDF(parsed, atoms, bonds, instavel);

    console.log('[EDIT-ADD] SDF reconstruído. Átomos:', atoms.length, '| Ligações:', bonds.length);

    let novoSmiles = null;
    let rdkit = null;

    try {
      rdkit = await carregarRDKitSobDemanda();
    } catch (e) {
      console.warn('[EDIT-ADD] RDKit load falhou:', e.message);
    }

    if (rdkit) {
      try {
        const m = rdkit.get_mol(novoSdf);
        if (m) {
          novoSmiles = m.get_smiles();
          m.delete();
          console.log('[EDIT-ADD] ✅ RDKit validou. SMILES:', novoSmiles);
        } else {
          console.warn('[EDIT-ADD] ⚠️ RDKit rejeitou estrutura');
          if (!instavel) {
            mostrarNotificacao('Estrutura inválida após adição.', 'error', 4000);
            return;
          }
        }
      } catch (e) {
        console.warn('[EDIT-ADD] RDKit exceção:', e.message);
      }
    }

    if (!novoSmiles && !instavel) {
      console.warn('[EDIT-ADD] ⚠️ Sem SMILES válido — usando placeholder');
      novoSmiles = 'EDIT_ADD_' + novoSimbolo + '_' + Date.now();
    }
    if (!novoSmiles && instavel) {
      novoSmiles = 'RADICAL_' + novoSimbolo + '_' + Date.now();
    }

    pushEdicaoSnapshot(STATE.compostoSelecionado, STATE.sdfCacheLocal, 'Add ' + novoSimbolo);

    const idD = 'add_' + Date.now();
    const suf = instavel ? ' ⚠️ INSTÁVEL' : '';
    const nomeD = STATE.compostoSelecionado.nome + ' + ' + novoSimbolo + suf;

    const novoComp = {
      id: idD, chaveOriginal: idD, nome: nomeD,
      formula: (Core.analisarSmiles(novoSmiles) || {}).formula || 'Adição Atômica', molarMass: (Core.analisarSmiles(novoSmiles) || {}).massa || '--',
      smiles: novoSmiles, categoria: 'custom', pubchemQuery: nomeD,
      unstable: instavel,
      sdfModificado: novoSdf
    };

    console.log('[EDIT-ADD] Criado composto:', nomeD);

    STATE.compostosIndexados.unshift(novoComp);
    STATE.compostosFiltrados.unshift(novoComp);
    renderizarListaCompostos(true);
    selecionarCompostoStudio(novoComp);

    window.fecharTabelaPeriodica();
    window.fecharInspectorAtomo();

    if (instavel) {
      console.log('[EDIT-ADD] ✅ Concluído (instável)');
      mostrarNotificacao('⚠️ Instável: ' + nomeD, 'warning', 5000);
    } else {
      console.log('[EDIT-ADD] ✅ Concluído');
      mostrarNotificacao('✅ Adicionado: ' + nomeD, 'success');
    }
  };
  // ››› FIM: EDIT — substituição + adição com logging completo.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.7 — BIO-UI (Bioisosterismo) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.abrirPainelBioisosterismo = async function () {
    const modal = document.getElementById('bioisostereModal');
    const body = document.getElementById('bioisostereModalBody');
    if (!modal || !body) return;

    if (!STATE.compostoSelecionado || !STATE.compostoSelecionado.smiles || STATE.compostoSelecionado.smiles === '--') {
      setHtml(body, MSG_VAZIA('Selecione uma molécula.'));
      modal.style.display = 'flex';
      return;
    }

    const smiles = STATE.compostoSelecionado.smiles;
    const nome = STATE.compostoSelecionado.nome;
    modal.style.display = 'flex';
    setHtml(body, MSG_VAZIA('Verificando a molécula...'));
    if (!(await podeGerarDerivados())) {
      setHtml(body, MSG_VAZIA('A Guia não gera análogos desta molécula. A ficha de estudo segue disponível.'));
      return;
    }
    setHtml(body, MSG_VAZIA('Analisando grupos funcionais...'));

    // Cada transformação é aplicada de verdade (reação estrutural + sanitização)
    // para saber se é segura; as que não puderem ser aplicadas ficam desativadas.
    const rdkit = await carregarRDKitSobDemanda();
    if (!rdkit) {
      setHtml(body, MSG_VAZIA('O bioisosterismo exige o RDKit, que não está disponível agora.', 'error'));
      return;
    }
    if (STATE.compostoSelecionado.smiles !== smiles) return;
    const avaliadas = REACOES_BIOISOSTERISMO.map(function (rx) {
      return { rx: rx, res: Core.aplicarBioisosterismo(rdkit, smiles, rx.id) };
    });
    const disp = avaliadas.filter(function (x) { return x.res.ok; });

    const chips = disp.length > 0
      ? Array.from(new Set(disp.map(function (x) { return x.rx.esquema.split(' ➔ ')[0]; })))
          .map(function (t) { return html`<span class="bio-group-chip">${t}</span>`; })
      : html`<span class="studio-inline-error">Nenhuma transformação segura para esta molécula.</span>`;

    const cards = avaliadas.map(function (x) {
      const rx = x.rx;
      const botao = x.res.ok
        ? html`<button type="button" class="btn-apply-transform" data-action="executarTransformacaoBioisosterica" data-arg="${rx.id}">Gerar análogo (in silico)</button>`
        : html`<button type="button" class="btn-apply-transform" disabled aria-disabled="true">Indisponível</button><p class="bio-card-desc">${x.res.motivo}</p>`;
      return html`<div class="bio-transform-card"><div class="bio-card-top"><span class="bio-card-name">${rx.nome}</span><span class="bio-card-scheme">${rx.esquema}</span><span class="cadd-badge badge-warning bio-card-tag">${rx.tag}</span><p class="bio-card-desc">${rx.descricao}</p></div>${botao}</div>`;
    });

    setHtml(body, html`<div class="bio-detected-groups-panel"><span class="bio-detected-title">Molécula: <strong class="studio-accent-text">${nome}</strong></span><div class="studio-smiles-line">${smiles}</div><div class="bio-groups-chips">${chips}</div></div><div id="bioComparisonArea"></div><h4 class="studio-section-title">Transformações:</h4><div class="bio-transforms-grid">${cards}</div>`);
  };

  window.selecionarSimilarPorId = function (id) {
    const comp = STATE.compostosIndexados.find(function (c) { return String(c.id) === String(id); });
    if (comp) window.selecionarCompostoStudio(comp);
    if (typeof window.fecharSimilaridade === 'function') window.fecharSimilaridade();
  };

  window.fecharPainelBioisosterismo = function () {
    const m = document.getElementById('bioisostereModal');
    if (m) m.style.display = 'none';
  };

  window.executarTransformacaoBioisosterica = async function (idReacao) {
    if (!STATE.compostoSelecionado) return;
    const rx = REACOES_BIOISOSTERISMO.find(function (r) { return r.id === idReacao; });
    if (!rx) return;

    if (!(await podeGerarDerivados())) return;
    const sO = STATE.compostoSelecionado.smiles;
    const rdkit = await carregarRDKitSobDemanda();
    if (!rdkit) { mostrarNotificacao('O bioisosterismo exige o RDKit.', 'error'); return; }
    const aplicado = Core.aplicarBioisosterismo(rdkit, sO, rx.id);
    if (!aplicado.ok) { mostrarNotificacao('Transformação não aplicada: ' + aplicado.motivo, 'error'); return; }
    const nS = aplicado.smiles;

    const pA = await calcularPropriedadesMoleculares(sO, parseFloat(STATE.compostoSelecionado.molarMass));
    const pD = await calcularPropriedadesMoleculares(nS, 0);
    const area = document.getElementById('bioComparisonArea');

    if (area && pA && pD) {
      const dMW = pD.mw - pA.mw;
      const dLogP = pD.logp - pA.logp;
      const dTPSA = pD.tpsa - pA.tpsa;

      // Os argumentos vão como JSON em data-args (antes eram colados num
      // onclick; um apóstrofo no SMILES/nome quebrava o atributo).
      const argsInjetar = JSON.stringify([rx.nome, nS, Number(pD.mw.toFixed(2))]);
      const cabecalho = html`<div class="bio-comparison-container"><div class="bio-comparison-header"><span class="bio-comparison-title">✨ ${rx.nome}</span><button type="button" class="studio-btn btn-action-transfer" data-action="adicionarDerivadoAoCatalogo" data-args="${argsInjetar}">📥 Injetar</button></div>`;
      const tabela = html`<table class="delta-table"><thead><tr><th>Propriedade</th><th>Original</th><th>Derivado</th><th>Δ</th><th>Impacto</th></tr></thead><tbody><tr><td><strong>Massa</strong></td><td>${pA.mw.toFixed(1)}</td><td>${pD.mw.toFixed(1)}</td><td>${(dMW >= 0 ? '+' : '') + dMW.toFixed(1)}</td><td>${pD.mw <= 500 ? '✅ Ro5' : '⚠️'}</td></tr><tr><td><strong>LogP</strong></td><td>${pA.logp.toFixed(2)}</td><td>${pD.logp.toFixed(2)}</td><td class="${dLogP > 0 ? 'delta-pos' : 'delta-neg'}">${(dLogP >= 0 ? '+' : '') + dLogP.toFixed(2)}</td><td>${dLogP > 0 ? 'Mais lipofílico' : 'Mais hidrofílico'}</td></tr><tr><td><strong>TPSA</strong></td><td>${pA.tpsa.toFixed(1)}</td><td>${pD.tpsa.toFixed(1)}</td><td class="${dTPSA < 0 ? 'delta-good' : 'delta-neg'}">${(dTPSA >= 0 ? '+' : '') + dTPSA.toFixed(1)}</td><td>${pD.tpsa <= 140 ? '✅ Oral' : '⚠️'}</td></tr></tbody></table></div>`;
      // Os dois pedaços se completam (a <div> abre no primeiro e fecha no segundo).
      setHtml(area, html`${cabecalho}${tabela}`);
    }
  };

  window.adicionarDerivadoAoCatalogo = function (nomeT, nS, nMW) {
    if (!STATE.compostoSelecionado) return;
    const idU = 'deriv_' + Date.now();
    const nomeD = STATE.compostoSelecionado.nome + ' [' + nomeT + ']';
    const nc = {
      id: idU, chaveOriginal: idU, nome: nomeD,
      formula: (Core.analisarSmiles(nS) || {}).formula || '--', molarMass: nMW,
      smiles: nS, categoria: 'custom', pubchemQuery: nomeD
    };
    STATE.compostosIndexados.unshift(nc);
    STATE.compostosFiltrados.unshift(nc);
    renderizarListaCompostos(true);
    selecionarCompostoStudio(nc);
    window.fecharPainelBioisosterismo();
    mostrarNotificacao('Análogo adicionado.', 'success');
  };
  // ››› FIM: BIO-UI — painel + transformações + injeção.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.8 — ANALYSIS-UI ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.abrirSimilaridade = async function () {
    const modal = document.getElementById('similarityModal');
    const body = document.getElementById('similarityModalBody');
    const sub = document.getElementById('similaritySubHeader');
    if (!modal || !body) return;

    if (!STATE.compostoSelecionado || !STATE.compostoSelecionado.smiles) {
      mostrarNotificacao('Selecione uma molécula.', 'error');
      return;
    }

    modal.style.display = 'flex';
    setHtml(body, MSG_VAZIA('Calculando fingerprints...'));
    if (sub) sub.textContent = 'Alvo: ' + STATE.compostoSelecionado.nome;

    const rdkit = await carregarRDKitSobDemanda();
    if (!rdkit) {
      setHtml(body, MSG_VAZIA(window.LAIFT_RDKIT_BLOQUEADO_PELA_CSP
        ? 'Similaridade estrutural indisponível: exige o RDKit, desativado pela política de segurança desta página.'
        : 'RDKit indisponível.', 'error'));
      return;
    }

    const alvoSmiles = extrairSmilesPrincipal(STATE.compostoSelecionado.smiles);
    if (!alvoSmiles) {
      setHtml(body, MSG_VAZIA('SMILES inválido.', 'error'));
      return;
    }

    const alvoMol = rdkit.get_mol(alvoSmiles);
    if (!alvoMol) {
      setHtml(body, MSG_VAZIA('SMILES inválido.', 'error'));
      return;
    }

    let alvoFp = null;
    try { alvoFp = alvoMol.get_morgan_fp(); } catch (e) {}
    alvoMol.delete();

    if (!alvoFp) {
      setHtml(body, MSG_VAZIA('Fingerprint não calculável.', 'error'));
      return;
    }

    const res = [];
    for (let i = 0; i < STATE.compostosIndexados.length; i++) {
      const comp = STATE.compostosIndexados[i];
      const sL = extrairSmilesPrincipal(comp.smiles);
      if (!sL) continue;
      if (comp.id === STATE.compostoSelecionado.id) continue;
      try {
        const m = rdkit.get_mol(sL);
        if (!m) continue;
        const fp = m.get_morgan_fp();
        m.delete();
        if (!fp) continue;
        const t = tanimotoBits(alvoFp, fp);
        if (t > 0.15) res.push({ comp: comp, t: t });
      } catch (e) {}
    }
    res.sort(function (a, b) { return b.t - a.t; });
    const top = res.slice(0, 20);

    if (top.length === 0) {
      setHtml(body, MSG_VAZIA('Sem compostos similares (Tanimoto > 0.15).'));
      return;
    }

    // Antes: onclick='...(JSON do composto)...' — um apóstrofo no nome de uma
    // molécula criada no Estúdio fechava o atributo e virava script (XSS).
    // Agora o item leva só o id e a ação é resolvida por data-action.
    const itens = top.map(function (r) {
      const sc = r.t > 0.7 ? 'score-high' : r.t > 0.4 ? 'score-mid' : 'score-low';
      return html`<div class="similarity-result-item" role="button" tabindex="0" data-action="selecionarSimilarPorId" data-arg="${r.comp.id}"><div class="similarity-score-badge ${sc}">${(r.t * 100).toFixed(0)}%</div><div><div class="similarity-result-name">${r.comp.nome}</div><div class="similarity-result-formula">${r.comp.formula}</div></div><div class="similarity-result-mass">${r.comp.molarMass !== '--' ? parseFloat(r.comp.molarMass).toFixed(1) + ' Da' : ''}</div></div>`;
    });
    setHtml(body, html`<div class="similarity-target-box"><div class="similarity-target-name">🎯 ${STATE.compostoSelecionado.nome}</div><div class="similarity-target-smiles">${STATE.compostoSelecionado.smiles}</div></div><div class="similarity-results-list">${itens}</div>`);
  };

  window.fecharSimilaridade = function () {
    const m = document.getElementById('similarityModal');
    if (m) m.style.display = 'none';
  };

  function tanimotoBits(a, b) {
    if (!a || !b) return 0;
    let inter = 0, uni = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      const x = a[i] | 0, y = b[i] | 0;
      inter += popcount(x & y);
      uni += popcount(x | y);
    }
    return uni === 0 ? 0 : inter / uni;
  }

  function popcount(x) {
    let c = 0;
    while (x) { x &= x - 1; c++; }
    return c;
  }

  window.extrairScaffoldAtual = async function () {
    if (!STATE.compostoSelecionado || !STATE.compostoSelecionado.smiles || STATE.compostoSelecionado.smiles === '--') {
      mostrarNotificacao('Selecione uma molécula.', 'error');
      return;
    }

    const rdkit = await carregarRDKitSobDemanda();
    if (!rdkit) { mostrarNotificacao('RDKit indisponível.', 'error'); return; }

    try {
      const smilesPrincipal = extrairSmilesPrincipal(STATE.compostoSelecionado.smiles);
      if (!smilesPrincipal) { mostrarNotificacao('SMILES inválido.', 'error'); return; }

      const mol = rdkit.get_mol(smilesPrincipal);
      if (!mol) { mostrarNotificacao('SMILES inválido.', 'error'); return; }

      let sc = null;
      if (typeof mol.get_murcko_scaffold === 'function') {
        try { sc = mol.get_murcko_scaffold(); } catch (e) {}
      }

      if (!sc || sc === '' || sc === smilesPrincipal) {
        try {
          const simplificado = smilesPrincipal
            .replace(/\(\[?OH?\]?\)/g, '')
            .replace(/\(\[?NH[0-9]?\]?\)/g, '')
            .replace(/\(=O\)/g, '')
            .replace(/\(\[?F,Cl,Br,I\]?\)/g, '');
          const m2 = rdkit.get_mol(simplificado);
          if (m2) { sc = m2.get_smiles(); m2.delete(); }
        } catch (e) {}
      }

      mol.delete();

      if (!sc || sc === '' || sc === smilesPrincipal) {
        mostrarNotificacao('Scaffold não extraível (molécula sem anel principal).', 'warning', 4000);
        return;
      }

      const idS = 'scaffold_' + Date.now();
      const nomeS = 'Scaffold de ' + STATE.compostoSelecionado.nome;
      const nc = {
        id: idS, chaveOriginal: idS, nome: nomeS,
        formula: 'Scaffold Murcko', molarMass: '--',
        smiles: sc, categoria: 'custom', pubchemQuery: nomeS
      };

      STATE.compostosIndexados.unshift(nc);
      STATE.compostosFiltrados.unshift(nc);
      renderizarListaCompostos(true);
      selecionarCompostoStudio(nc);
      mostrarNotificacao('✅ Scaffold: ' + sc, 'success');
    } catch (e) {
      console.error('[Scaffold]', e);
      mostrarNotificacao('Erro: ' + e.message, 'error');
    }
  };

  window.abrirComparacao = function () {
    const modal = document.getElementById('comparisonModal');
    const selA = document.getElementById('cmpSelectA');
    const selB = document.getElementById('cmpSelectB');
    if (!modal || !selA || !selB) return;

    const candidatos = STATE.compostosIndexados
      .filter(function (c) { return c.smiles && c.smiles !== '--'; })
      .slice(0, 500);
    [selA, selB].forEach(function (sel) {
      LaiftDom.clear(sel);
      candidatos.forEach(function (c) {
        sel.appendChild(LaiftDom.h('option', { value: String(c.id), text: c.nome + ' — ' + c.formula }));
      });
    });

    if (STATE.compostoSelecionado) selA.value = STATE.compostoSelecionado.id;
    if (STATE.compostosIndexados.length > 1) {
      const outro = STATE.compostosIndexados.find(function (c) {
        return c.id !== (STATE.compostoSelecionado ? STATE.compostoSelecionado.id : '') && c.smiles && c.smiles !== '--';
      });
      if (outro) selB.value = outro.id;
    }

    modal.style.display = 'flex';
    setHtml(document.getElementById('comparisonMetrics'), MSG_VAZIA('Clique em Comparar.'));
  };

  window.fecharComparacao = function () {
    const m = document.getElementById('comparisonModal');
    if (m) m.style.display = 'none';

    if (STATE.cmpViewerA) {
      try {
        pararRotacao3D(STATE.cmpViewerA);
        STATE.cmpViewerA.clear();
        WebGLManager.destruir('cmpA');
      } catch (e) {}
      STATE.cmpViewerA = null;
    }
    if (STATE.cmpViewerB) {
      try {
        pararRotacao3D(STATE.cmpViewerB);
        STATE.cmpViewerB.clear();
        WebGLManager.destruir('cmpB');
      } catch (e) {}
      STATE.cmpViewerB = null;
    }

    const va = document.getElementById('cmpViewerA');
    const vb = document.getElementById('cmpViewerB');
    LaiftDom.clear(va);
    LaiftDom.clear(vb);
  };

  window.executarComparacao = async function () {
    const idA = document.getElementById('cmpSelectA') ? document.getElementById('cmpSelectA').value : '';
    const idB = document.getElementById('cmpSelectB') ? document.getElementById('cmpSelectB').value : '';
    if (!idA || !idB || idA === idB) {
      mostrarNotificacao('Selecione compostos diferentes.', 'warning');
      return;
    }

    const cA = STATE.compostosIndexados.find(function (c) { return c.id === idA; });
    const cB = STATE.compostosIndexados.find(function (c) { return c.id === idB; });
    if (!cA || !cB) return;

    document.getElementById('cmpLabelA').textContent = cA.nome;
    document.getElementById('cmpLabelB').textContent = cB.nome;

    const sdfA = cA.sdfModificado || await resolverCoordenadas3D(cA.smiles, cA.pubchemQuery || cA.nome);
    const sdfB = cB.sdfModificado || await resolverCoordenadas3D(cB.smiles, cB.pubchemQuery || cB.nome);

    LaiftDom.clear(document.getElementById('cmpViewerA'));
    LaiftDom.clear(document.getElementById('cmpViewerB'));

    if (sdfA && window.$3Dmol) {
      STATE.cmpViewerA = $3Dmol.createViewer('cmpViewerA', { backgroundColor: '#020617' });
      WebGLManager.registrar(STATE.cmpViewerA, 'cmpA');
      STATE.cmpViewerA.addModel(sdfA, 'sdf');
      STATE.cmpViewerA.setStyle({}, { stick: { radius: 0.12 }, sphere: { scale: 0.22 } });
      STATE.cmpViewerA.zoomTo();
      STATE.cmpViewerA.render();
    }
    if (sdfB && window.$3Dmol) {
      STATE.cmpViewerB = $3Dmol.createViewer('cmpViewerB', { backgroundColor: '#020617' });
      WebGLManager.registrar(STATE.cmpViewerB, 'cmpB');
      STATE.cmpViewerB.addModel(sdfB, 'sdf');
      STATE.cmpViewerB.setStyle({}, { stick: { radius: 0.12 }, sphere: { scale: 0.22 } });
      STATE.cmpViewerB.zoomTo();
      STATE.cmpViewerB.render();
    }

    const pA = await calcularPropriedadesMoleculares(cA.smiles, parseFloat(cA.molarMass));
    const pB = await calcularPropriedadesMoleculares(cB.smiles, parseFloat(cB.molarMass));

    if (pA && pB) {
      const r = function (l, a, b, mm) {
        if (a === null || b === null) {
          return html`<tr><td>${l}</td><td>--</td><td>--</td><td>indisponível sem o RDKit</td></tr>`;
        }
        const d = b - a;
        const ok = mm ? d < 0 : d > 0;
        return html`<tr><td>${l}</td><td>${a.toFixed(2)}</td><td>${b.toFixed(2)}</td><td class="${ok ? 'cmp-delta-pos' : 'cmp-delta-neg'}">${(d >= 0 ? '+' : '') + d.toFixed(2)}</td></tr>`;
      };

      setHtml(document.getElementById('comparisonMetrics'), html`<table class="comparison-table"><thead><tr><th>Propriedade</th><th>${cA.nome}</th><th>${cB.nome}</th><th>Δ</th></tr></thead><tbody>${[
        r('Massa', pA.mw, pB.mw, true),
        r('LogP', pA.logp, pB.logp, false),
        r('TPSA', pA.tpsa, pB.tpsa, true),
        r('HBD', pA.hbd, pB.hbd, true),
        r('HBA', pA.hba, pB.hba, true),
        r('RotB', pA.rotb, pB.rotb, true)
      ]}</tbody></table>`);
    }
  };

  window.exportarCSVFiltrados = function () {
    if (STATE.compostosFiltrados.length === 0) {
      mostrarNotificacao('Sem compostos.', 'error');
      return;
    }
    const L = ['Nome,Formula,Massa,SMILES,Categoria,Instavel'];
    STATE.compostosFiltrados.forEach(function (c) {
      L.push([
        '"' + (c.nome || '').replace(/"/g, '""') + '"',
        c.formula || '',
        c.molarMass || '',
        '"' + (c.smiles || '').replace(/"/g, '""') + '"',
        c.categoria || '',
        c.unstable ? 'SIM' : 'NAO'
      ].join(','));
    });
    const blob = new Blob(['\ufeff' + L.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laift_' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    URL.revokeObjectURL(url);
    mostrarNotificacao(STATE.compostosFiltrados.length + ' exportados.', 'success');
  };

  window.abrirModalCADD = function () {
    if (!STATE.caddSolicitado && STATE.compostoSelecionado) {
      STATE.caddSolicitado = true;
      const c = STATE.compostoSelecionado;
      avaliarQuimiometriaCompleta(c.smiles, parseFloat(c.molarMass), c.nome).then(window.abrirModalCADD);
      return;
    }
    const modal = document.getElementById('caddModal');
    const body = document.getElementById('caddModalBody');
    const title = document.getElementById('caddModalTitle');
    const sub = document.getElementById('caddModalSubtitle');
    if (!modal || !body) return;

    if (!STATE.ultimoDossieCADD) {
      setHtml(body, MSG_VAZIA('Selecione um composto.'));
      modal.style.display = 'flex';
      return;
    }

    const d = STATE.ultimoDossieCADD;
    if (title) title.textContent = '📊 ' + d.nome;
    if (sub) sub.textContent = 'SMILES: ' + d.smiles;

    if (d._semDescritores) {
      setHtml(body, html`<div class="cadd-cards-grid"><div class="cadd-card"><div class="cadd-card-title-row"><span class="cadd-card-title">Massa molar</span></div><div class="cadd-param-list"><div class="cadd-param-item"><span>MW:</span><strong>${d.mw.toFixed(2)}</strong></div>${d.heavyAtoms !== null ? html`<div class="cadd-param-item"><span>Átomos pesados:</span><strong>${d.heavyAtoms}</strong></div>` : ''}</div></div><div class="cadd-card"><div class="cadd-card-title-row"><span class="cadd-card-title">Descritores</span></div><div class="studio-empty-msg is-error">logP, TPSA, doadores e aceptores de hidrogênio, Lipinski, Veber, Ghose e alertas estruturais dependem do RDKit, que não está disponível agora. Nenhum valor foi estimado.</div></div></div>`);
      modal.style.display = 'flex';
      anexarCrossReferencesCADD(); // os identificadores cruzados não dependem do RDKit
      return;
    }

    const lipBadge = d.falhasLipinski.length === 0 ? 'badge-approved' : d.falhasLipinski.length === 1 ? 'badge-warning' : 'badge-rejected';
    const viol = function (cond) { return cond ? 'violated' : ''; };
    const alertas = d.alertasEstruturais.length === 0
      ? html`<div class="pains-clean-box">✅ Nenhum alerta estrutural encontrado.</div>`
      : html`<div class="pains-alert-box"><strong>Grupos a observar:</strong>${d.alertasEstruturais.map(function (a) { return html`<br>• ${a.nome}: ${a.risco}`; })}</div>`;

    setHtml(body, html`<div class="cadd-cards-grid">
      <div class="cadd-card">
        <div class="cadd-card-title-row"><span class="cadd-card-title">💊 Lipinski</span><span class="cadd-badge ${lipBadge}">${d.falhasLipinski.length === 0 ? 'Conforme' : d.falhasLipinski.length + ' Viol.'}</span></div>
        <div class="cadd-param-list">
          <div class="cadd-param-item ${viol(d.mw > 500)}"><span>MW:</span><strong>${d.mw.toFixed(2)}</strong></div>
          <div class="cadd-param-item ${viol(d.logp > 5)}"><span>LogP:</span><strong>${d.logp.toFixed(2)}</strong></div>
          <div class="cadd-param-item ${viol(d.hbd > 5)}"><span>HBD:</span><strong>${d.hbd}</strong></div>
          <div class="cadd-param-item ${viol(d.hba > 10)}"><span>HBA:</span><strong>${d.hba}</strong></div>
        </div>
      </div>
      <div class="cadd-card">
        <div class="cadd-card-title-row"><span class="cadd-card-title">🔬 Veber</span><span class="cadd-badge ${d.falhasVeber.length === 0 ? 'badge-approved' : 'badge-rejected'}">${d.falhasVeber.length === 0 ? 'OK' : 'Baixa'}</span></div>
        <div class="cadd-param-list">
          <div class="cadd-param-item ${viol(d.rotb > 10)}"><span>RotB:</span><strong>${d.rotb}</strong></div>
          <div class="cadd-param-item ${viol(d.tpsa > 140)}"><span>TPSA:</span><strong>${d.tpsa.toFixed(1)}</strong></div>
          <div class="cadd-param-item"><span>Fsp³:</span><strong>${d.csp3.toFixed(2)}</strong></div>
        </div>
      </div>
      <div class="cadd-card">
        <div class="cadd-card-title-row"><span class="cadd-card-title">📐 Ghose</span><span class="cadd-badge ${d.falhasGhose.length === 0 ? 'badge-approved' : 'badge-rejected'}">${d.falhasGhose.length === 0 ? 'OK' : d.falhasGhose.length + ' Viol.'}</span></div>
        <div class="cadd-param-list">
          <div class="cadd-param-item"><span>MR:</span><strong>${d.mr.toFixed(1)}</strong></div>
          <div class="cadd-param-item"><span>Átomos:</span><strong>${d.totalAtoms}</strong></div>
        </div>
      </div>
      <div class="cadd-card">
        <div class="cadd-card-title-row"><span class="cadd-card-title">⚠️ Alertas estruturais</span><span class="cadd-badge ${d.alertasEstruturais.length === 0 ? 'badge-approved' : 'badge-rejected'}">${d.alertasEstruturais.length === 0 ? 'Nenhum' : d.alertasEstruturais.length + ' alerta(s)'}</span></div>
        ${alertas}
      </div>
    </div>`);

    modal.style.display = 'flex';
    anexarCrossReferencesCADD();
  };

  window.fecharModalCADD = function () {
    const m = document.getElementById('caddModal');
    if (m) m.style.display = 'none';
  };
  // ››› FIM: ANALYSIS-UI — Tanimoto + Scaffold + Comparação + CADD + CSV.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.9 — RENDER ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  function validarConteudoSDF(sdf) {
    if (!sdf || typeof sdf !== 'string') return false;
    if (sdf.indexOf('<!DOCTYPE') >= 0 || sdf.indexOf('<html') >= 0) return false;
    if (sdf.indexOf('<') === 0) return false;
    if (sdf.length < 50) return false;
    if (sdf.indexOf('$$$$') < 0 && sdf.indexOf('M  END') < 0) return false;

    var linhas = sdf.split('\n');
    if (linhas.length < 4) return false;
    var countsLine = linhas[3] || '';
    var numAtoms = parseInt(countsLine.substring(0, 3).trim(), 10);
    if (isNaN(numAtoms) || numAtoms <= 0) return false;

    return true;
  }

  function gerarSDFMonoatomico(simbolo) {
    const s = simbolo.replace(/\[|\]|\+|\-/g, '').trim();
    return '\n  LAIFT-MONOATOMIC\n\n  1  0  0  0  0  0  0  0  0  0999 V2000\n' +
      '    0.0000    0.0000    0.0000 ' + s.padEnd(3, ' ') + ' 0  0  0  0  0  0  0  0  0  0  0  0\n' +
      'M  END\n$$$$\n';
  }

  async function resolverCoordenadas3D(smiles, termoBusca) {
    if (STATE.compostoSelecionado && STATE.compostoSelecionado.sdfModificado &&
        validarConteudoSDF(STATE.compostoSelecionado.sdfModificado)) {
      return STATE.compostoSelecionado.sdfModificado;
    }

    // Catálogo ampliado: confôrmero 3D do PubChem guardado no pacote local (funciona sem internet depois de aberto).
    const idCatalogo = STATE.compostoSelecionado && STATE.compostoSelecionado.catalogoId;
    if (idCatalogo && window.LabCatalogo) {
      try {
        const sdfCat = await window.LabCatalogo.obterSdf3d(idCatalogo, STATE.compostoSelecionado.nome);
        if (sdfCat && validarConteudoSDF(sdfCat)) return sdfCat;
      } catch (e) { /* sem o pacote: segue a cadeia OCL → RDKit → PubChem */ }
    }

    if (!smiles && !termoBusca) return null;

    if (smiles && smiles.charAt(0) === '[' && smiles.charAt(smiles.length - 1) === ']' && smiles.length <= 6) {
      return gerarSDFMonoatomico(smiles);
    }

    if (smiles && smiles.indexOf('RADICAL_') === 0) return null;

    if (typeof LabStorageEngine !== 'undefined' && typeof LabStorageEngine.obterCompostoLocal === 'function') {
      try {
        const cache = await LabStorageEngine.obterCompostoLocal(smiles || termoBusca);
        if (cache && validarConteudoSDF(cache.sdf)) return cache.sdf;
      } catch (e) {}
    }

    const sL = extrairSmilesPrincipal(smiles);

    if (sL) {
      try {
        exibirStatusRDKit(true, 'Gerando 3D local (OCL)...');
        const sdf = await gerar3DComOCL(sL);
        exibirStatusRDKit(false);
        if (sdf && validarConteudoSDF(sdf)) {
          salvarEmCache(sL, termoBusca, sdf);
          return sdf;
        }
      } catch (e) {
        console.warn('[OCL] Falha:', e.message);
      }
    }

    if (sL && sL.charAt(0) !== '[') {
      const rdkit = await carregarRDKitSobDemanda();
      if (rdkit) {
        try {
          exibirStatusRDKit(true, 'RDKit ETKDG...');
          const mol = rdkit.get_mol(sL);
          if (mol) {
            try { mol.add_hs(); } catch (e) {}
            if (typeof mol.embed_mol === 'function' && mol.embed_mol() >= 0) {
              const sdf = mol.to_sdf();
              mol.delete();
              exibirStatusRDKit(false);
              if (validarConteudoSDF(sdf)) { salvarEmCache(sL, termoBusca, sdf); return sdf; }
            } else {
              mol.delete();
            }
          }
        } catch (e) {
          console.warn('[RDKit] ETKDG falhou:', e.message);
        }
      }
      exibirStatusRDKit(false);
    }

    if (sL && sL.charAt(0) !== '[') {
      try {
        exibirStatusRDKit(true, 'PubChem 3D (SMILES)...');
        const res = await fetch(
          'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/' +
          encodeURIComponent(sL) + '/SDF?record_type=3d'
        );
        if (res.ok) {
          const sdf = await res.text();
          exibirStatusRDKit(false);
          if (validarConteudoSDF(sdf)) { salvarEmCache(sL, termoBusca, sdf); return sdf; }
        } else {
          exibirStatusRDKit(false);
        }
      } catch (e) {}
    }

    if (sL && sL !== '--') {
      try {
        exibirStatusRDKit(true, 'CACTUS NIH...');
        const res = await fetch(
          'https://cactus.nci.nih.gov/chemical/structure/' +
          encodeURIComponent(sL) + '/file?format=sdf'
        );
        if (res.ok) {
          const sdf = await res.text();
          exibirStatusRDKit(false);
          if (validarConteudoSDF(sdf)) { salvarEmCache(sL, termoBusca, sdf); return sdf; }
        } else {
          exibirStatusRDKit(false);
        }
      } catch (e) {}
    }

    const nomeEhIngles = termoBusca &&
      termoBusca !== '--' &&
      termoBusca.indexOf('Scaffold') !== 0 &&
      termoBusca.length > 2 &&
      !/[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(termoBusca) &&
      !/\b(acido|ácido|cloreto|sodio|sódio|etila|metila|anidrido|hidroxido|hidróxido)\b/i.test(termoBusca);

    if (nomeEhIngles) {
      try {
        exibirStatusRDKit(true, 'PubChem 3D (nome EN)...');
        const res = await fetch(
          'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/' +
          encodeURIComponent(termoBusca.trim()) + '/SDF?record_type=3d'
        );
        if (res.ok) {
          const sdf = await res.text();
          exibirStatusRDKit(false);
          if (validarConteudoSDF(sdf)) { salvarEmCache(smiles || termoBusca, termoBusca, sdf); return sdf; }
        } else {
          exibirStatusRDKit(false);
        }
      } catch (e) {}
    }

    exibirStatusRDKit(false);
    return null;
  }

  function salvarEmCache(smiles, nome, sdf) {
    if (typeof LabStorageEngine !== 'undefined' && typeof LabStorageEngine.salvarCompostoLocal === 'function') {
      try { LabStorageEngine.salvarCompostoLocal(smiles || nome, { sdf: sdf, nome: nome }); } catch (e) {}
    }
  }

  /**
   * ✅ v4.5 OTIMIZADO: CADD com debounce de 300ms
   */
  async function carregarEstruturaNoStudio(comp) {
    if (!comp) return;

    window.fecharInspectorAtomo();
    const wm = document.getElementById('studioWatermark');
    if (wm) wm.style.display = 'none';

    document.getElementById('studioMolNome').textContent = comp.nome;
    document.getElementById('studioMolFormula').textContent = comp.formula;
    document.getElementById('studioMolMassa').textContent = comp.molarMass !== '--'
      ? parseFloat(comp.molarMass).toFixed(2) + ' g/mol'
      : '--';
    const btnBench = document.getElementById('btnCarregarNaBancada');
    if (btnBench) btnBench.style.display = 'inline-flex';

    atualizarBotaoFavorito();
    desenharEstrutura2DStudio(comp.smiles, comp.nome);

    // ✅ v4.5 — CADD com debounce (evita chamadas RDKit em troca rápida)
    clearTimeout(_caddTimer);
    _caddTimer = setTimeout(function () {
      avaliarQuimiometriaCompleta(comp.smiles, parseFloat(comp.molarMass), comp.nome);
    }, 300);

    // ✅ v4.6 — InChIKey em segundo plano (não bloqueia a UI): alimenta o
    // cross-reference do UniChem quando o dossiê CADD for aberto.
    resolverInChIKeyComposto(comp);

    const sdf = await resolverCoordenadas3D(comp.smiles, comp.pubchemQuery || comp.nome);
    // Outro composto foi escolhido enquanto este 3D era gerado (ex.: o padrão ainda no OCL e o do catálogo já pronto):
    // o resultado antigo não pode sobrescrever a cena nem o rótulo atual.
    if (STATE.compostoSelecionado !== comp) return;
    STATE.sdfCacheLocal = sdf;

    if (sdf && validarConteudoSDF(sdf)) {
      construirCena3D(sdf);
      pushEdicaoSnapshot(comp, sdf, 'Carregamento');
      if (comp.unstable) exibirBannerInstabilidade();
      else removerBannerInstabilidade();
    } else {
      STATE.modeloCarregadoAtivo = false;
      const container = document.getElementById('studioViewer3D');
      if (container) {
        setHtml(container, html`<div class="studio-3d-unavailable" role="status">⚠️ <strong>Coordenadas 3D indisponíveis</strong><br><span>A projeção 2D continua funcional.</span></div>`);
      }
      removerBannerInstabilidade();
    }
  }

  function exibirBannerInstabilidade() {
    removerBannerInstabilidade();
    const stage = document.getElementById('studioCanvasWrapper');
    if (!stage) return;
    const banner = document.createElement('div');
    banner.className = 'unstable-banner';
    banner.id = 'unstableBanner';
    banner.setAttribute('role', 'alert');
    setHtml(banner, html`<div>⚠️ <strong>Estrutura instável</strong> — valência excedida.</div><div class="unstable-actions"><button type="button" data-action="desfazerEdicao">↶ Desfazer</button><button type="button" data-action="removerBannerInstabilidade">OK</button></div>`);
    stage.appendChild(banner);
  }

  function removerBannerInstabilidade() {
    const b = document.getElementById('unstableBanner');
    if (b) b.remove();
  }
  window.removerBannerInstabilidade = removerBannerInstabilidade;

  /**
   * ✅ v4.5 — construirCena3D com skip de SDF idêntico (guard após check de dimensão)
   */
  function construirCena3D(sdfText, forceRedraw) {
    const container = document.getElementById('studioViewer3D');
    if (!container || !window.$3Dmol) return;

    if (!validarConteudoSDF(sdfText)) {
      console.warn('[3D] SDF inválido rejeitado');
      STATE.modeloCarregadoAtivo = false;
      STATE._lastSDF = null;
      return;
    }

    const rect = container.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      setTimeout(function () { construirCena3D(sdfText, forceRedraw); }, 250);
      return;
    }

    var viewerSaudavel = STATE.studioViewer &&
                         STATE.modeloCarregadoAtivo &&
                         container.querySelector('canvas');

    if (!forceRedraw &&
        STATE._lastSDF === sdfText &&
        viewerSaudavel) {
      return;
    }

    if (STATE.studioViewer && container.querySelector('canvas')) {
      try {
        STATE.studioViewer.removeAllModels();
        STATE.studioViewer.removeAllSurfaces();
        STATE.studioViewer.addModel(sdfText, 'sdf');

        STATE.modeloCarregadoAtivo = true;
        STATE._lastSDF = sdfText;

        aplicarEstiloVisual(STATE.modeloAtual);

        STATE.studioViewer.setClickable({}, true, function (atom) {
          if (STATE.modoMedicaoAtivo) processarCliqueMedicao(atom);
          else selecionarEInspecionarAtomo(atom);
        });

        STATE.studioViewer.zoomTo();
        STATE.studioViewer.render();

        if (STATE.autoRotacaoAtiva) {
          try { iniciarRotacao3D(STATE.studioViewer); } catch (e) {}
        }
        return;
      } catch (reuseErr) {
        console.warn('[3D] Reuso falhou, recriando:', reuseErr.message);
        STATE._lastSDF = null;
      }
    }

    try {
      if (STATE.studioViewer) {
        try { pararRotacao3D(STATE.studioViewer); } catch (e) {}
        try { STATE.studioViewer.clear(); } catch (e) {}
        STATE.studioViewer = null;
      }

      STATE._lastSDF = null;
      LaiftDom.clear(container);

      STATE.studioViewer = $3Dmol.createViewer(container, {
        backgroundColor: '#020617',
        antialias: true
      });

      var model = STATE.studioViewer.addModel(sdfText, 'sdf');
      if (!model || typeof model.selectedAtoms !== 'function') {
        STATE.modeloCarregadoAtivo = false;
        STATE._lastSDF = null;
        return;
      }

      var ats = model.selectedAtoms({}) || [];
      if (ats.length === 0) {
        STATE.modeloCarregadoAtivo = false;
        STATE._lastSDF = null;
        return;
      }

      STATE.modeloCarregadoAtivo = true;
      STATE._lastSDF = sdfText;

      aplicarEstiloVisual(STATE.modeloAtual);

      STATE.studioViewer.setClickable({}, true, function (atom) {
        if (STATE.modoMedicaoAtivo) processarCliqueMedicao(atom);
        else selecionarEInspecionarAtomo(atom);
      });

      STATE.studioViewer.zoomTo();
      STATE.studioViewer.render();

      setTimeout(function () {
        if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
          try {
            var r2 = container.getBoundingClientRect();
            if (r2.width > 0 && r2.height > 0) {
              STATE.studioViewer.resize();
              STATE.studioViewer.render();
            }
          } catch (e) {}
        }
      }, 180);

      if (STATE.autoRotacaoAtiva) {
        try { iniciarRotacao3D(STATE.studioViewer); } catch (e) {}
      }
    } catch (errCena) {
      STATE.modeloCarregadoAtivo = false;
      STATE._lastSDF = null;
      console.warn('[3D] Erro:', errCena);
    }
  }

  function aplicarEstiloVisual(tipo) {
    if (!STATE.studioViewer || !STATE.modeloCarregadoAtivo) return;
    try {
      STATE.studioViewer.removeAllSurfaces();

      var stickRadius = DEVICE_PROFILE.renderQuality === 'low' ? 0.18 : 0.15;
      var sphereScale = DEVICE_PROFILE.renderQuality === 'low' ? 0.32 : 0.28;

      switch (tipo) {
        case 'ballstick':
          STATE.studioViewer.setStyle({}, {
            stick: { radius: stickRadius, colorscheme: 'Jmol' },
            sphere: { scale: sphereScale, colorscheme: 'Jmol' }
          });
          break;
        case 'cpk':
          STATE.studioViewer.setStyle({}, { sphere: { scale: 1.0, colorscheme: 'Jmol' } });
          break;
        case 'wireframe':
          STATE.studioViewer.setStyle({}, { line: { linewidth: 2.2, colorscheme: 'Jmol' } });
          break;
        case 'surface':
          STATE.studioViewer.setStyle({}, {
            stick: { radius: stickRadius, colorscheme: 'Jmol' },
            sphere: { scale: sphereScale, colorscheme: 'Jmol' }
          });
          if (DEVICE_PROFILE.renderQuality !== 'low') {
            STATE.studioViewer.addSurface($3Dmol.SurfaceType.VDW, {
              opacity: 0.65, color: '#38bdf8'
            });
          }
          break;
      }
      STATE.studioViewer.render();
    } catch (e) {}
  }

  function desenharEstrutura2DStudio(smiles, nome) {
    const canvas = document.getElementById('studioCanvas2D');
    if (!canvas) return;

    const wrapper = canvas.parentElement;
    if (wrapper) {
      const w = Math.max(wrapper.clientWidth - 40, 400);
      const h = Math.max(wrapper.clientHeight - 40, 300);
      if (canvas.width !== Math.min(1200, w) || canvas.height !== Math.min(900, h)) {
        canvas.width = Math.min(1200, w);
        canvas.height = Math.min(900, h);
      }
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (typeof SmilesDrawer === 'undefined') {
      desenharFallback2D(canvas, smiles, nome, 'SmilesDrawer não carregado');
      return;
    }

    const sL = extrairSmilesPrincipal(smiles);
    if (!sL) {
      desenharFallback2D(canvas, smiles, nome, 'Molécula inorgânica ou radical');
      return;
    }

    try {
      const drawer = new SmilesDrawer.Drawer({
        width: canvas.width,
        height: canvas.height,
        bondThickness: 1.8,
        bondLength: 22,
        isomeric: true,
        padding: 30
      });

      SmilesDrawer.parse(
        sL,
        function (tree) {
          try {
            drawer.draw(tree, canvas, 'dark', false);
          } catch (drawErr) {
            console.warn('[SmilesDrawer] Erro ao desenhar:', drawErr);
            desenharFallback2D(canvas, sL, nome, 'Erro de desenho');
          }
        },
        function (parseErr) {
          console.warn('[SmilesDrawer] Parse erro:', parseErr);
          desenharFallback2D(canvas, sL, nome, 'SMILES não suportado');
        }
      );
    } catch (e) {
      console.warn('[SmilesDrawer] Exceção:', e);
      desenharFallback2D(canvas, sL, nome, 'Erro inesperado');
    }
  }

  function desenharFallback2D(canvas, smiles, nome, motivo) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px "Urbanist", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(nome || 'Composto', canvas.width / 2, canvas.height / 2 - 30);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px "Fira Code", monospace';
    const sm = smiles || '--';
    const maxC = 60;
    const linhas = [];
    for (let i = 0; i < sm.length && linhas.length < 4; i += maxC) {
      linhas.push(sm.substring(i, i + maxC));
    }
    linhas.forEach(function (l, i) {
      ctx.fillText(l, canvas.width / 2, canvas.height / 2 + i * 20);
    });

    if (motivo) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'italic 11px "Urbanist"';
      ctx.fillText('(' + motivo + ')', canvas.width / 2, canvas.height / 2 + linhas.length * 20 + 30);
    }
  }
  // ››› FIM: RENDER — pipeline 3D + 2D + estilos adaptativos.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.7 — CONTROLES ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.setModelo3D = function (m) {
    STATE.modeloAtual = m;
    document.querySelectorAll('#group3DStyles .tool-btn').forEach(function (b) { b.classList.remove('active'); });
    const map = { ballstick: 'btnModoBallStick', cpk: 'btnModoCPK', wireframe: 'btnModoWire', surface: 'btnModoSurface' };
    const t = document.getElementById(map[m]);
    if (t) t.classList.add('active');
    if (STATE.modeloCarregadoAtivo && STATE.modoExibicaoAtual === '3D') aplicarEstiloVisual(m);
    salvarPreferencias();
  };

  window.setStudioModoVisual = function (m) {
    STATE.modoExibicaoAtual = m;
    const v3 = document.getElementById('studioViewer3D');
    const v2 = document.getElementById('studioViewer2D');
    const b3 = document.getElementById('btnStudioView3D');
    const b2 = document.getElementById('btnStudioView2D');
    const grp = document.getElementById('group3DStyles');

    if (b3) b3.classList.toggle('active', m === '3D');
    if (b2) b2.classList.toggle('active', m === '2D');
    if (grp) grp.style.display = m === '3D' ? 'flex' : 'none';

    if (m === '3D') {
      if (v2) v2.style.display = 'none';
      if (v3) {
        v3.style.display = 'block';
        if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
          STATE.studioViewer.resize();
          STATE.studioViewer.render();
        }
      }
    } else {
      if (v3) v3.style.display = 'none';
      if (v2) v2.style.display = 'flex';
      if (STATE.compostoSelecionado) {
        desenharEstrutura2DStudio(STATE.compostoSelecionado.smiles, STATE.compostoSelecionado.nome);
      }
    }
    salvarPreferencias();
  };

  window.toggleModoMedicao = function () {
    STATE.modoMedicaoAtivo = !STATE.modoMedicaoAtivo;
    STATE.atomosSelecionadosParaMedicao = [];
    window.fecharInspectorAtomo();
    const btn = document.getElementById('btnToolMeasure');
    const hud = document.getElementById('measureHud');
    if (btn) btn.classList.toggle('active', STATE.modoMedicaoAtivo);
    if (hud) hud.style.display = STATE.modoMedicaoAtivo ? 'flex' : 'none';
    if (!STATE.modoMedicaoAtivo) limparMedicoes3D();
  };

  function processarCliqueMedicao(atom) {
    if (!STATE.studioViewer || !atom || !STATE.modeloCarregadoAtivo) return;
    STATE.atomosSelecionadosParaMedicao.push(atom);
    STATE.studioViewer.addSphere({
      center: { x: atom.x, y: atom.y, z: atom.z },
      radius: 0.35, color: '#e11d48'
    });

    const label = document.getElementById('studioLastMeasurement');

    if (STATE.atomosSelecionadosParaMedicao.length === 2) {
      const a1 = STATE.atomosSelecionadosParaMedicao[0];
      const a2 = STATE.atomosSelecionadosParaMedicao[1];
      const d = Math.hypot(a2.x - a1.x, a2.y - a1.y, a2.z - a1.z);

      STATE.studioViewer.addLine({
        start: { x: a1.x, y: a1.y, z: a1.z },
        end: { x: a2.x, y: a2.y, z: a2.z },
        color: '#fb7185', dashed: true
      });
      STATE.studioViewer.addLabel(d.toFixed(3) + ' Å', {
        position: { x: (a1.x + a2.x) / 2, y: (a1.y + a2.y) / 2, z: (a1.z + a2.z) / 2 },
        backgroundColor: '#020617', fontColor: '#38bdf8', fontSize: 12
      });
      if (label) label.textContent = 'Distância (' + a1.elem + '-' + a2.elem + '): ' + d.toFixed(3) + ' Å';
      STATE.studioViewer.render();
    } else if (STATE.atomosSelecionadosParaMedicao.length === 3) {
      const a1 = STATE.atomosSelecionadosParaMedicao[0];
      const a2 = STATE.atomosSelecionadosParaMedicao[1];
      const a3 = STATE.atomosSelecionadosParaMedicao[2];

      const u = { x: a1.x - a2.x, y: a1.y - a2.y, z: a1.z - a2.z };
      const v = { x: a3.x - a2.x, y: a3.y - a2.y, z: a3.z - a2.z };
      const dot = u.x * v.x + u.y * v.y + u.z * v.z;
      const mu = Math.hypot(u.x, u.y, u.z);
      const mv = Math.hypot(v.x, v.y, v.z);
      const ang = (Math.acos(Math.max(-1, Math.min(1, dot / (mu * mv)))) * 180) / Math.PI;

      STATE.studioViewer.addLabel('Ângulo: ' + ang.toFixed(1) + '°', {
        position: { x: a2.x, y: a2.y + 0.35, z: a2.z },
        backgroundColor: '#020617', fontColor: '#facc15', fontSize: 12
      });
      if (label) label.textContent = 'Ângulo (' + a1.elem + '-' + a2.elem + '-' + a3.elem + '): ' + ang.toFixed(1) + '°';
      STATE.studioViewer.render();
      STATE.atomosSelecionadosParaMedicao = [];
    }
  }

  window.limparMedicoes3D = function () {
    STATE.atomosSelecionadosParaMedicao = [];
    const l = document.getElementById('studioLastMeasurement');
    if (l) l.textContent = 'Medições redefinidas.';
    if (STATE.sdfCacheLocal && STATE.studioViewer && STATE.modeloCarregadoAtivo) {
      construirCena3D(STATE.sdfCacheLocal, true);
    }
  };

  window.toggleAutoRotacao3D = function () {
    STATE.autoRotacaoAtiva = !STATE.autoRotacaoAtiva;
    const b = document.getElementById('btnAutoRotate');
    if (b) b.classList.toggle('active', STATE.autoRotacaoAtiva);
    if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
      try {
        if (STATE.autoRotacaoAtiva) iniciarRotacao3D(STATE.studioViewer);
        else pararRotacao3D(STATE.studioViewer);
      } catch (e) {}
    }
    salvarPreferencias();
  };

  window.resetarCamera3D = function () {
    if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
      STATE.studioViewer.zoomTo();
      STATE.studioViewer.render();
      STATE.studioViewer.resize();
    } else if (STATE.sdfCacheLocal) {
      construirCena3D(STATE.sdfCacheLocal, true);
    }
  };

  window.exportarImagemPNG = function () {
    const nb = (STATE.compostoSelecionado ? STATE.compostoSelecionado.nome : 'molecula').replace(/\s+/g, '_');
    if (STATE.modoExibicaoAtual === '3D' && STATE.studioViewer && STATE.modeloCarregadoAtivo) {
      const a = document.createElement('a');
      a.download = nb + '_3D.png';
      a.href = STATE.studioViewer.pngURI();
      a.click();
    } else {
      const c = document.getElementById('studioCanvas2D');
      if (c) {
        const a = document.createElement('a');
        a.download = nb + '_2D.png';
        a.href = c.toDataURL('image/png');
        a.click();
      }
    }
  };

  window.exportarArquivoSDF = function () {
    if (!STATE.sdfCacheLocal) {
      mostrarNotificacao('Sem SDF.', 'error');
      return;
    }
    const nb = (STATE.compostoSelecionado ? STATE.compostoSelecionado.nome : 'composto').replace(/\s+/g, '_');
    const blob = new Blob([STATE.sdfCacheLocal], { type: 'chemical/x-mdl-sdfile;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nb + '.sdf';
    a.click();
    URL.revokeObjectURL(url);
  };
  // ››› FIM: Controles — handlers de UI.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.10 — CHEMBL (Dossiê de Atividades Biológicas) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Abre o dossiê ChEMBL para o composto ativo.
   * Consulta a API pública do ChEMBL (gratuita, sem chave) e exibe
   * informações moleculares + atividades biológicas conhecidas.
   */
  window.abrirDossieChEMBL = async function () {
    const modal = document.getElementById('chemblModal');
    const body = document.getElementById('chemblModalBody');
    const title = document.getElementById('chemblModalTitle');
    const sub = document.getElementById('chemblModalSubtitle');

    if (!modal || !body) return;

    if (!STATE.compostoSelecionado) {
      mostrarNotificacao('Selecione um composto primeiro.', 'warning');
      return;
    }

    modal.style.display = 'flex';
    setHtml(body, html`<div class="studio-empty-msg"><span class="spinner-inline" aria-hidden="true"></span> Consultando ChEMBL...</div>`);

    const nome = STATE.compostoSelecionado.pubchemQuery || STATE.compostoSelecionado.nome;

    try {
      // Etapa 1 — Busca composto por nome
      const urlBusca =
        'https://www.ebi.ac.uk/chembl/api/data/molecule/search.json?q=' +
        encodeURIComponent(nome) + '&limit=1';

      const resBusca = await fetch(urlBusca);
      if (!resBusca.ok) throw new Error('HTTP ' + resBusca.status);

      const dados = await resBusca.json();
      const moleculas = dados.molecules || [];

      if (moleculas.length === 0) {
        setHtml(body, html`<div class="studio-empty-msg">Composto não encontrado na base ChEMBL.<br><span class="studio-hint">Tente um nome em inglês (ex.: "Aspirin", "Paracetamol").</span></div>`);
        return;
      }

      const mol = moleculas[0];
      const chemblId = mol.molecule_chembl_id;
      const nomeChEMBL = mol.pref_name || nome;

      if (title) title.textContent = '💊 ' + nomeChEMBL;
      if (sub) sub.textContent = 'ChEMBL ID: ' + chemblId;

      // Etapa 2 — Busca atividades biológicas
      const urlAtiv =
        'https://www.ebi.ac.uk/chembl/api/data/activity.json?' +
        'molecule_chembl_id=' + encodeURIComponent(chemblId) + '&limit=50';

      const resAtiv = await fetch(urlAtiv);
      const dadosAtiv = await resAtiv.json();
      const atividades = dadosAtiv.activities || [];

      // Etapa 3 — Renderização
      const props = mol.molecule_properties || {};

      // Tudo o que vem do ChEMBL é dado externo: html`` escapa cada campo.
      const htmlAtividades = atividades.length === 0
        ? html`<div class="pains-clean-box">✅ Nenhuma atividade biológica registrada para este composto.</div>`
        : html`<div class="chembl-activity-scroll"><table class="chembl-activity-table"><thead><tr><th>Alvo</th><th>Tipo</th><th>Valor</th><th>Unidade</th></tr></thead><tbody>${atividades.slice(0, 40).map(function (a) {
            return html`<tr><td>${a.target_pref_name || 'N/A'}</td><td>${a.standard_type || 'N/A'}</td><td>${a.standard_value || 'N/A'}</td><td>${a.standard_units || ''}</td></tr>`;
          })}</tbody></table></div>`;

      setHtml(body, html`<div class="chembl-summary"><div class="chembl-stat"><span>Fórmula</span><strong>${props.full_molformula || '--'}</strong></div><div class="chembl-stat"><span>Massa Molar</span><strong>${props.full_mwt ? props.full_mwt + ' g/mol' : '--'}</strong></div><div class="chembl-stat"><span>Fase Máxima</span><strong>${mol.max_phase ? 'Fase ' + mol.max_phase : 'N/A'}</strong></div><div class="chembl-stat"><span>Atividades</span><strong>${atividades.length}</strong></div></div><h4 class="studio-section-title">Atividades Biológicas</h4>${htmlAtividades}`);

    } catch (e) {
      console.error('[ChEMBL] Erro:', e);
      setHtml(body, MSG_VAZIA('Erro ao consultar ChEMBL: ' + (e && e.message), 'error'));
    }
  };
  // ››› FIM: abrirDossieChEMBL() — dossiê completo de atividades biológicas.

  window.fecharDossieChEMBL = function () {
    const m = document.getElementById('chemblModal');
    if (m) m.style.display = 'none';
  };
  // ››› FIM: fecharDossieChEMBL() — apenas oculta o modal.

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L3.11 — UNCHEM (Interoperabilidade de Identificadores) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════

  const INCHIKEY_REGEX = /^[A-Z]{14}-[A-Z]{10}-[A-Z]$/;

  /**
   * ✅ v4.6 — Resolve o InChIKey do composto ativo em segundo plano, sem
   * bloquear a UI, para alimentar o cross-reference do UniChem.
   *
   * Ordem de fontes: RDKit (só se JÁ estiver carregado — nunca força o
   * carregamento sob demanda só para isto) → PubChem por nome → PubChem por
   * SMILES (POST com corpo `smiles=...`, mais seguro para caracteres
   * especiais que a URL, e ainda assim uma requisição CORS "simples").
   *
   * Guarda de corrida: como é assíncrona, checa se `comp` continua sendo o
   * STATE.compostoSelecionado antes de gravar — evita que uma resposta
   * atrasada de um composto antigo "vaze" para o composto trocado depois.
   */
  async function resolverInChIKeyComposto(comp) {
    if (!comp || !comp.smiles || comp.smiles === '--') return;
    if (comp.inchiKey && INCHIKEY_REGEX.test(comp.inchiKey)) return;

    const aindaAtivo = function () { return STATE.compostoSelecionado === comp; };
    const sL = extrairSmilesPrincipal(comp.smiles);

    // 1) RDKit — só se já estiver carregado (não dispara carregarRDKitSobDemanda()).
    if (STATE.RDKitModuleInstance && sL && sL.charAt(0) !== '[') {
      try {
        const mol = STATE.RDKitModuleInstance.get_mol(sL);
        if (mol) {
          const inchi = mol.get_inchi();
          mol.delete();
          const chave = inchi && typeof STATE.RDKitModuleInstance.get_inchikey_for_inchi === 'function'
            ? STATE.RDKitModuleInstance.get_inchikey_for_inchi(inchi)
            : null;
          if (chave && INCHIKEY_REGEX.test(chave)) {
            if (aindaAtivo()) comp.inchiKey = chave;
            return;
          }
        }
      } catch (e) {
        console.warn('[InChIKey] RDKit falhou:', e.message);
      }
    }

    // 2) PubChem por nome (pubchemQuery, em inglês, é o que a API entende melhor).
    const nome = comp.pubchemQuery || comp.nome;
    if (nome && nome !== '--') {
      try {
        const res = await fetch(
          'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/' +
          encodeURIComponent(nome) + '/property/InChIKey/JSON'
        );
        if (res.ok) {
          const dados = await res.json();
          const props = (dados.PropertyTable && dados.PropertyTable.Properties) || [];
          const chave = props[0] && props[0].InChIKey;
          if (chave && INCHIKEY_REGEX.test(chave)) {
            if (aindaAtivo()) comp.inchiKey = chave;
            return;
          }
        }
      } catch (e) {
        console.warn('[InChIKey] PubChem (nome) falhou:', e.message);
      }
    }

    // 3) PubChem por SMILES — POST com corpo `smiles=` (evita estourar limite de
    // URL ou quebrar em SMILES com caracteres especiais; Content-Type
    // application/x-www-form-urlencoded é "simples" para CORS, sem preflight).
    if (sL && sL.charAt(0) !== '[') {
      try {
        const res = await fetch(
          'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/property/InChIKey/JSON',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'smiles=' + encodeURIComponent(sL)
          }
        );
        if (res.ok) {
          const dados = await res.json();
          const props = (dados.PropertyTable && dados.PropertyTable.Properties) || [];
          const chave = props[0] && props[0].InChIKey;
          if (chave && INCHIKEY_REGEX.test(chave) && aindaAtivo()) {
            comp.inchiKey = chave;
          }
        }
      } catch (e) {
        console.warn('[InChIKey] PubChem (SMILES) falhou:', e.message);
      }
    }
  }
  // ››› FIM: resolverInChIKeyComposto() — RDKit → PubChem (nome) → PubChem (SMILES).

  /**
   * Resolve identificadores cruzados (PubChem CID, ChEMBL ID, DrugBank ID)
   * usando a API pública do UniChem.
   *
   * @param {string} inchiKey - InChIKey no formato AAAAAAAAAAAAAA-BBBBBBBBBB-C
   * @returns {Promise<Object|null>} - { fonte: id, ... } ou null se falhar
   */
  async function resolverIdentificadoresUniChem(inchiKey) {
    if (!inchiKey) return null;

    try {
      const res = await fetch('https://www.ebi.ac.uk/unichem/api/v1/compounds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'inchikey', compound: inchiKey })
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);

      const dados = await res.json();
      const compostos = dados.compounds || [];
      if (compostos.length === 0) return null;

      // v1: cada fonte traz `shortName` — mas respostas mais antigas/variantes
      // usam `name` no lugar. Aceita os dois em vez de quebrar quando faltar.
      const mapaFontes = {};
      (compostos[0].sources || []).forEach(function (src) {
        const chave = src && (src.shortName || src.name);
        if (chave && src.compoundId) mapaFontes[chave] = src.compoundId;
      });

      return Object.keys(mapaFontes).length > 0 ? mapaFontes : null;
    } catch (e) {
      console.warn('[UniChem] Erro:', e.message);
      return null;
    }
  }
  // ››› FIM: resolverIdentificadoresUniChem() — cross-reference via UniChem.

  /**
   * Anexa o bloco de identificadores cruzados (UniChem) ao final do dossiê CADD.
   * Chamada internamente por window.abrirModalCADD.
   */
  function anexarCrossReferencesCADD() {
    const comp = STATE.compostoSelecionado;
    if (!comp) return;

    const inchiKey = comp.inchiKey || comp.inchi_key || null;

    if (!inchiKey) {
      console.log('[UniChem] Composto sem InChIKey — pulando cross-reference');
      return;
    }

    resolverIdentificadoresUniChem(inchiKey).then(function (ids) {
      // Guarda de corrida: se o usuário já trocou de composto, não anexa aqui.
      if (comp !== STATE.compostoSelecionado) return;
      if (!ids || Object.keys(ids).length === 0) return;

      const container = document.getElementById('caddModalBody');
      if (!container) return;

      const bloco = document.createElement('div');
      bloco.className = 'cadd-card';
      bloco.style.marginTop = '12px';
      setHtml(bloco, html`<div class="cadd-card-title-row"><span class="cadd-card-title">🔗 Identificadores Cruzados (UniChem)</span></div><div class="crossref-list">${Object.keys(ids).map(function (k) {
        return html`<div class="crossref-item"><span>${k}:</span><strong>${ids[k]}</strong></div>`;
      })}</div>`);

      container.appendChild(bloco);
    });
  }
  // ››› FIM: anexarCrossReferencesCADD() — adiciona IDs cruzados ao dossiê.
  
  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.8 — SELEÇÃO E TRANSFERÊNCIA ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  window.selecionarCompostoStudio = async function (comp, el, addToHist) {
    if (addToHist === undefined) addToHist = true;
    if (!comp) return;
    if (comp.catalogoId && !comp.smiles) await completarDoCatalogo(comp);

    STATE.compostoSelecionado = comp;
    document.querySelectorAll('.compound-item').forEach(function (i) { i.classList.remove('selected'); });
    if (el) el.classList.add('selected');

    if (addToHist) pushNavegacao(comp);
    carregarEstruturaNoStudio(comp);
  };

  window.carregarCompostoDoStudioNaBancada = function () {
    if (!STATE.compostoSelecionado) return;

    const payload = {
      chave: STATE.compostoSelecionado.chaveOriginal,
      nome: STATE.compostoSelecionado.nome,
      smiles: STATE.compostoSelecionado.smiles,
      formula: STATE.compostoSelecionado.formula,
      molarMass: STATE.compostoSelecionado.molarMass,
      timestamp: Date.now()
    };

    if (STATE.labBroadcast) {
      STATE.labBroadcast.postMessage({ tipo: 'CARREGAR_COMPOSTO_BANCADA', composto: payload });
    }

    if (window.parent && window.parent !== window) {
      LaiftDom.postToParent({ acao: 'carregarCompostoNaBancada', composto: payload });
    }

    localStorage.setItem('laift_composto_transferido', JSON.stringify(payload));

    if (window.opener) {
      window.close();
    } else if (window.parent && window.parent !== window) {
      LaiftDom.postToParent({ acao: 'fecharModalStudio' });
    } else {
      window.location.href = '../index.html';
    }
  };
  // ››› FIM: Seleção + transferência.

  /**
   * Helper de diagnóstico — chame window._diag() no console.
   */
  window._diag = function () {
    console.group('🔍 DIAGNÓSTICO LAIFT');
    console.log('Composto selecionado:', STATE.compostoSelecionado
      ? STATE.compostoSelecionado.nome + ' (id=' + STATE.compostoSelecionado.id + ')'
      : '❌ NENHUM');
    console.log('SDF carregado:', STATE.sdfCacheLocal
      ? '✅ ' + STATE.sdfCacheLocal.length + ' bytes'
      : '❌ NULO');
    console.log('Átomo inspecionado:', STATE.atomoAtivoInspecionado
      ? STATE.atomoAtivoInspecionado.elem + ' (idx=' + STATE.atomoAtivoInspecionado.index + ')'
      : '❌ NENHUM');
    console.log('RDKit carregado:', STATE.RDKitModuleInstance ? '✅' : '❌');
    console.log('OCL carregado:', STATE.OCLDisponivel ? '✅' : '❌');
    console.log('Viewer 3D:', STATE.studioViewer ? '✅' : '❌');
    console.log('Modelo 3D ativo:', STATE.modeloCarregadoAtivo ? '✅' : '❌');
    console.log('Total de compostos:', STATE.compostosIndexados.length);
    console.log('Filtrados:', STATE.compostosFiltrados.length);
    console.log('Modo exibição:', STATE.modoExibicaoAtual);
    console.groupEnd();
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ▓▓▓ L2.9 — BOOT (Inicialização) ▓▓▓
  // ═══════════════════════════════════════════════════════════════════════════
  async function inicializarStudio() {
    console.log('[Studio] 🚀 Iniciando v' + STUDIO_VERSION);

  
    let tent = 0;
    while (tent < 10) {
      const fontes = obterFontesDeDados();
      if (fontes.labDb || fontes.synthDb) break;
      await new Promise(function (r) { setTimeout(r, 100); });
      tent++;
    }

    carregarFavoritos();

    const w = inicializarWorker();
    if (w) {
      const fontes = obterFontesDeDados();
      w.postMessage({
        tipo: 'INDEXAR',
        payload: {
          labDb: fontes.labDb,
          synthDb: fontes.synthDb,
          expandidoDb: fontes.expandidoDb,
          reserva: ACERVO_RESERVA
        }
      });
    } else {
      indexarAcervoCompletoFallback();
    }

    // ✅ v4.5 — RDKit NÃO é pré-carregado. Carrega sob demanda quando
    // uma análise CADD, Tanimoto, Scaffold ou edição for solicitada.
    // Isso economiza 2-5s de boot e ~5MB de memória.

    atualizarBotoesUndoRedo();
    abrirDoCatalogoPelaUrl();
  }

  /** ?catalogo=<InChIKey> (vindo da tela Catálogo de substâncias): abre a substância com o 3D do pacote local. */
  async function abrirDoCatalogoPelaUrl() {
    let id = null;
    try { id = new URLSearchParams(window.location.search).get('catalogo'); } catch (e) { return; }
    if (!id || !/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(id) || !window.LabCatalogo) return;
    STATE.abrindoCatalogo = true; // segura a seleção automática do primeiro composto do acervo
    const it = await window.LabCatalogo.acharNoIndice(id).catch(function () { return null; });
    STATE.abrindoCatalogo = false;
    if (!it) {
      if (!STATE.compostoSelecionado && STATE.compostosIndexados && STATE.compostosIndexados.length) {
        selecionarCompostoStudio(STATE.compostosIndexados[0], document.querySelector('.compound-item'));
      }
      return;
    }
    const comp = {
      id: 'cat_' + id, chaveOriginal: null, nome: window.LabCatalogo.nomeExibido(it), formula: it.formula || '', molarMass: '--',
      smiles: null, categoria: 'catalogo', pubchemQuery: it.nomeEn || it.nomePt, catalogoId: id, inchiKey: id
    };
    window.selecionarCompostoStudio(comp, null, true);
  }

  window.addEventListener('resize', function () {
    clearTimeout(STATE.resizeTimer);
    STATE.resizeTimer = setTimeout(function () {
      if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
        STATE.studioViewer.resize();
        STATE.studioViewer.render();
      }
      if (STATE.cmpViewerA) { try { STATE.cmpViewerA.resize(); STATE.cmpViewerA.render(); } catch (e) {} }
      if (STATE.cmpViewerB) { try { STATE.cmpViewerB.resize(); STATE.cmpViewerB.render(); } catch (e) {} }
      if (STATE.modoExibicaoAtual === '2D' && STATE.compostoSelecionado) {
        desenharEstrutura2DStudio(STATE.compostoSelecionado.smiles, STATE.compostoSelecionado.nome);
      }
    }, 200);
  });

  window.addEventListener('message', function (e) {
    // Só a bancada (mesma origem) conversa com o Estúdio.
    if (!LaiftDom.isTrustedMessage(e)) return;
    if (e.data && e.data.acao === 'studioAberto') {
      setTimeout(function () {
        if (STATE.studioViewer && STATE.modeloCarregadoAtivo) {
          STATE.studioViewer.resize();
          STATE.studioViewer.render();
        }
      }, 120);
    }
  });

  // ✅ v4.5 — Pausa animações quando aba inativa (economia de GPU/bateria)
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (STATE.studioViewer && STATE.autoRotacaoAtiva) {
        try { pararRotacao3D(STATE.studioViewer); } catch (e) {}
      }
    } else {
      if (STATE.studioViewer && STATE.autoRotacaoAtiva && STATE.modeloCarregadoAtivo) {
        try { iniciarRotacao3D(STATE.studioViewer); } catch (e) {}
      }
      // Ao voltar para a aba, força redraw para restaurar WebGL se necessário
      if (STATE.sdfCacheLocal && STATE._lastSDF) {
        construirCena3D(STATE.sdfCacheLocal, true);
      }
    }
  });

  // Ponte para descoberta-ui.js (análogos e comparação): só expõe leitura e cálculo.
  window.LaiftEstudioPonte = {
    selecionado: function () { return STATE.compostoSelecionado; },
    carregarRDKit: carregarRDKitSobDemanda,
    propriedades: calcularPropriedadesMoleculares,
    notificar: mostrarNotificacao
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // DISPARO DO BOOT
  // ═══════════════════════════════════════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarStudio);
  } else {
    inicializarStudio();
  }

})();
// FIM DO ARQUIVO studio.js — v4.5 COMPLETO
// ═══════════════════════════════════════════════════════════════════════════════
// MUDANÇAS v4.1 → v4.5:
//   1. STATE._lastSDF adicionado (corrige bug de skip em construirCena3D)
//   2. carregarRDKitSobDemanda aguarda window.__rdkitReady do index.html
//   3. calcularPropriedadesMoleculares pré-filtra SMILES triviais
//   4. carregarEstruturaNoStudio aplica debounce 300ms no CADD
//   5. inicializarStudio NÃO pré-carrega RDKit (lazy load)
//   6. visibilitychange força redraw ao voltar para a aba
//   7. resetarCamera3D com fallback forçado se viewer não saudável
//   8. construirCena3D com forceRedraw propagado no retry
// ═══════════════════════════════════════════════════════════════════════════════
