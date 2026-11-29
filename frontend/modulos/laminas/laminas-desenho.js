/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
// Lâminas histológicas e silhuetas de órgãos DESENHADAS aqui em SVG (sem imagens de terceiros). Esquemas didáticos, em rascunho.
// Cada desenho cabe em 400 x 300. A visão "zoom" apenas muda o viewBox para aproximar o ponto de foco.
// Portado de dpf-saude-treino (web/laminas-desenho.js) para script clássico; expõe window.LaiftLaminasDesenho.
(function (root) {
  "use strict";

  const svg = root.LaiftModulo.svg;
  const caixaDaVisao = root.LaiftLaminas.caixaDaVisao;

  const COR = {
    eosina: "#f0b6c9", eosina2: "#e58fb0", eosinaClara: "#f9dce6", hema: "#5b3a8c", hema2: "#7d5bb0", hemaClara: "#cdb8e6",
    fundo: "#fbf3f7", fundoSangue: "#fdf5ee", hemacia: "#e8847c", hemaciaCentro: "#f6bdb6", claro: "#fdf6fa", azulClaro: "#cfe0f3",
    traco: "#6b4a7a",
  };

  function sorteio(semente) {
    let s = semente >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const el = (tag, a, ...f) => svg(tag, a, ...f);
  const elipse = (cx, cy, rx, ry, fill, extra = {}) => el("ellipse", { cx, cy, rx, ry, fill, ...extra });
  const caminho = (d, a) => el("path", { d, ...a });

  // ------------------------------------------------------------------ lâminas (visão micro)
  const MICRO = {
    "epitelio-simples-pavimentoso"() {
      const r = sorteio(11), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 132, fill: COR.claro }));
      for (let i = 0; i < 14; i++) n.push(elipse(r() * 400, 10 + r() * 90, 1.5 + r() * 2, 1, "#e8d7e8", { opacity: 0.7 }));
      n.push(el("rect", { x: 0, y: 128, width: 400, height: 172, fill: COR.eosina }));
      n.push(caminho("M0 118 Q100 108 200 118 T400 116 L400 130 Q300 138 200 130 T0 132 Z", { fill: COR.eosina2, stroke: COR.hema2, "stroke-width": 0.8 }));
      for (const x of [30, 95, 150, 215, 270, 330, 380]) n.push(elipse(x + (r() - 0.5) * 12, 123 + Math.sin(x / 60) * 1.5, 14 + r() * 4, 3.4, COR.hema));
      for (let i = 0; i < 9; i++) n.push(caminho(`M${r() * 300} ${150 + r() * 140} q40 ${-12 + r() * 24} 90 ${-10 + r() * 20}`, { fill: "none", stroke: COR.eosina2, "stroke-width": 1.6, opacity: 0.7 }));
      for (let i = 0; i < 8; i++) n.push(elipse(20 + r() * 360, 150 + r() * 130, 9 + r() * 4, 3.2, COR.hema2));
      return n;
    },
    "epitelio-estratificado"() {
      const r = sorteio(23), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.fundo }));
      n.push(caminho("M0 40 Q50 30 100 40 T200 38 T300 42 T400 36 L400 54 L0 54 Z", { fill: COR.eosinaClara, stroke: COR.eosina2, "stroke-width": 1 }));
      for (let x = 6; x < 400; x += 18) n.push(caminho(`M${x} 38 l${6 + r() * 6} -${5 + r() * 5}`, { stroke: COR.eosina2, "stroke-width": 1.2, fill: "none" }));
      for (let x = 0; x < 400; x += 22) n.push(el("rect", { x: x + 1, y: 56, width: 20, height: 9, rx: 3, fill: COR.eosina, stroke: COR.eosina2, "stroke-width": 0.6 }), elipse(x + 11, 60.5, 4, 2, COR.hema2, { opacity: 0.7 }));
      const linhas = [[70, 14, 5], [86, 15, 4.6], [102, 16, 4.2]];
      linhas.forEach(([y, h, nr], k) => { for (let x = (k % 2) * 11; x < 400; x += 24) n.push(elipse(x + 12, y + h / 2, 12, h / 2, COR.eosina, { stroke: COR.eosina2, "stroke-width": 0.6 }), el("circle", { cx: x + 12 + (r() - 0.5) * 3, cy: y + h / 2, r: nr, fill: COR.hema })); });
      for (let x = 0; x < 400; x += 17) n.push(el("rect", { x: x + 1, y: 118, width: 15, height: 22, rx: 4, fill: COR.eosina2, stroke: COR.hema2, "stroke-width": 0.6 }), elipse(x + 8.5, 132, 4, 6, COR.hema));
      n.push(caminho("M0 142 Q25 150 50 142 T100 142 T150 142 T200 142 T250 142 T300 142 T350 142 T400 142 L400 300 L0 300 Z", { fill: COR.eosina, stroke: COR.hema2, "stroke-width": 0.6, opacity: 0.95 }));
      for (let i = 0; i < 10; i++) n.push(caminho(`M${r() * 300} ${170 + r() * 120} q30 ${-10 + r() * 20} 80 ${-6 + r() * 12}`, { fill: "none", stroke: COR.eosina2, "stroke-width": 1.5, opacity: 0.7 }));
      for (let i = 0; i < 9; i++) n.push(elipse(20 + r() * 360, 165 + r() * 120, 7 + r() * 3, 3, COR.hema2));
      return n;
    },
    "musculo-estriado-esqueletico"() {
      const r = sorteio(37), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.claro }));
      for (let k = 0; k < 5; k++) {
        const y = 8 + k * 58;
        n.push(el("rect", { x: -4, y, width: 408, height: 50, rx: 4, fill: COR.eosina, stroke: COR.eosina2, "stroke-width": 1 }));
        for (let x = 0; x < 400; x += 9) n.push(el("rect", { x, y: y + 1, width: 3.6, height: 48, fill: COR.eosina2, opacity: 0.7 }));
        for (let j = 0; j < 3; j++) n.push(elipse(30 + r() * 340, r() > 0.5 ? y + 4.5 : y + 45.5, 11 + r() * 3, 3.6, COR.hema));
      }
      for (let k = 0; k < 4; k++) n.push(elipse(30 + r() * 340, 55 + k * 58, 6, 1.8, COR.hema2, { opacity: 0.8 }));
      return n;
    },
    "musculo-liso"() {
      const r = sorteio(41), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.claro }));
      for (let linha = 0; linha < 7; linha++) {
        for (let col = 0; col < 4; col++) {
          const x = col * 108 + (linha % 2) * 54 - 10, y = 22 + linha * 40, ang = -6 + r() * 12;
          n.push(el("g", { transform: `translate(${x} ${y}) rotate(${ang})` },
            caminho("M0 14 Q60 -4 118 14 Q60 32 0 14 Z", { fill: COR.eosina, stroke: COR.eosina2, "stroke-width": 1 }),
            elipse(59, 14, 24, 5, COR.hema)));
        }
      }
      return n;
    },
    "tecido-nervoso"() {
      const r = sorteio(53), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.eosinaClara }));
      for (let i = 0; i < 90; i++) n.push(el("circle", { cx: r() * 400, cy: r() * 300, r: 0.8 + r() * 1.2, fill: COR.eosina2, opacity: 0.5 }));
      const dendrito = (d, w) => caminho(d, { fill: "none", stroke: COR.hema, "stroke-width": w, "stroke-linecap": "round" });
      n.push(dendrito("M160 120 Q120 90 80 70 M120 92 Q100 70 96 44 M80 70 Q50 70 30 50", 5), dendrito("M170 160 Q130 190 100 230 M120 200 Q80 210 56 200", 5),
        dendrito("M205 110 Q220 70 250 50 M236 64 Q250 40 280 36", 4.5), dendrito("M218 150 Q300 150 400 138", 2.6));
      n.push(caminho("M150 120 Q168 98 196 104 Q226 110 224 142 Q222 176 190 180 Q154 182 148 152 Z", { fill: COR.hemaClara, stroke: COR.hema, "stroke-width": 2 }));
      n.push(el("circle", { cx: 188, cy: 142, r: 17, fill: "#efe6f8", stroke: COR.hema2, "stroke-width": 1.4 }), el("circle", { cx: 191, cy: 142, r: 4.6, fill: COR.hema }));
      for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d = 20 + r() * 20; n.push(el("circle", { cx: 188 + Math.cos(a) * d * 1.1, cy: 142 + Math.sin(a) * d * 0.9, r: 1.3, fill: COR.hema, opacity: 0.8 })); }
      for (const [x, y] of [[60, 140], [110, 140], [250, 210], [300, 90], [320, 230], [70, 250], [230, 260], [350, 40], [30, 210], [270, 130], [140, 40], [350, 170], [20, 100], [200, 30]]) n.push(el("circle", { cx: x, cy: y, r: 4 + r() * 2, fill: COR.hema2 }));
      return n;
    },
    "sangue-periferico"() {
      const r = sorteio(67), n = [], pontos = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.fundoSangue }));
      const livre = (x, y, d) => pontos.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 > d * d);
      pontos.push([120, 100], [270, 190], [330, 60]);
      for (let t = 0; t < 600 && pontos.length < 50; t++) { const x = 14 + r() * 372, y = 14 + r() * 272; if (livre(x, y, 28)) pontos.push([x, y]); }
      for (const [x, y] of pontos.slice(3)) n.push(el("circle", { cx: x, cy: y, r: 13, fill: COR.hemacia, stroke: "#c9625b", "stroke-width": 0.8 }), el("circle", { cx: x, cy: y, r: 5.4, fill: COR.hemaciaCentro }));
      n.push(el("circle", { cx: 120, cy: 100, r: 23, fill: "#e6dbee", stroke: "#b9a4d3" }), ...[[108, 94, 9, 6], [122, 90, 8, 6], [128, 104, 9, 6], [112, 108, 8, 5]].map(([x, y, a, b]) => elipse(x, y, a, b, COR.hema)),
        caminho("M114 96 L122 92 L127 102 L114 106", { fill: "none", stroke: COR.hema, "stroke-width": 2.5 }));
      n.push(el("circle", { cx: 270, cy: 190, r: 21, fill: COR.azulClaro, stroke: "#8ea9cf" }), el("circle", { cx: 270, cy: 190, r: 16, fill: "#4b2f85" }), el("circle", { cx: 274, cy: 186, r: 4, fill: "#6a4aa6", opacity: 0.8 }));
      n.push(el("circle", { cx: 330, cy: 60, r: 24, fill: "#e6dbee", stroke: "#b9a4d3" }), ...[[322, 56, 8, 7], [336, 54, 7, 6], [331, 70, 8, 6]].map(([x, y, a, b]) => elipse(x, y, a, b, COR.hema)));
      for (const [x, y] of [[60, 220], [190, 40], [350, 260], [200, 250]]) n.push(elipse(x, y, 4.5, 3.2, COR.hema2), el("circle", { cx: x + 5, cy: y + 2, r: 2, fill: COR.hema2 }));
      return n;
    },
    "musculo-estriado-cardiaco"() {
      const r = sorteio(79), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.claro }));
      const fibra = (pontos) => {
        const g = el("g", {});
        g.append(caminho(pontos, { fill: COR.eosina, stroke: COR.eosina2, "stroke-width": 1 }));
        return g;
      };
      n.push(fibra("M-5 20 L200 14 L260 70 L410 62 L410 96 L250 104 L190 52 L-5 56 Z"), fibra("M-5 118 L150 112 L230 160 L410 150 L410 186 L220 196 L140 150 L-5 156 Z"), fibra("M-5 220 L170 214 L250 262 L410 254 L410 292 L240 298 L160 252 L-5 258 Z"), fibra("M190 52 L260 70 L250 104 L190 90 Z"));
      for (let x = 4; x < 400; x += 9) {
        n.push(el("line", { x1: x, y1: 16, x2: x, y2: 54, stroke: COR.eosina2, "stroke-width": 1.6, opacity: 0.55 }), el("line", { x1: x, y1: 114, x2: x, y2: 154, stroke: COR.eosina2, "stroke-width": 1.6, opacity: 0.55 }), el("line", { x1: x, y1: 216, x2: x, y2: 256, stroke: COR.eosina2, "stroke-width": 1.6, opacity: 0.55 }));
      }
      for (const [x, y] of [[90, 36], [330, 82], [70, 136], [300, 170], [100, 238], [330, 274]]) n.push(elipse(x, y, 14, 7, COR.hema, { stroke: "#f6e3ee", "stroke-width": 2 }));
      for (const [x, y, h] of [[150, 14, 40], [250, 66, 38], [200, 110, 44], [360, 150, 36], [130, 214, 42], [310, 256, 40]]) n.push(caminho(`M${x} ${y} l5 ${h / 3} l-6 ${h / 3} l5 ${h / 3}`, { fill: "none", stroke: COR.hema, "stroke-width": 3.2 }));
      return n;
    },
    "epitelio-colunar-caliciforme"() {
      const r = sorteio(83), n = [];
      n.push(el("rect", { x: 0, y: 0, width: 400, height: 300, fill: COR.claro }));
      for (let i = 0; i < 12; i++) n.push(elipse(r() * 400, 10 + r() * 50, 1.6, 1, "#e8d7e8", { opacity: 0.7 }));
      n.push(el("rect", { x: 0, y: 150, width: 400, height: 150, fill: COR.eosina }));
      const gobletes = new Set([3, 8, 12, 16]);
      for (let k = 0; k < 18; k++) {
        const x = k * 22.2 + 1;
        if (gobletes.has(k)) {
          n.push(caminho(`M${x + 6} 150 L${x + 6} 118 Q${x - 6} 100 ${x + 2} 82 Q${x + 11} 74 ${x + 20} 82 Q${x + 28} 100 ${x + 16} 118 L${x + 16} 150 Z`, { fill: "#eef3fb", stroke: "#9db3d6", "stroke-width": 1 }),
            elipse(x + 11, 138, 5, 4, COR.hema));
        } else {
          n.push(el("rect", { x, y: 80, width: 20, height: 70, rx: 2, fill: COR.eosina, stroke: COR.eosina2, "stroke-width": 0.8 }), elipse(x + 10, 130, 5.2, 10, COR.hema));
        }
        n.push(el("rect", { x, y: 72, width: 20, height: 7, fill: "#cf9ab4", opacity: gobletes.has(k) ? 0.0 : 0.9 }));
        if (!gobletes.has(k)) for (let m = 1; m < 20; m += 3) n.push(el("line", { x1: x + m, y1: 72, x2: x + m, y2: 79, stroke: "#8a5a74", "stroke-width": 0.7 }));
      }
      for (let i = 0; i < 9; i++) n.push(caminho(`M${r() * 300} ${170 + r() * 120} q40 ${-12 + r() * 24} 90 ${-8 + r() * 16}`, { fill: "none", stroke: COR.eosina2, "stroke-width": 1.5, opacity: 0.7 }));
      for (let i = 0; i < 12; i++) n.push(elipse(15 + r() * 370, 170 + r() * 120, 5 + r() * 3, 3, COR.hema2));
      return n;
    },
  };

  // ------------------------------------------------------------------ silhuetas de órgãos (visão macro)
  const DESTAQUE = (extra) => el("g", { class: "destaque-macro", fill: "none", stroke: "#c0392b", "stroke-width": 4, "stroke-dasharray": "8 5" }, extra);
  const MACRO = {
    "epitelio-simples-pavimentoso"() {
      return [
        caminho("M190 40 L190 100 Q150 110 110 140 Q60 190 70 240 Q90 270 140 250 Q185 230 190 170 L190 110 Z", { fill: "#f2b3b6", stroke: "#a9575c", "stroke-width": 2.5 }),
        caminho("M210 40 L210 100 Q250 110 290 140 Q340 190 330 240 Q310 270 260 250 Q215 230 210 170 L210 110 Z", { fill: "#f2b3b6", stroke: "#a9575c", "stroke-width": 2.5 }),
        el("rect", { x: 193, y: 20, width: 14, height: 90, rx: 6, fill: "#d8d0c4", stroke: "#8a8274", "stroke-width": 2 }),
        DESTAQUE(el("circle", { cx: 120, cy: 215, r: 28 })),
      ];
    },
    "epitelio-estratificado"() {
      return [
        el("rect", { x: 60, y: 60, width: 280, height: 22, rx: 6, fill: "#f0c9a8", stroke: "#a9784f", "stroke-width": 2 }),
        el("rect", { x: 60, y: 82, width: 280, height: 90, fill: "#e9a7a0", stroke: "#a9575c", "stroke-width": 2 }),
        el("rect", { x: 60, y: 172, width: 280, height: 70, rx: 6, fill: "#f6e7a8", stroke: "#a9944f", "stroke-width": 2 }),
        caminho("M90 60 L90 40 M150 60 L148 36 M240 60 L244 38", { stroke: "#5a4a3a", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }),
        DESTAQUE(el("rect", { x: 56, y: 56, width: 288, height: 30, rx: 8 })),
      ];
    },
    "musculo-estriado-esqueletico"() {
      return [
        el("rect", { x: 188, y: 20, width: 24, height: 250, rx: 12, fill: "#efe9dc", stroke: "#8a8274", "stroke-width": 2 }),
        caminho("M200 90 Q120 110 130 170 Q140 215 200 225 Q260 215 270 170 Q280 110 200 90 Z", { fill: "#d9707a", stroke: "#8f3a44", "stroke-width": 2.5 }),
        caminho("M200 225 L200 262", { stroke: "#efe9dc", "stroke-width": 8, fill: "none" }),
        DESTAQUE(el("ellipse", { cx: 200, cy: 160, rx: 84, ry: 70 })),
      ];
    },
    "musculo-liso"() {
      return [
        caminho("M200 70 Q110 90 100 180 Q100 250 200 262 Q300 250 300 180 Q290 90 200 70 Z", { fill: "#e9b58a", stroke: "#a9784f", "stroke-width": 2.5 }),
        caminho("M170 70 Q160 30 120 14 M230 70 Q240 30 280 14", { stroke: "#a9784f", "stroke-width": 8, fill: "none", "stroke-linecap": "round" }),
        caminho("M200 262 L200 290", { stroke: "#a9784f", "stroke-width": 8, fill: "none", "stroke-linecap": "round" }),
        DESTAQUE(el("circle", { cx: 120, cy: 170, r: 30 })),
      ];
    },
    "tecido-nervoso"() {
      const g = [];
      g.push(caminho("M70 130 Q60 60 150 50 Q230 38 280 70 Q340 100 320 160 Q310 195 270 200 L230 205 Q200 212 170 200 Q90 200 70 130 Z", { fill: "#f1b9c6", stroke: "#a9576c", "stroke-width": 2.5 }));
      for (const d of ["M110 90 Q140 70 170 95", "M190 70 Q220 90 250 75", "M100 140 Q140 120 170 150", "M210 120 Q250 105 290 130", "M150 175 Q190 160 230 180"]) g.push(caminho(d, { stroke: "#a9576c", "stroke-width": 2, fill: "none" }));
      g.push(caminho("M200 215 Q215 235 245 232 Q272 228 270 250 Q240 262 210 250 Z", { fill: "#e3a2b3", stroke: "#a9576c", "stroke-width": 2 }));
      g.push(caminho("M185 205 Q180 250 190 290", { stroke: "#e9d9a8", "stroke-width": 12, fill: "none", "stroke-linecap": "round" }));
      g.push(DESTAQUE(el("circle", { cx: 150, cy: 100, r: 34 })));
      return g;
    },
    "sangue-periferico"() {
      const g = [];
      g.push(caminho("M20 110 Q110 90 200 110 T380 100", { stroke: "#a9575c", "stroke-width": 3, fill: "none" }), caminho("M20 190 Q110 170 200 190 T380 180", { stroke: "#a9575c", "stroke-width": 3, fill: "none" }));
      g.push(caminho("M20 110 Q110 90 200 110 T380 100 L380 180 Q290 190 200 190 T20 190 Z", { fill: "#f4c1bd" }));
      for (const [x, y] of [[60, 150], [110, 135], [150, 160], [200, 145], [250, 160], [300, 140], [345, 155]]) g.push(el("circle", { cx: x, cy: y, r: 13, fill: COR.hemacia, stroke: "#c9625b" }), el("circle", { cx: x, cy: y, r: 5, fill: COR.hemaciaCentro }));
      g.push(caminho("M200 230 Q170 270 200 290 Q230 270 200 230 Z", { fill: "#c9312d", stroke: "#8f1f1c", "stroke-width": 2 }));
      g.push(DESTAQUE(el("rect", { x: 130, y: 118, width: 90, height: 56, rx: 12 })));
      return g;
    },
    "musculo-estriado-cardiaco"() {
      return [
        caminho("M200 270 Q80 190 80 120 Q80 60 140 60 Q180 60 200 100 Q220 60 260 60 Q320 60 320 120 Q320 190 200 270 Z", { fill: "#d9707a", stroke: "#8f3a44", "stroke-width": 2.5 }),
        caminho("M170 62 Q160 20 190 12 M230 62 Q240 20 215 12", { stroke: "#8f3a44", "stroke-width": 9, fill: "none", "stroke-linecap": "round" }),
        caminho("M130 110 Q150 150 175 190", { stroke: "#f0b7bd", "stroke-width": 3, fill: "none" }),
        DESTAQUE(el("circle", { cx: 260, cy: 140, r: 36 })),
      ];
    },
    "epitelio-colunar-caliciforme"() {
      const g = [];
      g.push(caminho("M50 70 Q150 30 200 80 T350 70 Q380 130 330 150 Q260 170 200 130 T70 160 Q20 150 50 70 Z", { fill: "none", stroke: "#e0b46b", "stroke-width": 26, "stroke-linecap": "round", "stroke-linejoin": "round" }));
      g.push(caminho("M50 70 Q150 30 200 80 T350 70 Q380 130 330 150 Q260 170 200 130 T70 160 Q20 150 50 70 Z", { fill: "none", stroke: "#b88a3a", "stroke-width": 2, "stroke-linecap": "round" }));
      g.push(el("circle", { cx: 200, cy: 230, r: 52, fill: "#e0b46b", stroke: "#a9784f", "stroke-width": 2.5 }), el("circle", { cx: 200, cy: 230, r: 34, fill: "#f6e7c4", stroke: "#a9784f", "stroke-width": 1.5 }), el("circle", { cx: 200, cy: 230, r: 14, fill: "#fff7e6", stroke: "#a9784f" }));
      g.push(DESTAQUE(el("circle", { cx: 200, cy: 230, r: 38 })));
      return g;
    },
  };

  /** Desenho da lâmina em uma visão: "macro" (silhueta do órgão), "micro" (campo inteiro) ou "zoom" (foco aproximado). */
  function desenharLamina(lamina, visao, rotulo) {
    const [x, y, w, h] = caixaDaVisao(lamina, visao);
    const raiz = el("svg", { class: `lamina lamina-${visao}`, viewBox: `${x} ${y} ${w} ${h}`, role: "img", "aria-label": rotulo, focusable: "false" });
    raiz.append(el("rect", { class: "lamina-fundo", x: 0, y: 0, width: 400, height: 300, fill: visao === "macro" ? "#eef3ef" : "#fbf3f7" }));
    const fabrica = (visao === "macro" ? MACRO : MICRO)[lamina.id];
    for (const no of fabrica()) raiz.append(no);
    if (visao !== "macro") raiz.append(el("rect", { class: "lamina-moldura", x: 0, y: 0, width: 400, height: 300, fill: "none" }));
    return raiz;
  }

  root.LaiftLaminasDesenho = { desenharLamina };
})(window);
