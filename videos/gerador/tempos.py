"""Contas de tempo do vídeo (sem dependências, testáveis em qualquer máquina)."""

FOLGA_S = 0.35
FINAL_S = 1.8
LIMITE_S = 45.0
ACELERACAO_MAXIMA = 1.12


def fator_de_aceleracao(duracoes):
    """Quanto acelerar a narração para caber no limite, sem passar do teto natural."""
    fixo = FOLGA_S * len(duracoes) + FINAL_S
    fala = sum(duracoes)
    if fala + fixo <= LIMITE_S:
        return 1.0
    return min(fala / (LIMITE_S - fixo), ACELERACAO_MAXIMA)


def dividir_legendas(trechos, inicio, duracao):
    """Reparte a duração da fala entre os trechos, proporcional ao número de letras."""
    total = sum(len(t) for t in trechos)
    saida, marca = [], inicio
    for trecho in trechos:
        fim = marca + duracao * len(trecho) / total
        saida.append({"ini": round(marca, 3), "fim": round(fim, 3), "texto": trecho})
        marca = fim
    return saida


def linha_do_tempo(cenas, duracoes):
    """Monta início, fim e legendas de cada cena a partir da duração de cada fala."""
    saida, marca = [], 0.0
    for indice, (cena, duracao) in enumerate(zip(cenas, duracoes, strict=True)):
        sobra = FINAL_S if indice == len(cenas) - 1 else 0.0
        fim = marca + duracao + FOLGA_S + sobra
        saida.append({
            "ini": round(marca, 3),
            "fim": round(fim, 3),
            "visual": cena["visual"],
            "titulo": cena["titulo"],
            "destaques": cena["destaques"],
            "imagem": cena.get("imagem"),
            "legendas": dividir_legendas(cena["legenda"], marca + FOLGA_S / 2, duracao),
        })
        marca = fim
    return saida


def _carimbo(segundos):
    ms = round(segundos * 1000)
    horas, ms = divmod(ms, 3_600_000)
    minutos, ms = divmod(ms, 60_000)
    seg, ms = divmod(ms, 1000)
    return f"{horas:02}:{minutos:02}:{seg:02},{ms:03}"


def para_srt(cenas):
    legendas = [legenda for cena in cenas for legenda in cena["legendas"]]
    blocos = [
        f"{n}\n{_carimbo(l['ini'])} --> {_carimbo(l['fim'])}\n{l['texto']}\n"
        for n, l in enumerate(legendas, 1)
    ]
    return "\n".join(blocos)
