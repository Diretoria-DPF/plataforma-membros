/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Especificação dos nós de nervos (entrada do coletar-nervos.mjs).
// Cada nó só entra no JSON se a relação com o pai for achada no TEXTO BRUTO de fonte aberta.
// Campos: [id, nivel, pai, nome_pt, opções]
//   ta   = código Terminologia Anatomica 98 (nomes en/latim vêm do Wikidata, CC0)
//   en   = nome em inglês quando não há item TA
//   g    = regex (texto do Gray 1918) do nome do nó; usada na verificação pai-filho
//   ev   = regex completa que prova a relação (substitui a co-ocorrência g(pai)+g(nó))
//   sec  = seção do texto onde procurar (herda do pai)
//   fn / terr / origem / forame = [texto_pt, regex que prova a frase no Gray]
//   origens = ids de nós a montante (fluxo), além do pai
//   x    = campos extras (numero, tipo)
export const SECOES = {
  cranianos: ['THE CRANIAL NERVES \\(NERVI CEREBRALES', 'THE SPINAL NERVES \\(NERVI SPINALES\\)'],
  espinais: ['THE SPINAL NERVES \\(NERVI SPINALES\\)', 'THE SYMPATHETIC NERVOUS SYSTEM'],
  cervical: ['Cervical Plexus \\{?\\(?plexus cervicalis', 'The Brachial Plexus \\(plexus brachialis'],
  braquial: ['The Brachial Plexus \\(plexus brachialis', 'THE THORACIC NERVES'],
  toracicos: ['THE THORACIC NERVES', 'The Lumbar Plexus'],
  lombar: ['The Lumbar Plexus', 'The Sacral Plexus \\(plexus'],
  sacral: ['The Sacral Plexus \\(plexus', 'THE SYMPATHETIC NERVOUS SYSTEM'],
  simpatico: ['THE SYMPATHETIC NERVOUS SYSTEM', 'THE ORGANS OF THE SENSES'],
};
// Cabeçalhos dos pares cranianos, na ordem em que aparecem no Gray (para recortar a seção de cada um).
export const CABECALHOS_CN = [
  ['olfatorio', 'THE OLFACTORY NERVES \\(NN\\. OLFACTORII'],
  ['optico', 'THE OPTIC NERVE \\(N\\. OPTICUS'],
  ['oculomotor', 'OCULOMOTOR NERVE \\(N\\. OCULOMOTORIUS'],
  ['troclear', 'THE TROCHLEAR NERVE [({]N[.] TROCHLEARIS'],
  ['trigemeo', 'THE TRIGEMINAL NERVE \\(N\\. TRIGEMINUS'],
  ['abducente', 'THE ABDUCENT NERVE \\(N\\. ABDUCENS'],
  ['facial', 'THE FACIAL NERVE [f({]N[.] FACIALIS'],
  ['vestibulococlear', 'THE ACOUSTIC NERVE [({]EIGHTH NERVE'],
  ['glossofaringeo', 'THE GLOSSOPHARYNGEAL NERVE \\(N\\. GLOSSOPHARYNGEUS'],
  ['vago', 'THE VAGUS NERVE \\(N\\. VAGUS'],
  ['acessorio', 'ACCESSORY NERVE \\(N\\. ACCESSORIUS'],
  ['hipoglosso', 'THE HYPOGLOSSAL NERVE \\(N\\. HYPOGLOSSUS'],
];

const T = (...a) => a;
export const NOS = [
  // ---------- raiz e grupos ----------
  T('snp', 'sistema', null, 'Sistema nervoso periférico', { ta: 'A14.2.00.001', ev: 'twelve pairs of cranial nerves', fn: ['Conjunto dos nervos e gânglios fora do encéfalo e da medula espinal: pares cranianos e nervos espinais.', 'transmitted through foramina in the base of the cranium'] }),
  T('pares-cranianos', 'grupo', 'snp', 'Pares cranianos', { ta: 'A14.2.01.001', ev: 'twelve pairs of cranial nerves; they are attached to the brain', fn: ['Doze pares de nervos presos ao encéfalo e transmitidos por forames da base do crânio.', 'attached to the brain and are transmitted through foramina in the base of the cranium'] }),
  T('nervos-espinais', 'grupo', 'snp', 'Nervos espinais', { sec: 'espinais', ta: 'A14.2.00.027', ev: 'spinal nerves spring from the medulla spinalis[^]{0,200}number thirty-one pairs', fn: ['Trinta e um pares que saem da medula espinal pelos forames intervertebrais.', 'spinal nerves spring from the medulla spinalis, and are transmitted through the intervertebral foramina'] }),
  T('divisao-autonoma', 'sistema', 'snp', 'Divisão autônoma (visão geral: simpático)', { sec: 'simpatico', ta: 'A14.3.00.001', ev: 'sympathetic nervous system \\(Fig\\. 838\\) innervates all the smooth muscles', fn: ['O sistema simpático inerva a musculatura lisa e as glândulas do corpo.', 'innervates all the smooth muscles and the various glands of the body'] }),

  // ---------- pares cranianos ----------
  T('nc-01-olfatorio', 'par craniano', 'pares-cranianos', 'Nervo olfatório (I)', { ta: 'A14.2.01.005', sec: 'olfatorio', ev: '1st[.] Olfactory', x: { numero: 1, tipo: 'sensitivo' },
    fn: ['Nervos do olfato.', 'nerves of smell'], terr: ['Mucosa da região olfatória da cavidade nasal (concha nasal superior e parte do septo).', 'distributed to the mucous membrane of the olfactory region of the nasal cavity'],
    origem: ['Células olfatórias da mucosa nasal; as fibras terminam no bulbo olfatório.', 'originate from the central or deep processes of the olfactory'], forame: ['Lâmina cribriforme do etmoide.', 'pierce the cribriform plate of the ethmoid bone'] }),
  T('nc-02-optico', 'par craniano', 'pares-cranianos', 'Nervo óptico (II)', { ta: 'A14.2.01.006', sec: 'optico', ev: '2d[.] Optic', x: { numero: 2, tipo: 'sensitivo' },
    fn: ['Nervo da visão.', 'optic nerve, or nerve of sight'], terr: ['Fibras originadas das células ganglionares da retina.', 'consists mainly of fibers derived from the ganglionic cells of the retina'],
    origem: ['Retina; as fibras seguem até o quiasma óptico.', 'optic foramen to the optic commissure'], forame: ['Canal/forame óptico.', 'through the orbit and optic foramen'] }),
  T('nc-03-oculomotor', 'par craniano', 'pares-cranianos', 'Nervo oculomotor (III)', { ta: 'A14.2.01.007', sec: 'oculomotor', ev: '3d\\. Oculomotor', x: { numero: 3, tipo: 'motor' },
    fn: ['Fornece fibras motoras somáticas a todos os músculos oculares, exceto oblíquo superior e reto lateral; por conexão com o gânglio ciliar supre também esfíncter da pupila e músculo ciliar.', 'supplies somatic motor fibers to all the ocular muscles, except the Obliquus superior and Rectus lateralis'],
    origem: ['Sulco oculomotor, na face medial do pedúnculo cerebral.', 'emerge from the oculomotor sulcus on the medial side of the cerebral peduncle'], forame: ['Fissura orbital superior.', '(superior orbital|sphenoidal) fissure'] }),
  T('nc-04-troclear', 'par craniano', 'pares-cranianos', 'Nervo troclear (IV)', { ta: 'A14.2.01.011', sec: 'troclear', ev: '4th\\. Trochlear', x: { numero: 4, tipo: 'motor' },
    fn: ['Nervo motor do músculo oblíquo superior do olho.', 'Obliquus superior'], forame: ['Fissura orbital superior.', '(superior orbital|sphenoidal) fissure'] }),
  T('nc-05-trigemeo', 'par craniano', 'pares-cranianos', 'Nervo trigêmeo (V)', { ta: 'A14.2.01.012', sec: 'trigemeo', ev: '5th\\. Trigeminal', x: { numero: 5, tipo: 'misto' },
    fn: ['Principal nervo sensitivo da cabeça e da face e nervo motor dos músculos da mastigação.', 'great sensory nerve of the head and face, and the motor nerve of the muscles of mastication'] }),
  T('nc-06-abducente', 'par craniano', 'pares-cranianos', 'Nervo abducente (VI)', { ta: 'A14.2.01.098', sec: 'abducente', ev: '6th\\. Abducent', x: { numero: 6, tipo: 'motor' },
    fn: ['Nervo motor do músculo reto lateral do olho.', 'Rectus lateralis'], forame: ['Fissura orbital superior.', '(superior orbital|sphenoidal) fissure'] }),
  T('nc-07-facial', 'par craniano', 'pares-cranianos', 'Nervo facial (VII)', { ta: 'A14.2.01.099', sec: 'facial', ev: '7th\\. Facial', x: { numero: 7, tipo: 'misto' },
    forame: ['Meato acústico interno, canal facial e forame estilomastóideo.', 'stylomastoid foramen'] }),
  T('nc-08-vestibulococlear', 'par craniano', 'pares-cranianos', 'Nervo vestibulococlear (VIII)', { ta: 'A14.2.01.121', sec: 'vestibulococlear', ev: '8th\\. Acoustic', x: { numero: 8, tipo: 'sensitivo' },
    forame: ['Meato acústico interno.', 'internal acoustic meatus'] }),
  T('nc-09-glossofaringeo', 'par craniano', 'pares-cranianos', 'Nervo glossofaríngeo (IX)', { ta: 'A14.2.01.135', sec: 'glossofaringeo', ev: '9th\\. Glossopharyngeal', x: { numero: 9, tipo: 'misto' },
    forame: ['Forame jugular.', 'jugular foramen'] }),
  T('nc-10-vago', 'par craniano', 'pares-cranianos', 'Nervo vago (X)', { ta: 'A14.2.01.153', sec: 'vago', ev: '10th\\. Vagus', x: { numero: 10, tipo: 'misto' },
    fn: ['Composto de fibras motoras e sensitivas; tem a distribuição mais ampla entre os nervos cranianos.', 'composed of both motor and sensory fibers'], forame: ['Forame jugular.', 'jugular foramen'] }),
  T('nc-11-acessorio', 'par craniano', 'pares-cranianos', 'Nervo acessório (XI)', { ta: 'A14.2.01.184', sec: 'acessorio', ev: '11th\\. Accessory', x: { numero: 11, tipo: 'motor' },
    forame: ['Forame jugular.', 'jugular foramen'] }),
  T('nc-12-hipoglosso', 'par craniano', 'pares-cranianos', 'Nervo hipoglosso (XII)', { ta: 'A14.2.01.191', sec: 'hipoglosso', ev: '12th\\. Hypoglossal', x: { numero: 12, tipo: 'motor' },
    forame: ['Canal do hipoglosso.', 'hypoglossal canal|anterior condyloid foramen'] }),

  // III
  T('nc-03-divisao-superior', 'ramo', 'nc-03-oculomotor', 'Ramo superior do oculomotor', { en: 'superior division of oculomotor nerve', ev: 'divides into two branches[^]{0,700}superior ramus' }),
  T('nc-03-divisao-inferior', 'ramo', 'nc-03-oculomotor', 'Ramo inferior do oculomotor', { en: 'inferior division of oculomotor nerve', ev: 'inferior ramus, the larger' }),
  // V
  T('nc-05-oftalmico', 'ramo', 'nc-05-trigemeo', 'Nervo oftálmico (V1)', { ta: 'A14.2.01.016', ev: 'ophthalmic, maxillary,? and mandibular' }),
  T('nc-05-maxilar', 'ramo', 'nc-05-trigemeo', 'Nervo maxilar (V2)', { ta: 'A14.2.01.037', ev: 'ophthalmic, maxillary,? and mandibular' }),
  T('nc-05-mandibular', 'ramo', 'nc-05-trigemeo', 'Nervo mandibular (V3)', { ta: 'A14.2.01.064', ev: 'ophthalmic, maxillary,? and mandibular' }),
  T('nc-05-lacrimal', 'ramo', 'nc-05-oftalmico', 'Nervo lacrimal', { ta: 'A14.2.01.018', g: 'lacrimal nerve', ev: 'divides into three branches, lacrimal, frontal, and nasociliary' }),
  T('nc-05-frontal', 'ramo', 'nc-05-oftalmico', 'Nervo frontal', { ta: 'A14.2.01.020', g: 'frontal nerve', ev: 'divides into three branches, lacrimal, frontal, and nasociliary' }),
  T('nc-05-nasociliar', 'ramo', 'nc-05-oftalmico', 'Nervo nasociliar', { ta: 'A14.2.01.025', g: 'nasociliary', ev: 'divides into three branches, lacrimal, frontal, and nasociliary' }),
  T('nc-05-supraorbital', 'ramo', 'nc-05-frontal', 'Nervo supraorbital', { ta: 'A14.2.01.021', g: 'supraorbital', ev: 'divides into two branches, supratrochlear and supraorbital' }),
  T('nc-05-supratroclear', 'ramo', 'nc-05-frontal', 'Nervo supratroclear', { ta: 'A14.2.01.024', g: 'supratrochlear', ev: 'divides into two branches, supratrochlear and supraorbital' }),
  T('nc-05-infratroclear', 'ramo', 'nc-05-nasociliar', 'Nervo infratroclear', { ta: 'A14.2.01.035', g: 'infratrochlear', ev: 'Infratrochlear Nerve[^]{0,160}nasociliary' }),
  T('nc-05-etmoidal-anterior', 'ramo', 'nc-05-nasociliar', 'Nervo etmoidal anterior', { ta: 'A14.2.01.030', g: 'anterior ethmoidal', ev: 'nasociliary nerve gives of[^]{0,6}the following branches, viz[.] : the long root of the ciliary ganglion, the long ciliary, and the ethmoidal nerves[^]{0,1200}anterior ethmoidal' }),
  T('nc-05-etmoidal-posterior', 'ramo', 'nc-05-nasociliar', 'Nervo etmoidal posterior', { ta: 'A14.2.01.028', g: 'posterior ethmoidal', ev: 'nasociliary nerve gives of[^]{0,6}the following branches, viz[.] : the long root of the ciliary ganglion, the long ciliary, and the ethmoidal nerves[^]{0,1800}posterior ethmoidal' }),
  T('nc-05-ciliares-longos', 'ramo', 'nc-05-nasociliar', 'Nervos ciliares longos', { ta: 'A14.2.01.027', g: 'long ciliary', ev: 'nasociliary nerve gives of[^]{0,6}the following branches, viz[.] : the long root of the ciliary ganglion, the long ciliary' }),
  T('nc-05-zigomatico', 'ramo', 'nc-05-maxilar', 'Nervo zigomático', { ta: 'A14.2.01.056', g: 'zygomatic', ev: 'Zygomatic[.] Sphenopalatine[.] Posterior superior alveolar' }),
  T('nc-05-infraorbital', 'ramo', 'nc-05-maxilar', 'Nervo infraorbital', { ta: 'A14.2.01.059', g: 'infraorbital', ev: 'Infraorbital Nerve[^]{0,200}maxillary' }),
  T('nc-05-alveolar-sup-post', 'ramo', 'nc-05-maxilar', 'Nervos alveolares superiores posteriores', { ta: 'A14.2.01.050', g: 'posterior superior alveolar|posterior superior dental', ev: 'Zygomatic[.] Sphenopalatine[.] Posterior superior alveolar' }),
  T('nc-05-pterigopalatinos', 'ramo', 'nc-05-maxilar', 'Nervos pterigopalatinos', { ta: 'A14.2.01.039', g: 'sphenopalatine', ev: 'Zygomatic[.] Sphenopalatine[.] Posterior superior alveolar' }),
  T('nc-05-auriculotemporal', 'ramo', 'nc-05-mandibular', 'Nervo auriculotemporal', { ta: 'A14.2.01.074', g: 'auriculotemporal', ev: 'divides into auriculotemporal, lingual, and inferior alveolar nerves' }),
  T('nc-05-lingual', 'ramo', 'nc-05-mandibular', 'Nervo lingual', { ta: 'A14.2.01.081', g: 'lingual nerve', ev: 'divides into auriculotemporal, lingual, and inferior alveolar nerves' }),
  T('nc-05-alveolar-inferior', 'ramo', 'nc-05-mandibular', 'Nervo alveolar inferior', { ta: 'A14.2.01.089', g: 'inferior (alveolar|dental)', ev: 'divides into auriculotemporal, lingual, and inferior alveolar nerves' }),
  T('nc-05-bucal', 'ramo', 'nc-05-mandibular', 'Nervo bucal', { ta: 'A14.2.01.073', g: 'buccal nerve', ev: 'Its branches are the masseteric, deep temporal, buccinator' }),
  T('nc-05-masseterico', 'ramo', 'nc-05-mandibular', 'Nervo massetérico', { ta: 'A14.2.01.070', g: 'masseteric', ev: 'Its branches are the masseteric, deep temporal, buccinator' }),
  T('nc-05-temporais-profundos', 'ramo', 'nc-05-mandibular', 'Nervos temporais profundos', { ta: 'A14.2.01.071', g: 'deep temporal', ev: 'Its branches are the masseteric, deep temporal, buccinator' }),
  T('nc-05-mentual', 'ramo', 'nc-05-alveolar-inferior', 'Nervo mentual', { ta: 'A14.2.01.094', g: 'mental nerve', ev: 'of the inferior alveolar nerve are the mylohyoid, dental, incisive, and mental' }),
  T('nc-05-milo-hioideo', 'ramo', 'nc-05-alveolar-inferior', 'Nervo milo-hióideo', { ta: 'A14.2.01.090', g: 'mylohyoid', ev: 'of the inferior alveolar nerve are the mylohyoid, dental, incisive, and mental' }),
  // VII
  T('nc-07-temporais', 'ramo', 'nc-07-facial', 'Ramos temporais do facial', { ta: 'A14.2.01.109', ev: 'Temporal\. Zygomatic\. Buccal\.' }),
  T('nc-07-zigomaticos', 'ramo', 'nc-07-facial', 'Ramos zigomáticos do facial', { ta: 'A14.2.01.110', ev: 'Temporal\. Zygomatic\. Buccal\.' }),
  T('nc-07-bucais', 'ramo', 'nc-07-facial', 'Ramos bucais do facial', { ta: 'A14.2.01.111', ev: 'Temporal\. Zygomatic\. Buccal\.' }),
  T('nc-07-mandibular-marginal', 'ramo', 'nc-07-facial', 'Ramo marginal da mandíbula do facial', { ta: 'A14.2.01.113', ev: 'Temporal\. Zygomatic\. Buccal\. Mandibular' }),
  T('nc-07-cervical', 'ramo', 'nc-07-facial', 'Ramo cervical do facial', { ta: 'A14.2.01.114', ev: 'Temporal\. Zygomatic\. Buccal\. Mandibular\. Cervical' }),
  T('nc-07-corda-timpano', 'ramo', 'nc-07-facial', 'Corda do tímpano', { ta: 'A14.2.01.118', g: 'chorda tympani', ev: 'Chorda Tympani Nerve is given off from the facial' }),
  T('nc-07-petroso-maior', 'ramo', 'nc-07-facial', 'Nervo petroso maior', { ta: 'A14.2.01.117', g: 'greater superficial petrosal', ev: 'peripheral branches are continued into the chorda tympani and greater superficial petrosal' }),
  T('nc-07-estapedio', 'ramo', 'nc-07-facial', 'Nervo do estapédio', { ta: 'A14.2.01.101', g: 'Stapedius', ev: 'Nerve to the Stapedius muscle[.] Chorda tympani[.] Posterior auricular' }),
  T('nc-07-auricular-posterior', 'ramo', 'nc-07-facial', 'Nervo auricular posterior', { ta: 'A14.2.01.102', g: 'posterior auricular', ev: 'Nerve to the Stapedius muscle[.] Chorda tympani[.] Posterior auricular' }),
  // VIII
  T('nc-08-coclear', 'ramo', 'nc-08-vestibulococlear', 'Nervo coclear', { ta: 'A14.2.01.133', g: 'cochlear', ev: 'acoustic nerve consists of two distinct sets of fibers[^]{0,400}Cochlear Nerve[.] [^]{0,6}The cochlear nerve' }),
  T('nc-08-vestibular', 'ramo', 'nc-08-vestibulococlear', 'Nervo vestibular', { ta: 'A14.2.01.122', g: 'vestibular', ev: 'acoustic nerve consists of two distinct sets of fibers[^]{0,6000}Vestibular Nerve[.] [^]{0,6}The vestibular nerve or root' }),
  // IX
  T('nc-09-timpanico', 'ramo', 'nc-09-glossofaringeo', 'Nervo timpânico', { ta: 'A14.2.01.138', g: 'tympanic', ev: 'branches of distribution of the glossopharyngeal are: the t[a-z]+anic, carotid, pharyngeal, muscular, tonsillar, and lingual' }),
  T('nc-09-seio-carotideo', 'ramo', 'nc-09-glossofaringeo', 'Ramo do seio carotídeo', { ta: 'A14.2.01.146', g: 'carotid', ev: 'branches of distribution of the glossopharyngeal are: the t[a-z]+anic, carotid, pharyngeal, muscular, tonsillar, and lingual' }),
  T('nc-09-estilofaringeo', 'ramo', 'nc-09-glossofaringeo', 'Ramo estilofaríngeo', { ta: 'A14.2.01.145', g: 'Stylopharyngeus', ev: 'Muscular Branch [({]ramus stylopharyngeus[)}] is distributed to the Stylopharyngeus' }),
  T('nc-09-faringeos', 'ramo', 'nc-09-glossofaringeo', 'Ramos faríngeos do glossofaríngeo', { ta: 'A14.2.01.169', g: 'pharyngeal', ev: 'branches of distribution of the glossopharyngeal are: the t[a-z]+anic, carotid, pharyngeal, muscular, tonsillar, and lingual' }),
  T('nc-09-tonsilares', 'ramo', 'nc-09-glossofaringeo', 'Ramos tonsilares', { ta: 'A14.2.01.147', g: 'tonsillar', ev: 'branches of distribution of the glossopharyngeal are: the t[a-z]+anic, carotid, pharyngeal, muscular, tonsillar, and lingual' }),
  T('nc-09-linguais', 'ramo', 'nc-09-glossofaringeo', 'Ramos linguais do glossofaríngeo', { ta: 'A14.2.01.148', g: 'lingual', ev: 'branches of distribution of the glossopharyngeal are: the t[a-z]+anic, carotid, pharyngeal, muscular, tonsillar, and lingual' }),
  // X
  T('nc-10-meningeo', 'ramo', 'nc-10-vago', 'Ramo meníngeo do vago', { ta: 'A14.2.01.155', ev: 'The Meningeal[^]{0,30}Branch[^]{0,200}(ganglion|vagus)' }),
  T('nc-10-auricular', 'ramo', 'nc-10-vago', 'Ramo auricular do vago', { ta: 'A14.2.01.156', ev: 'Auricular Branch [({]ramus auricularis; nerve of Arnold[)}] arises from the jugular ganglion' }),
  T('nc-10-faringeo', 'ramo', 'nc-10-vago', 'Ramo faríngeo do vago', { ta: 'A14.2.01.158', ev: 'branches of distribution of the vagus are:[^]{0,160}Pharyngeal' }),
  T('nc-10-laringeo-superior', 'ramo', 'nc-10-vago', 'Nervo laríngeo superior', { ta: 'A14.2.01.160', ev: 'branches of distribution of the vagus are:[^]{0,260}Superior laryngeal' }),
  T('nc-10-laringeo-interno', 'ramo', 'nc-10-laringeo-superior', 'Ramo interno do laríngeo superior', { ta: 'A14.2.01.162', ev: 'internal branch [({]?ramus internus' }),
  T('nc-10-laringeo-externo', 'ramo', 'nc-10-laringeo-superior', 'Ramo externo do laríngeo superior', { ta: 'A14.2.01.189', ev: 'external branch [({]?ramus externus' }),
  T('nc-10-laringeo-recorrente', 'ramo', 'nc-10-vago', 'Nervo laríngeo recorrente', { ta: 'A14.2.01.166', ev: 'branches of distribution of the vagus are:[^]{0,300}Recurrent' }),
  T('nc-10-cardiacos-cervicais', 'ramo', 'nc-10-vago', 'Ramos cardíacos cervicais do vago', { ta: 'A14.2.01.164', ev: 'branches of distribution of the vagus are:[^]{0,300}Superior cardiac' }),
  T('nc-10-pulmonares', 'ramo', 'nc-10-vago', 'Ramos pulmonares (brônquicos) do vago', { ta: 'A14.2.01.171', ev: 'branches of distribution of the vagus are:[^]{0,400}Anterior bronchial' }),
  T('nc-10-esofagicos', 'ramo', 'nc-10-vago', 'Plexo esofágico do vago', { ta: 'A14.2.01.173', ev: 'branches of distribution of the vagus are:[^]{0,400}Esophageal' }),
  // XI
  T('nc-11-raiz-craniana', 'ramo', 'nc-11-acessorio', 'Raiz craniana do acessório', { ta: 'A14.2.01.185', ev: 'accessory nerve consists of two parts: a cranial and a spinal' }),
  T('nc-11-raiz-espinal', 'ramo', 'nc-11-acessorio', 'Raiz espinal do acessório', { ta: 'A14.2.01.186', ev: 'accessory nerve consists of two parts: a cranial and a spinal' }),
  // XII
  T('nc-12-linguais', 'ramo', 'nc-12-hipoglosso', 'Ramos linguais do hipoglosso', { ta: 'A14.2.01.192', ev: 'Muscular Branches are distributed to the Styloglossus, Hyoglossus, Geniohyoideus, and Genioglossus' }),
  T('nc-12-raiz-superior-alca', 'ramo', 'nc-12-hipoglosso', 'Raiz superior da alça cervical', { ta: 'A14.2.02.014', ev: 'Descending Ramus [({]ramus descendens; descendens hypoglossi' }),

  // ---------- nervos espinais (visão geral) ----------
  T('nervo-espinal-geral', 'nervo', 'nervos-espinais', 'Nervo espinal (estrutura geral)', { sec: 'espinais', ta: 'A14.2.00.027', ev: 'spinal nerves spring from the medulla spinalis' }),
  T('espinal-raiz-anterior', 'raiz', 'nervo-espinal-geral', 'Raiz anterior (ventral)', { ta: 'A14.2.00.029', ev: 'Anterior Root [({]radix anterior; ventral root' }),
  T('espinal-raiz-posterior', 'raiz', 'nervo-espinal-geral', 'Raiz posterior (dorsal)', { ta: 'A14.2.00.030', ev: 'Posterior Root [({]radix posterior; dorsal root' }),
  T('espinal-ramo-anterior', 'ramo', 'nervo-espinal-geral', 'Ramo anterior', { ta: 'A14.2.00.034', ev: 'anterior divisions of the spinal nerves supply the antero-lateral parts of the trunk' }),
  T('espinal-ramo-posterior', 'ramo', 'nervo-espinal-geral', 'Ramo posterior', { ta: 'A14.2.00.035', ev: 'POSTERIOR DIVISIONS OF THE SPINAL NERVES [({]RAMI POSTERIORES[)}][.] The posterior divisions are as a rule smaller than the anterior' }),
  T('nervos-cervicais', 'grupo', 'nervos-espinais', 'Nervos cervicais (C1-C8)', { sec: 'espinais', ev: 'Cervical, 8' }),
  T('nervos-toracicos', 'grupo', 'nervos-espinais', 'Nervos torácicos (T1-T12)', { sec: 'espinais', ev: 'Thoracic, 12' }),
  T('nervos-lombares', 'grupo', 'nervos-espinais', 'Nervos lombares (L1-L5)', { sec: 'espinais', ev: 'Lumbar, 5' }),
  T('nervos-sacrais', 'grupo', 'nervos-espinais', 'Nervos sacrais (S1-S5)', { sec: 'espinais', ev: 'Sacral, 5' }),
  T('nervo-coccigeo', 'nervo', 'nervos-espinais', 'Nervo coccígeo (Co1)', { sec: 'espinais', ev: 'Coccygeal, 1' }),
];

// Nervos individuais C1..S5 (31 pares): gerados a partir do grupo.
const GRUPOS = [
  ['c', 8, 'nervos-cervicais', 'Cervical', 'Cervical, 8'],
  ['t', 12, 'nervos-toracicos', 'Torácico', 'Thoracic, 12'],
  ['l', 5, 'nervos-lombares', 'Lombar', 'Lumbar, 5'],
  ['s', 5, 'nervos-sacrais', 'Sacral', 'Sacral, 5'],
];
for (const [p, n, pai, nome, ev] of GRUPOS) {
  for (let i = 1; i <= n; i++) {
    NOS.push(T(`${p}${i}`, 'nervo', pai, `Nervo ${nome.toLowerCase()} ${p.toUpperCase()}${i}`, { sec: 'espinais', ev, en: `${p.toUpperCase()}${i} spinal nerve` }));
  }
}

// ---------- plexo cervical ----------
NOS.push(
  T('plexo-cervical', 'plexo', 'nervos-espinais', 'Plexo cervical', { sec: 'cervical', ta: 'A14.2.02.012', ev: 'cervical plexus is formed by the anterior divisions of the upper four cervical nerves',
    fn: ['Formado pelos ramos anteriores dos quatro primeiros nervos cervicais.', 'cervical plexus is formed by the anterior divisions of the upper four cervical nerves'] }),
  T('plexo-cervical-c1', 'raiz', 'plexo-cervical', 'Ramo anterior de C1 (plexo cervical)', { sec: 'cervical', en: 'anterior division of C1', ev: 'formed by the anterior divisions of the upper four cervical nerves' }),
  T('plexo-cervical-c2', 'raiz', 'plexo-cervical', 'Ramo anterior de C2 (plexo cervical)', { sec: 'cervical', en: 'anterior division of C2', ev: 'formed by the anterior divisions of the upper four cervical nerves' }),
  T('plexo-cervical-c3', 'raiz', 'plexo-cervical', 'Ramo anterior de C3 (plexo cervical)', { sec: 'cervical', en: 'anterior division of C3', ev: 'formed by the anterior divisions of the upper four cervical nerves' }),
  T('plexo-cervical-c4', 'raiz', 'plexo-cervical', 'Ramo anterior de C4 (plexo cervical)', { sec: 'cervical', en: 'anterior division of C4', ev: 'formed by the anterior divisions of the upper four cervical nerves' }),
  T('cervical-occipital-menor', 'nervo', 'plexo-cervical', 'Nervo occipital menor', { ta: 'A14.2.02.017', g: 'Occipitalis minor|lesser occipital', ev: 'Smaller Occipital Nerve[^]{0,150}arises from the second cervical' }),
  T('cervical-auricular-magno', 'nervo', 'plexo-cervical', 'Nervo auricular magno', { ta: 'A14.2.02.018', ev: 'Great Auricular Nerve[^]{0,60}is the largest of the ascending branches' }),
  T('cervical-transverso-pescoco', 'nervo', 'plexo-cervical', 'Nervo cervical transverso', { ta: 'A14.2.02.021', ev: 'Cutaneous Cervical[^]{0,120}arises from the second and third cervical nerves' }),
  T('cervical-supraclaviculares', 'nervo', 'plexo-cervical', 'Nervos supraclaviculares', { ta: 'A14.2.02.024', ev: 'Supraclavicular Nerves[^]{0,100}arise from the third and fourth cer.ical nerves' }),
  T('cervical-frenico', 'nervo', 'plexo-cervical', 'Nervo frênico', { ta: 'A14.2.02.028', ev: 'Phrenic Nerve [({]n[.] phrenicus[^]{0,300}arises chiefly from the fourth cervical',
    fn: ['Nervo motor do diafragma; também leva fibras sensitivas ao pericárdio e à pleura.', 'Diaphragm'] }),
);

// ---------- plexo braquial ----------
const ev_pb = 'formed by the union of the anterior divisions of the lower four cervical nerves and the greater part of the anterior division of the first thoracic';
NOS.push(
  T('plexo-braquial', 'plexo', 'nervos-espinais', 'Plexo braquial', { sec: 'braquial', ta: 'A14.2.03.001', ev: ev_pb,
    fn: ['Rede que une os ramos anteriores de C5-C8 e a maior parte de T1 e supre o membro superior.', 'extends from the lower part of the side of the neck to the axilla'] }),
  ...[['c5', 'C5', 'tronco-superior'], ['c6', 'C6', 'tronco-superior'], ['c7', 'C7', 'tronco-medio'], ['c8', 'C8', 'tronco-inferior'], ['t1', 'T1', 'tronco-inferior']]
    .map(([k, L, tr]) => T(`pb-raiz-${k}`, 'raiz', 'plexo-braquial', `Raiz ${L} do plexo braquial`, { sec: 'braquial', en: `${L} root of brachial plexus`, ev: ev_pb, x: { contribui_para: [`pb-${tr}`] } })),
  T('pb-tronco-superior', 'tronco', 'plexo-braquial', 'Tronco superior (C5-C6)', { sec: 'braquial', ta: 'A14.2.03.004', ev: 'fifth and sixth cervical unite[^.]{0,80}to form a trunk', origens: ['pb-raiz-c5', 'pb-raiz-c6'] }),
  T('pb-tronco-medio', 'tronco', 'plexo-braquial', 'Tronco médio (C7)', { sec: 'braquial', ta: 'A14.2.03.005', ev: 'seventh cervical\\s*(THE CERVICAL NERVES \\d+\\s*)?runs out alone', origens: ['pb-raiz-c7'] }),
  T('pb-tronco-inferior', 'tronco', 'plexo-braquial', 'Tronco inferior (C8-T1)', { sec: 'braquial', ta: 'A14.2.03.006', ev: 'eighth cervical and first thoracic also unite to form one trunk', origens: ['pb-raiz-c8', 'pb-raiz-t1'] }),
  ...['superior', 'medio', 'inferior'].flatMap((tr) => ['anterior', 'posterior'].map((d) =>
    T(`pb-div-${d}-${tr}`, 'divisão', `pb-tronco-${tr}`, `Divisão ${d === 'anterior' ? 'anterior' : 'posterior'} do tronco ${tr === 'medio' ? 'médio' : tr}`, { sec: 'braquial', en: `${d} division of ${tr === 'medio' ? 'middle' : tr} trunk`, ev: 'Three trunks[^.]{0,40}upper, middle, and lower[^.]{0,200}splits into an anterior and a posterior division' }))),
  T('pb-fasciculo-lateral', 'fascículo', 'plexo-braquial', 'Fascículo lateral', { sec: 'braquial', ta: 'A14.2.03.021', ev: 'anterior divisions of the upper and middle trunks unite to form a cord[^.]{0,200}lateral cord', origens: ['pb-div-anterior-superior', 'pb-div-anterior-medio'] }),
  T('pb-fasciculo-medial', 'fascículo', 'plexo-braquial', 'Fascículo medial', { sec: 'braquial', ta: 'A14.2.03.022', ev: 'anterior division of the lower trunk[^.]{0,200}medial cord', origens: ['pb-div-anterior-inferior'] }),
  T('pb-fasciculo-posterior', 'fascículo', 'plexo-braquial', 'Fascículo posterior', { sec: 'braquial', ta: 'A14.2.03.023', ev: 'posterior divisions of all three trunks unite to form [a-z]+ posterior cord', origens: ['pb-div-posterior-superior', 'pb-div-posterior-medio', 'pb-div-posterior-inferior'] }),
  T('pb-musculocutaneo', 'nervo', 'pb-fasciculo-lateral', 'Nervo musculocutâneo', { sec: 'braquial', ta: 'A14.2.03.024', ev: 'Musculocutaneous Nerve[^]{0,60}arises from the lateral cord of the brachial plexus' }),
  T('pb-mediano', 'nervo', 'pb-fasciculo-lateral', 'Nervo mediano', { sec: 'braquial', ta: 'A14.2.03.031', ev: 'It arises by two roots, one from the lateral and one from the medial cord of the brachial plexus', origens: ['pb-fasciculo-medial'] }),
  T('pb-ulnar', 'nervo', 'pb-fasciculo-medial', 'Nervo ulnar', { sec: 'braquial', ta: 'A14.2.03.040', ev: 'Ulnar Nerve[^]{0,200}It arises from the medial cord of the brachial plexus' }),
  T('pb-axilar', 'nervo', 'pb-fasciculo-posterior', 'Nervo axilar', { sec: 'braquial', ta: 'A14.2.03.059', ev: 'Axillary Nerve [({]n[.] axillaris[^]{0,120}arises from the posterior cord' }),
  T('pb-radial', 'nervo', 'pb-fasciculo-posterior', 'Nervo radial', { sec: 'braquial', ta: 'A14.2.03.049', ev: 'Radial Nerve [({]n[.] radialis[^]{0,120}is the continuation of the posterior cord' }),
  // ramos supraclaviculares
  T('pb-escapular-dorsal', 'ramo', 'pb-raiz-c5', 'Nervo escapular dorsal', { sec: 'braquial', ta: 'A14.2.03.011', ev: 'Dorsal Scapular Nerve[^]{0,200}arises from the fifth cervical' }),
  T('pb-supraescapular', 'ramo', 'pb-tronco-superior', 'Nervo supraescapular', { sec: 'braquial', ta: 'A14.2.03.014', ev: 'Suprascapular[^]{0,100}arises from the trunk formed by the union of the fifth and sixth cervical' }),
  T('pb-toracico-longo', 'ramo', 'plexo-braquial', 'Nervo torácico longo', { sec: 'braquial', ta: 'A14.2.03.012', ev: 'Long Thoracic Nerve[^]{0,160}arises' }),
  T('pb-subclavio', 'ramo', 'plexo-braquial', 'Nervo para o subclávio', { sec: 'braquial', ta: 'A14.2.03.013', ev: 'Nerve to the Subclavius[^]{0,160}arises' }),
  // ramos musculocutâneo / mediano / ulnar / axilar / radial
  T('mc-cutaneo-lateral-antebraco', 'ramo', 'pb-musculocutaneo', 'Nervo cutâneo lateral do antebraço', { sec: 'braquial', ta: 'A14.2.03.026', ev: 'continued into the forearm as the lateral antibrachial cutaneous nerve' }),
  T('med-interosseo-anterior', 'ramo', 'pb-mediano', 'Nervo interósseo anterior do antebraço', { sec: 'braquial', ta: 'A14.2.03.034', ev: 'branches are: muscular, volar interosseous, and palmar' }),
  T('med-palmar', 'ramo', 'pb-mediano', 'Ramo palmar do mediano', { sec: 'braquial', ta: 'A14.2.03.036', ev: 'branches are: muscular, volar interosseous, and palmar' }),
  T('uln-dorsal', 'ramo', 'pb-ulnar', 'Ramo dorsal do ulnar', { sec: 'braquial', ta: 'A14.2.03.042', ev: 'dorsal branch [({]ramus dorsalis manus' }),
  T('uln-superficial', 'ramo', 'pb-ulnar', 'Ramo superficial do ulnar', { sec: 'braquial', ta: 'A14.2.03.045', ev: 'dividing into a superficial and a deep branch[.] The superficial branch [({]ramus superficialis' }),
  T('uln-profundo', 'ramo', 'pb-ulnar', 'Ramo profundo do ulnar', { sec: 'braquial', ta: 'A14.2.03.048', ev: 'dividing into a superficial and a deep branch[.] The superficial branch[^]{0,700}deep branch' }),
  T('rad-interosseo-posterior', 'ramo', 'pb-radial', 'Nervo interósseo posterior do antebraço', { sec: 'braquial', ta: 'A14.2.03.055', ev: 'Deep Branch of the Radial Nerve [({]n[.] interosseus dorsalis' }),
  T('rad-superficial', 'ramo', 'pb-radial', 'Ramo superficial do radial', { sec: 'braquial', ta: 'A14.2.03.056', ev: 'The Superficial Branch of the Radial Nerve' }),
  T('ax-cutaneo-lateral-sup-braco', 'ramo', 'pb-axilar', 'Nervo cutâneo lateral superior do braço', { sec: 'braquial', ta: 'A14.2.03.061', ev: 'Axillary Nerve[^]{0,1800}upper lateral cutaneous' }),
);

// ---------- nervos torácicos ----------
NOS.push(
  T('tor-intercostais', 'nervo', 'nervos-toracicos', 'Nervos intercostais', { sec: 'toracicos', ta: 'A14.2.04.006', ev: 'named thoracic intercostal nerves' }),
  T('tor-subcostal', 'nervo', 'nervos-toracicos', 'Nervo subcostal (T12)', { sec: 'toracicos', ta: 'A14.2.04.016' }),
  T('tor-intercostobraquial', 'ramo', 'tor-intercostais', 'Nervo intercostobraquial', { sec: 'toracicos', ta: 'A14.2.04.012', ev: 'it is named the intercosto[^]{0,60}brachial nerve' }),
);

// ---------- plexo lombar ----------
NOS.push(
  T('plexo-lombar', 'plexo', 'nervos-espinais', 'Plexo lombar', { sec: 'lombar', ta: 'A14.2.07.002', ev: 'lumbar plexus? is formed by the loops of communication between the anterior divisions of the first',
    fn: ['Formado por alças entre os ramos anteriores dos primeiros nervos lombares.', 'formed by the loops of communication between the anterior divisions'] }),
  T('lom-iliohipogastrico', 'nervo', 'plexo-lombar', 'Nervo ílio-hipogástrico', { sec: 'lombar', ta: 'A14.2.07.003', ev: 'Iliohypogastric Nerve [({]n[.] iliohypogastricus[)}] arises from the first lumbar nerve' }),
  T('lom-ilioinguinal', 'nervo', 'plexo-lombar', 'Nervo ilioinguinal', { sec: 'lombar', ta: 'A14.2.07.006', ev: 'Ilioinguinal Nerve[^]{0,80}arises with it from the first lumbar nerve' }),
  T('lom-genitofemoral', 'nervo', 'plexo-lombar', 'Nervo genitofemoral', { sec: 'lombar', ta: 'A14.2.07.008', ev: 'Genitofemoral Nerve[^]{0,80}arises from the first and second lumbar nerves' }),
  T('lom-cutaneo-femoral-lateral', 'nervo', 'plexo-lombar', 'Nervo cutâneo femoral lateral', { sec: 'lombar', ta: 'A14.2.07.011', ev: 'Lateral Femoral Cutaneous Nerve[^]{0,100}arises from the dorsal divisions of the second and third lumbar' }),
  T('lom-femoral', 'nervo', 'plexo-lombar', 'Nervo femoral', { sec: 'lombar', ta: 'A14.2.07.020', ev: 'Femoral Nerve [({]n[.] femoralis[^]{0,100}the largest branch of the lumbar plexus' }),
  T('lom-obturatorio', 'nervo', 'plexo-lombar', 'Nervo obturatório', { sec: 'lombar', ta: 'A14.2.07.012', ev: 'Obturator Nerve [({][a-z]+[.] obturatorius[)}] arises from the ventral divisions of the second, third, and fourth lumbar' }),
  T('lom-obturatorio-acessorio', 'nervo', 'plexo-lombar', 'Nervo obturatório acessório', { sec: 'lombar', ta: 'A14.2.07.019', ev: 'Accessory Obturator Nerve[^]{0,150}arises from the ventral divisions of the third and fourth lumbar' }),
  T('lom-safeno', 'ramo', 'lom-femoral', 'Nervo safeno', { sec: 'lombar', ta: 'A14.2.07.023', ev: 'Saphenous Nerve [({]n[.] saphenus[^]{0,120}largest cutaneous branch of the femoral' }),
);

// ---------- plexo sacral ----------
NOS.push(
  T('plexo-sacral', 'plexo', 'nervos-espinais', 'Plexo sacral', { sec: 'sacral', ta: 'A14.2.07.027', ev: 'sacral plexus is formed by the lumbosacral trunk',
    fn: ['Formado pelo tronco lombossacral e pelos ramos anteriores dos primeiros nervos sacrais.', 'sacral plexus is formed by the lumbosacral trunk'] }),
  T('sac-gluteo-superior', 'nervo', 'plexo-sacral', 'Nervo glúteo superior', { sec: 'sacral', ta: 'A14.2.07.031', ev: 'Superior Gluteal Nerve[^]{0,80}arises from the dorsal division.s of the fourth and fif[a-z]+ lumbar' }),
  T('sac-gluteo-inferior', 'nervo', 'plexo-sacral', 'Nervo glúteo inferior', { sec: 'sacral', ta: 'A14.2.07.032', ev: 'Inferior Gluteal Nerve[^]{0,80}arises from the dorsal divisions of the fifth lumbar' }),
  T('sac-piriforme', 'ramo', 'plexo-sacral', 'Nervo do piriforme', { sec: 'sacral', ta: 'A14.2.07.029', ev: 'Nerve to the Piriformis arises from the dorsal division' }),
  T('sac-cutaneo-posterior-coxa', 'nervo', 'plexo-sacral', 'Nervo cutâneo posterior da coxa', { sec: 'sacral', ta: 'A14.2.07.033', ev: 'Posterior Femoral Cutaneous Nerve[^]{0,200}It arises partly from' }),
  T('sac-pudendo', 'nervo', 'plexo-sacral', 'Nervo pudendo', { sec: 'sacral', ta: 'A14.2.07.037', ev: 'Pudendal Nerve [({]n[.] pudend[^]{0,200}arises' }),
  T('sac-isquiatico', 'nervo', 'plexo-sacral', 'Nervo isquiático', { sec: 'sacral', ta: 'A14.2.07.046', ev: 'band itself is continued as the sciatic nerve',
    fn: ['Maior nervo do corpo; divide-se em tibial e fibular comum.', 'largest nerve in the body'] }),
  T('sac-tibial', 'nervo', 'sac-isquiatico', 'Nervo tibial', { sec: 'sacral', ta: 'A14.2.07.058', ev: 'divides into two large branches, the tibial and common peroneal nerves' }),
  T('sac-fibular-comum', 'nervo', 'sac-isquiatico', 'Nervo fibular comum', { sec: 'sacral', ta: 'A14.2.07.047', ev: 'divides into two large branches, the tibial and common peroneal nerves' }),
  T('tib-plantar-medial', 'ramo', 'sac-tibial', 'Nervo plantar medial', { sec: 'sacral', ta: 'A14.2.07.066', ev: 'medial plantar nerve [({]n[.] plantaris medialis[^]{0,200}terminal divisions of the tibial nerve' }),
  T('tib-plantar-lateral', 'ramo', 'sac-tibial', 'Nervo plantar lateral', { sec: 'sacral', ta: 'A14.2.07.069', ev: 'divides beneath the laciniate ligament into the medial and lateral plantar nerves' }),
  T('tib-sural-medial', 'ramo', 'sac-tibial', 'Nervo cutâneo sural medial', { sec: 'sacral', ta: 'A14.2.07.061', ev: 'branches of this nerve are :? articular, muscular, medial sural cutaneous' }),
  T('fib-superficial', 'ramo', 'sac-fibular-comum', 'Nervo fibular superficial', { sec: 'sacral', ta: 'A14.2.07.050', ev: 'divides beneath the muscle into the superficial and deep peroneal nerves' }),
  T('fib-profundo', 'ramo', 'sac-fibular-comum', 'Nervo fibular profundo', { sec: 'sacral', ta: 'A14.2.07.055', ev: 'divides beneath the muscle into the superficial and deep peroneal nerves' }),
  T('fib-sural-lateral', 'ramo', 'sac-fibular-comum', 'Nervo cutâneo sural lateral', { sec: 'sacral', ta: 'A14.2.07.048', ev: 'gives off articular and lateral sural cutaneous nerves' }),
);

// ---------- simpático ----------
NOS.push(
  T('simp-tronco', 'nervo', 'divisao-autonoma', 'Tronco simpático (cadeia)', { sec: 'simpatico', ta: 'A14.3.01.002', ev: 'cervical portion of the sympathetic trunk consists of three ganglia',
    fn: ['Cadeia de gânglios de cada lado da coluna vertebral, ligada aos nervos espinais por ramos comunicantes.', 'sympathetic trunk'] }),
  T('simp-ramo-branco', 'ramo', 'simp-tronco', 'Ramo comunicante branco', { sec: 'simpatico', ta: 'A14.3.01.007', ev: 'white rami communicantes and proceed to the sympathetic trunk' }),
  T('simp-ramo-cinzento', 'ramo', 'simp-tronco', 'Ramo comunicante cinzento', { sec: 'simpatico', ta: 'A14.3.01.006', ev: 'gray rami comm[a-z]+ to all the spinal nerves' }),
  T('simp-gg-cervical-superior', 'gânglio', 'simp-tronco', 'Gânglio cervical superior', { sec: 'simpatico', ta: 'A14.3.01.009', ev: 'cervical portion of the sympathetic trunk consists of three ganglia, distinguished, according to their positions, as the superior, middle, and inferior ganglia' }),
  T('simp-gg-cervical-medio', 'gânglio', 'simp-tronco', 'Gânglio cervical médio', { sec: 'simpatico', ta: 'A14.3.01.016', ev: 'cervical portion of the sympathetic trunk consists of three ganglia, distinguished, according to their positions, as the superior, middle, and inferior ganglia' }),
  T('simp-gg-cervical-inferior', 'gânglio', 'simp-tronco', 'Gânglio cervical inferior', { sec: 'simpatico', ta: 'A14.3.01.019', ev: 'cervical portion of the sympathetic trunk consists of three ganglia, distinguished, according to their positions, as the superior, middle, and inferior ganglia' }),
  T('simp-gg-toracicos', 'gânglio', 'simp-tronco', 'Gânglios torácicos', { sec: 'simpatico', ta: 'A14.3.01.024', ev: 'thoracic portion of the sympathetic trunk[^]{0,300}ganglia' }),
  T('simp-gg-lombares', 'gânglio', 'simp-tronco', 'Gânglios lombares', { sec: 'simpatico', ta: 'A14.3.01.033', ev: 'abdominal portion of the sympathetic trunk[^]{0,300}four lumbar ganglia' }),
  T('simp-gg-sacrais', 'gânglio', 'simp-tronco', 'Gânglios sacrais', { sec: 'simpatico', ta: 'A14.3.01.035', ev: 'pelvic portion of the sympathetic trunk[^]{0,400}(sacral|ganglia)' }),
  T('simp-esplancnico-maior', 'ramo', 'simp-tronco', 'Nervo esplâncnico maior', { sec: 'simpatico', ev: 'greater splanchnic nerve [({]71[.] splanchnicus major[^]{0,200}formed by branches from the fifth to the ninth or tenth thoracic ganglia' }),
  T('simp-esplancnico-menor', 'ramo', 'simp-tronco', 'Nervo esplâncnico menor', { sec: 'simpatico', ev: 'lesser splanchnic nerve [({]/[?][.] splanchnicus minor[)}] is formed by filaments from the ninth and tenth' }),
  T('simp-esplancnico-minimo', 'ramo', 'simp-tronco', 'Nervo esplâncnico mínimo', { sec: 'simpatico', ev: 'lowest splanchnic nerve [({]n[.] splanchnicus imus[^]{0,80}arises from the last thoracic ganglion' }),
);

NOS.push(
  T('pb-peitoral-lateral', 'ramo', 'pb-fasciculo-lateral', 'Nervo peitoral lateral', { sec: 'braquial', ta: 'A14.2.03.018', ev: 'lateral anterior thoracic[^]{0,160}arises from the lateral cord' }),
  T('pb-peitoral-medial', 'ramo', 'pb-fasciculo-medial', 'Nervo peitoral medial', { sec: 'braquial', ta: 'A14.2.03.017', ev: 'medial anterior thoracic[^]{0,60}arises from the medial cord' }),
  T('pb-subescapulares', 'ramo', 'pb-fasciculo-posterior', 'Nervos subescapulares', { sec: 'braquial', ta: 'A14.2.03.015', ev: 'Subscapular Nerves[^]{0,100}spring from the posterior cord' }),
  T('pb-toracodorsal', 'ramo', 'pb-fasciculo-posterior', 'Nervo toracodorsal', { sec: 'braquial', ta: 'A14.2.03.016', ev: 'Thoracodorsal Nerve[^]{0,120}a branch of the posterior cord' }),
);

// ---------- afirmações adicionais dos pares cranianos (cada uma provada por uma frase do Gray) ----------
const add = (id, o) => Object.assign(NOS.find((n) => n[0] === id)[4], o);
add('nc-05-trigemeo', { origem: ['Face lateral da ponte, perto da borda superior, por uma raiz motora pequena e uma raiz sensitiva grande.', 'It emerges from the side of the pons, near its upper border, by a small motor and a large sensory root'] });
add('nc-06-abducente', { origem: ['Sulco entre a borda inferior da ponte e a pirâmide do bulbo.', 'emerge in the furrow between the lower border of the pons and the upper end of th'] });
add('nc-07-facial', { fn: ['Tem uma parte motora e uma parte sensitiva (nervo intermédio).', 'consists of a motor and a sensory part'], origem: ['Borda inferior da ponte, no recesso entre a oliva e o pedúnculo inferior.', 'emerge at the lower border of the pons in the recess between the olive and the inferior peduncle'] });
add('nc-08-vestibulococlear', { fn: ['Duas partes: a coclear (nervo da audição) e a vestibular (equilíbrio).', 'cochlear nerve or root, the nerve of hearing'] });
add('nc-09-glossofaringeo', { fn: ['Contém fibras motoras e sensitivas e se distribui à língua e à faringe.', 'contains both motor and sensory fibers, and is distributed, as its name implies, to the tongue and pharynx'],
  terr: ['Sensibilidade geral da mucosa da faringe, das fauces e da tonsila palatina; gustação da parte posterior da língua.', 'nerve of ordinary sensation to the mucous membrane of the pharynx, fauces, and palatine tonsil, and the nerve of taste to the posterior part of the tongue'] });
add('nc-10-vago', { origem: ['Sulco entre a oliva e o pedúnculo inferior do bulbo, abaixo do glossofaríngeo, por oito ou dez filamentos.', 'attached by eight or ten filaments to the medulla oblongata in the groove between the olive and the inferior peduncle'],
  terr: ['Percorre o pescoço e o tórax até o abdome.', 'passes through the neck and thorax to the abdomen'] });
add('nc-11-acessorio', { fn: ['Tem duas partes: craniana e espinal.', 'consists of two parts: a cranial and a spinal'], origem: ['Parte craniana: radículas na lateral do bulbo, abaixo das raízes do vago.', 'emerge as four or five delicate rootlets from the side of the medulla oblongata'] });
add('nc-12-hipoglosso', { fn: ['Nervo motor da língua.', 'is the motor nerve of the tongue'], origem: ['Sulco anterolateral do bulbo, entre a pirâmide e a oliva.', 'emerge[ a-z]{0,4} the antero-lateral sulcus between the pyramid and the olive'] });
