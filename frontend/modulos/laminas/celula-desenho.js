/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Célula eucariótica animal em 2D, desenhada em SVG, com camadas e organelas clicáveis (cada uma é um botão com nome).
// Esquema didático fora de escala. Sem imagens de terceiros.
// Portado de dpf-saude-treino (web/celula-desenho.js) para script clássico; expõe window.LaiftCelulaDesenho.
(function (root) {
  "use strict";

  const svg = root.LaiftModulo.svg;

  const C = { citoplasma: "#f6ecd9", membrana: "#c98a5a", nucleo: "#d7c5ea", envelope: "#6a4a9c", cromatina: "#8566b8", mito: "#e8a08a", mitoCrista: "#b8604a", golgi: "#f2c14e", lisossomo: "#9ccf9a", peroxi: "#8fc3e8", rer: "#b9d3e8", rel: "#cfe3d4", ribo: "#5a3d7a", cito: "#d9822b" };
  const g = (atributos, ...filhos) => svg("g", atributos, ...filhos);
  const circ = (cx, cy, r, fill, extra = {}) => svg("circle", { cx, cy, r, fill, ...extra });
  const traco = (d, cor, w = 2, extra = {}) => svg("path", { d, fill: "none", stroke: cor, "stroke-width": w, "stroke-linecap": "round", ...extra });

  /** Desenha a célula. Devolve { raiz, grupos } onde grupos[id] é o <g> clicável de cada organela. */
  function desenharCelula({ nomes }) {
    const raiz = svg("svg", { class: "celula-svg", viewBox: "0 0 600 420", role: "group", "aria-label": nomes.__geral, focusable: "false" });
    const grupos = {};
    const organela = (id, camada, ...filhos) => {
      const x = g({ class: "organela", "data-id": id, "data-camada": camada, role: "button", tabindex: "0", "aria-label": nomes[id], "aria-pressed": "false" }, ...filhos);
      grupos[id] = x;
      return x;
    };

    // fundo da célula (sempre visível) e membrana
    raiz.append(svg("ellipse", { cx: 300, cy: 210, rx: 280, ry: 190, fill: C.citoplasma }));
    raiz.append(organela("citosol", "organelas", svg("ellipse", { cx: 300, cy: 210, rx: 262, ry: 172, fill: "transparent" })));

    // citoesqueleto: microtúbulos a partir do centrossomo e rede de actina sob a membrana
    const cito = [];
    for (const d of ["M395 236 Q330 290 240 330", "M395 236 Q450 300 470 330", "M395 236 Q470 220 540 230", "M395 236 Q430 150 480 110", "M395 236 Q330 330 330 380", "M395 236 Q500 280 520 300"]) cito.push(traco(d, C.cito, 3, { class: "microtubulo" }));
    for (const d of ["M70 190 Q60 220 74 250", "M530 180 Q545 210 530 240", "M240 52 Q300 40 360 52", "M230 370 Q300 384 370 372", "M110 290 Q130 320 160 340"]) cito.push(traco(d, "#b86a1c", 2, { "stroke-dasharray": "2 5" }));
    cito.push(svg("path", { d: "M395 236 Q330 290 240 330 M395 236 Q450 300 470 330 M395 236 Q470 220 540 230 M395 236 Q430 150 480 110", fill: "none", stroke: "transparent", "stroke-width": 16 }));
    raiz.append(organela("citoesqueleto", "citoesqueleto", ...cito));
    raiz.append(organela("centrossomo", "citoesqueleto", svg("rect", { x: 384, y: 226, width: 22, height: 8, rx: 3, fill: "#7a4a14", stroke: "#4f2f0a" }), svg("rect", { x: 391, y: 234, width: 8, height: 22, rx: 3, fill: "#7a4a14", stroke: "#4f2f0a" }), circ(395, 240, 26, "transparent")));

    // retículo endoplasmático rugoso (cercando o núcleo) e liso
    const rugoso = [];
    for (const [r, a] of [[88, 0], [100, 0], [112, 0]]) {
      rugoso.push(traco(`M${270 + r * Math.cos(-0.5)} ${200 + r * Math.sin(-0.5)} A${r} ${r} 0 1 0 ${270 + r * Math.cos(2.6)} ${200 + r * Math.sin(2.6)}`, C.rer, 8, { opacity: 1 - a }));
    }
    for (let k = 0; k < 18; k++) { const ang = 2.7 + k * 0.28, r = 100; rugoso.push(circ(270 + r * Math.cos(ang), 200 + r * Math.sin(ang), 2.2, C.ribo)); }
    raiz.append(organela("rer", "organelas", ...rugoso));
    const liso = [];
    for (const d of ["M110 300 q20 -16 40 0 q20 16 40 0", "M120 330 q16 -12 32 0 q18 14 36 0", "M150 280 q10 18 28 26", "M185 300 q14 -4 22 14"]) liso.push(traco(d, "#7fae8e", 7, { opacity: 0.95 }));
    liso.push(traco("M110 300 q20 -16 40 0 q20 16 40 0", C.rel, 4));
    raiz.append(organela("rel", "organelas", ...liso));

    // núcleo, envelope com poros, cromatina e nucléolo
    const nuc = [circ(270, 200, 72, C.nucleo, { stroke: C.envelope, "stroke-width": 4 }), circ(270, 200, 64, "none", { stroke: C.envelope, "stroke-width": 1.2, "stroke-dasharray": "8 6" })];
    for (const d of ["M235 175 q15 -12 30 0 q15 12 28 -6", "M232 215 q18 12 34 -2 q16 -14 32 4", "M250 245 q14 -10 30 2", "M300 160 q14 6 22 22"]) nuc.push(traco(d, C.cromatina, 2.4));
    raiz.append(organela("nucleo", "nucleo", ...nuc));
    raiz.append(organela("nucleolo", "nucleo", circ(255, 205, 17, C.envelope, { stroke: "#3a2563", "stroke-width": 2 }), circ(251, 201, 5, "#8f77bf")));

    // aparelho de Golgi e vesículas
    const golgi = [];
    [0, 1, 2, 3, 4].forEach((i) => golgi.push(traco(`M${418 + i * 9} ${96 + i * 2} q-18 38 0 76`, C.golgi, 6, { stroke: i % 2 ? "#e0a82e" : C.golgi })));
    raiz.append(organela("golgi", "organelas", ...golgi, circ(430, 130, 34, "transparent")));
    const ves = [[392, 128], [398, 168], [470, 150], [486, 205], [95, 215]].map(([x, y]) => circ(x, y, 6, "#fff3c8", { stroke: "#b88a1c", "stroke-width": 1.6 }));
    raiz.append(organela("vesicula", "organelas", ...ves));

    // mitocôndrias (três), com cristas
    const mito = [];
    for (const [x, y, rot] of [[130, 140, -20], [450, 320, 25], [230, 345, 5]]) {
      mito.push(g({ transform: `translate(${x} ${y}) rotate(${rot})` },
        svg("ellipse", { cx: 0, cy: 0, rx: 38, ry: 17, fill: C.mito, stroke: C.mitoCrista, "stroke-width": 2.5 }),
        traco("M-28 -8 q6 14 12 0 q6 -14 12 0 q6 14 12 0 q6 -14 12 0 q6 14 12 0", C.mitoCrista, 1.8)));
    }
    raiz.append(organela("mitocondria", "organelas", ...mito));

    // lisossomos e peroxissomos
    raiz.append(organela("lisossomo", "organelas", ...[[500, 255], [95, 255], [330, 85]].map(([x, y]) => g({}, circ(x, y, 11, C.lisossomo, { stroke: "#4f8a4d", "stroke-width": 2 }), circ(x - 3, y - 2, 1.8, "#35672f"), circ(x + 3, y + 3, 1.8, "#35672f")))));
    raiz.append(organela("peroxissomo", "organelas", ...[[510, 190], [345, 320]].map(([x, y]) => g({}, circ(x, y, 10, C.peroxi, { stroke: "#3b7aa8", "stroke-width": 2 }), svg("rect", { x: x - 3.5, y: y - 3.5, width: 7, height: 7, fill: "#2f5f86" })))));

    // ribossomos livres
    const ribos = [[330, 330], [200, 118], [350, 118], [165, 195], [415, 280], [500, 130], [150, 360], [480, 280], [305, 365]].map(([x, y]) => g({}, circ(x, y, 3.4, C.ribo), circ(x, y, 12, "transparent")));
    raiz.append(organela("ribossomo", "organelas", ...ribos));

    // membrana plasmática por cima, para o contorno ficar nítido
    raiz.append(organela("membrana", "membrana",
      svg("ellipse", { cx: 300, cy: 210, rx: 280, ry: 190, fill: "none", stroke: C.membrana, "stroke-width": 9 }),
      svg("ellipse", { cx: 300, cy: 210, rx: 280, ry: 190, fill: "none", stroke: "#f4d9bf", "stroke-width": 2.5, "stroke-dasharray": "1 6", "stroke-linecap": "round" }),
      svg("ellipse", { cx: 300, cy: 210, rx: 280, ry: 190, fill: "none", stroke: "transparent", "stroke-width": 22 })));
    return { raiz, grupos };
  }

  root.LaiftCelulaDesenho = { desenharCelula };
})(window);
