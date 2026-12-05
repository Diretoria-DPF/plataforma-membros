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
- nome: nome padronizado do item em português (nomenclatura técnica).
- etiquetas: 3 a 8 etiquetas curtas em português (tema, classe, módulo da plataforma).
- campos: só os campos pedidos que existem no conteúdo; "trecho" é a frase do conteúdo de onde o valor saiu.
- resumo: 2 ou 3 frases didáticas em português."""

_NUM = re.compile(r"\d+(?:[.,]\d+)?")


def _nums(t: str) -> set[str]:
    return {str(float(n.replace(",", "."))) for n in _NUM.findall(t or "")}


def numeros_fora(texto: str, fonte: str) -> list[str]:
    base = _nums(fonte)
    return sorted({n for n in _NUM.findall(texto or "") if str(float(n.replace(",", "."))) not in base})


MAX_PARA_IA = 10000  # ~3 mil tokens: cabe no limite por minuto dos planos gratuitos (Groq: 8 mil tokens/min)


def texto_para_ia(conteudo) -> str:
    """Conteúdo enviado à IA: JSON de API compactado (sem listas longas) e tudo cortado em MAX_PARA_IA caracteres."""
    if conteudo.dados is not None:
        def podar(o, nivel=0):
            if isinstance(o, dict):
                return {k: podar(v, nivel + 1) for k, v in o.items() if v not in (None, "", [], {})}
            if isinstance(o, list):
                return [podar(v, nivel + 1) for v in o[:8]]
            return o[:600] if isinstance(o, str) else o
        txt = json.dumps(podar(conteudo.dados), ensure_ascii=False, separators=(",", ":"))
    else:
        txt = conteudo.texto
    return txt[:MAX_PARA_IA]


def montar_pedido(colecao: dict, conteudo) -> list[dict]:
    campos = "\n".join(f"- {c['nome']}: {c.get('descricao', '')}" for c in colecao.get("campos", []))
    corpo = (f"Coleção: {colecao['nome']} — {colecao.get('descricao', '')}\nCampos pedidos:\n{campos}\n\n"
             f"URL: {conteudo.url}\nTítulo: {conteudo.titulo}\n\nConteúdo:\n{texto_para_ia(conteudo)}")
    if conteudo.campos:
        corpo += "\n\nValores já localizados por seletor:\n" + json.dumps(conteudo.campos, ensure_ascii=False)[:4000]
    return [{"role": "system", "content": SISTEMA}, {"role": "user", "content": corpo}]


def validar(bruto: str, colecao: dict, fonte_texto: str) -> dict:
    """{ok, item} ou {ok: False, motivo}."""
    try:
        m = re.search(r"\{[\s\S]*\}", bruto or "")
        j = json.loads(m.group(0) if m else bruto)
    except (ValueError, AttributeError):
        return {"ok": False, "motivo": "JSON inválido"}
    if not isinstance(j, dict) or not str(j.get("nome", "")).strip():
        return {"ok": False, "motivo": "sem nome"}
    permitidos = {c["nome"] for c in colecao.get("campos", [])}
    campos = {k: v for k, v in (j.get("campos") or {}).items() if k in permitidos and isinstance(v, dict) and "valor" in v}
    for c in colecao.get("campos", []):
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
    """Chama a IA (rodízio de chaves) e valida; uma nova tentativa com o motivo da reprovação."""
    msgs = montar_pedido(colecao, conteudo)
    motivo = ""
    for _ in range(2):
        r = rodizio.chat(msgs)
        v = validar(r["conteudo"], colecao, conteudo.texto)
        if v["ok"]:
            return {**v["item"], "ia": {"modelo": r["modelo"], "chave": r["chave"]}, "status": "em_revisao"}
        motivo = v["motivo"]
        msgs = msgs + [{"role": "assistant", "content": r["conteudo"]}, {"role": "user", "content": f"Resposta reprovada: {motivo}. Refaça seguindo as regras."}]
    raise ValueError(f"IA reprovada duas vezes: {motivo}")
