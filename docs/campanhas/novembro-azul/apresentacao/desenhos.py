"""Primitivas e ilustrações próprias (formas nativas do PowerPoint).

Coordenadas em unidades de tela 1280 x 720 (1 unidade = 9525 EMU, slide 16:9).
Convenção de nomes, usada por validar_apresentacao.py:
  "fonte-*" rodapé ou lista de fontes (mínimo 14 pt); os demais textos têm mínimo 24 pt.
"""
from pathlib import Path

from PIL import Image
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.util import Emu, Pt

UNIDADE = 9525
LARGURA, ALTURA = 1280, 720
FONTE = "Calibri"

MARINHO = "0A2A52"
AZUL = "0B5CAD"
AZUL_MEDIO = "3D8BD4"
AZUL_CLARO = "CFE3F7"
GELO = "EEF5FC"
BRANCO = "FFFFFF"
TEXTO = "10233F"
AMBAR = "FFC233"
VERMELHO = "9B1C1C"
VERDE = "14632F"

ALINHAR = {"esq": PP_ALIGN.LEFT, "centro": PP_ALIGN.CENTER, "dir": PP_ALIGN.RIGHT}
ANCORAR = {"topo": MSO_ANCHOR.TOP, "meio": MSO_ANCHOR.MIDDLE, "base": MSO_ANCHOR.BOTTOM}


def emu(valor):
    return Emu(int(round(valor * UNIDADE)))


def cor(hexa):
    return RGBColor.from_string(hexa)


def pintar(forma, preencher=None, linha=None, espessura=2):
    if preencher:
        forma.fill.solid()
        forma.fill.fore_color.rgb = cor(preencher)
    else:
        forma.fill.background()
    if linha:
        forma.line.color.rgb = cor(linha)
        forma.line.width = emu(espessura)
    else:
        forma.line.fill.background()
    forma.shadow.inherit = False
    return forma


def caixa(slide, x, y, w, h, preencher=AZUL, tipo=MSO_SHAPE.RECTANGLE, linha=None,
          espessura=2, giro=0, nome=None):
    forma = slide.shapes.add_shape(tipo, emu(x), emu(y), emu(w), emu(h))
    pintar(forma, preencher, linha, espessura)
    if giro:
        forma.rotation = giro
    if nome:
        forma.name = nome
    return forma


def arred(slide, x, y, w, h, preencher=BRANCO, linha=None, espessura=2, raio=0.12, nome=None):
    forma = caixa(slide, x, y, w, h, preencher, MSO_SHAPE.ROUNDED_RECTANGLE, linha, espessura, nome=nome)
    forma.adjustments[0] = raio
    return forma


def oval(slide, x, y, w, h, preencher=AZUL, linha=None, espessura=2, nome=None):
    return caixa(slide, x, y, w, h, preencher, MSO_SHAPE.OVAL, linha, espessura, nome=nome)


def linha_reta(slide, x1, y1, x2, y2, tom=AZUL, espessura=4):
    traco = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, emu(x1), emu(y1), emu(x2), emu(y2))
    traco.line.color.rgb = cor(tom)
    traco.line.width = emu(espessura)
    return traco


def poligono(slide, pontos, preencher=AZUL, linha=None, espessura=2, nome=None):
    construtor = slide.shapes.build_freeform(emu(pontos[0][0]), emu(pontos[0][1]), scale=1.0)
    construtor.add_line_segments([(emu(px), emu(py)) for px, py in pontos[1:]], close=True)
    forma = construtor.convert_to_shape()
    pintar(forma, preencher, linha, espessura)
    if nome:
        forma.name = nome
    return forma


def texto(slide, x, y, w, h, conteudo, pt=28, tom=TEXTO, negrito=False, alinhar="esq",
          ancora="topo", nome=None):
    """Caixa de texto sem margens. `conteudo` aceita quebras com \\n."""
    caixa_texto = slide.shapes.add_textbox(emu(x), emu(y), emu(w), emu(h))
    quadro = caixa_texto.text_frame
    quadro.word_wrap = True
    quadro.auto_size = MSO_AUTO_SIZE.NONE
    quadro.margin_left = quadro.margin_right = quadro.margin_top = quadro.margin_bottom = 0
    quadro.vertical_anchor = ANCORAR[ancora]
    for indice, trecho in enumerate(conteudo.split("\n")):
        paragrafo = quadro.paragraphs[0] if indice == 0 else quadro.add_paragraph()
        paragrafo.alignment = ALINHAR[alinhar]
        paragrafo.line_spacing = 1.0
        corrida = paragrafo.add_run()
        corrida.text = trecho
        corrida.font.name = FONTE
        corrida.font.size = Pt(pt)
        corrida.font.bold = negrito
        corrida.font.color.rgb = cor(tom)
    if nome:
        caixa_texto.name = nome
    return caixa_texto


def rodape(slide, conteudo, tom=TEXTO):
    return texto(slide, 56, 676, 1168, 28, conteudo, pt=14, tom=tom, ancora="meio", nome="fonte-rodape")


# ---------------------------------------------------------------- ícones (quadrado de lado s)

def disco(slide, x, y, s, fundo=AZUL):
    oval(slide, x, y, s, s, fundo)


def icone_pessoa(slide, x, y, s, tom=BRANCO):
    oval(slide, x + .34 * s, y + .08 * s, .32 * s, .32 * s, tom)
    caixa(slide, x + .2 * s, y + .45 * s, .6 * s, .47 * s, tom, MSO_SHAPE.ROUND_2_SAME_RECTANGLE)


def icone_relogio(slide, x, y, s, tom=BRANCO):
    oval(slide, x + .18 * s, y + .18 * s, .64 * s, .64 * s, None, tom, .06 * s)
    linha_reta(slide, x + .5 * s, y + .5 * s, x + .5 * s, y + .28 * s, tom, .06 * s)
    linha_reta(slide, x + .5 * s, y + .5 * s, x + .67 * s, y + .58 * s, tom, .06 * s)


def icone_escudo(slide, x, y, s, tom=BRANCO, furo=AZUL):
    pontos = [(.5, .15), (.8, .27), (.77, .6), (.5, .86), (.23, .6), (.2, .27)]
    poligono(slide, [(x + a * s, y + b * s) for a, b in pontos], tom)
    caixa(slide, x + .465 * s, y + .32 * s, .07 * s, .24 * s, furo)
    oval(slide, x + .46 * s, y + .62 * s, .08 * s, .08 * s, furo)


def icone_balao(slide, x, y, s, tom=BRANCO, pontos=AZUL):
    forma = caixa(slide, x + .17 * s, y + .2 * s, .66 * s, .46 * s, tom,
                  MSO_SHAPE.ROUNDED_RECTANGULAR_CALLOUT)
    forma.adjustments[0], forma.adjustments[1] = -0.22, 0.78
    for passo in range(3):
        oval(slide, x + (.31 + .15 * passo) * s, y + .39 * s, .08 * s, .08 * s, pontos)


def icone_gota(slide, x, y, s, tom=BRANCO):
    caixa(slide, x + .3 * s, y + .32 * s, .4 * s, .4 * s, tom, MSO_SHAPE.TEAR, giro=-45)


def icone_ampulheta(slide, x, y, s, tom=BRANCO):
    poligono(slide, [(x + .28 * s, y + .22 * s), (x + .72 * s, y + .22 * s), (x + .5 * s, y + .5 * s)], tom)
    poligono(slide, [(x + .5 * s, y + .5 * s), (x + .72 * s, y + .78 * s), (x + .28 * s, y + .78 * s)], tom)
    for altura in (.17, .78):
        caixa(slide, x + .24 * s, y + altura * s, .52 * s, .06 * s, tom)


def icone_jato(slide, x, y, s, tom=BRANCO):
    for passo, tamanho in enumerate((.17, .12, .085, .06)):
        oval(slide, x + .5 * s - tamanho * s / 2, y + (.17 + .18 * passo) * s, tamanho * s, tamanho * s, tom)


def icone_lua(slide, x, y, s, tom=BRANCO):
    lua = caixa(slide, x + .32 * s, y + .22 * s, .3 * s, .56 * s, tom, MSO_SHAPE.MOON)
    lua.adjustments[0] = 0.6
    caixa(slide, x + .6 * s, y + .24 * s, .16 * s, .16 * s, tom, MSO_SHAPE.STAR_4_POINT)


def icone_tubo(slide, x, y, s, tom=BRANCO, liquido=VERMELHO):
    caixa(slide, x + .38 * s, y + .16 * s, .24 * s, .1 * s, AMBAR)
    caixa(slide, x + .41 * s, y + .26 * s, .18 * s, .56 * s, tom, MSO_SHAPE.FLOWCHART_DELAY).rotation = 0
    caixa(slide, x + .41 * s, y + .26 * s, .18 * s, .46 * s, tom)
    arred(slide, x + .41 * s, y + .52 * s, .18 * s, .32 * s, liquido, raio=.45)


def icone_estetoscopio(slide, x, y, s, tom=BRANCO):
    pontos = [(.28, .2), (.28, .42), (.43, .58), (.58, .42), (.58, .2)]
    haste = [(.43, .58), (.43, .72), (.56, .8), (.72, .74), (.74, .56)]
    for caminho in (pontos, haste):
        for (a, b), (c, d) in zip(caminho, caminho[1:]):
            linha_reta(slide, x + a * s, y + b * s, x + c * s, y + d * s, tom, .055 * s)
    for a in (.28, .58):
        oval(slide, x + (a - .045) * s, y + .15 * s, .09 * s, .09 * s, tom)
    oval(slide, x + .64 * s, y + .36 * s, .2 * s, .2 * s, tom)
    oval(slide, x + .705 * s, y + .425 * s, .07 * s, .07 * s, AZUL)


def icone_lupa(slide, x, y, s, tom=BRANCO):
    oval(slide, x + .2 * s, y + .18 * s, .44 * s, .44 * s, None, tom, .07 * s)
    linha_reta(slide, x + .58 * s, y + .56 * s, x + .8 * s, y + .8 * s, tom, .1 * s)
    for a, b in ((.34, .32), (.46, .42), (.33, .46)):
        oval(slide, x + a * s, y + b * s, .08 * s, .08 * s, tom)


def icone_casa_saude(slide, x, y, s, tom=BRANCO, cruz=AZUL):
    poligono(slide, [(x + .12 * s, y + .46 * s), (x + .5 * s, y + .14 * s), (x + .88 * s, y + .46 * s)], tom)
    caixa(slide, x + .22 * s, y + .45 * s, .56 * s, .4 * s, tom)
    caixa(slide, x + .39 * s, y + .52 * s, .22 * s, .22 * s, cruz, MSO_SHAPE.MATH_PLUS)


def icone_telefone(slide, x, y, s, tom=BRANCO, tela=AZUL):
    arred(slide, x + .31 * s, y + .14 * s, .38 * s, .72 * s, tom, raio=.18)
    caixa(slide, x + .36 * s, y + .23 * s, .28 * s, .48 * s, tela)
    oval(slide, x + .465 * s, y + .74 * s, .07 * s, .07 * s, tela)


def icone_calendario(slide, x, y, s, tom=BRANCO, marca=AZUL):
    arred(slide, x + .2 * s, y + .22 * s, .6 * s, .58 * s, tom, raio=.08)
    caixa(slide, x + .2 * s, y + .34 * s, .6 * s, .06 * s, marca)
    for coluna in range(3):
        for fileira in range(2):
            caixa(slide, x + (.28 + .17 * coluna) * s, y + (.48 + .15 * fileira) * s, .1 * s, .09 * s, marca)


def icone_cirurgia(slide, x, y, s, tom=BRANCO):
    caixa(slide, x + .22 * s, y + .22 * s, .56 * s, .56 * s, tom, MSO_SHAPE.MATH_PLUS)


def icone_radiacao(slide, x, y, s, tom=BRANCO):
    caixa(slide, x + .18 * s, y + .18 * s, .64 * s, .64 * s, tom, MSO_SHAPE.STAR_8_POINT)
    oval(slide, x + .39 * s, y + .39 * s, .22 * s, .22 * s, AZUL)


def icone_hormonio(slide, x, y, s, tom=BRANCO):
    centros = ((.3, .56), (.52, .34), (.7, .62))
    linha_reta(slide, x + .3 * s, y + .56 * s, x + .52 * s, y + .34 * s, tom, .05 * s)
    linha_reta(slide, x + .52 * s, y + .34 * s, x + .7 * s, y + .62 * s, tom, .05 * s)
    for a, b in centros:
        oval(slide, x + (a - .1) * s, y + (b - .1) * s, .2 * s, .2 * s, tom)


def icone_corrida(slide, x, y, s, tom=BRANCO):
    oval(slide, x + .56 * s, y + .13 * s, .18 * s, .18 * s, tom)
    tracos = [((.57, .34), (.45, .56)), ((.54, .38), (.33, .38)), ((.54, .38), (.74, .5)),
              ((.45, .56), (.65, .66)), ((.65, .66), (.6, .86)), ((.45, .56), (.35, .72)),
              ((.35, .72), (.18, .72))]
    for (a, b), (c, d) in tracos:
        linha_reta(slide, x + a * s, y + b * s, x + c * s, y + d * s, tom, .075 * s)


def _proibido(slide, x, y, s):
    oval(slide, x + .1 * s, y + .1 * s, .8 * s, .8 * s, None, AMBAR, .07 * s)
    linha_reta(slide, x + .22 * s, y + .22 * s, x + .78 * s, y + .78 * s, AMBAR, .07 * s)


def icone_sem_cigarro(slide, x, y, s, tom=BRANCO):
    caixa(slide, x + .24 * s, y + .52 * s, .4 * s, .1 * s, tom)
    caixa(slide, x + .65 * s, y + .52 * s, .11 * s, .1 * s, AZUL_CLARO)
    for passo in (0, 1):
        oval(slide, x + (.62 + .07 * passo) * s, y + (.34 - .08 * passo) * s, .07 * s, .07 * s, tom)
    _proibido(slide, x, y, s)


def icone_sem_alcool(slide, x, y, s, tom=BRANCO):
    poligono(slide, [(x + .34 * s, y + .24 * s), (x + .66 * s, y + .24 * s), (x + .5 * s, y + .5 * s)], tom)
    caixa(slide, x + .48 * s, y + .48 * s, .04 * s, .24 * s, tom)
    caixa(slide, x + .37 * s, y + .72 * s, .26 * s, .045 * s, tom)
    _proibido(slide, x, y, s)


def icone_vacina(slide, x, y, s, tom=BRANCO):
    escudo = [(.5, .13), (.82, .26), (.78, .62), (.5, .87), (.22, .62), (.18, .26)]
    poligono(slide, [(x + a * s, y + b * s) for a, b in escudo], tom)
    caixa(slide, x + .34 * s, y + .31 * s, .32 * s, .32 * s, AZUL, MSO_SHAPE.MATH_PLUS)


def icone_lei(slide, x, y, s, tom=BRANCO, marca=AZUL):
    arred(slide, x + .27 * s, y + .16 * s, .46 * s, .66 * s, tom, raio=.07)
    for passo in range(3):
        caixa(slide, x + .35 * s, y + (.27 + .11 * passo) * s, .3 * s, .045 * s, marca)
    oval(slide, x + .52 * s, y + .6 * s, .26 * s, .26 * s, AMBAR)


def laco(slide, x, y, s, tom=AZUL_MEDIO, sombra=AZUL):
    """Laço de campanha desenhado com polígonos próprios (caixa s x 1,3 s)."""
    volta = [(.50, .00), (.72, .06), (.80, .22), (.74, .42), (.60, .64), (.46, .46), (.58, .30),
             (.60, .20), (.50, .16), (.40, .20), (.42, .30), (.54, .46), (.40, .64), (.26, .42),
             (.20, .22), (.28, .06)]
    poligono(slide, [(x + a * s, y + b * s) for a, b in volta], tom)
    esquerda = [(.40, .46), (.60, .64), (.30, 1.28), (.19, 1.12), (.04, 1.14)]
    direita = [(.60, .46), (.96, 1.14), (.81, 1.12), (.70, 1.28), (.40, .64)]
    poligono(slide, [(x + a * s, y + b * s) for a, b in esquerda], sombra)
    poligono(slide, [(x + a * s, y + b * s) for a, b in direita], tom)


def selo_icone(slide, x, y, s, desenho, fundo=AZUL):
    disco(slide, x, y, s, fundo)
    desenho(slide, x, y, s)


# ---------------------------------------------------------------- quadro de foto

EXTENSOES = (".jpg", ".jpeg", ".png")


def achar_foto(pasta, nome):
    for extensao in EXTENSOES:
        caminho = Path(pasta) / f"{nome}{extensao}"
        if caminho.is_file():
            return caminho
    return None


def quadro_foto(slide, x, y, w, h, pasta, nome, ilustracao, descricao):
    """Usa fotos/<nome>.(jpg|jpeg|png) com recorte central; sem arquivo, desenha a ilustração."""
    foto = achar_foto(pasta, nome)
    if foto is None:
        fundo = arred(slide, x, y, w, h, AZUL_CLARO, AZUL, 3, .05, nome=f"quadro-{nome}")
        ilustracao(slide, x, y, w, h)
        return fundo
    try:
        with Image.open(foto) as imagem:
            largura_px, altura_px = imagem.size
    except OSError as erro:
        raise SystemExit(f"Foto ilegível: {foto} ({erro})") from erro
    figura = slide.shapes.add_picture(str(foto), emu(x), emu(y), emu(w), emu(h))
    proporcao_foto, proporcao_quadro = largura_px / altura_px, w / h
    if proporcao_foto > proporcao_quadro:
        sobra = (1 - proporcao_quadro / proporcao_foto) / 2
        figura.crop_left = figura.crop_right = sobra
    else:
        sobra = (1 - proporcao_foto / proporcao_quadro) / 2
        figura.crop_top = figura.crop_bottom = sobra
    figura.name = f"quadro-{nome}"
    figura._element.nvPicPr.cNvPr.set("descr", descricao)
    return figura
