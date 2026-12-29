"""Grava a mesma frase com várias grafias de um nome, para comparar a pronúncia.

Uso: python pronuncias.py <pronuncias.json> <pasta_de_saida>
"""

import json
import pathlib
import sys

import soundfile as sf

from vozes import motor_kokoro


def main():
    pedido = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding="utf-8"))
    saida = pathlib.Path(sys.argv[2])
    saida.mkdir(parents=True, exist_ok=True)
    _, falar = motor_kokoro(saida)
    for n, grafia in enumerate(pedido["grafias"], 1):
        sf.write(saida / f"laift-opcao-{n}.wav", *falar(pedido["frase"].format(nome=grafia)))


if __name__ == "__main__":
    main()
