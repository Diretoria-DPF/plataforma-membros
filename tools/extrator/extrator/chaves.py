# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
chaves.py — rodízio de chaves e provedores de IA do extrator (docs/PLANO_EXTRATOR.md, X1).

- Provedores declarados em provedores.json (formato compatível com OpenAI); qualquer outro entra com uma entrada nova.
- Várias chaves por provedor (variável de ambiente ou painel admin), em **rodízio igual**: cada chamada usa a próxima
  chave ativa de todos os provedores, pulando a que está em pausa (429/Retry-After) e o modelo que esgotou no dia.
- `listar_modelos()` consulta cada provedor e marca os gratuitos.
- Nunca imprime chave: só os 4 últimos caracteres, e o uso por chave fica em memória para o relatório.
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

AQUI = Path(__file__).resolve().parent.parent
ARQ_PROVEDORES = AQUI / "provedores.json"
AGENTE = "LAIFT-extrator/1.0 (+https://laift.com.br)"


def separar_chaves(bruto: str | None) -> list[str]:
    """Vírgula, espaço, ';' ou quebra de linha; sem aspas e sem repetidas (mesma regra do pool da Worker)."""
    vistas: list[str] = []
    for k in re.split(r"[\s,;]+", bruto or ""):
        k = k.strip().strip("'\"")
        if k and k not in vistas:
            vistas.append(k)
    return vistas


def mascarar(chave: str) -> str:
    return f"…{chave[-4:]}" if chave and len(chave) >= 20 else "…"


@dataclass
class Chave:
    provedor: str
    valor: str
    livre_em: float = 0.0
    esgotados: set = field(default_factory=set)
    chamadas: int = 0
    tokens: int = 0
    erros: int = 0
    ref: str | None = None  # id da chave no painel admin (X3), para devolver o uso

    @property
    def rotulo(self) -> str:
        return f"{self.provedor}{mascarar(self.valor)}"


def carregar_provedores(arq: Path = ARQ_PROVEDORES) -> dict:
    return json.loads(arq.read_text(encoding="utf-8"))["provedores"]


def base_url(prov: dict, env: dict) -> str | None:
    """Substitui {VARIAVEL} da URL pelo valor do ambiente (ex.: a conta da Cloudflare); None se faltar."""
    faltou = False

    def troca(m):
        nonlocal faltou
        v = env.get(m.group(1), "").strip()
        faltou = faltou or not v
        return v

    url = re.sub(r"\{([A-Z0-9_]+)\}", troca, prov["base"])
    return None if faltou else url.rstrip("/")


def chaves_do_ambiente(provedores: dict, env: dict | None = None) -> list[Chave]:
    env = dict(os.environ if env is None else env)
    out: list[Chave] = []
    for nome, prov in provedores.items():
        if base_url(prov, env) is None:
            continue
        for k in separar_chaves(env.get(prov["env"]) or env.get(prov.get("env_alt", ""), "")):
            out.append(Chave(nome, k))
    return out


class LimiteEsgotado(Exception):
    """Todas as chaves de todos os provedores estão em pausa ou esgotaram os modelos."""


class Rodizio:
    """Rodízio igual entre as chaves ativas; cada provedor usa seus modelos preferidos em ordem."""

    def __init__(self, chaves: list[Chave], provedores: dict, env: dict | None = None, abrir=None, agora=time.time, dormir=time.sleep):
        self.chaves = chaves
        self.provedores = provedores
        self.env = dict(os.environ if env is None else env)
        self.i = 0
        self._abrir = abrir or urllib.request.urlopen
        self._agora = agora
        self._dormir = dormir

    def _modelo(self, c: Chave) -> str | None:
        for m in self.provedores[c.provedor].get("preferidos", []):
            if m not in c.esgotados:
                return m
        return None

    def ativas(self) -> list[Chave]:
        return [c for c in self.chaves if self._modelo(c)]

    def chat(self, mensagens: list[dict], *, json_saida: bool = True, temperatura: float = 0.2, max_tokens: int = 1200,
             prazo: float = 900.0) -> dict:
        """Uma resposta do próximo provedor/chave do rodízio. Devolve {conteudo, modelo, chave, tokens}.

        Pausa por minuto (429 curto, 413, erro de rede) só espera a chave voltar; LimiteEsgotado sai quando todas as
        chaves esgotaram os modelos no dia ou quando `prazo` segundos passam sem resposta.
        """
        fim = self._agora() + prazo
        while True:
            ativas = self.ativas()
            if not ativas:
                raise LimiteEsgotado("todas as chaves esgotaram os modelos")
            agora = self._agora()
            if agora >= fim:
                raise LimiteEsgotado("nenhuma chave respondeu no prazo")
            livres = [c for c in ativas if c.livre_em <= agora]
            if not livres:
                self._dormir(max(0.05, min(60.0, min(c.livre_em for c in ativas) - agora, fim - agora)))
                continue
            c = livres[self.i % len(livres)]
            self.i += 1
            modelo = self._modelo(c)
            corpo = {"model": modelo, "messages": mensagens, "temperature": temperatura, "max_tokens": max_tokens}
            if json_saida and self.provedores[c.provedor].get("json", True):  # NVIDIA: JSON pela instrução
                corpo["response_format"] = {"type": "json_object"}
            req = urllib.request.Request(
                base_url(self.provedores[c.provedor], self.env) + "/chat/completions",
                data=json.dumps(corpo).encode(),
                headers={"authorization": f"Bearer {c.valor}", "content-type": "application/json", "user-agent": AGENTE},
                method="POST",
            )
            c.chamadas += 1
            try:
                with self._abrir(req, timeout=90) as r:
                    j = json.loads(r.read().decode("utf-8"))
                uso = (j.get("usage") or {}).get("total_tokens", 0)
                c.tokens += uso
                return {"conteudo": j["choices"][0]["message"]["content"] or "", "modelo": modelo, "chave": c.rotulo, "tokens": uso}
            except urllib.error.HTTPError as e:
                c.erros += 1
                ra = float(e.headers.get("retry-after") or 0) if e.headers else 0
                if e.code == 429:
                    if ra > 600:  # limite diário do modelo nesta chave
                        c.esgotados.add(modelo)
                    c.livre_em = self._agora() + max(ra, 5)
                elif e.code in (401, 403):
                    c.esgotados.update(self.provedores[c.provedor].get("preferidos", []))
                elif e.code == 413:  # pedido grande demais para o limite por minuto: espera, sem esgotar o modelo
                    c.livre_em = self._agora() + max(ra, 20)
                elif e.code in (400, 404):
                    c.esgotados.add(modelo)  # modelo retirado ou sem suporte a JSON
                else:
                    c.livre_em = self._agora() + 10
            except (urllib.error.URLError, TimeoutError, KeyError, json.JSONDecodeError):
                c.erros += 1
                c.livre_em = self._agora() + 10

    def uso(self) -> list[dict]:
        return [{"chave": c.rotulo, "chamadas": c.chamadas, "tokens": c.tokens, "erros": c.erros, "esgotados": sorted(c.esgotados)} for c in self.chaves]


def eh_gratuito(provedor: str, prov: dict, modelo: dict) -> bool:
    """OpenRouter: preço zero ou sufixo :free. Os demais: cota gratuita do provedor vale para os modelos de chat."""
    mid = modelo.get("id", "")
    if any(x in mid.lower() for x in prov.get("excluir", [])):
        return False
    if provedor == "openrouter":
        p = modelo.get("pricing") or {}
        return mid.endswith(":free") or (str(p.get("prompt")) in ("0", "0.0") and str(p.get("completion")) in ("0", "0.0"))
    return True


def listar_modelos(provedores: dict, chaves: list[Chave], env: dict | None = None, abrir=None) -> dict:
    """{provedor: [ids gratuitos]} consultando GET /models com a primeira chave de cada provedor."""
    env = dict(os.environ if env is None else env)
    abrir = abrir or urllib.request.urlopen
    out: dict = {}
    for nome, prov in provedores.items():
        c = next((k for k in chaves if k.provedor == nome), None)
        if not c:
            continue
        if prov.get("listar_modelos") is False:
            out[nome] = list(prov.get("preferidos", []))
            continue
        req = urllib.request.Request(base_url(prov, env) + "/models", headers={"authorization": f"Bearer {c.valor}", "user-agent": AGENTE})
        try:
            with abrir(req, timeout=60) as r:
                dados = json.loads(r.read().decode("utf-8")).get("data", [])
            out[nome] = sorted(m["id"] for m in dados if eh_gratuito(nome, prov, m))
        except Exception as e:  # noqa: BLE001 - o relatório mostra o erro do provedor
            out[nome] = [f"(erro: {type(e).__name__})"]
    return out
