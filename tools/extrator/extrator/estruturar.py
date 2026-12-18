# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
estruturar.py — a IA transforma o conteúdo extraído num item da coleção (JSON com esquema fixo): campos com a fonte,
nome padronizado, etiquetas e resumo em português (marcado como texto de IA, `ia: true`, `status: em_revisao`).

Regras (as mesmas do catálogo do Laboratório): só os fatos do conteúdo; número que não está no conteúdo reprova;
sem rota de síntese; resposta reprovada é refeita uma vez com o motivo.
"""
from __future__ import annotations

import json
import re

SISTEMA = """Você extrai dados de páginas e documentos para uma base de estudo de Farmácia, em português do Brasil.
Use SOMENTE o conteúdo fornecido. Não invente valores, datas, doses, nomes nem referências.
Todo número que você escrever precisa aparecer literalmente no conteúdo. Sem rota de síntese nem preparo.
Responda só com JSON válido no formato:
{"nome": string, "etiquetas": [string], "campos": {<campo>: {"valor": ..., "trecho": string}}, "resumo": string}
- nome: OBRIGATÓRIO, nunca vazio. Nome padronizado do item em português (nomenclatura técnica); se o conteúdo não trouxer um melhor, use o título da página.
- etiquetas: 3 a 8 etiquetas curtas em português (tema, classe, módulo da plataforma).
- campos: só os campos pedidos que existem no conteúdo; "trecho" é a frase do conteúdo de onde o valor saiu. Os campos marcados (OBRIGATÓRIO) devem sempre vir preenchidos; se não houver valor melhor, use o título da página.
- resumo: 2 ou 3 frases didáticas em português."""

_NUM = re.compile(r"\d+(?:[.,]\d+)?")


def _nums(t: str) -> set[str]:
    return {str(float(n.replace(",", "."))) for n in _NUM.findall(t or "")}


def numeros_fora(texto: str, fonte: str) -> list[str]:
    base = _nums(fonte)
    return sorted({n for n in _NUM.findall(texto or "") if str(float(n.replace(",", "."))) not in base})


MAX_PARA_IA = 10000  # ~3 mil tokens: cabe no limite por minuto dos planos gratuitos (Groq: 8 mil tokens/min)


BLOCO = 1500
CABECA = 800


def trechos_de_foco(texto: str, url: str, termos: list[str]) -> str:
    """Documento longo: em vez dos primeiros caracteres (capa e sumário), o começo mais os blocos com mais termos de
    interesse, na ordem do texto. `#parte=N` na URL pede a N-ésima leva de blocos; leva sem bloco devolve vazio."""
    m = re.search(r"#parte=(\d+)$", url or "")
    parte = int(m.group(1)) if m else 1
    if len(texto) <= MAX_PARA_IA:
        return texto if parte == 1 else ""
    rx = re.compile("|".join(termos), re.I)
    blocos = [texto[i:i + BLOCO] for i in range(0, len(texto), BLOCO)]
    notas = sorted(((len(rx.findall(b)), i) for i, b in enumerate(blocos) if i), key=lambda n: (-n[0], n[1]))
    notas = [i for n, i in notas if n]
    por_parte = (MAX_PARA_IA - CABECA) // BLOCO
    escolhidos = sorted(notas[(parte - 1) * por_parte:parte * por_parte])
    if not escolhidos and parte > 1:
        return ""
    return "\n[...]\n".join([texto[:CABECA]] + [blocos[i] for i in escolhidos])[:MAX_PARA_IA]


def texto_para_ia(conteudo, foco: list[str] | None = None) -> str:
    """Conteúdo enviado à IA: JSON de API compactado (sem listas longas) e tudo cortado em MAX_PARA_IA caracteres."""
    if conteudo.dados is not None:
        def podar(o, nivel=0):
            if isinstance(o, dict):
                return {k: podar(v, nivel + 1) for k, v in o.items() if v not in (None, "", [], {})}
            if isinstance(o, list):
                return [podar(v, nivel + 1) for v in o[:8]]
            return o[:600] if isinstance(o, str) else o
        txt = json.dumps(podar(conteudo.dados), ensure_ascii=False, separators=(",", ":"))
    elif foco:
        return trechos_de_foco(conteudo.texto, conteudo.url, foco)
    else:
        txt = conteudo.texto
    return txt[:MAX_PARA_IA]


def montar_pedido(colecao: dict, conteudo) -> list[dict]:
    campos = "\n".join(f"- {c['nome']}{' (OBRIGATÓRIO)' if c.get('obrigatorio') else ''}: {c.get('descricao', '')}" for c in colecao.get("campos", []))
    corpo = (f"Coleção: {colecao['nome']} — {colecao.get('descricao', '')}\nCampos pedidos:\n{campos}\n\n"
             f"URL: {conteudo.url}\nTítulo: {conteudo.titulo}\n\nConteúdo:\n{texto_para_ia(conteudo, colecao.get('foco'))}")
    if conteudo.campos:
        corpo += "\n\nValores já localizados por seletor:\n" + json.dumps(conteudo.campos, ensure_ascii=False)[:4000]
    return [{"role": "system", "content": SISTEMA}, {"role": "user", "content": corpo}]


CAMPOS_DO_TITULO = ("nome", "titulo")  # obrigatório ausente que o título da página resolve sem gastar outra chamada de IA

# Valores-lixo que a IA às vezes devolve no lugar de um nome: contam como "sem nome", para não
# virar trecho "None (fonte)" na base da Guia (qualidade do material).
PLACEHOLDERS_NOME = frozenset({
    "none", "null", "nan", "nil", "undefined", "n/a", "na", "-", "--", "—",
    "sem nome", "desconhecido", "indefinido", "não informado", "nao informado",
})


def _placeholder(s) -> bool:
    return str(s or "").strip().lower() in PLACEHOLDERS_NOME


def _nome_util(j: dict, titulo: str) -> str:
    """Nome real do item, ignorando placeholders ('None', 'null'...): cai para o título da página
    e, por fim, para o campo `nome`/`titulo` que a própria IA preencheu."""
    n = str(j.get("nome") or "").strip()
    if n and not _placeholder(n):
        return n
    if titulo and not _placeholder(titulo):
        return titulo
    campos = j.get("campos") or {}
    for c in CAMPOS_DO_TITULO:
        v = campos.get(c)
        valor = str((v or {}).get("valor") or "").strip() if isinstance(v, dict) else ""
        if valor and not _placeholder(valor):
            return valor
    return ""


def validar(bruto: str, colecao: dict, fonte_texto: str, titulo: str = "") -> dict:
    """{ok, item} ou {ok: False, motivo}. `titulo` (da página) completa nome/título obrigatório que a IA esqueceu."""
    titulo = (titulo or "").strip()
    if _placeholder(titulo):
        titulo = ""
    if titulo:
        fonte_texto = f"{fonte_texto} {titulo}"
    try:
        m = re.search(r"\{[\s\S]*\}", bruto or "")
        j = json.loads(m.group(0) if m else bruto)
    except (ValueError, AttributeError):
        return {"ok": False, "motivo": "JSON inválido"}
    if not isinstance(j, dict):
        return {"ok": False, "motivo": "JSON inválido"}
    nome = _nome_util(j, titulo)
    if not nome:
        return {"ok": False, "motivo": "sem nome"}
    j["nome"] = nome
    permitidos = {c["nome"] for c in colecao.get("campos", [])}
    campos = {k: v for k, v in (j.get("campos") or {}).items() if k in permitidos and isinstance(v, dict) and "valor" in v}
    for c in colecao.get("campos", []):
        if c.get("obrigatorio") and c["nome"] not in campos and titulo and c["nome"] in CAMPOS_DO_TITULO:
            campos[c["nome"]] = {"valor": titulo, "trecho": titulo}
        if c.get("obrigatorio") and c["nome"] not in campos:
            return {"ok": False, "motivo": f"campo obrigatório ausente: {c['nome']}"}
    escrito = json.dumps({"n": j.get("nome"), "c": {k: v.get("valor") for k, v in campos.items()}, "r": j.get("resumo")}, ensure_ascii=False)
    fora = numeros_fora(escrito, fonte_texto + " " + json.dumps(colecao, ensure_ascii=False))
    if fora:
        return {"ok": False, "motivo": "números fora do conteúdo: " + ", ".join(fora[:5])}
    if re.search(r"\b(sintetiz|rota sint[eé]tica|passo a passo)", escrito, re.I):
        return {"ok": False, "motivo": "menciona síntese ou preparo"}
    etiquetas = [str(e).strip().lower()[:40] for e in (j.get("etiquetas") or []) if str(e).strip()][:8]
    return {"ok": True, "item": {"nome": str(j["nome"]).strip()[:200], "etiquetas": etiquetas, "campos": campos, "resumo": str(j.get("resumo") or "").strip()[:1200]}}


def estruturar(rodizio, colecao: dict, conteudo) -> dict:
    """Chama a IA (rodízio de chaves) e valida; a nova tentativa leva o motivo da reprovação e vai, de preferência, para
    OUTRO provedor/modelo (o que reprovou provavelmente erra de novo no mesmo)."""
    msgs = montar_pedido(colecao, conteudo)
    motivo = ""
    evitar_prov: set = set()
    evitar_mod: set = set()
    for _ in range(2):
        extra = {"evitar_provedores": evitar_prov, "evitar_modelos": evitar_mod} if evitar_prov or evitar_mod else {}
        r = rodizio.chat(msgs, **extra)
        v = validar(r["conteudo"], colecao, conteudo.texto, getattr(conteudo, "titulo", ""))
        if v["ok"]:
            return {**v["item"], "ia": {"modelo": r["modelo"], "chave": r["chave"]}, "status": "em_revisao"}
        motivo = v["motivo"]
        if r.get("provedor"):
            evitar_prov.add(r["provedor"])
        if r.get("modelo"):
            evitar_mod.add(r["modelo"])
        msgs = msgs + [{"role": "assistant", "content": r["conteudo"]}, {"role": "user", "content": f"Resposta reprovada: {motivo}. Refaça seguindo as regras; os campos obrigatórios (nome e os marcados OBRIGATÓRIO) devem existir: na dúvida, use o título da página."}]
    raise ValueError(f"IA reprovada duas vezes: {motivo}")
