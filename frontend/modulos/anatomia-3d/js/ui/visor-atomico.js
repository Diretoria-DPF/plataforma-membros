/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * visor-atomico.js — escala nano do Atlas: proteína (traço do carbono alfa) e ligante (bolas e varetas) num canvas 2D.
 * Dados: data/atlas/estruturas/NN.json (tools/atlas-content/estruturas-receptores.mjs; PDB, CC0) no formato
 * { ca: deltas ×10 Å, e?: elementos do ligante, x?: deltas ×10 Å, b?: [i, j, ordem], lc?: códigos dos ligantes }.
 * Sem biblioteca nem eval (CSP estrita). Gira com arraste e setas; giro automático só a pedido e nunca com movimento reduzido.
 */

const COR_EL = { C: '#9ca3af', N: '#3b6fe0', O: '#e0322b', S: '#e6c229', P: '#ff8000', F: '#5fd35f', Cl: '#2fb52f', Br: '#a52a2a', I: '#8b30b5', Fe: '#e06633', Zn: '#7d80b0', Mg: '#5fbf00' };

/** Deltas ×10 → lista de pontos [x, y, z] em Å. */
export function expandir(deltas) {
  const out = [];
  let x = 0, y = 0, z = 0;
  for (let i = 0; i + 2 < deltas.length; i += 3) { x += deltas[i]; y += deltas[i + 1]; z += deltas[i + 2]; out.push([x / 10, y / 10, z / 10]); }
  return out;
}

/** Cor do arco-íris pela posição na cadeia (azul no N-terminal → vermelho no C-terminal). */
export function corSequencia(t) {
  const h = 240 * (1 - t);
  return `hsl(${Math.round(h)}, 70%, 52%)`;
}

export function criarVisorAtomico(canvas, mol, { reduzido = () => false } = {}) {
  const ca = expandir(mol.ca || []);
  const lig = mol.x ? expandir(mol.x) : [];
  const todos = ca.concat(lig);
  const centro = [0, 1, 2].map((k) => (lig.length ? lig : todos).reduce((s, p) => s + p[k], 0) / Math.max(1, (lig.length ? lig : todos).length));
  const raio = Math.max(...todos.map((p) => Math.hypot(p[0] - centro[0], p[1] - centro[1], p[2] - centro[2]))) || 1;
  const ang = { x: -0.3, y: 0.5 };
  let quadro = null;
  const ctx = canvas.getContext('2d');

  function proj(p, W, H, esc) {
    let x = p[0] - centro[0], y = p[1] - centro[1], z = p[2] - centro[2];
    const cy = Math.cos(ang.y), sy = Math.sin(ang.y), cx = Math.cos(ang.x), sx = Math.sin(ang.x);
    [x, z] = [cy * x + sy * z, -sy * x + cy * z];
    [y, z] = [cx * y - sx * z, sx * y + cx * z];
    return [W / 2 + x * esc, H / 2 - y * esc, z];
  }

  function desenhar() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round((canvas.clientWidth || 300) * dpr), H = Math.round((canvas.clientHeight || 300) * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const esc = 0.46 * Math.min(W, H) / raio;
    ctx.clearRect(0, 0, W, H);
    const pc = ca.map((p) => proj(p, W, H, esc));
    const pl = lig.map((p) => proj(p, W, H, esc));
    const zs = pc.concat(pl).map((p) => p[2]);
    const zMin = Math.min(...zs), zMax = Math.max(...zs), fz = (z) => (zMax - z) / ((zMax - zMin) || 1);
    // Segmentos da cadeia e do ligante, de trás para a frente.
    const itens = [];
    for (let i = 0; i + 1 < pc.length; i++) {
      const d = Math.hypot(ca[i + 1][0] - ca[i][0], ca[i + 1][1] - ca[i][1], ca[i + 1][2] - ca[i][2]);
      if (d > 4.5) continue; // lacuna na estrutura (resíduos sem coordenada)
      itens.push({ z: (pc[i][2] + pc[i + 1][2]) / 2, t: 'ca', i });
    }
    const b = mol.b || [];
    for (let j = 0; j + 1 < b.length; j += 3) itens.push({ z: (pl[b[j]][2] + pl[b[j + 1]][2]) / 2, t: 'lb', a: b[j], c: b[j + 1] });
    pl.forEach((p, i) => itens.push({ z: p[2] + 0.01, t: 'la', i }));
    itens.sort((m, n) => m.z - n.z);
    ctx.lineCap = 'round';
    for (const it of itens) {
      const f = fz(it.z);
      ctx.globalAlpha = 1 - 0.55 * f;
      if (it.t === 'ca') {
        ctx.strokeStyle = corSequencia(it.i / Math.max(1, pc.length - 1));
        ctx.lineWidth = Math.max(2, esc * 0.9);
        ctx.beginPath(); ctx.moveTo(pc[it.i][0], pc[it.i][1]); ctx.lineTo(pc[it.i + 1][0], pc[it.i + 1][1]); ctx.stroke();
      } else if (it.t === 'lb') {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = Math.max(2, esc * 0.35);
        ctx.beginPath(); ctx.moveTo(pl[it.a][0], pl[it.a][1]); ctx.lineTo(pl[it.c][0], pl[it.c][1]); ctx.stroke();
      } else {
        const p = pl[it.i];
        ctx.fillStyle = COR_EL[mol.e[it.i]] || '#c084fc';
        ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(2.5, esc * 0.55), 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = '#111827'; ctx.lineWidth = 1; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function girar(dx, dy) { ang.y += dx; ang.x = Math.max(-1.5, Math.min(1.5, ang.x + dy)); desenhar(); }
  let arraste = null;
  const aoBaixar = (e) => { arraste = { x: e.clientX, y: e.clientY }; parar(); if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); };
  const aoMover = (e) => { if (!arraste) return; girar((e.clientX - arraste.x) * 0.01, (e.clientY - arraste.y) * 0.01); arraste = { x: e.clientX, y: e.clientY }; };
  const aoSoltar = () => { arraste = null; };
  const aoTecla = (e) => {
    const d = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
    if (!d) return; e.preventDefault(); parar(); girar(d[0], d[1]);
  };
  canvas.addEventListener('pointerdown', aoBaixar);
  canvas.addEventListener('pointermove', aoMover);
  canvas.addEventListener('pointerup', aoSoltar);
  canvas.addEventListener('pointercancel', aoSoltar);
  canvas.addEventListener('keydown', aoTecla);
  function passo() { if (!quadro) return; girar(0.01, 0); quadro = requestAnimationFrame(passo); }
  function parar() { if (quadro) cancelAnimationFrame(quadro); quadro = null; }
  function alternarGiro() { if (quadro) { parar(); return false; } if (reduzido()) return false; quadro = requestAnimationFrame(passo); return true; }
  function destruir() {
    parar();
    canvas.removeEventListener('pointerdown', aoBaixar); canvas.removeEventListener('pointermove', aoMover);
    canvas.removeEventListener('pointerup', aoSoltar); canvas.removeEventListener('pointercancel', aoSoltar); canvas.removeEventListener('keydown', aoTecla);
  }
  desenhar();
  return { desenhar, girar, alternarGiro, parar, destruir, residuos: ca.length, atomosLigante: lig.length };
}
