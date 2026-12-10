"""Grava a amostra e as falas de cada cena com uma das vozes escolhidas pela LAIFT.

Uso: python vozes.py <motor> <roteiro.json> <pasta_de_saida>
Vozes aprovadas em 2026-12-07: kokoro-dora (principal) e voxcpm-feminina (reserva).
Nenhuma imita pessoa real: uma é pronta do modelo, a outra é desenhada por descrição.
"""

import json
import pathlib
import sys

import soundfile as sf

AQUI = pathlib.Path(__file__).resolve().parent


def nome_falado():
    """Grafia do nome da Liga que a voz pronuncia melhor (escolha do dono em videos/pronuncias.json)."""
    arq = AQUI.parent / "pronuncias.json"
    if arq.exists():
        dados = json.loads(arq.read_text(encoding="utf-8"))
        if dados.get("escolhida"):
            return dados["escolhida"]
    return "Laift"

# Frase fixa em que a voz reserva é desenhada, para soar igual de um vídeo para outro.
AMOSTRA = ("Olá! Aqui é a liga acadêmica de farmacologia e toxicologia. "
           "Hoje vamos falar de saúde de um jeito simples.")


def motor_kokoro(_pasta):
    import numpy as np
    from kokoro import KPipeline

    pipeline = KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M")

    def falar(texto):
        partes = [a.numpy() for _, _, a in pipeline(texto, voice="pf_dora", speed=1.1)]
        return np.concatenate(partes), 24000

    return "kokoro-dora", falar


def motor_voxcpm(pasta):
    from voxcpm import VoxCPM

    modelo = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False)
    taxa = modelo.tts_model.sample_rate
    descricao = ("(Young Brazilian woman speaking Brazilian Portuguese, warm, "
                 "natural, lively and fluent, friendly health educator)")
    # A voz desenhada na amostra vira referência, para soar igual em todas as cenas.
    referencia = pasta / "amostra_voxcpm-feminina.wav"

    def falar(texto):
        if texto == AMOSTRA:
            onda = modelo.generate(text=descricao + texto, cfg_value=2.0,
                                   inference_timesteps=10)
        else:
            onda = modelo.generate(text=texto, reference_wav_path=str(referencia),
                                   cfg_value=2.0, inference_timesteps=10)
        return onda, taxa

    return "voxcpm-feminina", falar


def main():
    global NOME
    NOME = nome_falado()
    motor, caminho, saida = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
    roteiro = json.loads(caminho.read_text(encoding="utf-8"))
    saida.mkdir(parents=True, exist_ok=True)
    nome, falar = {"kokoro": motor_kokoro, "voxcpm": motor_voxcpm}[motor](saida)

    sf.write(saida / f"amostra_{nome}.wav", *falar(AMOSTRA))
    for n, cena in enumerate(roteiro["cenas"], 1):
        sf.write(saida / f"cena{n}_{nome}.wav", *falar(cena["fala"].replace("{nome}", NOME)))
        print(f"cena {n} pronta: {nome}", flush=True)


if __name__ == "__main__":
    main()
