#!/usr/bin/env python3
# Plataforma de Membros LAIFT — © 2026 Daniel Pires Francisco. Licença proprietária: ver LICENSE na raiz.
"""Acha, numa foto de imuno-histoquímica, o quadrado com mais marcação marrom (DAB) e devolve o recorte em JSON:
{"fracao": parte marrom do quadrado, "x", "y", "lado"} em pixels da imagem original.

Uso: python3 -I recorte-marcacao.py <imagem> [lado_em_px]
Marrom = vermelho bem acima do azul, sem ser fundo branco; o azul da hematoxilina e o branco do fundo não contam.
"""
import json
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
img = Image.open(sys.argv[1]).convert('RGB')
lado = int(sys.argv[2]) if len(sys.argv) > 2 else 900
lado = min(lado, img.width, img.height)
f = 8  # trabalha numa versão reduzida
p = np.asarray(img.resize((img.width // f, img.height // f)), dtype=np.int16)
r, g, b = p[..., 0], p[..., 1], p[..., 2]
marrom = ((r - b) > 35) & (r < 215) & (r >= g)
tecido = (r + g + b) < 660
# integral para somar janelas rápido
def janela(m):
    i = np.pad(m.astype(np.int32).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
    w = lado // f
    return i[w:, w:] - i[:-w, w:] - i[w:, :-w] + i[:-w, :-w], w
sm, w = janela(marrom)
st, _ = janela(tecido)
# janelas com tecido em pelo menos 25% da área (medula e pulmão têm muita gordura e ar); entre elas, a de mais
# marrom. Sem nenhuma, vale só o marrom.
pontua = np.where(st >= 0.25 * w * w, sm, -1)
if pontua.max() < 0:
    pontua = sm
y, x = np.unravel_index(np.argmax(pontua), pontua.shape)
print(json.dumps({"fracao": round(float(sm[y, x]) / (w * w), 4), "x": int(x * f), "y": int(y * f), "lado": lado,
                  "fracaoGeral": round(float(marrom.sum()) / max(1, int(tecido.sum())), 4)}))
