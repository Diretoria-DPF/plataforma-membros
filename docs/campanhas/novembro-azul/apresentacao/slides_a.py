"""Slides 1 a 9: abertura, anatomia, números (Brasil, Bahia, mundo), sinais e risco."""
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.util import Pt

from desenhos import *  # noqa: F401,F403


def titulo(slide, conteudo, tom=MARINHO):
    caixa(slide, 0, 0, 18, 720, AZUL)
    texto(slide, 56, 34, 1168, 66, conteudo, pt=40, tom=tom, negrito=True, ancora="meio", nome="titulo")


def grafico_barras(slide, x, y, w, h, categorias, series, formato, horizontal=True,
                   cores=(AZUL,), legenda=False, pt=18):
    """Gráfico nativo, editável no PowerPoint (planilha embutida)."""
    dados = CategoryChartData()
    dados.categories = categorias
    for nome, valores in series:
        dados.add_series(nome, valores, number_format=formato)
    tipo = XL_CHART_TYPE.BAR_CLUSTERED if horizontal else XL_CHART_TYPE.COLUMN_CLUSTERED
    grafico = slide.shapes.add_chart(tipo, emu(x), emu(y), emu(w), emu(h), dados).chart
    grafico.font.size, grafico.font.name = Pt(pt), FONTE
    grafico.font.color.rgb = cor(TEXTO)
    grafico.has_title = False
    grafico.has_legend = legenda
    if legenda:
        grafico.legend.position = XL_LEGEND_POSITION.TOP
        grafico.legend.include_in_layout = False
    eixo_valor, eixo_categoria = grafico.value_axis, grafico.category_axis
    eixo_valor.visible = False
    eixo_valor.has_major_gridlines = False
    eixo_valor.minimum_scale = 0
    eixo_categoria.format.line.color.rgb = cor(MARINHO)
    if horizontal:
        eixo_categoria.reverse_order = True
    area = grafico.plots[0]
    area.gap_width = 45
    area.overlap = -5
    area.has_data_labels = True
    rotulos = area.data_labels
    rotulos.number_format, rotulos.number_format_is_linked = formato, False
    rotulos.position = XL_LABEL_POSITION.OUTSIDE_END
    rotulos.font.size, rotulos.font.bold = Pt(pt), True
    for indice, serie in enumerate(area.series):
        serie.format.fill.solid()
        serie.format.fill.fore_color.rgb = cor(cores[indice % len(cores)])
        serie.invert_if_negative = False
    return grafico


def s01_capa(slide, ctx):
    caixa(slide, 0, 0, 1280, 720, MARINHO)
    oval(slide, 830, 90, 420, 420, "123A6B")
    laco(slide, 920, 150, 240, AZUL_MEDIO, "2A6FB8")
    texto(slide, 72, 110, 760, 90, "Novembro Azul 2026", pt=54, tom=BRANCO, negrito=True, nome="titulo")
    caixa(slide, 74, 214, 150, 10, AMBAR)
    texto(slide, 72, 256, 700, 150, "Cuidar da saúde do homem o ano todo", pt=40, tom=AZUL_CLARO)
    texto(slide, 72, 436, 500, 50, "LAIFT", pt=32, tom=AMBAR, negrito=True)
    texto(slide, 72, 488, 900, 48, "Liga Acadêmica de Farmacologia e Toxicologia", pt=28, tom=AZUL_CLARO)
    arred(slide, 72, 556, 1136, 96, BRANCO)
    texto(slide, 100, 556, 1080, 96, "Conteúdo educativo. Não substitui consulta.", pt=30,
          tom=MARINHO, negrito=True, alinhar="centro", ancora="meio")


def s02_por_que(slide, ctx):
    titulo(slide, "Homens procuram menos o serviço de saúde")
    barreiras = [(icone_relogio, "Horário de trabalho"), (icone_balao, "Doença vista como fraqueza"),
                 (icone_escudo, "Medo de descobrir algo")]
    for indice, (desenho, rotulo) in enumerate(barreiras):
        topo = 136 + indice * 172
        arred(slide, 56, topo, 590, 148, GELO)
        selo_icone(slide, 78, topo + 18, 112, desenho)
        texto(slide, 214, topo + 12, 408, 124, rotulo, pt=32, negrito=True, ancora="meio")
    texto(slide, 690, 118, 534, 96, "Quantos anos se espera viver ao nascer (2025)", pt=28, tom=MARINHO,
          negrito=True, alinhar="centro")
    texto(slide, 690, 214, 534, 92, "Homens vivem menos que mulheres.", pt=28, tom=AZUL, negrito=True,
          alinhar="centro")
    grafico_barras(slide, 710, 310, 500, 344, ["Homens", "Mulheres"],
                   [("Expectativa de vida (anos)", (73.5, 80.1))], "0.0", horizontal=False, pt=22)
    rodape(slide, "Fontes: Ministério da Saúde (política de 2008; notícia de 2022). Expectativa de vida em 2025: "
                  "IBGE, via Agência Gov (2026).")


def _ilustra_conversa(slide, x, y, w, h):
    icone_pessoa(slide, x + 20, y + h - 232, 190, MARINHO)
    icone_pessoa(slide, x + w - 205, y + h - 232, 190, AZUL)
    caixa(slide, x + w - 135, y + h - 112, 50, 50, BRANCO, MSO_SHAPE.MATH_PLUS)
    icone_balao(slide, x + 45, y + 20, 190, BRANCO, AZUL)


def s03_prostata(slide, ctx):
    titulo(slide, "Onde fica a próstata?")
    texto(slide, 56, 112, 1168, 52, "Abaixo da bexiga, em volta do canal da urina.", pt=30)
    arred(slide, 56, 176, 760, 482, GELO)
    # Esquema de frente: bexiga, próstata e uretra (sem escala).
    oval(slide, 196, 204, 270, 196, AZUL_CLARO, AZUL, 5)
    oval(slide, 246, 392, 170, 126, AMBAR, MARINHO, 5)
    arred(slide, 316, 388, 30, 190, BRANCO, MARINHO, 4, .4)
    rotulos = [("Bexiga", 292, (440, 292)), ("Próstata", 452, (406, 452)),
               ("Uretra (canal da urina)", 566, (344, 552))]
    for nome, altura, (px, py) in rotulos:
        linha_reta(slide, px, py, 520, altura, MARINHO, 3)
        oval(slide, px - 7, py - 7, 14, 14, MARINHO)
        texto(slide, 532, altura - 48, 262, 96, nome, pt=28, negrito=True, ancora="meio", nome="diagrama")
    quadro_foto(slide, 848, 176, 376, 482, ctx["fotos"], "foto-05-prostata", _ilustra_conversa,
                "Conversa entre um homem e profissional de saúde")
    rodape(slide, "Fonte: Ministério da Saúde, Saúde de A a Z (acesso em 2026). Esquema simplificado, sem escala.")


def s04_brasil(slide, ctx):
    titulo(slide, "Câncer de próstata no Brasil")
    cartoes = [("77.920", "casos novos previstos por ano", AZUL), ("17.826", "mortes em 2024", MARINHO)]
    for indice, (numero, legenda, fundo) in enumerate(cartoes):
        topo = 136 + indice * 262
        arred(slide, 56, topo, 1168, 236, fundo)
        texto(slide, 76, topo + 10, 1128, 144, numero, pt=88, tom=BRANCO, negrito=True, alinhar="centro")
        texto(slide, 76, topo + 160, 1128, 48, legenda, pt=28, tom=BRANCO, alinhar="centro")
    rodape(slide, "INCA (Instituto Nacional de Câncer): casos novos, estimativa 2026–2028; mortes em 2024.")


def s04b_regioes(slide, ctx):
    titulo(slide, "Casos por região")
    texto(slide, 56, 120, 1168, 44, "casos novos a cada 100 mil homens", pt=28, tom=MARINHO, negrito=True,
          alinhar="centro")
    # Mapa em blocos, em posição aproximada; tom mais escuro = taxa maior.
    blocos = [("Norte", "29,94", 336, 190, 330, 160, "DCEBFA", TEXTO),
              ("Nordeste", "70,49", 678, 190, 266, 204, AZUL, BRANCO),
              ("Centro-Oeste", "68,95", 420, 362, 246, 150, "1E6FBF", BRANCO),
              ("Sudeste", "94,90", 678, 406, 230, 150, MARINHO, BRANCO),
              ("Sul", "56,09", 490, 524, 176, 136, AZUL_MEDIO, MARINHO)]
    for nome, valor, x, y, w, h, fundo, tinta in blocos:
        arred(slide, x, y, w, h, fundo, MARINHO, 2, .14)
        texto(slide, x + 4, y + 6, w - 8, h - 12, f"{nome}\n{valor}", pt=30, tom=tinta, negrito=True,
              alinhar="centro", ancora="meio", nome="fonte-mapa-rotulo")
    rodape(slide, "INCA (Instituto Nacional de Câncer), estimativa 2026–2028. Taxas brutas: não comparam "
                  "risco entre regiões.")


def s05_bahia(slide, ctx):
    titulo(slide, "Na Bahia e em Salvador")
    locais = [("6.540", "Bahia", AZUL), ("1.070", "Salvador", MARINHO)]
    for indice, (numero, local, fundo) in enumerate(locais):
        esquerda = 56 + indice * 600
        arred(slide, esquerda, 136, 568, 392, fundo)
        texto(slide, esquerda + 24, 164, 520, 62, local, pt=36, tom=AMBAR, negrito=True, alinhar="centro")
        texto(slide, esquerda + 24, 226, 520, 170, numero, pt=100, tom=BRANCO, negrito=True,
              alinhar="centro", ancora="meio")
        texto(slide, esquerda + 24, 420, 520, 74, "casos novos previstos em 2026", pt=30, tom=BRANCO,
              alinhar="centro")
    arred(slide, 56, 564, 1168, 104, AMBAR)
    texto(slide, 76, 564, 1128, 104, "Previsão do INCA: não é contagem de casos.", pt=36, tom=MARINHO,
          negrito=True, alinhar="centro", ancora="meio")
    rodape(slide, "Fonte: INCA, estimativas para 2026.")


def s06_mundo(slide, ctx):
    titulo(slide, "Câncer de próstata no mundo, em 2024")
    arred(slide, 56, 128, 574, 150, AZUL)
    texto(slide, 66, 122, 554, 108, "1.546.112", pt=66, tom=BRANCO, negrito=True, alinhar="centro")
    texto(slide, 66, 226, 554, 46, "casos novos", pt=28, tom=BRANCO, alinhar="centro")
    arred(slide, 650, 128, 574, 150, MARINHO)
    texto(slide, 660, 122, 554, 108, "419.849", pt=66, tom=BRANCO, negrito=True, alinhar="centro")
    texto(slide, 660, 226, 554, 46, "mortes", pt=28, tom=BRANCO, alinhar="centro")
    texto(slide, 56, 294, 1168, 46, "Casos novos por continente", pt=28, tom=MARINHO, negrito=True)
    grafico_barras(slide, 56, 344, 1168, 322,
                   ["Europa", "Ásia", "América do Norte", "América Latina e Caribe", "África", "Oceania"],
                   [("Casos novos", (462099, 426203, 306913, 215448, 111533, 23916))], "#,##0", pt=18)
    rodape(slide, "IARC: agência de pesquisa em câncer da OMS (Organização Mundial da Saúde). GLOBOCAN 2024, câncer de próstata.")


def s07_sinais(slide, ctx):
    titulo(slide, "Sinais que pedem avaliação")
    sinais = [(icone_ampulheta, "Dificuldade para urinar"), (icone_jato, "Jato de urina mais fraco"),
              (icone_lua, "Urinar mais vezes, dia ou noite"), (icone_gota, "Sangue na urina")]
    for indice, (desenho, rotulo) in enumerate(sinais):
        esquerda = 56 + indice * 296
        arred(slide, esquerda, 136, 280, 380, GELO)
        selo_icone(slide, esquerda + 50, 164, 180, desenho, VERMELHO if desenho is icone_gota else AZUL)
        texto(slide, esquerda + 16, 352, 248, 160, rotulo, pt=32, negrito=True, alinhar="centro",
              ancora="meio")
    arred(slide, 56, 544, 1168, 112, AMBAR)
    texto(slide, 76, 544, 1128, 112, "Notou algum? Procure a UBS.", pt=40, tom=MARINHO, negrito=True,
          alinhar="centro", ancora="meio")
    rodape(slide, "Fonte: INCA, câncer de próstata, versão para a população (acesso em 2026). UBS: Unidade Básica de Saúde.")


def s08_risco(slide, ctx):
    titulo(slide, "Fatores de risco")
    arred(slide, 56, 136, 574, 250, GELO)
    texto(slide, 76, 148, 534, 54, "Idade: depois dos 60 anos", pt=32, negrito=True)
    for passo, altura in enumerate((34, 54, 76, 118, 140)):
        caixa(slide, 100 + passo * 100, 340 - altura, 70, altura, AZUL if passo >= 3 else AZUL_CLARO)
    linha_reta(slide, 88, 342, 598, 342, MARINHO, 4)

    arred(slide, 650, 136, 574, 250, GELO)
    texto(slide, 670, 146, 534, 98, "Pai ou irmão com câncer de próstata antes dos 60", pt=30, negrito=True)
    linha_reta(slide, 800, 290, 1074, 290, MARINHO, 4)
    linha_reta(slide, 937, 290, 937, 310, MARINHO, 4)
    for esquerda, fundo in ((745, AZUL), (882, AMBAR), (1019, AZUL)):
        oval(slide, esquerda, 246, 110, 110, fundo)
        icone_pessoa(slide, esquerda + 8, 252, 94, MARINHO if fundo == AMBAR else BRANCO)

    arred(slide, 56, 408, 574, 250, GELO)
    selo_icone(slide, 80, 472, 124, icone_corrida)
    texto(slide, 230, 426, 380, 214, "Excesso de peso: mais risco de câncer em fase avançada", pt=32,
          negrito=True, ancora="meio")
    arred(slide, 650, 408, 574, 250, GELO)
    selo_icone(slide, 674, 472, 124, icone_pessoa)
    texto(slide, 824, 426, 380, 214, "Nos EUA, mais casos em homens negros que em brancos", pt=32,
          negrito=True, ancora="meio")
    rodape(slide, "Fontes: INCA, versão para a população; homens negros: National Cancer Institute (EUA), dado dos "
                  "EUA. Acesso em 2026.")
