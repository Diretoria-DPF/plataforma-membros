"""Monta o MP4 9:16 a partir do roteiro e das falas já gravadas.

Uso: python montar.py <roteiro.json> <pasta_das_vozes> <pasta_de_saida>
"""

import base64
import json
import pathlib
import subprocess
import sys

import numpy as np
import soundfile as sf

import tempos

FPS = 30
TAXA = 48000
AQUI = pathlib.Path(__file__).resolve().parent
LOGO = AQUI.parents[1] / "frontend" / "modulos" / "cracha" / "laift-marca.png"


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *args], check=True)


def escolher_voz(roteiro, vozes):
    quantas = len(roteiro["cenas"])
    for voz in roteiro["voz_do_video"]:
        if all((vozes / f"cena{n}_{voz}.wav").exists() for n in range(1, quantas + 1)):
            return voz
    raise SystemExit("Nenhuma das vozes pedidas tem todas as cenas gravadas.")


def ler_fala(arquivo, destino, aceleracao=1.0):
    """Converte para 48 kHz mono, apara o silêncio das pontas e acelera se preciso."""
    aparar = "silenceremove=start_periods=1:start_threshold=-45dB"
    filtro = f"{aparar},areverse,{aparar},areverse,atempo={aceleracao:.4f}"
    ffmpeg("-i", str(arquivo), "-af", filtro, "-ar", str(TAXA), "-ac", "1", str(destino))
    onda, _ = sf.read(destino)
    return onda


def imagem_para_uri(nome):
    """Captura de tela da cena (videos/capturas/<nome>), embutida na página; None se não houver."""
    if not nome:
        return None
    arq = AQUI.parent / "capturas" / pathlib.Path(nome).name
    if not arq.exists():
        raise SystemExit(f"Falta a captura de tela: videos/capturas/{arq.name}")
    tipo = "image/jpeg" if arq.suffix.lower() in (".jpg", ".jpeg") else "image/png"
    return f"data:{tipo};base64," + base64.b64encode(arq.read_bytes()).decode()


def musica(segundos):
    """Fundo original gerado por código (sem direitos de terceiros): acordes suaves e pulso."""
    n = int(segundos * TAXA)
    t = np.arange(n) / TAXA
    acordes = [(220.0, 261.6, 329.6), (174.6, 220.0, 261.6),
               (261.6, 329.6, 392.0), (196.0, 246.9, 293.7)]
    compasso = 2.4
    som = np.zeros(n)
    for i in range(int(segundos / compasso) + 1):
        a, b = int(i * compasso * TAXA), min(n, int((i + 1) * compasso * TAXA))
        if b - a < 2:
            break
        trecho = t[a:b]
        bordas = np.minimum(trecho - trecho[0], trecho[-1] - trecho) / 0.4
        som[a:b] = np.minimum(1, bordas) * sum(
            np.sin(2 * np.pi * f * trecho) for f in acordes[i % 4]) / 3
    som += 0.5 * np.sin(2 * np.pi * 55 * t) * np.exp(-(t % 0.6) * 18)
    return som * np.clip(np.minimum(t / 1.0, (segundos - t) / 1.5), 0, 1)


def trilha(falas, cenas, total, destino):
    mistura = 0.05 * musica(total)
    for onda, cena in zip(falas, cenas, strict=True):
        pico = np.max(np.abs(onda)) or 1.0
        a = int(cena["legendas"][0]["ini"] * TAXA)
        b = min(len(mistura), a + len(onda))
        mistura[a:b] += 0.8 * onda[: b - a] / pico
    sf.write(destino, np.clip(mistura, -1, 1), TAXA)


def filmar(dados, audio, destino):
    from playwright.sync_api import sync_playwright

    codificador = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(FPS),
         "-i", "-", "-i", str(audio), "-c:v", "libx264", "-preset", "medium", "-crf", "20",
         "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac",
         "-b:a", "160k", "-ar", str(TAXA), "-movflags", "+faststart", "-shortest", str(destino)],
        stdin=subprocess.PIPE,
    )
    with sync_playwright() as p:
        navegador = p.chromium.launch()
        pagina = navegador.new_page(viewport={"width": 1080, "height": 1920})
        pagina.goto((AQUI / "cena.html").as_uri())
        pagina.evaluate("d => window.preparar(d)", dados)
        for quadro in range(int(dados["total"] * FPS)):
            pagina.evaluate("t => window.mostrar(t)", quadro / FPS)
            codificador.stdin.write(pagina.screenshot(type="jpeg", quality=92))
        navegador.close()
    codificador.stdin.close()
    if codificador.wait() != 0:
        raise SystemExit("FFmpeg falhou ao codificar o vídeo.")


def main():
    caminho, vozes, saida = (pathlib.Path(a) for a in sys.argv[1:4])
    roteiro = json.loads(caminho.read_text(encoding="utf-8"))
    temp = saida / "temp"
    temp.mkdir(parents=True, exist_ok=True)
    voz = escolher_voz(roteiro, vozes)
    originais = [vozes / f"cena{n}_{voz}.wav" for n in range(1, len(roteiro["cenas"]) + 1)]

    falas = [ler_fala(f, temp / f"f{n}.wav") for n, f in enumerate(originais)]
    aceleracao = tempos.fator_de_aceleracao([len(f) / TAXA for f in falas])
    if aceleracao > 1.0:
        falas = [ler_fala(f, temp / f"f{n}.wav", aceleracao) for n, f in enumerate(originais)]
    cenas = tempos.linha_do_tempo(roteiro["cenas"], [len(f) / TAXA for f in falas])
    total = cenas[-1]["fim"]
    for cena in cenas:
        cena["imagem_uri"] = imagem_para_uri(cena.get("imagem"))

    audio = temp / "trilha.wav"
    trilha(falas, cenas, total, audio)
    logo = "data:image/png;base64," + base64.b64encode(LOGO.read_bytes()).decode()
    video = saida / f"{roteiro['slug']}.mp4"
    dados = {"cenas": cenas, "total": total, "logo": logo, "rodape": roteiro["rodape"],
             "selo": roteiro["selo"], "laco": roteiro.get("laco", False),
             "tema": roteiro.get("tema", "vermelho")}
    filmar(dados, audio, video)

    (saida / f"{roteiro['slug']}.srt").write_text(tempos.para_srt(cenas), encoding="utf-8")
    (saida / "legenda-da-publicacao.txt").write_text(roteiro["publicacao"], encoding="utf-8")
    (saida / "ficha.txt").write_text(
        f"voz: {voz}\nduração: {total:.1f} s\naceleração: {aceleracao:.2f}\n", encoding="utf-8")
    ffmpeg("-i", str(video), "-vf", f"fps=18/{total:.2f},scale=270:480,tile=6x3",
           "-frames:v", "1", "-q:v", "3", str(saida / "quadros.jpg"))


if __name__ == "__main__":
    main()
