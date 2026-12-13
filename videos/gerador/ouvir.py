"""Transcreve o vídeo pronto para achar palavra pulada ou trocada (não substitui ouvir).

Uso: python ouvir.py <video.mp4> <relatorio.txt>
"""

import pathlib
import sys

from faster_whisper import WhisperModel


def main():
    video, relatorio = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    modelo = WhisperModel("small", device="cpu", compute_type="int8")
    trechos, _ = modelo.transcribe(str(video), language="pt")
    texto = "\n".join(f"{t.start:5.1f}s  {t.text.strip()}" for t in trechos)
    relatorio.write_text(texto + "\n", encoding="utf-8")
    print(texto)


if __name__ == "__main__":
    main()
