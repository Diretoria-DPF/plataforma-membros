"""Gera a amostra e as falas de cada cena com um motor de voz.

Uso: python vozes.py <motor> <roteiro.json> <pasta_de_saida>
Nenhuma voz imita pessoa real: são vozes prontas dos modelos ou desenhadas por descrição.
"""

import json
import pathlib
import sys

import soundfile as sf


def motor_kokoro():
    import numpy as np
    from kokoro import KPipeline

    pipeline = KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M")

    def falar(voz):
        def _falar(texto):
            partes = [a.numpy() for _, _, a in pipeline(texto, voice=voz, speed=1.1)]
            return np.concatenate(partes), 24000

        return _falar

    return {"kokoro-dora": falar("pf_dora"), "kokoro-alex": falar("pm_alex")}


def motor_chatterbox():
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS

    modelo = ChatterboxMultilingualTTS.from_pretrained(device="cpu")

    def falar(texto):
        onda = modelo.generate(texto, language_id="pt", exaggeration=0.55, cfg_weight=0.4)
        return onda.squeeze().cpu().numpy(), modelo.sr

    return {"chatterbox": falar}


def motor_voxcpm(pasta, amostra):
    from voxcpm import VoxCPM

    modelo = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False)
    taxa = modelo.tts_model.sample_rate
    descricoes = {
        "voxcpm-feminina": "(Young Brazilian woman speaking Brazilian Portuguese, warm, "
        "natural, lively and fluent, friendly health educator)",
        "voxcpm-masculina": "(Young Brazilian man speaking Brazilian Portuguese, warm, "
        "natural, lively and fluent, friendly health educator)",
    }

    def falar(voz, descricao):
        # A voz desenhada na amostra vira referência, para soar igual em todas as cenas.
        referencia = pasta / f"amostra_{voz}.wav"

        def _falar(texto):
            if texto == amostra:
                onda = modelo.generate(text=descricao + texto, cfg_value=2.0,
                                       inference_timesteps=10)
            else:
                onda = modelo.generate(text=texto, reference_wav_path=str(referencia),
                                       cfg_value=2.0, inference_timesteps=10)
            return onda, taxa

        return _falar

    return {voz: falar(voz, d) for voz, d in descricoes.items()}


def main():
    motor, caminho, saida = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
    roteiro = json.loads(caminho.read_text(encoding="utf-8"))
    saida.mkdir(parents=True, exist_ok=True)
    amostra = roteiro["amostra"]
    if motor == "voxcpm":
        vozes = motor_voxcpm(saida, amostra)
    else:
        vozes = {"kokoro": motor_kokoro, "chatterbox": motor_chatterbox}[motor]()

    for nome, falar in vozes.items():
        # A amostra vem primeiro e é gravada na hora: já vale mesmo se o resto falhar.
        sf.write(saida / f"amostra_{nome}.wav", *falar(amostra))
        print(f"amostra pronta: {nome}", flush=True)
        for n, cena in enumerate(roteiro["cenas"], 1):
            sf.write(saida / f"cena{n}_{nome}.wav", *falar(cena["fala"]))
            print(f"cena {n} pronta: {nome}", flush=True)


if __name__ == "__main__":
    main()
