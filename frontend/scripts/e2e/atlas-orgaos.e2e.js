/*
 * Plataforma de Membros LAIFT
 * © 2026 Daniel Pires Francisco. Todos os direitos reservados.
 * Licença proprietária: ver LICENSE na raiz do repositório.
 */
/**
 * atlas-orgaos.e2e.js — órgãos que entraram no 3D em 05/12/2026 (troca das peças NC e lacunas):
 *  - encéfalo do Allen dentro do crânio e com o lado certo (o modelo vem espelhado e numa altura diferente);
 *  - rins do HRA na altura lombar, à esquerda e à direita; medula espinal dentro do canal vertebral;
 *  - vasos (aorta torácica) no tórax; testículos abaixo da bexiga; paratireoides atrás da tireoide;
 *  - órgão esquemático avisa na ficha; nada do sexo oposto no corpo masculino padrão.
 * CAPTURAS=1 grava docs/atlas-orgaos/capturas/ (375 e 1280, claro e escuro) para o portão visual.
 */
const path = require('path');
const fs = require('fs');
const { startApp, check } = require('./harness');

const SAIDA = path.join(__dirname, '..', '..', '..', 'docs', 'atlas-orgaos', 'capturas');

async function cenario(viewport, theme, capturar) {
  const rotulo = `${viewport.width}px/${theme}`;
  const app = await startApp({ role: 'member', viewport, theme });
  try {
    await app.login();
    const frame = await app.openModule('anatomia');
    await frame.waitForFunction(() => !!window.__atlasInternals, null, { timeout: 60000 });
    const r = await frame.evaluate(async () => {
      const I = window.__atlasInternals;
      for (const s of ['esqueletico', 'nervoso', 'urinario', 'reprodutor', 'cardiovascular', 'endocrino']) await I.loadSystem(s);
      const ids = ['za:allen-thalamus-l', 'za:allen-thalamus-r', 'za:vh-m-kidney-capsule-l', 'za:vh-m-kidney-capsule-r',
        'za:vh-m-first-thoracic-spinal-cord-segment', 'za:testis-l', 'za:superior-parathyroid-gland-l'];
      const t0 = Date.now();
      while (Date.now() - t0 < 30000 && !ids.every((id) => I.registry.getBySid(id))) await new Promise((res) => setTimeout(res, 250));
      const c = (sid) => { const b = I.registry.getBBox(sid); return b ? [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2) : null; };
      const caixa = (sids) => {
        const bs = sids.map((s) => I.registry.getBBox(s)).filter(Boolean);
        if (!bs.length) return null;
        return { min: [0, 1, 2].map((i) => Math.min(...bs.map((b) => b.min[i]))), max: [0, 1, 2].map((i) => Math.max(...bs.map((b) => b.max[i]))) };
      };
      return {
        faltam: ids.filter((id) => !I.registry.getBySid(id)),
        talamoL: c('za:allen-thalamus-l'), talamoR: c('za:allen-thalamus-r'),
        cranio: caixa(['za:frontal-bone', 'za:occipital-bone', 'za:parietal-bone-l', 'za:parietal-bone-r']),
        rimL: c('za:vh-m-kidney-capsule-l'), rimR: c('za:vh-m-kidney-capsule-r'),
        medula: c('za:vh-m-first-thoracic-spinal-cord-segment'), aorta: c('za:thoracic-aorta'),
        testiculo: c('za:testis-l'), bexiga: I.registry.getBBox('za:urinary-bladder'),
        paratireoide: c('za:superior-parathyroid-gland-l'), tireoide: I.registry.getBBox('za:thyroid-gland'),
        utero: !!I.registry.getBySid('za:vh-f-body-of-uterus'),
      };
    });
    const dentro = (p, b) => p && b && p.every((v, i) => v >= b.min[i] && v <= b.max[i]);
    check(r.faltam.length === 0, `${rotulo}: órgãos novos carregados com o sistema (faltam: ${r.faltam.join(', ') || 'nenhum'})`);
    check(dentro(r.talamoL, r.cranio) && dentro(r.talamoR, r.cranio), `${rotulo}: encéfalo do Allen dentro do crânio (${r.talamoL && r.talamoL.map((v) => v.toFixed(3))})`);
    check(r.talamoL && r.talamoR && r.talamoL[0] > r.talamoR[0], `${rotulo}: tálamo esquerdo à esquerda do corpo (+x)`);
    check(r.rimL && r.rimR && r.rimL[0] > 0.02 && r.rimR[0] < -0.02 && r.rimL[1] > 0.95 && r.rimL[1] < 1.25, `${rotulo}: rins na altura lombar, um de cada lado (${r.rimL && r.rimL.map((v) => v.toFixed(3))})`);
    check(r.medula && Math.abs(r.medula[0]) < 0.02 && r.medula[1] > 1.35 && r.medula[1] < 1.55, `${rotulo}: segmento T1 da medula no canal vertebral (${r.medula && r.medula.map((v) => v.toFixed(3))})`);
    check(r.aorta && r.aorta[1] > 1.1 && r.aorta[1] < 1.45, `${rotulo}: aorta torácica no tórax (${r.aorta && r.aorta.map((v) => v.toFixed(3))})`);
    check(r.testiculo && r.bexiga && r.testiculo[1] < r.bexiga.min[1], `${rotulo}: testículo abaixo da bexiga`);
    check(r.paratireoide && r.tireoide && r.paratireoide[2] < (r.tireoide.min[2] + r.tireoide.max[2]) / 2, `${rotulo}: paratireoide atrás da tireoide`);
    check(!r.utero, `${rotulo}: corpo masculino padrão sem útero`);

    await frame.evaluate(() => { window.location.hash = 'sid=za:testis-l'; });
    await frame.waitForSelector('.atlas-card-esquema', { timeout: 20000 }).catch(() => {});
    const aviso = await frame.evaluate(() => document.querySelector('.atlas-card-esquema')?.textContent || '');
    check(/esquemático/.test(aviso), `${rotulo}: ficha do testículo avisa que é modelo esquemático (${aviso})`);
    if (capturar) {
      fs.mkdirSync(SAIDA, { recursive: true });
      const sufixo = `${viewport.width}-${theme === 'dark' ? 'escuro' : 'claro'}`;
      await app.page.screenshot({ path: path.join(SAIDA, `testiculo-esquematico-${sufixo}.png`) });
      for (const [nome, sid] of [['encefalo', 'za:allen-thalamus-l'], ['aorta', 'za:thoracic-aorta'], ['rim', 'za:vh-m-kidney-capsule-l']]) {
        await frame.evaluate((s) => { window.location.hash = `sid=${s}`; }, sid);
        await frame.waitForFunction((s) => window.__atlasInternals.store.get().selectedSid === s, sid, { timeout: 20000 }).catch(() => {});
        await new Promise((res) => setTimeout(res, 2500));
        await app.page.screenshot({ path: path.join(SAIDA, `${nome}-${sufixo}.png`) });
      }
    }
    check(app.errors.length === 0, `${rotulo}: sem erro de JavaScript (${app.errors.join(' | ')})`);
  } finally { await app.close(); }
}

module.exports = async function atlasOrgaos() {
  const capturar = process.env.CAPTURAS === '1';
  await cenario({ width: 1280, height: 800 }, 'light', capturar);
  await cenario({ width: 375, height: 740 }, 'dark', capturar);
  if (capturar) {
    await cenario({ width: 1280, height: 800 }, 'dark', true);
    await cenario({ width: 375, height: 740 }, 'light', true);
  }
};
