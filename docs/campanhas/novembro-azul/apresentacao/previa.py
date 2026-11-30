"""Prévia APROXIMADA do .pptx em PNG e PDF, sem PowerPoint nem LibreOffice.

Lê o arquivo com python-pptx e desenha com Pillow (só as formas usadas neste material).
Gráficos e setas são aproximações. Também lista texto que não cabe na caixa.
Uso:  python previa.py      (grava em previa/)
"""
import math
import sys
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.oxml.ns import qn

PASTA = Path(__file__).resolve().parent
ARQUIVO = PASTA / "Novembro-Azul-LAIFT.pptx"
DESTINO = PASTA / "previa"
FONTES = Path("C:/Windows/Fonts")
E = 9525          # EMU por unidade de tela
K = 2             # superamostragem
PT = 4 / 3        # unidades de tela por ponto


@lru_cache(maxsize=None)
def fonte(pt, negrito=False):
    arquivo = FONTES / ("calibrib.ttf" if negrito else "calibri.ttf")
    return ImageFont.truetype(str(arquivo), int(round(pt * PT * K)))


def rgb(valor):
    return f"#{valor}"


def cor_de(elemento):
    """Cor sólida srgb filha direta de `elemento` (spPr ou ln)."""
    if elemento is None:
        return None
    solido = elemento.find(qn("a:solidFill"))
    if solido is None:
        return None
    srgb = solido.find(qn("a:srgbClr"))
    return rgb(srgb.get("val")) if srgb is not None else None


def quebrar(trecho, tipo, largura):
    linhas, atual = [], ""
    for palavra in trecho.split(" "):
        tentativa = f"{atual} {palavra}".strip()
        if tipo.getlength(tentativa) <= largura or not atual:
            atual = tentativa
        else:
            linhas.append(atual)
            atual = palavra
    return linhas + [atual]


def desenhar_texto(desenho, forma, caixa_px, avisos, numero):
    quadro = forma.text_frame
    x, y, w, h = caixa_px
    linhas = []
    for paragrafo in quadro.paragraphs:
        if not paragrafo.runs:
            continue
        corrida = paragrafo.runs[0]
        tipo = fonte(corrida.font.size.pt, bool(corrida.font.bold))
        tom = rgb(corrida.font.color.rgb)
        alinhamento = int(paragrafo.alignment or 1)
        for linha in quebrar(paragrafo.text, tipo, w):
            if tipo.getlength(linha) > w + 1:
                avisos.append(f"slide {numero}: palavra mais larga que a caixa: {linha!r}")
            linhas.append((linha, tipo, tom, alinhamento, corrida.font.size.pt * PT * 1.2 * K))
    total = sum(item[4] for item in linhas)
    if total > h + 3 * K:
        avisos.append(f"slide {numero}: texto excede a altura ({total / K:.0f} > {h / K:.0f}): "
                      f"{quadro.text[:50]!r}")
    ancora = quadro.vertical_anchor
    topo = y + (h - total) / 2 if ancora == 3 else (y + h - total if ancora == 4 else y)
    for linha, tipo, tom, alinhamento, altura in linhas:
        largura = tipo.getlength(linha)
        esquerda = x + (w - largura) / 2 if alinhamento == 2 else (x + w - largura if alinhamento == 3 else x)
        desenho.text((esquerda, topo + altura / 2), linha, font=tipo, fill=tom, anchor="lm")
        topo += altura


def arco(cx, cy, rx, ry, inicio, fim, passos=40):
    angulos = [math.radians(inicio + (fim - inicio) * i / passos) for i in range(passos + 1)]
    return [(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in angulos]


def estrela(w, h, pontas, interno):
    pontos = []
    for i in range(pontas * 2):
        raio = 1 if i % 2 == 0 else interno
        a = math.pi * i / pontas
        pontos.append((w / 2 + raio * w / 2 * math.cos(a), h / 2 + raio * h / 2 * math.sin(a)))
    return pontos


def contorno(preset, w, h, ajustes):
    """Polígonos (coordenadas locais) das formas predefinidas usadas no material."""
    menor = min(w, h)
    if preset in ("roundRect", "wedgeRoundRectCallout", "round2SameRect"):
        r = menor * (ajustes.get("adj", ajustes.get("adj1", 16667)) / 100000)
        if preset == "wedgeRoundRectCallout":
            r = menor * .167
        baixo = 0 if preset == "round2SameRect" else r
        corpo = (arco(r, r, r, r, 180, 270) + arco(w - r, r, r, r, 270, 360)
                 + arco(w - baixo, h - baixo, baixo, baixo, 0, 90)
                 + arco(baixo, h - baixo, baixo, baixo, 90, 180))
        if preset != "wedgeRoundRectCallout":
            return [corpo]
        ponta = (w / 2 + w * ajustes.get("adj1", -20833) / 100000,
                 h / 2 + h * ajustes.get("adj2", 62500) / 100000)
        return [corpo, [(w * .22, h - 2), (w * .45, h - 2), ponta]]
    if preset == "ellipse":
        return [arco(w / 2, h / 2, w / 2, h / 2, 0, 360, 72)]
    if preset == "teardrop":
        return [arco(w / 2, h / 2, w / 2, h / 2, 0, 270, 60) + [(w, 0)]]
    if preset == "moon":
        interno = ajustes.get("adj", 50000) / 100000
        return [arco(w, h / 2, w, h / 2, 90, 270) + arco(w, h / 2, w * (1 - interno), h / 2, 270, 90)]
    if preset == "star4":
        return [estrela(w, h, 4, .3)]
    if preset == "star8":
        return [estrela(w, h, 8, .72)]
    if preset == "mathPlus":
        return [[(w * a, h * b) for a, b in
                 ((.38, .12), (.62, .12), (.62, .38), (.88, .38), (.88, .62), (.62, .62), (.62, .88),
                  (.38, .88), (.38, .62), (.12, .62), (.12, .38), (.38, .38))]]
    if preset == "downArrow":
        topo = max(h - menor * .5, 0)
        return [[(w * .25, 0), (w * .75, 0), (w * .75, topo), (w, topo), (w / 2, h), (0, topo), (w * .25, topo)]]
    if preset == "rightArrow":
        base = max(w - menor * .5, 0)
        return [[(0, h * .25), (base, h * .25), (base, 0), (w, h / 2), (base, h), (base, h * .75), (0, h * .75)]]
    if preset == "flowChartDelay":
        return [[(0, 0)] + arco(w / 2, h / 2, w / 2, h / 2, -90, 90) + [(0, h)]]
    if preset != "rect":
        raise SystemExit(f"Forma sem suporte na prévia: {preset}")
    return [[(0, 0), (w, 0), (w, h), (0, h)]]


def desenhar_forma(imagem, forma, caixa_px):
    x, y, w, h = caixa_px
    propriedades = forma._element.spPr
    preenchimento = cor_de(propriedades)
    traco = propriedades.find(qn("a:ln"))
    borda = cor_de(traco)
    espessura = max(1, int(int(traco.get("w", "9525")) / E * K)) if borda else 0
    geometria = propriedades.find(qn("a:prstGeom"))
    if geometria is None:
        livre = propriedades.find(qn("a:custGeom"))
        if livre is None:
            return
        caminho = livre.find(qn("a:pathLst")).find(qn("a:path"))
        ew, eh = w / max(int(caminho.get("w")), 1), h / max(int(caminho.get("h")), 1)
        poligonos = [[(int(p.get("x")) * ew, int(p.get("y")) * eh) for p in caminho.iter(qn("a:pt"))]]
    else:
        ajustes = {g.get("name"): int(g.get("fmla").split()[1]) for g in geometria.iter(qn("a:gd"))}
        poligonos = contorno(geometria.get("prst"), w, h, ajustes)
    folga = int(max(w, h) * .6) + 8
    camada = Image.new("RGBA", (int(w) + 2 * folga, int(h) + 2 * folga), (0, 0, 0, 0))
    pincel = ImageDraw.Draw(camada)
    for pontos in poligonos:
        deslocados = [(a + folga, b + folga) for a, b in pontos]
        if preenchimento:
            pincel.polygon(deslocados, fill=preenchimento)
        if borda:
            pincel.line(deslocados + deslocados[:2], fill=borda, width=espessura, joint="curve")
    if forma.rotation:
        camada = camada.rotate(-forma.rotation, resample=Image.BICUBIC,
                               center=(folga + w / 2, folga + h / 2))
    imagem.paste(camada, (int(x) - folga, int(y) - folga), camada)


def desenhar_grafico(desenho, forma, caixa_px):
    x, y, w, h = caixa_px
    grafico = forma.chart
    area = grafico.plots[0]
    categorias = list(area.categories)
    series = list(area.series)
    cores = [rgb(s.format.fill.fore_color.rgb) for s in series]
    formato = area.data_labels.number_format
    casas = len(formato.split(".")[1]) if "." in formato else 0
    rotulo = lambda v: f"{v:,.{casas}f}".replace(",", " ").replace(".", ",").replace(" ", ".")
    pt = grafico.font.size.pt
    tipo, forte = fonte(pt), fonte(pt, True)
    maximo = max(max(s.values) for s in series)
    horizontal = str(grafico.chart_type).startswith("BAR")
    if grafico.has_legend:
        posicao = x + w * .12
        for serie, tom in zip(series, cores):
            desenho.rectangle([posicao, y + 8 * K, posicao + 20 * K, y + 28 * K], fill=tom)
            desenho.text((posicao + 28 * K, y + 18 * K), serie.name, font=tipo, fill="#10233F", anchor="lm")
            posicao += tipo.getlength(serie.name) + 90 * K
        y, h = y + 46 * K, h - 46 * K
    if horizontal:
        margem = max(tipo.getlength(c) for c in categorias) + 14 * K
        passo = h / len(categorias)
        for indice, categoria in enumerate(categorias):
            meio = y + passo * (indice + .5)
            valor = series[0].values[indice]
            fim = x + margem + (w - margem - 110 * K) * valor / maximo
            desenho.text((x + margem - 10 * K, meio), categoria, font=tipo, fill="#10233F", anchor="rm")
            desenho.rectangle([x + margem, meio - passo * .33, fim, meio + passo * .33], fill=cores[0])
            desenho.text((fim + 8 * K, meio), rotulo(valor), font=forte, fill="#10233F", anchor="lm")
        desenho.line([x + margem, y, x + margem, y + h], fill="#0A2A52", width=2 * K)
        return
    base = y + h - 36 * K
    passo = w / len(categorias)
    largura = passo * .68 / len(series)
    for indice, categoria in enumerate(categorias):
        inicio = x + passo * indice + passo * .16
        for ordem, serie in enumerate(series):
            valor = serie.values[indice]
            topo = base - (base - y - 36 * K) * valor / maximo
            esquerda = inicio + largura * ordem
            desenho.rectangle([esquerda + 3 * K, topo, esquerda + largura - 3 * K, base], fill=cores[ordem])
            desenho.text((esquerda + largura / 2, topo - 6 * K), rotulo(valor), font=forte,
                         fill="#10233F", anchor="mb")
        desenho.text((x + passo * (indice + .5), base + 20 * K), categoria, font=tipo, fill="#10233F",
                     anchor="mm")
    desenho.line([x, base, x + w, base], fill="#0A2A52", width=2 * K)


def renderizar(slide, numero, avisos):
    imagem = Image.new("RGB", (1280 * K, 720 * K), "white")
    desenho = ImageDraw.Draw(imagem)
    for forma in slide.shapes:
        caixa_px = tuple(v / E * K for v in (forma.left, forma.top, forma.width, forma.height))
        x, y, w, h = caixa_px
        if forma.shape_type == MSO_SHAPE_TYPE.PICTURE:
            foto = Image.open(__import__("io").BytesIO(forma.image.blob)).convert("RGB")
            largura, altura = foto.size
            foto = foto.crop((int(largura * forma.crop_left), int(altura * forma.crop_top),
                              int(largura * (1 - forma.crop_right)), int(altura * (1 - forma.crop_bottom))))
            imagem.paste(foto.resize((int(w), int(h))), (int(x), int(y)))
        elif forma.shape_type == MSO_SHAPE_TYPE.LINE:
            traco = forma._element.spPr.find(qn("a:ln"))
            desenho.line([forma.begin_x / E * K, forma.begin_y / E * K, forma.end_x / E * K,
                          forma.end_y / E * K], fill=cor_de(traco), width=int(int(traco.get("w")) / E * K))
        elif forma.has_chart:
            desenhar_grafico(desenho, forma, caixa_px)
        elif forma.shape_type == MSO_SHAPE_TYPE.TEXT_BOX:
            desenhar_texto(desenho, forma, caixa_px, avisos, numero)
        else:
            desenhar_forma(imagem, forma, caixa_px)
    return imagem.resize((1280, 720), Image.LANCZOS)


def main():
    if not ARQUIVO.is_file():
        raise SystemExit(f"Gere antes o arquivo: {ARQUIVO}")
    DESTINO.mkdir(exist_ok=True)
    avisos, paginas = [], []
    for numero, slide in enumerate(Presentation(str(ARQUIVO)).slides, 1):
        pagina = renderizar(slide, numero, avisos)
        pagina.save(DESTINO / f"slide-{numero:02d}.png", optimize=True)
        paginas.append(pagina)
    paginas[0].save(DESTINO / "Novembro-Azul-LAIFT-previa.pdf", save_all=True,
                    append_images=paginas[1:], resolution=96)
    sys.stdout.write(f"{len(paginas)} PNG e 1 PDF em {DESTINO}\n")
    sys.stdout.write("\n".join(avisos or ["Sem texto estourando as caixas."]) + "\n")


if __name__ == "__main__":
    main()
