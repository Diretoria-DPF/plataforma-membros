# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
rede.py — buscador adaptativo do extrator (docs/PLANO_EXTRATOR.md §4).

Adaptativo ao máximo, por meios legítimos:
- vazão por domínio que aprende: começa no intervalo do domínio, dobra a cada 429/503 ou sinal de limite
  (Retry-After, X-RateLimit-Remaining baixo, X-Throttling-Control amarelo/vermelho) e volta aos poucos quando normaliza;
- robots.txt respeitado (cache por domínio); o bot se identifica no User-Agent;
- cache em disco retomável: nada é baixado duas vezes; gravação atômica;
- Scrapling (Fetcher, cabeçalhos próprios) para baixar; navegador (Playwright) só quando a página precisa de JavaScript.
Não resolve CAPTCHA, não contorna login nem paywall, não troca de proxy nem de impressão digital para fugir de bloqueio.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
import urllib.parse
import urllib.robotparser
from dataclasses import dataclass
from pathlib import Path

AGENTE = "LAIFT-extrator/1.0 (+https://laift.com.br; pesquisa educacional)"
INTERVALO_BASE = {"pubchem.ncbi.nlm.nih.gov": 0.34, "query.wikidata.org": 1.0, "www.ebi.ac.uk": 0.2, "eutils.ncbi.nlm.nih.gov": 0.34}
INTERVALO_PADRAO = 1.0
_TRAVA_RENDER = threading.Lock()
INTERVALO_MAX = 60.0


class Bloqueado(Exception):
    """O robots.txt do site não permite o caminho; o extrator não baixa."""


@dataclass
class Resposta:
    url: str
    status: int
    tipo: str
    corpo: bytes
    do_cache: bool = False

    @property
    def texto(self) -> str:
        return self.corpo.decode("utf-8", errors="replace")


class Ritmo:
    """Intervalo adaptativo por domínio (thread-safe)."""

    def __init__(self, agora=time.monotonic, dormir=time.sleep):
        self.intervalo: dict[str, float] = {}
        self.proximo: dict[str, float] = {}
        self._trava = threading.Lock()
        self._agora = agora
        self._dormir = dormir

    def base(self, host: str) -> float:
        return INTERVALO_BASE.get(host, INTERVALO_PADRAO)

    def esperar_vez(self, host: str) -> None:
        with self._trava:
            agora = self._agora()
            iv = self.intervalo.get(host, self.base(host))
            quando = max(agora, self.proximo.get(host, 0.0))
            self.proximo[host] = quando + iv
        if quando > agora:
            self._dormir(quando - agora)

    def aprender(self, host: str, status: int, cabecalhos: dict) -> float:
        """Ajusta o intervalo pelo status e pelos cabeçalhos de limite; devolve a pausa extra pedida (s)."""
        cab = {k.lower(): v for k, v in (cabecalhos or {}).items()}
        iv = self.intervalo.get(host, self.base(host))
        pausa = 0.0
        ra = cab.get("retry-after")
        if ra:
            try:
                pausa = float(ra)
            except ValueError:
                pausa = 30.0
        estado = estado_throttling(cab.get("x-throttling-control"))
        restante = cab.get("x-ratelimit-remaining") or cab.get("ratelimit-remaining")
        if status in (429, 503) or estado in ("red", "black"):
            iv = min(INTERVALO_MAX, iv * 2)
            if not ra:  # o servidor não disse quanto esperar: pausa padrão
                pausa = 120.0 if estado == "black" else 30.0
        elif estado == "yellow" or (restante is not None and str(restante).isdigit() and int(restante) < 5):
            iv = min(INTERVALO_MAX, iv * 1.5)
        elif 200 <= status < 300:
            iv = max(self.base(host), iv * 0.9)
        with self._trava:
            self.intervalo[host] = iv
            if pausa:
                self.proximo[host] = max(self.proximo.get(host, 0.0), self._agora() + pausa)
        return pausa


def estado_throttling(cab: str | None) -> str | None:
    """Pior estado do cabeçalho X-Throttling-Control do PubChem: green, yellow, red ou black."""
    if not cab:
        return None
    ordem = ["green", "yellow", "red", "black"]
    achados = [m.lower() for m in re.findall(r"status:\s*(Green|Yellow|Red|Black)", cab, re.I)]
    return max(achados, key=ordem.index) if achados else None


class Robots:
    def __init__(self, buscar_texto):
        self._cache: dict[str, urllib.robotparser.RobotFileParser | None] = {}
        self._buscar = buscar_texto
        self._trava = threading.Lock()  # coleta concorrente: o robots.txt de cada site é lido uma vez só

    def permite(self, url: str) -> bool:
        p = urllib.parse.urlsplit(url)
        raiz = f"{p.scheme}://{p.netloc}"
        with self._trava:
            if raiz not in self._cache:
                rp = urllib.robotparser.RobotFileParser()
                try:
                    txt = self._buscar(raiz + "/robots.txt")
                    rp.parse(txt.splitlines() if txt else [])
                except Exception:  # noqa: BLE001 - sem robots.txt legível: permitido (padrão do protocolo)
                    rp.parse([])
                self._cache[raiz] = rp
            rp = self._cache[raiz]
        return rp.can_fetch(AGENTE, url)


class Buscador:
    """Baixa com cache, robots.txt e ritmo adaptativo. `baixar` é injetável (testes); padrão: Scrapling Fetcher."""

    def __init__(self, dir_cache: Path, baixar=None, renderizar=None, ritmo: Ritmo | None = None, tentativas: int = 6, respeitar_robots: bool = True):
        self.dir = Path(dir_cache)
        self.dir.mkdir(parents=True, exist_ok=True)
        self._baixar = baixar or baixar_scrapling
        self._renderizar = renderizar or renderizar_playwright
        self.ritmo = ritmo or Ritmo()
        self.tentativas = tentativas
        self.robots = Robots(lambda u: self._baixar(u, {}, None)[2].decode("utf-8", "replace")) if respeitar_robots else None

    def _arq(self, url: str, metodo: str, corpo: bytes | None, render: bool) -> Path:
        h = hashlib.sha256(f"{metodo} {url}\n{render}\n".encode() + (corpo or b"")).hexdigest()[:32]
        return self.dir / h[:2] / f"{h}.json"

    def buscar(self, url: str, *, metodo: str = "GET", corpo: bytes | None = None, cabecalhos: dict | None = None, render: bool = False) -> Resposta:
        arq = self._arq(url, metodo, corpo, render)
        if arq.exists():
            try:
                d = json.loads(arq.read_text(encoding="utf-8"))
                return Resposta(url, d["status"], d["tipo"], bytes.fromhex(d["corpo"]), do_cache=True)
            except (ValueError, KeyError):
                arq.unlink(missing_ok=True)
        if self.robots and not self.robots.permite(url):
            raise Bloqueado(f"robots.txt não permite {url}")
        host = urllib.parse.urlsplit(url).netloc
        ultimo = None
        for t in range(self.tentativas):
            self.ritmo.esperar_vez(host)
            try:
                if render:
                    with _TRAVA_RENDER:  # um Chromium por vez
                        status, cab, dado = self._renderizar(url)
                else:
                    status, cab, dado = self._baixar(url, {"user-agent": AGENTE, **(cabecalhos or {})}, corpo if metodo == "POST" else None)
            except Exception as e:  # noqa: BLE001 - rede instável: espera e tenta de novo
                ultimo = e
                self.ritmo._dormir(min(INTERVALO_MAX, 2 ** t))
                continue
            pausa = self.ritmo.aprender(host, status, cab)
            if status in (429, 500, 502, 503, 504):
                ultimo = RuntimeError(f"HTTP {status} em {url}")
                if not pausa:
                    self.ritmo._dormir(min(INTERVALO_MAX, 2 ** t))
                continue
            tipo = (cab or {}).get("content-type") or (cab or {}).get("Content-Type") or ""
            r = Resposta(url, status, tipo, dado)
            if status < 500:
                arq.parent.mkdir(parents=True, exist_ok=True)
                tmp = arq.with_suffix(f".{os.getpid()}.{threading.get_ident()}.tmp")
                tmp.write_text(json.dumps({"url": url, "status": status, "tipo": tipo, "corpo": dado.hex()}), encoding="utf-8")
                tmp.replace(arq)
            return r
        raise ultimo or RuntimeError(f"falhou: {url}")


def baixar_scrapling(url: str, cabecalhos: dict, corpo: bytes | None):
    """Scrapling Fetcher (curl_cffi) com os cabeçalhos do próprio bot (sem se passar por navegador)."""
    from scrapling.fetchers import Fetcher

    op = dict(headers=cabecalhos, stealthy_headers=False, timeout=60, follow_redirects=True, retries=1)
    r = Fetcher.post(url, data=corpo, **op) if corpo is not None else Fetcher.get(url, **op)
    return r.status, dict(r.headers or {}), bytes(r.body or b"")


def renderizar_playwright(url: str):
    """Página que precisa de JavaScript: Chromium (Playwright) com o User-Agent do bot; devolve o HTML renderizado."""
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        nav = p.chromium.launch()
        try:
            pag = nav.new_page(user_agent=AGENTE)
            r = pag.goto(url, wait_until="networkidle", timeout=60000)
            html = pag.content().encode("utf-8")
            return (r.status if r else 200), dict(r.headers if r else {}), html
        finally:
            nav.close()
