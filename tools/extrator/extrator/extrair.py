# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
extrair.py — conteúdo legível de uma resposta: título, texto principal, links e tabelas (HTML pelo Selector do
Scrapling, com seletores adaptativos quando a coleção define seletores), JSON de API e PDF (pdftotext).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
import urllib.parse
from dataclasses import dataclass, field

MAX_TEXTO = 60000


@dataclass
class Conteudo:
    url: str
    tipo: str  # html | pdf | json | texto
    titulo: str = ""
    texto: str = ""
    links: list = field(default_factory=list)
    tabelas: list = field(default_factory=list)
    campos: dict = field(default_factory=dict)  # valores tirados por seletor da coleção
    dados: object = None  # JSON de API, quando a fonte é uma API


def _limpar(t: str) -> str:
    t = re.sub(r"[ \t\r\f\v]+", " ", t or "")
    t = re.sub(r"\n\s*\n+", "\n\n", t)
    return t.strip()


BLOCOS = {"p", "div", "section", "article", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "br", "dt", "dd", "blockquote", "pre", "table", "ul", "ol"}


def _texto_em_blocos(sel) -> str:
    """Texto com quebra de linha só nos elementos de bloco (inline não picota a frase)."""
    import copy

    raiz = copy.deepcopy(sel._root)
    for el in raiz.iter():
        if isinstance(el.tag, str) and el.tag.lower() in BLOCOS:
            el.tail = "\n" + (el.tail or "")
        elif isinstance(el.tag, str) and el.tag.lower() in ("td", "th"):
            el.tail = " \t " + (el.tail or "")
    linhas = [re.sub(r"[ \t]+", " ", l).strip() for l in raiz.text_content().split("\n")]
    return _limpar("\n".join(l for l in linhas if l))


def de_html(url: str, html: str, seletores: dict | None = None, adaptativo: bool = False) -> Conteudo:
    from scrapling.parser import Selector

    pag = Selector(html, url=url, adaptive=adaptativo)
    for lixo in pag.css("script, style, noscript, svg, nav, footer, header, form, iframe"):
        try:
            lixo._root.drop_tree()
        except Exception:  # noqa: BLE001 - nó já removido
            pass
    titulo = (pag.css("title::text").get() or pag.css("h1::text").get() or "").strip()
    principal = pag.css("main") or pag.css("article") or pag.css("body") or [pag]
    texto = _texto_em_blocos(principal[0])
    links = []
    for a in pag.css("a[href]"):
        href = urllib.parse.urljoin(url, a.attrib.get("href", ""))
        if href.startswith("http") and href not in (x["url"] for x in links):
            links.append({"url": href, "texto": _limpar(a.get_all_text(strip=True))[:120]})
    tabelas = []
    for tb in pag.css("table")[:20]:
        linhas = [[_limpar(c.get_all_text(strip=True)) for c in tr.css("th, td")] for tr in tb.css("tr")]
        linhas = [l for l in linhas if any(l)]
        if linhas:
            tabelas.append(linhas[:200])
    campos = {}
    for nome, css in (seletores or {}).items():
        # adaptive=True: se o site mudar o leiaute, o Scrapling reencontra o elemento pela assinatura guardada.
        achados = pag.css(css, auto_save=adaptativo, adaptive=adaptativo) if adaptativo else pag.css(css)
        campos[nome] = [_limpar(x.get_all_text(strip=True)) for x in achados][:50]
    return Conteudo(url, "html", titulo, texto[:MAX_TEXTO], links[:500], tabelas, campos)


def de_pdf(url: str, dado: bytes) -> Conteudo:
    with tempfile.TemporaryDirectory() as d:
        arq = os.path.join(d, "a.pdf")
        with open(arq, "wb") as f:
            f.write(dado)
        saida = subprocess.run(["pdftotext", "-layout", arq, "-"], capture_output=True, timeout=180, check=False)
    texto = _limpar(saida.stdout.decode("utf-8", "replace"))
    titulo = next((l.strip() for l in texto.splitlines() if l.strip()), "")[:200]
    return Conteudo(url, "pdf", titulo, texto[:MAX_TEXTO])


def de_resposta(url: str, tipo: str, dado: bytes, seletores: dict | None = None, adaptativo: bool = False) -> Conteudo:
    t = (tipo or "").lower()
    if "pdf" in t or dado[:5] == b"%PDF-":
        return de_pdf(url, dado)
    if "json" in t:
        try:
            j = json.loads(dado.decode("utf-8"))
            return Conteudo(url, "json", "", json.dumps(j, ensure_ascii=False)[:MAX_TEXTO], dados=j)
        except ValueError:
            pass
    s = dado.decode("utf-8", "replace")
    if "html" in t or "<html" in s[:2000].lower():
        return de_html(url, s, seletores, adaptativo)
    return Conteudo(url, "texto", "", _limpar(s)[:MAX_TEXTO])
