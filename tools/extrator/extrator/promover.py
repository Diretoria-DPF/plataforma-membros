# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
promover.py — leva as coletas para a Guia e o Tutor (docs/PLANO_EXTRATOR.md, X4).

Regras (as mesmas do catálogo do Laboratório):
- só item publicável com **licença aberta** (CC0, CC BY, domínio público, documento público); NC e SA ficam de fora;
- o trecho leva o que a fonte diz (os trechos literais de cada campo), o nome, a fonte, a licença e o endereço;
- o resumo escrito pela IA só entra quando a Diretoria aprovou (status "aprovado");
- cada item vale nos módulos da coleção (`modulos` em colecoes/*.json, ids de modulos/shared/catalogo.js).

Saída: pacotes por módulo em coletas/pacotes/<módulo>.jsonl.gz (para consulta e para o Tutor) e, com EXTRATOR_TOKEN, os
trechos na base da Guia (apiExtratorIndexar), em baldes de até 150 itens (2 hex do id). Só balde que mudou é enviado;
balde que esvaziou é enviado vazio (os trechos saem da base). O estado fica em coletas/.promovidos.json.
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

from .armazenar import Base, _dump, gravar_gz
from .nomes import PAGINA_TECNICA, nome_legivel

ABERTA = re.compile(r"\b(cc0|cc[- ]?by(?:[- ]?4\.0|[- ]?3\.0|[- ]?2\.\d)?|dom[ií]nio p[uú]blico|public domain|documento p[uú]blico|ato p[uú]blico)\b", re.I)
FECHADA = re.compile(r"\b(nc|non[- ]?commercial|n[aã]o[- ]comercial|sa|share[- ]?alike|nd|todos os direitos|all rights reserved|uso interno)\b", re.I)
MODULOS_PLATAFORMA = {"farmaco", "toxico", "lab", "clinica", "bulario", "saude", "anatomia", "laminas", "mapa"}
TRECHO_MAX = 3500
POR_BALDE = 150


def licenca_do_item(item: dict) -> str:
    """Licença que vale: a do artigo (campo licenca_artigo) quando a fonte diz "conforme o artigo"."""
    fonte = str(item.get("licenca") or "")
    campo = ((item.get("campos") or {}).get("licenca_artigo") or {}).get("valor")
    return str(campo) if "conforme" in fonte.lower() and campo else fonte


def licenca_aberta(texto: str) -> bool:
    t = str(texto or "")
    return bool(ABERTA.search(t)) and not FECHADA.search(t)


def sem_conteudo(item: dict) -> bool:
    """A coleta leu só o título técnico da página (ex.: "Django REST framework"): não há o que ensinar à Guia."""
    campos = item.get("campos") or {}
    nome = campos.get("nome")
    return set(campos) <= {"nome"} and isinstance(nome, dict) and bool(PAGINA_TECNICA.search(str(nome.get("trecho") or "")))


def pode_promover(item: dict) -> bool:
    return item.get("uso") == "publicavel" and licenca_aberta(licenca_do_item(item)) and not sem_conteudo(item)


def url_publica(item: dict) -> str | None:
    """Endereço que a citação da Guia abre: o DOI do artigo quando há (página legível); senão a URL coletada (https)."""
    doi = str(((item.get("campos") or {}).get("doi") or {}).get("valor") or "").strip()
    if re.fullmatch(r"10\.\d{4,9}/\S{1,200}", doi):
        return "https://doi.org/" + doi
    url = str(item.get("url") or "")
    return url if url.startswith("https://") else None


def nome_do_item(item: dict) -> str:
    """Nome legível do item (nomes.py); corrige até o material já coletado, sem coletar de novo."""
    return nome_legivel(item.get("nome"), item.get("campos"), url=item.get("url") or "")


# "Citação" em que a IA diz que a fonte não fala do assunto: o campo não tem apoio na fonte e fica fora do trecho.
SEM_APOIO = re.compile(r"\bn(?:enhum|enhuma|ão|ao)\b.{0,60}\b(?:mencionad|informad|especificad|descrit|encontrad)", re.I)


def trecho_do_item(item: dict, fonte: str) -> str:
    linhas = [nome_do_item(item)]
    for nome, v in sorted((item.get("campos") or {}).items()):
        if not isinstance(v, dict) or v.get("valor") in (None, "", []):
            continue
        valor = ", ".join(map(str, v["valor"])) if isinstance(v["valor"], list) else str(v["valor"])
        citado = str(v.get("trecho") or "").strip()
        if SEM_APOIO.search(citado):
            continue
        if nome == "nome":
            valor = linhas[0] or valor
        linhas.append(f"{nome.replace('_', ' ')}: {valor}" + (f' ("{citado[:400]}")' if citado else ""))
    if item.get("status") == "aprovado" and item.get("resumo"):
        linhas.append("Resumo: " + str(item["resumo"]).strip())
    linhas.append(f"Fonte: {fonte}; licença: {licenca_do_item(item)}; {item.get('url', '')}".strip())
    return "\n".join(l for l in linhas if l)[:TRECHO_MAX]


def montar(raiz: Path, colecoes: dict[str, dict]) -> dict[str, list[dict]]:
    """{pacote "coleção/fonte/xx": [trechos]} de todas as coleções com itens promovíveis."""
    baldes: dict[str, list[dict]] = {}
    for nome, col in sorted(colecoes.items()):
        modulos = [m for m in col.get("modulos", []) if m in MODULOS_PLATAFORMA]
        if not modulos or not (raiz / nome).exists():
            continue
        b = Base(raiz, nome)
        for item in b.itens():
            if not pode_promover(item):
                continue
            fonte = (b.indice.get(item["id"]) or [None] * 4)[3] or "web"
            iid = str(item["id"]).lower()
            if not re.fullmatch(r"[0-9a-f]{6,40}", iid) or not re.fullmatch(r"[a-z0-9_-]{2,30}", fonte):
                continue
            baldes.setdefault(f"{nome}/{fonte}/{iid[:2]}", []).append({
                "id": iid, "secao": (f"{nome_do_item(item)[:150]} ({fonte})" if nome_do_item(item) else f"({fonte})"), "conteudo": trecho_do_item(item, fonte),
                "modulos": modulos, "url": url_publica(item),
            })
    for k in baldes:
        baldes[k] = sorted(baldes[k], key=lambda t: t["id"])[:POR_BALDE]
    return baldes


def gravar_pacotes(raiz: Path, baldes: dict[str, list[dict]]) -> dict[str, int]:
    """coletas/pacotes/<módulo>.jsonl.gz: cada trecho no pacote de cada módulo em que vale."""
    por_modulo: dict[str, list[dict]] = {}
    for pacote, trechos in sorted(baldes.items()):
        for t in trechos:
            for m in t["modulos"]:
                por_modulo.setdefault(m, []).append({"pacote": pacote, **t})
    destino = raiz / "pacotes"
    for m, lista in por_modulo.items():
        gravar_gz(destino / f"{m}.jsonl.gz", "".join(_dump(t) + "\n" for t in lista))
    for velho in destino.glob("*.jsonl.gz") if destino.exists() else []:
        if velho.name.split(".")[0] not in por_modulo:
            velho.unlink()
    return {m: len(l) for m, l in por_modulo.items()}


def assinatura(trechos: list[dict]) -> str:
    return hashlib.sha256(_dump(trechos).encode("utf-8")).hexdigest()


def plano(baldes: dict[str, list[dict]], estado: dict[str, str]) -> dict[str, list[dict]]:
    """O que enviar: balde novo ou mudado, e balde que existia e esvaziou (vai vazio)."""
    envio = {k: v for k, v in baldes.items() if estado.get(k) != assinatura(v)}
    for k in estado:
        if k not in baldes:
            envio[k] = []
    return dict(sorted(envio.items()))


def promover(raiz: Path, colecoes: dict[str, dict], *, enviar=None, saida=print) -> dict:
    """Monta, grava os pacotes por módulo e, com `enviar(pacote, trechos)`, atualiza a base da Guia."""
    baldes = montar(raiz, colecoes)
    por_modulo = gravar_pacotes(raiz, baldes)
    arq_estado = raiz / ".promovidos.json"
    estado = json.loads(arq_estado.read_text(encoding="utf-8")) if arq_estado.exists() else {}
    envio = plano(baldes, estado)
    enviados = 0
    if enviar:
        for pacote, trechos in envio.items():
            enviar(pacote, trechos)
            if trechos:
                estado[pacote] = assinatura(trechos)
            else:
                estado.pop(pacote, None)
            enviados += 1
        arq_estado.write_text(json.dumps(estado, ensure_ascii=False, indent=0, sort_keys=True), encoding="utf-8")
    total = sum(len(v) for v in baldes.values())
    saida(f"promoção: {total} trecho(s) com licença aberta; por módulo {json.dumps(por_modulo, ensure_ascii=False)}; baldes enviados: {enviados} de {len(envio)} a atualizar")
    return {"trechos": total, "por_modulo": por_modulo, "enviados": enviados, "a_atualizar": len(envio)}
