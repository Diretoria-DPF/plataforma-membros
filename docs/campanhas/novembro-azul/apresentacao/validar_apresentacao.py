"""Confere o .pptx gerado: slides, notas, tamanho das fontes, área e palavras por slide.

Uso:  python validar_apresentacao.py   (sai com código 1 se houver falha)
"""
import sys
from pathlib import Path

from pptx import Presentation

ARQUIVO = Path(__file__).resolve().parent / "Novembro-Azul-LAIFT.pptx"
MIN_SLIDES, MAX_SLIDES = 14, 20
MIN_TELA, MIN_FONTE = 24, 14


def conferir(apresentacao):
    falhas, palavras_por_slide = [], []
    total = len(apresentacao.slides)
    if not MIN_SLIDES <= total <= MAX_SLIDES:
        falhas.append(f"{total} slides, fora de {MIN_SLIDES} a {MAX_SLIDES}")
    largura, altura = apresentacao.slide_width, apresentacao.slide_height
    for numero, slide in enumerate(apresentacao.slides, 1):
        if not slide.has_notes_slide or not slide.notes_slide.notes_text_frame.text.strip():
            falhas.append(f"slide {numero}: sem notas")
        palavras = 0
        for forma in slide.shapes:
            fora = (forma.left < 0 or forma.top < 0 or forma.left + forma.width > largura
                    or forma.top + forma.height > altura)
            if fora:
                falhas.append(f"slide {numero}: fora da área: {forma.name}")
            if forma.has_chart:
                tamanho = forma.chart.font.size
                if tamanho is None or tamanho.pt < MIN_FONTE:
                    falhas.append(f"slide {numero}: rótulo de gráfico abaixo de {MIN_FONTE} pt")
            if not forma.has_text_frame or not forma.text_frame.text.strip():
                continue
            e_fonte = forma.name.startswith("fonte-")
            minimo = MIN_FONTE if e_fonte else MIN_TELA
            for paragrafo in forma.text_frame.paragraphs:
                for corrida in paragrafo.runs:
                    if corrida.font.size is None or corrida.font.size.pt < minimo:
                        falhas.append(f"slide {numero}: fonte abaixo de {minimo} pt: {corrida.text[:40]!r}")
            if not e_fonte:
                palavras += sum(1 for p in forma.text_frame.text.split() if any(c.isalnum() for c in p))
        palavras_por_slide.append(palavras)
    return total, falhas, palavras_por_slide


def main():
    if not ARQUIVO.is_file():
        raise SystemExit(f"Arquivo não encontrado: {ARQUIVO}")
    total, falhas, palavras = conferir(Presentation(str(ARQUIVO)))
    sys.stdout.write(f"slides: {total}\n")
    sys.stdout.write("palavras de tela por slide (sem rodapé, gráfico, mapa e lista de fontes): "
                     + " ".join(f"{n}:{q}" for n, q in enumerate(palavras, 1)) + "\n")
    sys.stdout.write("\n".join(falhas) + "\n" if falhas else "OK: notas, fontes e área sem falhas.\n")
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
