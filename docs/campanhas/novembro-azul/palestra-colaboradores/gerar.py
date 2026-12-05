# -*- coding: utf-8 -*-
"""Gera os 11 slides (SVG em HTML) da palestra de Novembro Azul para colaboradores.
Uso: python gerar.py  -> slides.html (para imprimir em PDF) e previa/s01.html ... s10.html
"""
import base64
from html import escape
from pathlib import Path

AQUI = Path(__file__).resolve().parent
AZUL, ESCURO, CLARO = '#0b5cad', '#0a2a52', '#e8f1fc'
AMARELO, VERMELHO, VERDE, TINTA = '#ffc331', '#b3261e', '#17663a', '#10233f'
PELE = ['#8d5a3b', '#c68a62', '#5c3a28', '#e0ac82']


def t(x, y, linhas, tam=40, cor=TINTA, peso=400, ancora='start', entre=1.22):
    if isinstance(linhas, str):
        linhas = [linhas]
    spans = ''.join(f'<tspan x="{x}" y="{y + i * tam * entre:.0f}">{escape(l)}</tspan>' for i, l in enumerate(linhas))
    return f'<text font-size="{tam}" fill="{cor}" font-weight="{peso}" text-anchor="{ancora}">{spans}</text>'


def ret(x, y, w, h, cor=CLARO, r=24, borda=None, esp=4):
    b = f' stroke="{borda}" stroke-width="{esp}"' if borda else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{cor}"{b}/>'


def circ(x, y, r, cor, borda=None, esp=4):
    b = f' stroke="{borda}" stroke-width="{esp}"' if borda else ''
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{cor}"{b}/>'


def lin(x1, y1, x2, y2, cor=ESCURO, esp=6):
    return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{cor}" stroke-width="{esp}" stroke-linecap="round"/>'


def cam(d, cor='none', borda=None, esp=6):
    b = f' stroke="{borda}" stroke-width="{esp}" stroke-linecap="round" stroke-linejoin="round"' if borda else ''
    return f'<path d="{d}" fill="{cor}"{b}/>'


def grupo(x, y, esc, conteudo):
    return f'<g transform="translate({x} {y}) scale({esc})">{conteudo}</g>'


# ---------- personagens e ícones (origem no centro) ----------
def pessoa(x, y, esc=1.0, pele=0, camisa=AZUL, humor='feliz', cabelo='#2b1b12'):
    boca = {'feliz': 'M -18 -48 Q 0 -30 18 -48', 'duvida': 'M -16 -42 L 16 -46', 'dor': 'M -18 -36 Q 0 -54 18 -36'}[humor]
    c = (cam('M -72 110 Q -72 5 0 5 Q 72 5 72 110 Z', camisa)
         + circ(0, -62, 52, PELE[pele])
         + cam('M -52 -70 Q -50 -122 0 -118 Q 52 -122 52 -70 Q 20 -96 -52 -70 Z', cabelo)
         + circ(-18, -68, 6, TINTA) + circ(18, -68, 6, TINTA) + cam(boca, borda=TINTA, esp=5))
    return grupo(x, y, esc, c)


def balao(x, y, esc=1.0, cor=AZUL):
    return grupo(x, y, esc, ret(-70, -60, 140, 100, cor, 34) + cam('M -30 35 L -48 74 L 6 38 Z', cor)
                 + t(0, 14, '?', 72, '#fff', 700, 'middle'))


def casa_saude(x, y, esc=1.0, cor=AZUL):
    return grupo(x, y, esc, cam('M -90 -10 L 0 -86 L 90 -10 Z', cor) + ret(-66, -14, 132, 96, cor, 8)
                 + ret(-13, 2, 26, 66, '#fff', 4) + ret(-33, 22, 66, 26, '#fff', 4))


def alerta(x, y, esc=1.0):
    return grupo(x, y, esc, cam('M 0 -80 L 86 70 L -86 70 Z', VERMELHO, VERMELHO, 18)
                 + ret(-9, -34, 18, 62, '#fff', 8) + circ(0, 50, 11, '#fff'))


def lua(x, y, esc=1.0):
    return grupo(x, y, esc, cam('M 20 -70 A 72 72 0 1 0 70 30 A 58 58 0 0 1 20 -70 Z', AMARELO)
                 + t(52, -40, '★', 38, AMARELO) + t(84, 2, '★', 24, AMARELO))


def vaso(x, y, esc=1.0):
    return grupo(x, y, esc, ret(-62, -80, 40, 92, '#fff', 10, ESCURO, 6)
                 + cam('M -62 8 L 64 8 Q 62 62 12 66 L 18 92 L -42 92 L -34 60 Q -62 46 -62 8 Z', '#fff', ESCURO, 6)
                 + lin(-24, 8, 66, 8, ESCURO, 12))


def ampulheta(x, y, esc=1.0):
    return grupo(x, y, esc, lin(-48, -74, 48, -74, ESCURO, 14) + lin(-48, 74, 48, 74, ESCURO, 14)
                 + cam('M -38 -68 L 38 -68 L 6 0 L 38 68 L -38 68 L -6 0 Z', '#fff', ESCURO, 6)
                 + cam('M -20 -40 L 20 -40 L 0 -4 Z', AMARELO) + cam('M -26 64 L 26 64 L 0 34 Z', AMARELO))


def gotas(x, y, esc=1.0, cor=AMARELO):
    borda = '#9a6b00' if cor == AMARELO else cor
    g = ''.join(cam(f'M 0 {-80 + i * 58} q 26 34 0 46 q -26 -12 0 -46 Z', cor, borda, 3) for i in range(3))
    return grupo(x, y, esc, g)


def gota(x, y, esc=1.0, cor=VERMELHO):
    return grupo(x, y, esc, cam('M 0 -76 Q 62 6 46 38 A 50 50 0 1 1 -46 38 Q -62 6 0 -76 Z', cor))


def corrida(x, y, esc=1.0, cor=AZUL):
    return grupo(x, y, esc, circ(22, -66, 20, cor) + lin(10, -36, -12, 20, cor, 22) + lin(4, -22, 52, -6, cor, 16)
                 + lin(4, -24, -42, -18, cor, 16) + lin(-12, 20, 30, 42, cor, 20) + lin(30, 42, 24, 82, cor, 18)
                 + lin(-12, 20, -34, 54, cor, 20) + lin(-34, 54, -76, 56, cor, 18))


def maca(x, y, esc=1.0):
    return grupo(x, y, esc, cam('M 0 -34 C 54 -66 98 -12 64 46 C 44 84 20 76 0 66 C -20 76 -44 84 -64 46 C -98 -12 -54 -66 0 -34 Z', '#c8382f')
                 + lin(0, -36, 10, -70, '#5c3a28', 9) + cam('M 12 -62 Q 44 -90 62 -64 Q 36 -44 12 -62 Z', VERDE))


def proibido(x, y, esc, miolo):
    return grupo(x, y, esc, miolo + circ(0, 0, 80, 'none', VERMELHO, 14) + lin(-56, -56, 56, 56, VERMELHO, 14))


def cigarro(x, y, esc=1.0):
    return proibido(x, y, esc, ret(-52, -9, 76, 22, '#ccd3dc', 4) + ret(24, -9, 28, 22, '#c77b2b', 4)
                    + cam('M -40 -22 q -14 -14 0 -26 q 14 -12 0 -24', borda='#8a94a3', esp=5))


def copo(x, y, esc=1.0):
    return proibido(x, y, esc, cam('M -34 -44 L 34 -44 Q 30 4 0 8 Q -30 4 -34 -44 Z', AMARELO, ESCURO, 5)
                    + lin(0, 8, 0, 44, ESCURO, 7) + lin(-22, 46, 22, 46, ESCURO, 7))


def tubo(x, y, esc=1.0):
    return grupo(x, y, esc, ret(-24, -78, 48, 150, '#fff', 22, ESCURO, 6) + ret(-18, -6, 36, 72, VERMELHO, 16)
                 + ret(-32, -92, 64, 24, AZUL, 6))


def lupa(x, y, esc=1.0):
    return grupo(x, y, esc, circ(-14, -14, 54, '#fff', ESCURO, 12) + lin(26, 26, 72, 72, ESCURO, 22)
                 + circ(-30, -22, 12, AZUL) + circ(4, -26, 9, AZUL) + circ(-8, 8, 11, VERMELHO))


def estetoscopio(x, y, esc=1.0, cor=ESCURO):
    return grupo(x, y, esc, cam('M -48 -72 L -48 -10 Q -48 34 -8 34 Q 32 34 32 -10 L 32 -72', borda=cor, esp=13)
                 + cam('M -8 34 Q -8 80 36 76 Q 66 72 66 36', borda=cor, esp=13) + circ(66, 14, 24, '#fff', cor, 11))


def numero(x, y, n, cor=ESCURO):
    return circ(x, y, 34, cor) + t(x, y + 15, str(n), 44, '#fff', 700, 'middle')


def ameixa(x, y, esc=1.0):
    return grupo(x, y, esc, cam('M 0 -52 C 56 -64 78 8 44 50 C 20 80 -20 80 -44 50 C -78 8 -56 -64 0 -52 Z', '#6b3fa0')
                 + cam('M 0 -50 Q -18 10 0 66', borda='#4d2b77', esp=5) + lin(0, -52, 10, -82, '#5c3a28', 8))


def prostata(x, y, esc=1.0, estado='saudavel'):
    """Esquema sem escala: a próstata em volta do canal da urina."""
    cor = '#e8574c' if estado == 'inflamada' else AMARELO
    rx, ry = (98, 80) if estado == 'aumentada' else (72, 58)
    canal = 8 if estado == 'aumentada' else 24
    c = f'<ellipse cx="0" cy="0" rx="{rx}" ry="{ry}" fill="{cor}" stroke="{ESCURO}" stroke-width="5"/>'
    c += cam(f'M {-canal / 2} -112 L {-canal / 2} 112 L {canal / 2} 112 L {canal / 2} -112 Z', '#fff', ESCURO, 5)
    if estado == 'inflamada':
        for a, b, d, e in [(-108, -50, -88, -34), (-120, 6, -94, 6), (-106, 62, -86, 46), (108, -50, 88, -34), (120, 6, 94, 6), (106, 62, 86, 46)]:
            c += lin(a, b, d, e, VERMELHO, 9)
    if estado == 'tumor':
        for px, py, pr in [(42, -8, 17), (54, 16, 14), (32, 18, 15), (58, -14, 10)]:
            c += circ(px, py, pr, '#4a1d5c', '#fff', 3)
    return grupo(x, y, esc, c)


# ---------- moldura ----------
def slide(n, titulo, corpo, fonte='', escuro=False):
    fundo = ESCURO if escuro else '#ffffff'
    cor_t = '#fff' if escuro else ESCURO
    apoio = '#c9d8ee' if escuro else '#4d5d75'
    topo = ret(70, 50, 14, 84, AMARELO, 6) + t(108, 116, titulo, 66, cor_t, 800) if titulo else ''
    rodape = t(70, 886, fonte, 17, apoio) if fonte else ''
    marca = t(1530, 886, f'LAIFT · UNINASSAU   {n}/11', 20, apoio, 700, 'end')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" font-family="Segoe UI, Arial, sans-serif">'
            + ret(0, 0, 1600, 900, fundo, 0) + topo + corpo + rodape + marca + '</svg>')


def logo():
    arq = AQUI.parents[3] / 'frontend' / 'modulos' / 'cracha' / 'laift-marca.png'
    if not arq.exists():
        raise SystemExit(f'logo da LAIFT não encontrado: {arq}')
    dado = base64.b64encode(arq.read_bytes()).decode()
    return circ(180, 722, 92, '#fff') + f'<image href="data:image/png;base64,{dado}" x="100" y="642" width="160" height="160"/>'


def s1():
    c = (t(100, 190, 'NOVEMBRO AZUL', 40, AMARELO, 800) + t(100, 318, ['Vamos conversar', 'sobre a próstata?'], 96, '#fff', 800, entre=1.15)
         + t(100, 540, 'Informação, cuidado e troca de saberes', 46, '#dbe8fb') + logo()
         + t(300, 712, 'LAIFT', 52, '#fff', 800) + t(300, 762, 'Liga Acadêmica de Farmacologia e Toxicologia', 28, '#dbe8fb')
         + t(300, 802, 'UNINASSAU · Salvador', 32, AMARELO, 700)
         + circ(1300, 380, 270, '#123b6e')
         + cam('M 1300 200 C 1230 120 1150 220 1250 330 L 1385 520 L 1440 480 L 1330 330 C 1450 220 1370 120 1300 200 Z', '#3d8bdc')
         + cam('M 1300 200 C 1370 120 1450 220 1350 330 L 1215 520 L 1160 480 L 1270 330 C 1150 220 1230 120 1300 200 Z', '#69a9ee')
         + pessoa(1140, 610, 0.9, 2, '#69a9ee') + pessoa(1300, 590, 1.05, 1, AMARELO) + pessoa(1460, 610, 0.9, 0, '#69a9ee'))
    return slide(1, '', c, escuro=True)


def s2():
    c = ret(70, 175, 860, 650, CLARO)
    c += f'<ellipse cx="380" cy="345" rx="150" ry="118" fill="#9cc8f5" stroke="{ESCURO}" stroke-width="6"/>'
    c += prostata(380, 555, 1.35)
    c += cam('M 364 690 L 364 790 M 396 690 L 396 790', borda=ESCURO, esp=5)
    for y, nome, resto, alvo, n in [(325, 'Bexiga', 'guarda o xixi', 500, 1), (555, 'Próstata', '', 475, 2), (742, 'Uretra', 'o canal do xixi', 400, 3)]:
        c += lin(alvo, y, 585, y, ESCURO, 5) + numero(612, y, n) + t(660, y + 12, nome, 40, ESCURO, 800)
        if resto:
            c += t(660, y + 54, resto, 30, TINTA)
    c += ret(970, 175, 560, 200) + ameixa(1080, 285, 1.05) + t(1180, 255, ['No homem jovem,', 'é do tamanho de', 'uma ameixa.'], 38, TINTA, 600)
    c += ret(970, 400, 560, 200) + gotas(1080, 500, 0.9, '#2f7fd0') + t(1180, 480, ['Ajuda a formar', 'o sêmen, o líquido', 'da ejaculação.'], 38, TINTA, 600)
    c += ret(970, 625, 560, 200, ESCURO) + balao(1080, 725, 0.95, AMARELO) + t(1180, 700, ['Quem aponta', 'a próstata no', 'desenho?'], 40, '#fff', 800)
    return slide(2, 'Onde fica a próstata?', c, 'Fonte: Ministério da Saúde, Saúde de A a Z: câncer de próstata. Desenho simplificado, sem escala.')


def s3():
    c = t(108, 180, 'Compare os desenhos: o que mudou?', 38, TINTA, 600)
    dados = [('saudavel', 'Saudável', ['O canal do xixi', 'está livre.'], VERDE),
             ('inflamada', 'Inflamada', ['É a prostatite.', 'Em geral, por', 'bactérias.'], VERMELHO),
             ('aumentada', 'Aumentada', ['Comum com a idade.', 'Não é câncer.'], AZUL),
             ('tumor', 'Com tumor', ['Células crescem', 'sem controle.'], '#4a1d5c')]
    for i, (estado, nome, texto, cor) in enumerate(dados):
        x = 70 + i * 370
        c += ret(x, 205, 345, 450, CLARO) + prostata(x + 172, 345, 1.0, estado)
        c += ret(x + 25, 462, 295, 62, cor, 30) + t(x + 172, 506, nome, 38, '#fff', 800, 'middle')
        c += t(x + 172, 562, texto, 29, TINTA, 700, 'middle', 1.18)
    c += ret(70, 668, 1460, 184, ESCURO) + t(110, 720, 'Como nasce um tumor?', 40, AMARELO, 800)
    for i in range(4):
        c += circ(135 + i * 62, 778, 26, '#9cc8f5') + circ(135 + i * 62, 778, 8, ESCURO)
    c += t(390, 795, '➜', 50, '#fff', 800)
    for px, py, pr in [(492, 768, 28), (534, 796, 25), (542, 750, 21), (576, 778, 28), (500, 806, 19), (602, 752, 18)]:
        c += circ(px, py, pr, '#b57bd0', '#fff', 3) + circ(px, py, 7, ESCURO)
    c += t(670, 713, ['O corpo troca células velhas por novas.', 'Às vezes elas se multiplicam sem controle', 'e formam um tumor: benigno (não é câncer)', 'ou maligno (câncer).'], 29, '#fff', 600, entre=1.24)
    return slide(3, 'O que pode acontecer com ela?', c, 'Fonte: Ministério da Saúde, Saúde de A a Z: câncer de próstata. Desenhos simplificados.')


def s_estagios():
    arq = AQUI / 'imagens' / 'estagios.jpg'
    dado = base64.b64encode(arq.read_bytes()).decode()
    k, ox, oy = 1460 / 1080, 70, 148

    def pt(x, y):
        return round(ox + x * k), round(oy + y * k)

    c = f'<image href="data:image/jpeg;base64,{dado}" x="{ox}" y="{oy}" width="1460" height="{round(294 * k)}"/>'
    # (numero, parte apontada, posicao do marcador) em pixels da imagem original
    for n, alvo, marca in [(1, (180, 117), (133, 82)), (2, (188, 150), (127, 190)),
                           (3, (350, 122), (295, 78)), (4, (526, 206), (470, 236)),
                           (5, (718, 223), (772, 240)), (6, (912, 196), (962, 238))]:
        (ax, ay), (mx, my) = pt(*alvo), pt(*marca)
        c += lin(mx, my, ax, ay, ESCURO, 4) + circ(ax, ay, 6, ESCURO) + circ(mx, my, 23, AMARELO, ESCURO, 3) + t(mx, my + 10, str(n), 30, TINTA, 800, 'middle')
    nomes = [['Rins'], ['Ureteres: levam', 'o xixi à bexiga'], ['Bexiga:', 'guarda o xixi'], ['Próstata'], ['Uretra:', 'canal do xixi'], ['Tumor: parte', 'escura (seta)']]
    for i, nome in enumerate(nomes):
        x = 70 + i * 245
        c += ret(x, 552, 235, 78, CLARO, 16) + circ(x + 30, 591, 21, AMARELO, ESCURO, 3) + t(x + 30, 601, str(i + 1), 28, TINTA, 800, 'middle')
        c += t(x + 60, 600 if len(nome) == 1 else 584, nome, 22, TINTA, 800, entre=1.2)
    estagios = [('Estágio I', ['Pequeno e só', 'dentro da próstata.']),
                ('Estágio II', ['Ainda dentro dela.', 'Já pede mais atenção.']),
                ('Estágio III', ['Mais avançado. Pode', 'ter saído da próstata.']),
                ('Estágio IV', ['Espalhou para ínguas', 'ou outras partes.'])]
    for i, (nome, texto) in enumerate(estagios):
        x = 70 + i * 370
        c += ret(x, 645, 345, 130, '#fff', 20, AZUL, 4) + t(x + 172, 687, nome, 36, AZUL, 800, 'middle') + t(x + 172, 726, texto, 27, TINTA, 700, 'middle', 1.25)
    c += ret(70, 788, 1460, 70, '#fdecea', 16, VERMELHO, 4)
    c += t(800, 818, ['O desenho é simplificado: não mostra a doença fora da próstata.', 'O médico define o estágio: tamanho, se espalhou, PSA e células da biópsia.'], 25, VERMELHO, 800, 'middle', 1.18)
    return slide(4, 'Estágios do câncer de próstata', c, 'Imagem: localização da próstata e estágios I a IV do câncer de próstata. Desenho simplificado.')


CENAS = [
    (['Seu João acorda', 'várias vezes à noite', 'para fazer xixi.'], 'a'),
    (['Seu Pedro demora', 'para começar, e o', 'jato do xixi é fraco.'], 'b'),
    (['Seu Carlos quer', 'fazer xixi e não', 'consegue.'], 'c'),
    (['Seu Marcos não', 'sente nada. Precisa', 'fazer exame?'], 'd'),
]


def arte_cena(k, x, y):
    if k == 'a':
        return pessoa(x - 90, y + 20, 0.95, 1, AZUL, 'duvida', '#9aa3ad') + lua(x + 70, y - 40, 0.8) + vaso(x + 90, y + 75, 0.7)
    if k == 'b':
        return pessoa(x - 90, y + 20, 0.95, 2, '#2f7d6d', 'duvida') + ampulheta(x + 40, y + 10, 0.85) + gotas(x + 130, y + 20, 0.85)
    if k == 'c':
        return pessoa(x - 80, y + 20, 0.95, 0, '#7a4fa3', 'dor') + vaso(x + 90, y + 20, 1.0)
    return pessoa(x - 70, y + 20, 0.95, 3, '#b06a1f', 'feliz') + balao(x + 90, y - 30, 1.0)


def s4():
    c = ''
    for i, nome, desenho in [(0, 'Ir à UBS', casa_saude), (1, 'Urgência agora', alerta), (2, 'Só conversar', balao)]:
        x = 70 + i * 495
        c += ret(x, 165, 470, 110, '#fff', 55, ESCURO, 5) + desenho(x + 82, 220, 0.5) + t(x + 150, 234, nome, 38, ESCURO, 800)
    for i, (texto, k) in enumerate(CENAS):
        x = 70 + i * 370
        c += ret(x, 305, 345, 535, CLARO) + numero(x + 52, 357, i + 1) + arte_cena(k, x + 172, 505)
        c += t(x + 172, 700, texto, 33, TINTA, 700, 'middle', 1.32)
    return slide(5, 'Sinal ou não? O que ele faz?', c)


def s5():
    c = ''
    itens = [(casa_saude, 'Ir à UBS', ['É um sinal. Muitas', 'vezes não é câncer,', 'mas precisa ver.'], AZUL),
             (casa_saude, 'Ir à UBS', ['Também é sinal.', 'Não espere', 'novembro.'], AZUL),
             (alerta, 'URGÊNCIA', ['Vá a uma UPA ou', 'emergência, ou', 'ligue SAMU 192.'], VERMELHO),
             (balao, 'Conversar', ['Fale dos seus riscos.', 'Sem sintoma, exame', 'de rotina não é', 'recomendado.'], ESCURO)]
    for i, (desenho, rotulo, texto, cor) in enumerate(itens):
        x = 70 + i * 370
        c += ret(x, 170, 345, 420, CLARO, 24, cor, 7) + numero(x + 52, 222, i + 1, cor) + desenho(x + 200, 265, 0.7)
        c += t(x + 172, 392, rotulo, 46, cor, 800, 'middle') + t(x + 172, 447, texto, 30, TINTA, 700, 'middle', 1.28)
    c += t(70, 645, 'Sinais para levar à UBS', 40, ESCURO, 800)
    sinais = [(ampulheta, ['Demora para', 'começar ou', 'terminar']), (gotas, ['Jato', 'mais fraco']),
              (lua, ['Mais vezes,', 'de dia ou', 'à noite']), (gota, ['Sangue', 'no xixi*'])]
    for i, (desenho, texto) in enumerate(sinais):
        x = 70 + i * 370
        c += ret(x, 668, 345, 142, '#fff', 20, AZUL, 4) + desenho(x + 68, 742, 0.62)
        c += t(x + 135, 712 if len(texto) == 3 else 732, texto, 30, TINTA, 700, entre=1.22)
    c += t(70, 848, '* Sangue com coágulos (pedaços) no xixi também é urgência.', 28, VERMELHO, 800)
    return slide(6, 'Respostas', c, 'Fontes: INCA; Ministério da Saúde (Nota Técnica 9/2023; Manual de diagnóstico precoce em oncologia para a APS, 2025).')


def s6():
    c = t(108, 192, 'O que ajuda a cuidar da saúde', 44, VERDE, 800)
    for i, (desenho, texto) in enumerate([(corrida, ['Mexa o corpo']), (maca, ['Coma bem e', 'cuide do peso']), (cigarro, ['Não fume']), (copo, ['Evite bebida', 'alcoólica'])]):
        x = 70 + i * 370
        c += ret(x, 220, 345, 305, CLARO) + desenho(x + 172, 338, 1.05) + t(x + 172, 462, texto, 40, TINTA, 800, 'middle', 1.15)
    c += t(108, 592, 'O que aumenta o risco', 44, VERMELHO, 800)
    riscos = [['Idade: o risco', 'sobe depois', 'dos 60 anos.'], ['Pai ou irmão teve', 'a doença antes', 'dos 60 anos.'], ['Excesso de', 'gordura no', 'corpo.*']]
    for n, texto in enumerate(riscos):
        x = 70 + n * 495
        c += ret(x, 620, 470, 185, '#fff', 20, VERMELHO, 4)
        if n == 0:
            c += circ(x + 88, 712, 62, ESCURO) + t(x + 88, 729, '60+', 48, '#fff', 800, 'middle')
        elif n == 1:
            c += pessoa(x + 58, 730, 0.5, 2, ESCURO) + pessoa(x + 124, 730, 0.5, 1, AZUL)
        else:
            c += corrida(x + 88, 714, 0.65, ESCURO)
        c += t(x + 185, 680, texto, 31, TINTA, 700, entre=1.35)
    c += t(70, 845, 'Hábitos ajudam, mas não garantem.  *Ligado ao câncer de próstata em fase avançada.', 27, ESCURO, 700)
    return slide(7, 'Como se cuidar?', c, 'Fontes: INCA, câncer de próstata (versão para população) e tabagismo; OMS (álcool e atividade física).')


def s7():
    c = t(108, 180, 'Com sinal, siga o caminho:', 38, TINTA, 600)
    passos = [(casa_saude, '1. UBS', ['Conte o que', 'está sentindo.']),
              (tubo, '2. Exames', ['PSA (sangue) e', 'toque, feito pelo', 'médico, se preciso.']),
              (lupa, '3. Biópsia', ['Um pedacinho é', 'analisado. Ela', 'confirma.']),
              (estetoscopio, '4. Tratar', ['A equipe explica', 'as opções de', 'cada caso.'])]
    for i, (desenho, nome, texto) in enumerate(passos):
        x = 70 + i * 375
        c += ret(x, 205, 325, 375, CLARO) + desenho(x + 162, 305, 0.9) + t(x + 162, 445, nome, 42, ESCURO, 800, 'middle')
        c += t(x + 162, 495, texto, 29, TINTA, 700, 'middle', 1.25)
        if i < 3:
            c += t(x + 350, 405, '➜', 44, AZUL, 800, 'middle')
    c += t(70, 633, 'Se for câncer, o tratamento pode ser:', 36, ESCURO, 800)
    for i, texto in enumerate([['Acompanhar de perto', '(alguns casos leves)'], ['Cirurgia'], ['Radioterapia', '(radiação no tumor)'], ['Remédios que agem', 'nos hormônios']]):
        x = 70 + i * 370
        c += ret(x, 655, 345, 100, '#fff', 20, AZUL, 4) + t(x + 172, 717 if len(texto) == 1 else 697, texto, 30, TINTA, 700, 'middle', 1.25)
    c += ret(70, 778, 1460, 70, AMARELO, 16) + t(800, 824, 'No SUS há prazos: exames em até 30 dias* e início do tratamento em até 60 dias**.', 32, TINTA, 800, 'middle')
    return slide(8, 'Como descobrir e tratar?', c, '* Principal suspeita de câncer, com pedido médico justificado (Lei 13.896/2019). ** Contados do laudo que confirma (Lei 12.732/2012). Fontes: MS e INCA.')


def s8():
    c = ret(70, 165, 700, 110, VERDE, 55) + t(420, 236, '👍  VERDADE: polegar para cima', 40, '#fff', 800, 'middle')
    c += ret(830, 165, 700, 110, VERMELHO, 55) + t(1180, 236, '✋  MITO: mão aberta', 40, '#fff', 800, 'middle')
    frases = [['“Próstata aumentada', 'é sempre câncer.”'], ['“No começo, o câncer', 'pode não dar sinal.”'],
              ['“PSA alto quer dizer', 'que é câncer.”'], ['“Todo tratamento', 'causa impotência', 'ou perda de urina.”']]
    for i, frase in enumerate(frases):
        x, y = 70 + (i % 2) * 745, 310 + (i // 2) * 265
        c += ret(x, y, 715, 240, '#fff', 24) + numero(x + 70, y + 120, i + 1, AZUL)
        c += t(x + 140, y + (112 if len(frase) == 2 else 84), frase, 48, TINTA, 800, entre=1.25)
    return slide(9, 'Mito ou verdade?', c, escuro=True)


def s9():
    c = ''
    itens = [('MITO', ['Existe o aumento benigno, que não é câncer', 'e é comum depois dos 50 anos.']),
             ('VERDADE', ['No começo, ele pode ficar “quieto”.', 'Notou um sinal? Procure a UBS.']),
             ('MITO', ['O PSA também pode mudar em doença', 'benigna. Quem confirma é a biópsia.']),
             ('MITO', ['São efeitos possíveis, não certos.', 'Converse com a equipe de saúde.'])]
    for i, (v, texto) in enumerate(itens):
        y = 170 + i * 168
        cor = VERDE if v == 'VERDADE' else VERMELHO
        c += ret(70, y, 1460, 150, CLARO) + numero(140, y + 75, i + 1)
        c += ret(210, y + 32, 340, 86, cor, 43) + t(380, y + 92, ('👍 ' if v == 'VERDADE' else '✋ ') + v, 44, '#fff', 800, 'middle')
        c += t(600, y + 64, texto, 39, TINTA, 700, entre=1.32)
    return slide(10, 'Vamos conferir?', c, 'Fontes: Ministério da Saúde, câncer de próstata; INCA (população e profissionais de saúde).')


def s10():
    c = ret(70, 165, 480, 430, CLARO, 24, AZUL, 6) + casa_saude(150, 247, 0.65) + t(235, 238, ['Posto de saúde', '(UBS ou USF)'], 36, ESCURO, 800)
    c += t(100, 352, ['É a porta de entrada.', 'Vá se tiver um sinal', 'ou quiser conversar', 'sobre seus riscos.'], 34, TINTA, 700, entre=1.3)
    c += t(100, 545, 'Procure o do seu bairro.', 32, AZUL, 800)
    c += ret(560, 165, 480, 430, '#fdecea', 24, VERMELHO, 6) + alerta(640, 240, 0.62) + t(725, 238, ['Urgência', '24 horas'], 36, VERMELHO, 800)
    c += t(590, 335, ['Não consegue urinar, ou', 'há sangue com coágulos?', 'Ligue SAMU 192 ou vá:'], 31, TINTA, 800, entre=1.25)
    c += t(590, 462, ['• UPA Hélio Machado, Itapuã', '• UPA Vale dos Barris', '• UPA Valéria*', '• UPA Adroaldo, Periperi*'], 29, TINTA, 600, entre=1.28)
    c += ret(1050, 165, 480, 430, CLARO, 24, AZUL, 6) + estetoscopio(1128, 247, 0.72) + t(1215, 238, ['Urologista', 'pelo SUS'], 36, ESCURO, 800)
    c += t(1080, 352, ['Hospital Municipal', 'do Homem', '(Monte Serrat).'], 34, TINTA, 800, entre=1.28)
    c += t(1080, 475, ['Marque pela UBS ou', 'Prefeitura-Bairro, se', 'houver vaga. Não é', 'pronto-socorro.'], 28, TINTA, 600, entre=1.2)
    c += ret(70, 612, 1460, 108, '#fff', 20, ESCURO, 4)
    c += t(100, 656, 'Câncer confirmado: tratamento em hospital habilitado, com encaminhamento.', 32, ESCURO, 800)
    c += t(100, 700, 'Exemplos: Aristides Maltez · Santa Izabel · Hospital Universitário Edgard Santos', 30, TINTA, 600)
    c += ret(70, 735, 1460, 112, ESCURO, 20)
    c += t(100, 782, 'Dúvidas sobre o SUS: ligue 136 (seg. a sex., 8h–20h; sábado, 8h–18h).', 31, '#fff', 700)
    c += t(100, 826, 'Precisa conversar? CVV: ligue 188, de graça, 24 horas.', 31, AMARELO, 800)
    return slide(11, 'Onde buscar ajuda em Salvador', c, '* Maiores de 12 anos. Fontes: SMS Salvador; Ministério da Saúde (hospitais: lista de 2019). Confirme os serviços; em urgência, não espere.')


SLIDES = [s1, s2, s3, s_estagios, s4, s5, s6, s7, s8, s9, s10]
CSS = ('<meta charset="utf-8"><style>@page{size:1600px 900px;margin:0}html,body{margin:0;padding:0}'
       'svg{display:block;width:1600px;height:900px;break-after:page}svg:last-of-type{break-after:auto}'
       '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>')

if __name__ == '__main__':
    paginas = [f() for f in SLIDES]
    (AQUI / 'slides.html').write_text('<!doctype html>' + CSS + ''.join(paginas), encoding='utf-8')
    previa = AQUI / 'previa'
    previa.mkdir(exist_ok=True)
    for i, p in enumerate(paginas, 1):
        (previa / f's{i:02d}.html').write_text('<!doctype html>' + CSS + p, encoding='utf-8')
    print(len(paginas), 'slides')
