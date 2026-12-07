"""Transcreve os áudios para achar palavra mal pronunciada (apoio, não substitui ouvir).

Uso: python ouvir.py <pasta_das_vozes> <relatorio.txt>
"""

import pathlib
import sys

from faster_whisper import WhisperModel


def main():
    pasta, relatorio = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    modelo = WhisperModel("small", device="cpu", compute_type="int8")
    linhas = []
    for arquivo in sorted(pasta.glob("amostra_*.wav")):
        trechos, info = modelo.transcribe(str(arquivo), language="pt")
        texto = " ".join(t.text.strip() for t in trechos)
        linhas.append(f"{arquivo.stem} ({info.duration:.1f} s): {texto}")
    relatorio.write_text("\n".join(linhas) + "\n", encoding="utf-8")
    print("\n".join(linhas))


if __name__ == "__main__":
    main()
