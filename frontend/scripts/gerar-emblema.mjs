/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * gerar-emblema.mjs — gera o emblema de CARREGAMENTO (modulos/shared/emblema/) a partir do emblema das telas de erro,
 * para que os dois nunca se afastem:
 *   - emblema.svg: o mesmo desenho de erro.html (só a marcação, sem estilo);
 *   - emblema.css: as cores e o visual de erro.css, com escopo .laift-emblema, e o movimento do modo carregamento
 *     (emblema já formado, só os ciclos sutis; sem a entrada de ~6 s). Movimento reduzido: parado e completo.
 * Uso: node scripts/gerar-emblema.mjs [--conferir]   (--conferir falha se os arquivos gerados estiverem desatualizados)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = path.join(RAIZ, 'modulos', 'shared', 'emblema');
const CABECALHO = `/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
`;

/** Marcação do emblema de erro.html (de <svg class="emb" até o </svg> correspondente). */
export function extrairSvg(html) {
  const ini = html.indexOf('<svg class="emb"');
  if (ini < 0) throw new Error('emblema não encontrado em erro.html');
  const fim = html.indexOf('</svg>', ini);
  const svg = html.slice(ini, fim + 6).replace('<svg class="emb"', '<svg xmlns="http://www.w3.org/2000/svg" class="emb"');
  return '<!-- Gerado por frontend/scripts/gerar-emblema.mjs a partir de erro.html. Não editar à mão. -->\n' + svg + '\n';
}

/** Cores e visual (sem movimento) de erro.css, com o escopo trocado de .err-pagina para .laift-emblema. */
export function extrairCss(css) {
  const linhas = css.split('\n');
  // Paleta base (só as variáveis --e-*) das três linhas de tema da página.
  const vars = (l) => (l.match(/--e-[a-z0-9]+:[^;}]+/g) || []).join(';');
  const claro = linhas.find((l) => l.startsWith('.err-pagina{--e-roxo'));
  const escuroMedia = linhas.find((l) => l.startsWith('@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .err-pagina{--e-roxo'));
  const escuro = linhas.find((l) => l.startsWith(':root[data-theme="dark"] .err-pagina{--e-roxo'));
  const ini = linhas.findIndex((l) => l.startsWith('/* Emblema animado das telas de erro */'));
  const fim = linhas.findIndex((l) => l.startsWith('/* Movimento (~6 s de entrada)'));
  if (!claro || !escuroMedia || !escuro || ini < 0 || fim < 0) throw new Error('erro.css mudou: ajuste gerar-emblema.mjs');
  const visual = linhas.slice(ini + 1, fim).join('\n').replace(/\.err-pagina/g, '.laift-emblema');
  return [
    `.laift-emblema{${vars(claro)}}`,
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .laift-emblema{${vars(escuroMedia)}}}`,
    `:root[data-theme="dark"] .laift-emblema{${vars(escuro)}}`,
    visual,
  ].join('\n');
}

const MOVIMENTO = `/* Modo carregamento: o emblema já aparece formado e só os ciclos rodam (moléculas flutuando, folhas caindo, anéis
   deslizando pela naja, respiração, língua, gota de veneno com onda, bolhas e brilho no aro). */
.laift-emblema{position:relative;display:block;width:160px;max-width:100%;aspect-ratio:1}
.laift-emblema:not(.laift-emblema-pronto) .laift-emblema-marca,.laift-emblema-vazio{display:none}
.laift-emblema .emb-queda{display:none}
.laift-emblema-marca{position:absolute;left:50%;bottom:4.5%;width:26%;height:auto;transform:translateX(-50%);border-radius:50%;box-shadow:0 0 0 2px var(--e-ouro),0 4px 12px rgba(40,20,50,.25);background:#fbf8f1}
@media (prefers-reduced-motion:no-preference){
.laift-emblema .emb-contas,.laift-emblema .emb-tic,.laift-emblema .emb-ond,.laift-emblema .emb-aura{transform-box:fill-box;transform-origin:center}
.laift-emblema .emb-lingua,.laift-emblema .emb-gota{transform-box:fill-box;transform-origin:50% 0}
.laift-emblema .emb-contas{animation:emb-gira 140s linear infinite}
.laift-emblema .emb-tic{animation:emb-gira 200s linear infinite reverse}
.laift-emblema .emb-m{animation:emb-flutua 7s ease-in-out infinite alternate}
.laift-emblema .emb-mols>:nth-child(2n) .emb-m{animation-duration:9s;animation-direction:alternate-reverse}
.laift-emblema .emb-m-gira{transform-box:fill-box;transform-origin:center;animation:emb-flutua 8s ease-in-out infinite alternate,emb-gira 40s linear infinite}
.laift-emblema .emb-at-o,.laift-emblema .emb-at-n{animation:emb-pisca 4s ease-in-out infinite}
.laift-emblema .emb-aura{opacity:.4;animation:emb-aura 6s ease-in-out infinite}
.laift-emblema .emb-brilho{animation:emb-brilho 9s 1.2s ease-in-out infinite}
.laift-emblema .emb-queda{display:inline}
.laift-emblema .emb-q{opacity:0;animation:emb-cai 10s linear infinite}
.laift-emblema .emb-qb{transform-box:view-box;transform-origin:0 -22px;animation:emb-balanca 2.8s ease-in-out infinite alternate}
.laift-emblema .emb-queda>:nth-child(2) .emb-q{animation-duration:12s;animation-delay:.6s}
.laift-emblema .emb-queda>:nth-child(3) .emb-q{animation-duration:11s;animation-delay:1.3s}
.laift-emblema .emb-queda>:nth-child(4) .emb-q{animation-duration:9.5s;animation-delay:1.9s}
.laift-emblema .emb-queda>:nth-child(5) .emb-q{animation-duration:13s;animation-delay:3s}
.laift-emblema .emb-queda>:nth-child(6) .emb-q{animation-duration:10.5s;animation-delay:3.8s}
.laift-emblema .emb-queda>:nth-child(7) .emb-q{animation-duration:12.5s;animation-delay:5.2s}
.laift-emblema .emb-queda>:nth-child(8) .emb-q{animation-duration:11.5s;animation-delay:6.4s}
.laift-emblema .emb-queda>:nth-child(2n) .emb-qb{animation-duration:3.4s;animation-direction:alternate-reverse}
.laift-emblema .emb-queda>:nth-child(3n) .emb-qb{animation-duration:2.3s}
.laift-emblema .emb-cp{animation:emb-desliza 4s linear infinite}
.laift-emblema .emb-cg{animation:emb-reluz 4.5s .3s ease-in-out infinite}
.laift-emblema .emb-cab-r{animation:emb-respira 6s ease-in-out infinite}
.laift-emblema .emb-lingua{animation:emb-lingua 4.8s ease-in-out infinite both}
.laift-emblema .emb-gota{opacity:0;animation:emb-gota 4.8s .4s infinite}
.laift-emblema .emb-onda{animation:emb-onda 4s linear infinite}
.laift-emblema .emb-onda2{animation:emb-onda 6.5s linear infinite reverse}
.laift-emblema .emb-bolha{animation:emb-bolha 4.6s .7s ease-in infinite both}
.laift-emblema .emb-bolha2{animation-delay:2.5s}
.laift-emblema .emb-ond{animation:emb-ond 4.8s .4s ease-out infinite}
.laift-emblema .emb-gl{transform-origin:0 0;animation:emb-brilha 5s .5s ease-in-out infinite both}
.laift-emblema .emb-gl2{animation-delay:2.1s}
.laift-emblema .emb-gl3{animation-delay:3.7s}
.laift-emblema-marca{animation:emb-selo 5s 1s ease-in-out infinite}
}
@keyframes emb-gira{to{transform:rotate(1turn)}}
@keyframes emb-flutua{from{translate:0 1.3px}to{translate:0 -1.3px}}
@keyframes emb-pisca{50%{opacity:.35}}
@keyframes emb-aura{0%,to{opacity:.4}50%{opacity:.22}}
@keyframes emb-brilho{0%{opacity:0;stroke-dashoffset:.25}15%,40%{opacity:1}55%,to{opacity:0;stroke-dashoffset:-.45}}
@keyframes emb-cai{0%{opacity:0;transform:translateY(-6px)}10%{opacity:.9}82%{opacity:.75}to{opacity:0;transform:translateY(196px)}}
@keyframes emb-balanca{from{transform:rotate(-30deg)}to{transform:rotate(30deg)}}
@keyframes emb-desliza{to{stroke-dashoffset:-.026}}
@keyframes emb-reluz{0%{stroke-dasharray:.05 1.2;stroke-dashoffset:.05;opacity:0}10%{opacity:.75}60%{stroke-dashoffset:-1;opacity:.75}66%,to{stroke-dasharray:.05 1.2;stroke-dashoffset:-1;opacity:0}}
@keyframes emb-respira{50%{transform:rotate(-4deg) translateY(-.6px)}}
@keyframes emb-lingua{0%,58%,74%,to{transform:scaleY(0)}62%,70%{transform:none}66%{transform:scaleY(.6)}}
@keyframes emb-gota{0%,10%{opacity:0;transform:scale(.3)}20%{opacity:1;transform:none;animation-timing-function:cubic-bezier(.5,0,1,1)}40%{opacity:1;transform:translateY(36px)}41%,to{opacity:0;transform:translateY(36px)}}
@keyframes emb-onda{to{transform:translateX(-15px)}}
@keyframes emb-bolha{0%{opacity:0}20%{opacity:.7}to{opacity:0;transform:translateY(-17px)}}
@keyframes emb-ond{0%,29%{opacity:0;transform:scale(.2)}32%{opacity:.9}62%,to{opacity:0;transform:scale(1.4)}}
@keyframes emb-brilha{0%,to{opacity:0;transform:scale(.3)}50%{opacity:.95;transform:scale(1) rotate(45deg)}}
@keyframes emb-selo{0%,100%{transform:translateX(-50%) scale(1)}50%{transform:translateX(-50%) scale(1.04)}}
`;

export function gerar() {
  const html = fs.readFileSync(path.join(RAIZ, 'erro.html'), 'utf8');
  const css = fs.readFileSync(path.join(RAIZ, 'erro.css'), 'utf8');
  return {
    'emblema.svg': extrairSvg(html),
    'emblema.css': CABECALHO + '/* Gerado por frontend/scripts/gerar-emblema.mjs a partir de erro.css. Não editar à mão. */\n' + extrairCss(css) + '\n' + MOVIMENTO,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const saida = gerar();
  const conferir = process.argv.includes('--conferir');
  let velhos = 0;
  for (const [nome, conteudo] of Object.entries(saida)) {
    const arq = path.join(DESTINO, nome);
    const atual = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8') : '';
    if (atual === conteudo) continue;
    if (conferir) { console.error(`${nome} desatualizado: rode node scripts/gerar-emblema.mjs`); velhos++; continue; }
    fs.mkdirSync(DESTINO, { recursive: true });
    fs.writeFileSync(arq, conteudo);
    console.log(`gravado ${path.relative(RAIZ, arq)} (${conteudo.length} B)`);
  }
  if (velhos) process.exit(1);
}
