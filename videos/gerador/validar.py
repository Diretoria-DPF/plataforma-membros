"""Valida um roteiro de vídeo antes de gerar (só biblioteca padrão, roda em qualquer máquina).

Uso: python validar.py <roteiro.json> [--permitir-rascunho]
Sai com código 1 se houver erro. Avisos (⚠) não bloqueiam.
"""

import json
import pathlib
import re
import sys

PALAVRAS_POR_SEGUNDO = 3.6   # medido: Dezembro Vermelho, 109 palavras = 34,2 s com a Dora
LIMITE_S = 45.0
VISUAIS = {"relogio", "unidade", "camisinha", "teste", "indetectavel", "marca", "captura"}
PROIBIDAS = [r"\bo único\b", r"\bo melhor\b", r"\bgarantid[oa]\b", r"\bcura\b", r"\b100% eficaz\b"]
SIGLAS_FONETICAS = {"HIV": "agá i vê", "PEP": "pép", "SUS": "Sus", "PK": "pê cá"}


def estimar_segundos(roteiro):
    palavras = sum(len(c["fala"].split()) for c in roteiro["cenas"])
    return palavras / PALAVRAS_POR_SEGUNDO + 0.35 * len(roteiro["cenas"]) + 1.8


def validar(roteiro, raiz, permitir_rascunho=False):
    erros, avisos = [], []
    for campo in ("slug", "selo", "rodape", "cenas", "publicacao", "voz_do_video"):
        if campo not in roteiro:
            erros.append(f"falta o campo '{campo}'")
    if erros:
        return erros, avisos
    if not re.fullmatch(r"[a-z0-9-]+", roteiro["slug"]):
        erros.append("slug deve ter só a-z, 0-9 e hífen")
    if roteiro.get("status", "pronto") == "rascunho" and not permitir_rascunho:
        erros.append("status=rascunho: precisa de OK do dono (troque para 'aprovado')")
    if roteiro.get("depende_de"):
        erros.append("depende_de pendente: " + ", ".join(roteiro["depende_de"]))
    for n, c in enumerate(roteiro["cenas"], 1):
        for campo in ("visual", "titulo", "destaques", "fala", "legenda"):
            if campo not in c:
                erros.append(f"cena {n}: falta '{campo}'")
        if c.get("visual") not in VISUAIS:
            erros.append(f"cena {n}: visual '{c.get('visual')}' desconhecido")
        if c.get("visual") == "captura":
            img = c.get("imagem")
            if not img:
                avisos.append(f"cena {n}: captura sem 'imagem' (aparece moldura vazia)")
            elif not (raiz / "capturas" / pathlib.Path(img).name).exists():
                erros.append(f"cena {n}: falta o arquivo videos/capturas/{img}")
        texto = c.get("fala", "") + " " + " ".join(c.get("legenda", []))
        for padrao in PROIBIDAS:
            if re.search(padrao, texto, re.I):
                erros.append(f"cena {n}: afirmação proibida ({padrao}) — sem exclusividade/garantia")
        for sigla, foneticas in SIGLAS_FONETICAS.items():
            if re.search(rf"\b{sigla}\b", c.get("fala", "")):
                avisos.append(f"⚠ cena {n}: '{sigla}' na fala; escreva '{foneticas}' para a voz ler certo")
        if "LAIFT" in c.get("fala", "") or "Laift" in c.get("fala", ""):
            avisos.append(f"⚠ cena {n}: use {{nome}} na fala para a pronúncia escolhida")
        if len(c.get("legenda", [])) == 0:
            erros.append(f"cena {n}: legenda vazia")
    dur = estimar_segundos(roteiro)
    if dur > LIMITE_S + 4:
        erros.append(f"duração estimada {dur:.0f} s passa muito do limite de {LIMITE_S:.0f} s")
    elif dur > LIMITE_S:
        avisos.append(f"⚠ duração estimada {dur:.0f} s: o gerador vai acelerar a voz até 1,12x")
    if "inteligência artificial" not in roteiro["publicacao"].lower():
        erros.append("a legenda da publicação precisa avisar 'Narração gerada por inteligência artificial'")
    if roteiro.get("tema") not in (None, "vermelho", "laift"):
        erros.append("tema deve ser 'vermelho' ou 'laift'")
    return erros, avisos


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    caminho = pathlib.Path(sys.argv[1])
    roteiro = json.loads(caminho.read_text(encoding="utf-8"))
    erros, avisos = validar(roteiro, caminho.resolve().parents[1], "--permitir-rascunho" in sys.argv)
    for a in avisos:
        print(a)
    for e in erros:
        print("✗", e)
    if not erros:
        print(f"✓ {caminho.name}: ok (~{estimar_segundos(roteiro):.0f} s estimados)")
    sys.exit(1 if erros else 0)


if __name__ == "__main__":
    main()
