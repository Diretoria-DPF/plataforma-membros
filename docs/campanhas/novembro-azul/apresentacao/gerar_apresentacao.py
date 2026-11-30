"""Gera Novembro-Azul-LAIFT.pptx (16:9) a partir dos slides desta pasta.

Uso (de qualquer diretório):  python gerar_apresentacao.py
Requer: python-pptx e Pillow. Fotos opcionais em fotos/ (ver creditos-imagens.md).
"""
import json
from pathlib import Path

from pptx import Presentation

import slides_a as a
import slides_b as b
from desenhos import ALTURA, LARGURA, emu
from notas import NOTAS

PASTA = Path(__file__).resolve().parent
SAIDA = PASTA / "Novembro-Azul-LAIFT.pptx"
POSTS = PASTA.parents[3] / "frontend" / "blog" / "conteudo" / "campanhas.json"
SLUG = "novembro-azul-2026"

SLIDES = [a.s01_capa, a.s02_por_que, a.s03_prostata, a.s04_brasil, a.s04b_regioes, a.s05_bahia, a.s06_mundo,
          a.s07_sinais, a.s08_risco, b.s09_rastreamento, b.s10_exames, b.s11_sus, b.s12_tratamento,
          b.s13_penis_testiculo, b.s14_mito_pergunta, b.s15_mito_resposta, b.s16_saude_mental,
          b.s17_habitos_direitos, b.s18_levar, b.s19_fontes]


def _procurar_post(no):
    if isinstance(no, dict):
        if no.get("slug") == SLUG:
            return no
        no = list(no.values())
    if isinstance(no, list):
        for filho in no:
            achado = _procurar_post(filho)
            if achado:
                return achado
    return None


def enderecos_das_fontes():
    """Lista título e endereço das referências do post (fonte única)."""
    try:
        conteudo = json.loads(POSTS.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as erro:
        raise SystemExit(f"Não li o post em {POSTS}: {erro}") from erro
    post = _procurar_post(conteudo)
    if not post:
        raise SystemExit(f"Post {SLUG} não encontrado em {POSTS}")
    blocos = [bloco for bloco in post["blocos"] if bloco["t"] == "referencias"]
    return "\n".join(f"{item['titulo']} ({item['orgao']}): {item['href']}"
                     for bloco in blocos for item in bloco["itens"])


def gerar(saida=SAIDA):
    apresentacao = Presentation()
    apresentacao.slide_width, apresentacao.slide_height = emu(LARGURA), emu(ALTURA)
    em_branco = apresentacao.slide_layouts[6]
    contexto = {"fotos": PASTA / "fotos"}
    enderecos = enderecos_das_fontes()
    for funcao in SLIDES:
        slide = apresentacao.slides.add_slide(em_branco)
        funcao(slide, contexto)
        nota = NOTAS[funcao.__name__]
        if funcao is b.s19_fontes:
            nota = f"{nota}\n\nENDEREÇOS COMPLETOS (referências do post):\n{enderecos}"
        slide.notes_slide.notes_text_frame.text = nota
    apresentacao.core_properties.title = "Novembro Azul 2026 - LAIFT"
    apresentacao.core_properties.author = "LAIFT"
    apresentacao.core_properties.last_modified_by = "LAIFT"
    apresentacao.core_properties.comments = ""
    apresentacao.save(str(saida))
    return len(apresentacao.slides)


if __name__ == "__main__":
    total = gerar()
    print(f"{SAIDA} ({total} slides)")
