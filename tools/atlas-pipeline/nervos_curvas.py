"""
nervos_curvas.py - regras PURAS (sem bpy) da conversao das curvas de nervos do
Z-Anatomy em malha. Importado por export_systems.py (dentro do Blender) e
testado fora dele (test/test_nervos_curvas.py, python -m unittest).

Contexto (docs/atlas-conteudo/nervos/PESQUISA_MALHAS_NERVOS.md): no
Startup.blend os nervos, plexos e ganglios sao CURVAS (155 objetos) e o
exportador so leva MESH. Esta conversao usa a mesma tecnica dos vasos
(CURVAS_COLECOES): curva -> malha com espessura (bevel), mas com raio e
resolucao FIXOS e minimos, porque o sistema 'nervoso' ja esta no limite do
orcamento (budgets.json).

Licenca: os nervos continuam sendo conteudo do Z-Anatomy (CC BY-SA 4.0); a
atribuicao e feita pelo pipeline como para o resto do Z-Anatomy (SOURCES.md,
write-licenses.mjs). Nada aqui altera isso.
"""

import re

# ---- Constantes da geometria (medidas em metros; o Startup.blend esta em metros) ----
# Raio do tubo. Fixo e pequeno: nervos de calibre diferente (ciatico x ramo
# cutaneo) nao sao distinguidos aqui, so o trajeto. 2,5 mm de raio (5 mm de
# diametro) e o dobro do primeiro teste, que ficava pontilhado visto de corpo inteiro.
NERVO_RAIO_M = 0.0025
# Resolucao do corte transversal (Curve.bevel_resolution do Blender). 0 = 4 lados
# (secao em losango), o minimo; cada +1 acrescenta 4 lados. Quatro lados bastam
# para um tubo de 2 mm e custam a metade de 8 lados.
NERVO_BEVEL_RESOLUCAO = 0
# Segmentos entre pontos de controle (Curve.resolution_u). A curva do Z-Anatomy
# ja tem muitos pontos; 2 dobra a suavidade sem explodir os triangulos.
# Valores candidatos, do melhor para o mais leve (escolher_resolucao_u).
NERVO_RESOLUCOES_U = (3, 2, 1)
# Teto de triangulos de TODOS os nervos convertidos no LOD0 antes do otimizador.
# Conta de bolso: o otimizador (meshopt + quantizacao) gasta ~10-14 bytes por
# triangulo; 120 mil triangulos ~ 1,2-1,7 MB. E uma ESTIMATIVA, nao medida.
NERVOS_MAX_TRIANGULOS = 120_000
# Bytes por triangulo apos meshopt, usado so na estimativa (conservador).
BYTES_POR_TRIANGULO = 14

SUFIXO_CURVA = " (curva)"  # nome dado a curva original depois de convertida

# Palavras que identificam um nervo/plexo/ganglio pelo nome em ingles (TA2).
_PADRAO_NERVO = re.compile(
    r"\b(nerves?|plexus|plexuses|ganglion|ganglia|ansa cervicalis|chorda tympani|"
    r"cauda equina|sympathetic trunk|rami? communicans|rami communicantes)\b",
    re.IGNORECASE,
)
# Nomes que contem a palavra mas nao sao nervo (vasos que acompanham o nervo,
# rotulos, nucleos do sistema nervoso central).
_PADRAO_EXCLUIDO = re.compile(
    r"\b(arter(y|ies|ial)|vein|veins|venous|vessel|lymph\w*|nucle(us|i)|label|text|pointer)\b",
    re.IGNORECASE,
)
_PADRAO_LADO = re.compile(r"[._][LlRr]$")
_PADRAO_ROMANO = re.compile(r"\s*\((?:i{1,3}|iv|vi{0,3}|ix|xi{0,2}|x)\)$")


def normalizar_nome(nome):
    """'Median nerve.l (curva)' -> 'median nerve' (minusculo, sem lado, sem marca de curva)."""
    n = str(nome or "")
    if n.endswith(SUFIXO_CURVA):
        n = n[: -len(SUFIXO_CURVA)]
    n = _PADRAO_LADO.sub("", n)
    return re.sub(r"\s+", " ", n).strip().lower()


def chave_comparacao(nome):
    """Nome so para cruzar com relacoes.json: sem algarismo romano do par craniano
    ('abducens nerve (vi)') e sem o artigo 'the'. Nao altera o nome da malha."""
    n = _PADRAO_ROMANO.sub("", normalizar_nome(nome))
    return re.sub(r"\bthe\s+", "", n)


def parece_nervo(nome):
    """Heuristica por palavra-chave no nome em ingles."""
    n = str(nome or "")
    return bool(_PADRAO_NERVO.search(n)) and not _PADRAO_EXCLUIDO.search(n)


def nomes_en_das_relacoes(nos):
    """Conjunto de nome_en normalizados dos nos de relacoes.json (nervos de verdade, sem 'sistema'/'grupo')."""
    saida = set()
    for no in nos or []:
        if no.get("nivel") in ("sistema", "grupo"):
            continue
        en = normalizar_nome(no.get("nome_en"))
        if en:
            saida.add(en)
    return saida


def deve_converter(nome, nomes_relacoes=frozenset()):
    """True se a curva `nome` deve virar malha: nome de nervo pela heuristica
    OU nome igual a um no de relacoes.json (cobre nomes sem a palavra 'nerve')."""
    if str(nome or "").endswith(SUFIXO_CURVA):
        return False
    if _PADRAO_EXCLUIDO.search(str(nome or "")):
        return False
    return parece_nervo(nome) or normalizar_nome(nome) in nomes_relacoes


def selecionar_curvas(objetos, nomes_relacoes=frozenset()):
    """`objetos`: iteravel de (nome, tipo). Devolve os nomes das CURVAS a converter,
    ordenados e sem repeticao. Pula curva cujo nome ja existe como MALHA (as 49
    malhas de nervo ja saem no sistema nervoso; converter de novo duplicaria o sid)."""
    objetos = list(objetos)
    malhas = {n for n, t in objetos if t == "MESH"}
    saida = []
    for nome, tipo in objetos:
        if tipo != "CURVE" or nome in malhas:
            continue
        if deve_converter(nome, nomes_relacoes):
            saida.append(nome)
    return sorted(set(saida))


def lados_da_secao(bevel_resolucao):
    """Vertices do corte do tubo para um bevel_resolution do Blender (4 * (res + 1))."""
    return 4 * (int(bevel_resolucao) + 1)


def triangulos_da_curva(n_pontos, resolucao_u, bevel_resolucao=NERVO_BEVEL_RESOLUCAO):
    """Estimativa de triangulos de um tubo sem tampas: segmentos x lados x 2."""
    segmentos = max(int(n_pontos) - 1, 1) * max(int(resolucao_u), 1)
    return segmentos * lados_da_secao(bevel_resolucao) * 2


def escolher_resolucao_u(pontos_por_curva, teto=NERVOS_MAX_TRIANGULOS, candidatos=NERVO_RESOLUCOES_U):
    """Maior resolucao_u cujo total estimado de triangulos cabe em `teto`; se nenhuma
    couber, a menor candidata (o otimizador simplifica o resto, ver plano B)."""
    for res in sorted(candidatos, reverse=True):
        total = sum(triangulos_da_curva(p, res) for p in pontos_por_curva)
        if total <= teto:
            return res
    return min(candidatos)


def estimar_bytes(triangulos):
    return int(triangulos) * BYTES_POR_TRIANGULO


def parametros_bevel(bevel_depth_atual, tem_bevel_objeto, raio_perfil=0.0, raio_pontos=1.0):
    """Raio MINIMO do tubo. Curva que ja e pelo menos tao grossa quanto NERVO_RAIO_M fica
    como esta (None); a mais fina recebe um perfil redondo no raio minimo."""
    base = raio_perfil if tem_bevel_objeto else (bevel_depth_atual or 0)
    if base * raio_pontos >= NERVO_RAIO_M:
        return None
    return {
        "bevel_mode": "ROUND",
        "bevel_depth": NERVO_RAIO_M,
        "bevel_resolution": NERVO_BEVEL_RESOLUCAO,
        "use_fill_caps": False,
    }


def cobertura_relacoes(nomes_convertidos, nos):
    """Cruza os nomes convertidos com relacoes.json. Devolve
    {'com_3d': [id,...], 'sem_3d': [id,...], 'convertidos_fora_das_relacoes': [nome,...]}.
    So conta nos de nivel nervo/ramo/plexo/tronco/divisao/fasciculo/ganglio/raiz/par craniano."""
    conv = {chave_comparacao(n) for n in nomes_convertidos}
    niveis = {"par craniano", "nervo", "ramo", "plexo", "tronco", "divisão", "fascículo", "gânglio", "raiz"}
    com, sem, vistos = [], [], set()
    for no in nos or []:
        if no.get("nivel") not in niveis:
            continue
        en = chave_comparacao(no.get("nome_en"))
        if en and en in conv:
            com.append(no["id"])
            vistos.add(en)
        else:
            sem.append(no["id"])
    conhecidos = {chave_comparacao(n) for n in nomes_en_das_relacoes(nos)}
    fora = sorted(n for n in conv if n not in vistos and n not in conhecidos)
    return {"com_3d": com, "sem_3d": sem, "convertidos_fora_das_relacoes": fora}
