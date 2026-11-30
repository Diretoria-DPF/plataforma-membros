"""Slides 9 a 19: rastreamento, cuidado, mitos, saúde mental, hábitos e fontes."""
from pptx.enum.shapes import MSO_SHAPE

from desenhos import *  # noqa: F401,F403
from slides_a import titulo


def seta(slide, x, y, w, h, tom=MARINHO, baixo=False):
    return caixa(slide, x, y, w, h, tom, MSO_SHAPE.DOWN_ARROW if baixo else MSO_SHAPE.RIGHT_ARROW)


def s09_rastreamento(slide, ctx):
    titulo(slide, "Dois caminhos")
    arred(slide, 390, 112, 500, 66, MARINHO)
    texto(slide, 400, 112, 480, 66, "Você tem algum sinal?", pt=32, tom=BRANCO, negrito=True,
          alinhar="centro", ancora="meio")
    caminhos = [(56, AZUL, "NÃO", icone_balao, "Converse com a equipe de saúde sobre seus riscos."),
                (668, VERMELHO, "SIM", icone_casa_saude, "Procure a UBS (posto de saúde). Não espere novembro.")]
    for esquerda, tom, resposta, desenho, frase in caminhos:
        seta(slide, esquerda + 243, 188, 70, 58, tom, baixo=True)
        arred(slide, esquerda, 248, 556, 306, BRANCO, tom, 8, .07)
        selo_icone(slide, esquerda + 36, 268, 120, desenho, tom)
        texto(slide, esquerda + 190, 268, 330, 120, resposta, pt=72, tom=tom, negrito=True, ancora="meio")
        texto(slide, esquerda + 36, 402, 484, 144, frase, pt=30, negrito=True, alinhar="centro",
              ancora="meio")
    arred(slide, 56, 568, 1168, 96, GELO)
    texto(slide, 70, 568, 1140, 96, "Sem sintoma, o Ministério da Saúde e o INCA não indicam exame de rotina. "
          "Quer fazer exame? Decida junto com o profissional.", pt=28, tom=MARINHO, negrito=True,
          alinhar="centro", ancora="meio")
    rodape(slide, "Ministério da Saúde, Nota Técnica 9/2023; INCA, versões para população e profissionais "
                  "(acesso em 2026).")


def s10_exames(slide, ctx):
    titulo(slide, "Três exames, três papéis")
    exames = [(icone_tubo, "PSA: exame de sangue ligado à próstata. Resultado alterado não confirma câncer: "
                           "leve ao profissional para avaliar.", AZUL),
              (icone_estetoscopio, "Toque retal: o médico examina a próstata para sentir forma e tamanho.", AZUL),
              (icone_lupa, "Biópsia: retirada de pedaços pequenos para análise. Confirma o câncer.", MARINHO)]
    for indice, (desenho, frase, tom) in enumerate(exames):
        esquerda = 56 + indice * 396
        arred(slide, esquerda, 136, 376, 520, GELO, tom, 3, .06)
        selo_icone(slide, esquerda + 113, 166, 150, desenho, tom)
        texto(slide, esquerda + 24, 344, 328, 296, frase, pt=26, alinhar="centro", ancora="meio")
    rodape(slide, "Fonte: Ministério da Saúde, Saúde de A a Z: câncer de próstata (acesso em 2026). "
                  "PSA: antígeno prostático específico.")


def s11_sus(slide, ctx):
    titulo(slide, "O caminho no SUS (sistema público de saúde)")
    etapas = [(icone_casa_saude, "Sinal", "Procure a UBS", ""),
              (icone_calendario, "Exames", "até 30 dias", "*"),
              (icone_lupa, "Diagnóstico", "Biópsia confirma", ""),
              (icone_calendario, "Tratamento", "até 60 dias", "**")]
    linha_reta(slide, 196, 240, 1084, 240, AZUL, 10)
    for indice, (desenho, nome, frase, marca) in enumerate(etapas):
        esquerda = 56 + indice * 296
        selo_icone(slide, esquerda + 65, 165, 150, desenho, MARINHO if marca else AZUL)
        if indice < 3:
            seta(slide, esquerda + 232, 218, 50, 44, AMBAR)
        arred(slide, esquerda, 338, 280, 150, GELO)
        texto(slide, esquerda + 8, 340, 264, 146, f"{nome}\n{frase}{marca}", pt=30, negrito=True,
              alinhar="centro", ancora="meio")
    arred(slide, 56, 514, 1168, 148, BRANCO, AZUL, 3, .08)
    texto(slide, 80, 526, 1120, 60, "* Principal suspeita de câncer, com pedido médico justificado.", pt=26,
          ancora="meio")
    texto(slide, 80, 592, 1120, 60, "** Contados do resultado do exame que confirma o câncer.", pt=26,
          ancora="meio")
    rodape(slide, "Leis 13.896/2019 (exames) e 12.732/2012 (tratamento); Ministério da Saúde (2024 e Saúde de A a Z).")


def s12_tratamento(slide, ctx):
    titulo(slide, "Opções de tratamento")
    opcoes = [(icone_calendario, "Acompanhar de perto: exames, sem tratar agora*"),
              (icone_cirurgia, "Cirurgia: operação"),
              (icone_radiacao, "Radioterapia: radiação contra o tumor"),
              (icone_hormonio, "Terapia hormonal: age nos hormônios")]
    for indice, (desenho, nome) in enumerate(opcoes):
        esquerda = 56 + indice * 296
        arred(slide, esquerda, 136, 280, 354, GELO)
        selo_icone(slide, esquerda + 75, 160, 130, desenho)
        texto(slide, esquerda + 14, 304, 252, 176, nome, pt=26, negrito=True, alinhar="centro",
              ancora="meio")
    texto(slide, 56, 508, 1168, 44, "* Em alguns casos de baixo risco.", pt=28)
    arred(slide, 56, 570, 1168, 92, MARINHO)
    texto(slide, 76, 570, 1128, 92, "O tratamento depende de cada caso.", pt=36, tom=BRANCO, negrito=True,
          alinhar="centro", ancora="meio")
    rodape(slide, "Fonte: INCA, câncer de próstata, versão para profissionais de saúde (acesso em 2026).")


def _ilustra_cuidado(slide, x, y, w, h):
    gota = [(x + 70, y + 90), (x + w - 90, y + 140), (x + 100, y + 200)]
    for px, py in gota:
        caixa(slide, px, py, 40, 40, AZUL, MSO_SHAPE.TEAR, giro=-45)
    arred(slide, x + 88, y + h - 190, 220, 120, BRANCO, AZUL, 5, .3, nome="sabonete")
    for px, py, d in ((130, 235, 46), (200, 215, 34), (240, 250, 24)):
        oval(slide, x + px, y + h - py, d, d, BRANCO, AZUL, 3)


def s13_penis_testiculo(slide, ctx):
    titulo(slide, "Pênis e testículo: procure avaliação")
    blocos = [(136, VERMELHO, icone_lupa, "No pênis:",
               "Ferida que persiste, caroço ou mudança na pele."),
              (322, AZUL, icone_lupa, "No testículo:",
               "Caroço duro, geralmente sem dor.")]
    for topo, tom, desenho, chamada, frase in blocos:
        arred(slide, 56, topo, 780, 170, GELO, tom, 3, .1)
        selo_icone(slide, 76, topo + 28, 114, desenho, tom)
        texto(slide, 214, topo + 16, 606, 46, chamada, pt=28, tom=tom, negrito=True)
        texto(slide, 214, topo + 64, 606, 104, frase, pt=32, negrito=True)
    arred(slide, 56, 510, 780, 150, MARINHO, raio=.1)
    selo_icone(slide, 76, 528, 114, icone_vacina)
    texto(slide, 214, 511, 606, 148, "Previna no pênis: água e sabão todo dia, preservativo e vacina contra o HPV (um vírus).",
          pt=30, tom=BRANCO, negrito=True, ancora="meio")
    quadro_foto(slide, 864, 136, 360, 524, ctx["fotos"], "foto-13-cuidado", _ilustra_cuidado,
                "Cuidado com a higiene diária")
    rodape(slide, "Fontes: INCA, câncer de pênis e câncer de testículo (população e profissionais), acesso em 2026.")


def s14_mito_pergunta(slide, ctx):
    caixa(slide, 0, 0, 1280, 720, MARINHO)
    texto(slide, 56, 20, 1168, 60, "Levante a mão: mito, verdade ou depende?", pt=34, tom=BRANCO, negrito=True,
          ancora="meio", nome="titulo")
    etiquetas = ((VERMELHO, "MITO"), (VERDE, "VERDADE"), (AMBAR, "DEPENDE"))
    for indice, (tom, rotulo) in enumerate(etiquetas):
        esquerda = 56 + indice * 244
        arred(slide, esquerda, 96, 220, 52, tom, BRANCO, 3, .25)
        texto(slide, esquerda, 96, 220, 52, rotulo, pt=28, tom=MARINHO if tom == AMBAR else BRANCO,
              negrito=True, alinhar="centro", ancora="meio")
    frases = ["Sem sintoma, não preciso conversar sobre minha saúde.", "PSA alto quer dizer que é câncer.",
              "Todo tratamento causa impotência ou perda de urina.",
              "Limpeza diária ajuda a prevenir câncer de pênis."]
    for indice, frase in enumerate(frases):
        x, y = 56 + (indice % 2) * 594, 170 + (indice // 2) * 258
        arred(slide, x, y, 574, 240, BRANCO, raio=.1)
        oval(slide, x + 18, y + 18, 58, 58, AZUL)
        texto(slide, x + 18, y + 18, 58, 58, str(indice + 1), pt=32, tom=BRANCO, negrito=True,
              alinhar="centro", ancora="meio", nome="fonte-numero-carta")
        texto(slide, x + 14, y + 66, 546, 166, frase, pt=34, tom=MARINHO, negrito=True, alinhar="centro",
              ancora="meio")


def s15_mito_resposta(slide, ctx):
    titulo(slide, "Respostas")
    respostas = [("MITO", VERMELHO, "Converse sobre seus riscos. Exame de rotina não é indicado sem sintoma "
                                     "(Ministério da Saúde e INCA)."),
                 ("MITO", VERMELHO, "Só a biópsia confirma."),
                 ("DEPENDE", AMBAR, "Pode acontecer, mas não com todos."),
                 ("VERDADE", VERDE, "Use também preservativo.")]
    for indice, (veredito, tom, frase) in enumerate(respostas):
        topo = 124 + indice * 138
        arred(slide, 56, topo, 1168, 132, GELO)
        oval(slide, 76, topo + 33, 66, 66, MARINHO)
        texto(slide, 76, topo + 33, 66, 66, str(indice + 1), pt=32, tom=BRANCO, negrito=True,
              alinhar="centro", ancora="meio", nome="fonte-numero-carta")
        arred(slide, 166, topo + 29, 250, 74, tom, raio=.25)
        texto(slide, 166, topo + 29, 250, 74, veredito, pt=34,
              tom=MARINHO if tom == AMBAR else BRANCO, negrito=True, alinhar="centro", ancora="meio")
        texto(slide, 448, topo, 756, 132, frase, pt=28, negrito=True, ancora="meio")
    rodape(slide, "Fontes: 1) INCA e Nota Técnica 9/2023; 2) Ministério da Saúde; 3) INCA; 4) INCA, câncer de pênis.")


def s16_saude_mental(slide, ctx):
    titulo(slide, "Saúde mental também é saúde")
    arred(slide, 56, 128, 1168, 96, AMBAR)
    texto(slide, 76, 128, 1128, 96, "Pedir ajuda é cuidado.", pt=44, tom=MARINHO, negrito=True,
          alinhar="centro", ancora="meio")
    canais = [(icone_casa_saude, "UBS (posto de saúde) ou CAPS (centro de saúde mental)"),
              (icone_telefone, "CVV 188: apoio por telefone, grátis, 24 horas"),
              (icone_telefone, "SAMU 192: ambulância de emergência")]
    for indice, (desenho, frase) in enumerate(canais):
        esquerda = 56 + indice * 396
        arred(slide, esquerda, 248, 376, 308, GELO, AZUL, 3, .07)
        selo_icone(slide, esquerda + 128, 268, 120, desenho)
        texto(slide, esquerda + 16, 404, 344, 140, frase, pt=28, tom=MARINHO, negrito=True, alinhar="centro",
              ancora="meio")
    arred(slide, 56, 576, 1168, 86, MARINHO)
    texto(slide, 70, 576, 1140, 86, "Emergência: SAMU 192, UPA 24h ou hospital.", pt=32, tom=BRANCO,
          negrito=True, alinhar="centro", ancora="meio")
    rodape(slide, "Ministério da Saúde, prevenção do suicídio: onde buscar ajuda (acesso em 2026).")


def _ilustra_movimento(slide, x, y, w, h):
    oval(slide, x + w - 140, y + 34, 92, 92, AMBAR)
    poligono(slide, [(x + 12, y + h - 70), (x + 130, y + h - 190), (x + 220, y + h - 110),
                     (x + 300, y + h - 170), (x + w - 12, y + h - 70)], AZUL_MEDIO)
    caixa(slide, x + 12, y + h - 72, w - 24, 56, MARINHO)
    icone_corrida(slide, x + 70, y + 128, 270, MARINHO)


def s17_habitos_direitos(slide, ctx):
    titulo(slide, "Hábitos e direitos")
    habitos = [(icone_corrida, "Cuide do peso e mexa-se"), (icone_sem_cigarro, "Não fume"),
               (icone_sem_alcool, "Evite álcool"), (icone_vacina, "Vacina HPV*")]
    for indice, (desenho, nome) in enumerate(habitos):
        x, y = 56 + (indice % 2) * 394, 132 + (indice // 2) * 178
        arred(slide, x, y, 376, 160, GELO)
        selo_icone(slide, x + 16, y + 24, 112, desenho)
        texto(slide, x + 144, y + 6, 218, 148, nome, pt=30, negrito=True, ancora="meio")
    texto(slide, 56, 486, 770, 40, "* SUS, rotina: meninas e meninos, 9 a 14 anos.", pt=26)
    arred(slide, 56, 540, 770, 122, MARINHO, raio=.12)
    selo_icone(slide, 76, 550, 102, icone_lei)
    texto(slide, 200, 540, 606, 122, "Direitos: no SUS há prazos definidos em lei.", pt=36, tom=AMBAR, negrito=True,
          ancora="meio")
    quadro_foto(slide, 864, 132, 360, 530, ctx["fotos"], "foto-16-habitos", _ilustra_movimento,
                "Foto de alimentos saudáveis")
    rodape(slide, "Fontes: INCA; OMS (atividade física e álcool); Ministério da Saúde (vacina HPV, 2026). "
                  "Acesso em 2026.")


def s18_levar(slide, ctx):
    titulo(slide, "Leve para casa")
    ideias = [(icone_casa_saude, VERMELHO, "Com sintoma, procure a UBS."),
              (icone_balao, AZUL, "Sem sintoma, converse sobre seus riscos."),
              (icone_lei, MARINHO, "No SUS, há prazos em lei para exames e tratamento.")]
    for indice, (desenho, tom, frase) in enumerate(ideias):
        esquerda = 56 + indice * 396
        arred(slide, esquerda, 136, 376, 392, GELO, tom, 5, .07)
        selo_icone(slide, esquerda + 93, 168, 190, desenho, tom)
        texto(slide, esquerda + 16, 360, 344, 166, frase, pt=30, negrito=True, alinhar="centro",
              ancora="meio")
    arred(slide, 56, 556, 1168, 106, AMBAR)
    texto(slide, 76, 556, 1128, 106, "Esta palestra não substitui consulta.", pt=36, tom=MARINHO,
          negrito=True, alinhar="centro", ancora="meio")


FONTES_TELA = [
    "Ministério da Saúde. Cuidado à saúde dos homens (2025).",
    "Ministério da Saúde. Política de Saúde do Homem, princípios (2008).",
    "Ministério da Saúde. Saúde do homem: prevenção (2022).",
    "Agência Gov. Expectativa de vida, IBGE (dados de 2025).",
    "INCA. Estimativa 2026: Brasil, Bahia e Salvador.",
    "INCA. Câncer de próstata: população e profissionais.",
    "Ministério da Saúde. Saúde de A a Z: próstata e tratamento.",
    "Ministério da Saúde. Nota Técnica 9/2023.",
    "Ministério da Saúde. Atenção aos sinais e sintomas (2024).",
    "NCI (EUA). Prostate Cancer Screening, para pacientes.",
    "IARC. GLOBOCAN 2024: mundo e próstata.",
    "INCA. Câncer de pênis e de testículo.",
    "INCA. Tabagismo. OMS. Atividade física; álcool e câncer.",
    "Ministério da Saúde. Vacina HPV (2026).",
    "Ministério da Saúde. Prevenção do suicídio: ajuda.",
    "Leis 10.289/2001, 10.741/2003, 12.732/2012 e 13.896/2019.",
    "Leis 14.238/2021 e 14.758/2023.",
    "INCA. Direitos sociais. INSS. Auxílio por incapacidade.",
]


def s19_fontes(slide, ctx):
    titulo(slide, "Fontes e ajuda")
    metade = (len(FONTES_TELA) + 1) // 2
    for coluna, grupo in enumerate((FONTES_TELA[:metade], FONTES_TELA[metade:])):
        for linha, item in enumerate(grupo):
            texto(slide, 56 + coluna * 400, 124 + linha * 60, 376, 52, item, pt=15,
                  nome=f"fonte-lista-{coluna}-{linha}")
    arred(slide, 868, 124, 356, 540, MARINHO, raio=.07)
    texto(slide, 888, 140, 316, 54, "Precisa de ajuda?", pt=32, tom=AMBAR, negrito=True, alinhar="centro")
    canais = ["UBS: sinais no corpo", "CAPS ou UBS: saúde mental", "CVV: 188", "SAMU: 192",
              "Emergência: UPA 24h ou hospital"]
    for indice, canal in enumerate(canais):
        arred(slide, 888, 212 + indice * 88, 316, 76, BRANCO, raio=.18)
        texto(slide, 898, 212 + indice * 88, 296, 76, canal, pt=24, tom=MARINHO, negrito=True,
              alinhar="centro", ancora="meio")
    rodape(slide, "Fontes acessadas em 2026. Endereços completos nas notas deste slide.")
