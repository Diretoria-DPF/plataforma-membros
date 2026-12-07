"""Grava a amostra e as falas de cada cena com uma das vozes escolhidas pela LAIFT.

Uso: python vozes.py <motor> <roteiro.json> <pasta_de_saida>
Vozes aprovadas em 2026-12-07: kokoro-dora (principal) e voxcpm-feminina (reserva).
Nenhuma imita pessoa real: uma é pronta do modelo, a outra é desenhada por descrição.
"""

import json
import pathlib
import sys

import soundfile as sf


def motor_kokoro(_pasta, _amostra):
    import numpy as np
    from kokoro import KPipeline

    pipeline = KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M")

    def falar(texto):
        partes = [a.numpy() for _, _, a in pipeline(texto, voice="pf_dora", speed=1.1)]
        return np.concatenate(partes), 24000

    return "kokoro-dora", falar


def motor_voxcpm(pasta, amostra):
    from voxcpm import VoxCPM

    modelo = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False)
    taxa = modelo.tts_model.sample_rate
    descricao = ("(Young Brazilian woman speaking Brazilian Portuguese, warm, "
                 "natural, lively and fluent, friendly health educator)")
    # A voz desenhada na amostra vira referência, para soar igual em todas as cenas.
    referencia = pasta / "amostra_voxcpm-feminina.wav"

    def falar(texto):
        if texto == amostra:
            onda = modelo.generate(text=descricao + texto, cfg_value=2.0,
                                   inference_timesteps=10)
        else:
            onda = modelo.generate(text=texto, reference_wav_path=str(referencia),
                                   cfg_value=2.0, inference_timesteps=10)
        return onda, taxa

    return "voxcpm-feminina", falar


def main():
    motor, caminho, saida = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
    roteiro = json.loads(caminho.read_text(encoding="utf-8"))
    saida.mkdir(parents=True, exist_ok=True)
    amostra = roteiro["amostra"]
    nome, falar = {"kokoro": motor_kokoro, "voxcpm": motor_voxcpm}[motor](saida, amostra)

    sf.write(saida / f"amostra_{nome}.wav", *falar(amostra))
    for n, cena in enumerate(roteiro["cenas"], 1):
        sf.write(saida / f"cena{n}_{nome}.wav", *falar(cena["fala"]))
        print(f"cena {n} pronta: {nome}", flush=True)


if __name__ == "__main__":
    main()
