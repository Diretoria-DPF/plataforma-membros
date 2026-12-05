/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * identidade.mjs — regras de identidade das sementes do catálogo do Laboratório (validação de 04/12/2026).
 *
 * O PubChem guarda polímeros e misturas como "substâncias" de depositantes cuja estrutura padronizada é a do monômero
 * ou de um componente. Por isso a busca por nome devolve, por exemplo, o etilenoglicol (CID 174) para
 * "polyethylene glycol 20000", o octametiltrissiloxano para "dimethicone 350" e a sarcosina para "coco-betaine",
 * enquanto o CAS da fonte (25322-68-3, 9006-65-9, 68424-94-2) não identifica composto nenhum. Duas regras:
 *
 *  1. Nome de polímero ou de mistura (em inglês ou português, da própria fonte) nunca vira ficha de molécula: vira ficha
 *     de polímero ou de mistura, sem estrutura, sem 3D e sem propriedades de molécula pequena (polimeros-misturas.csv).
 *  2. A semente que traz CAS e só se resolveu por nome ou UNII depois que o CAS falhou não tem identidade confirmada:
 *     vai para nao-resolvidos.csv com o motivo, em vez de emprestar nome e CAS a outra molécula.
 */
import { normalizar } from '../sementes.mjs';

/** Polímeros (cadeia de tamanho variável). Testado contra o nome normalizado (sem acento, minúsculo, só [a-z0-9 ]). */
export const RE_POLIMERO = new RegExp([
  'polyethylene glycol', 'polyethylene oxide', 'macrogol', 'polietilenoglicol', 'polyoxyl', 'polioxil', 'polyoxyethylene', 'polioxietileno',
  'polypropylene glycol', '\\bpeg \\d', '\\bppg \\d', 'steareth', 'ceteth', 'laureth', 'oleth', 'ceteareth', 'polidocanol',
  'polyglyceryl', 'poliglicerila', 'poliglicerol', 'polyglycerol',
  'povidon', 'polyvinyl', 'polivinil', 'polyvinylpolypyrrolidone', 'copovidon',
  'dimeth?icon', 'dimeticon', 'simeth?icon', 'simeticon', 'polydimethylsiloxane', 'polidimetilsiloxano', 'cyclomethicone(?! \\d)', 'ciclometicona(?! \\d)',
  'carbomer', 'carbomero', 'carbopol', 'polyacryl', 'poliacril', 'polymethacryl', 'polimetacril', 'methacrylic acid copolymer', 'ammonio methacrylate',
  'poloxamer', 'poloxamero', 'polysorbat', 'polissorbato',
  'cellulose', 'celulose', 'carmelose', 'hipromelose', 'hypromellose', 'hietelose', 'hiprolose', 'hyprolose', 'croscarmellose', 'croscarmelose',
  'starch', '\\bamido\\b', 'dextran', '(?<!cyclo|ciclo)dextrin', 'pullulan', 'chitosan', 'quitosana', 'alginat',
  'carrageenan', 'carragenina', 'xanthan', 'xantana', '\\bguar\\b', '\\bpectin', 'gelatin', 'acacia', 'tragacanth', 'tragacanto',
  'copolymer', 'copolimero', 'homopolymer', 'polymer', 'polimero', 'polyquaternium', 'poliquaternio',
  'polyethylene\\b', 'polietileno\\b', 'polypropylene\\b', 'polipropileno\\b', 'polystyrene', 'poliestireno', 'polyamide', 'nylon',
  'polylactide', 'polilactideo', 'polyglactin', 'lactide', 'glycolide', 'glicolida', 'polyestradiol', 'poliestradiol', 'pentosan polysulfate',
  'polyhexanide', 'poliexanida', 'polihexanida',
].join('|'));

/** Misturas de composição variável (gorduras, óleos, extratos, frações). */
export const RE_MISTURA = new RegExp([
  '\\bcoco', 'cocoyl', 'cocoamido', 'cocamid', 'palmitostear', 'palm kernel', '\\btallow', '\\bsebo\\b', 'hydrogenated', 'hidrogenad',
  '\\b(mineral|castor|olive|soybean|soya|corn|cottonseed|peanut|sesame|coconut|palm|almond|sunflower|safflower|rapeseed|canola|jojoba|melaleuca|tea tree|eucalyptus|peppermint|spearmint|lavender|rose|orange|lemon|lime|clove|cinnamon|anise|fish|cod liver|vegetable|linseed|wheat germ|avocado|apricot kernel|shea) (seed |kernel |liver |leaf |peel |flower )?oil',
  '^oils ', '^oleos? (de|mineral)\\b', 'essential oil', 'fatty acids?\\b', 'acidos graxos', 'glycerides', 'glicerideos',
  'mono and di', 'mono e di', '\\bwax\\b', '\\bcera\\b', 'beeswax', 'lanolin', 'lanolina', 'petrolatum', 'vaselina', 'paraffin', 'parafina',
  'lecithin', 'lecitina', '\\bsoy(a|bean)?\\b', '\\bsoja\\b', '\\begg( yolk)?\\b', '\\bgema de ovo\\b', 'cetostearyl', 'cetoestearil', 'emulsifying',
  'extract', 'extrato', 'hydrolyzed', 'hidrolisad', 'tincture', 'tintura', '\\bmixture', 'mistura', '\\bc\\d{1,2} \\d{1,2}\\b',
  'alkyl (glycoside|glucoside|polyglucoside|benzoate|sulfate)', 'essence', 'essencia', 'fragrance', 'fragrancia', 'flavor', '\\baroma\\b',
  '\\brosin', 'colofonia', 'shellac', 'goma laca', '\\bresin\\b', '\\bresina\\b', '\\btar\\b', 'alcatrao', 'caramel', 'honey', '\\bmel\\b',
  'molasses', 'melaco',
].join('|'));

/** 'polimero' | 'mistura' | null pelo(s) nome(s) da própria fonte. Polímero vence mistura ("polyoxyl hydrogenated castor oil"). */
export function tipoMacro(nomes) {
  const ns = (Array.isArray(nomes) ? nomes : [nomes]).map(normalizar).filter(Boolean);
  if (ns.some((n) => RE_POLIMERO.test(n))) return 'polimero';
  if (ns.some((n) => RE_MISTURA.test(n))) return 'mistura';
  return null;
}

/** Como o CID da semente foi achado (resolver.mjs grava em `p.via`). */
export const VIAS = ['fonte', 'inchikey', 'cas', 'nome', 'nome_apos_cas', 'unii'];

/**
 * A semente tem identidade confirmada? Não quando trouxe CAS válido e o CID só veio por nome ou UNII depois que o CAS
 * não achou composto: no PubChem, CAS sem composto é o sinal de polímero, mistura ou substância sem estrutura única.
 */
export function identidadeConfirmada(p) {
  return !(p.cas && (p.via === 'nome_apos_cas' || p.via === 'unii'));
}

/** Id de ficha que não é molécula: UNII-<UNII da FDA>, WD-<item do Wikidata> ou NOME-<nome normalizado>. */
export const RE_ID_MACRO = /^(UNII-[A-Z0-9]{10}|WD-Q\d+|NOME-[a-z0-9-]{2,80})$/;
export function idMacro({ unii, qid, nome }) {
  if (unii) return `UNII-${unii}`;
  if (qid) return `WD-${qid}`;
  return `NOME-${normalizar(nome).replace(/ /g, '-').slice(0, 80)}`;
}
