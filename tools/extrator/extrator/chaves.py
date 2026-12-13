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
import threading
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
    ok: int = 0  # respostas recebidas
    tempo: float = 0.0  # segundos somados das chamadas terminadas (para o tempo médio)
    saude_erro: float = 0.0  # média móvel (0 a 1) da taxa de erro recente: quem acerta sobe na preferência
    em_voo: int = 0  # chamadas em andamento agora (concorrência)
    ultimo_erro: str = ""  # código HTTP ou tipo da última falha, para diagnóstico (nunca o corpo nem a chave)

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


PESO_ERRO = 3.0  # quanto a taxa de erro recente pesa na escolha (uma chave 100% errando perde para qualquer saudável)
PESO_EVITAR_PROVEDOR = 10.0  # nova tentativa após reprovação: vai para outro provedor
PESO_EVITAR_MODELO = 4.0  # ... ou, no mesmo provedor, para outro modelo
SUAVIZACAO = 0.3


class Rodizio:
    """Rodízio entre as chaves ativas, seguro para várias threads, com escolha pela saúde recente.

    Cada chamada vai para a chave livre (fora de pausa e sem outra chamada em andamento) de menor penalidade: taxa de
    erro recente e, se pedido, `evitar` (provedor/modelo da tentativa que falhou). Em empate, a menos usada; depois o
    rodízio circular. Com tudo saudável, a ordem é a de sempre e cada chave recebe a sua parte (provedor com mais chaves
    recebe mais), sem esvaziar um provedor antes de passar ao outro. O lock só protege o estado em
    memória: nunca fica preso durante a chamada de rede nem durante a espera de uma pausa.
    """

    def __init__(self, chaves: list[Chave], provedores: dict, env: dict | None = None, abrir=None, agora=time.time, dormir=time.sleep,
                 relogio=time.monotonic):
        self.chaves = chaves
        self.provedores = provedores
        self.env = dict(os.environ if env is None else env)
        self.i = 0
        self._abrir = abrir or urllib.request.urlopen
        self._agora = agora
        self._dormir = dormir
        self._relogio = relogio
        self._cond = threading.Condition()

    def _modelo(self, c: Chave) -> str | None:
        for m in self.provedores[c.provedor].get("preferidos", []):
            if m not in c.esgotados:
                return m
        return None

    def ativas(self) -> list[Chave]:
        with self._cond:
            return [c for c in self.chaves if self._modelo(c)]

    def _penalidade(self, c: Chave, modelo: str, evitar_provedores, evitar_modelos) -> float:
        p = PESO_ERRO * c.saude_erro
        if c.provedor in evitar_provedores:
            p += PESO_EVITAR_PROVEDOR
        if modelo in evitar_modelos:
            p += PESO_EVITAR_MODELO
        return round(p, 1)  # erro antigo já diluído (< 0,05) conta como zero: a chave volta ao rodízio normal

    def _escolher(self, evitar_provedores, evitar_modelos):
        """(chave, modelo, espera): a chave escolhida já sai marcada como em voo; sem chave, `espera` diz quanto aguardar
        (0 = só ocupadas, espera um aviso)."""
        with self._cond:
            ativas = [c for c in self.chaves if self._modelo(c)]
            if not ativas:
                raise LimiteEsgotado("todas as chaves esgotaram os modelos")
            agora = self._agora()
            livres = [c for c in ativas if c.livre_em <= agora and c.em_voo == 0]
            if not livres:
                pausadas = [c.livre_em - agora for c in ativas if c.livre_em > agora]
                return None, None, (min(60.0, max(0.05, min(pausadas))) if pausadas else 0.0)
            n = len(self.chaves)
            pos = {id(c): k for k, c in enumerate(self.chaves)}
            c = min(livres, key=lambda k: (self._penalidade(k, self._modelo(k), evitar_provedores, evitar_modelos), k.chamadas, (pos[id(k)] - self.i) % n))
            self.i = pos[id(c)] + 1
            c.em_voo += 1
            c.chamadas += 1
            return c, self._modelo(c), 0.0

    def _registrar(self, c: Chave, *, ok: bool, segundos: float, tokens: int = 0, pausa: float | None = None, esgotar=(), modelo_esgotado=None) -> None:
        with self._cond:
            c.em_voo -= 1
            c.tempo += segundos
            c.saude_erro = (1 - SUAVIZACAO) * c.saude_erro + SUAVIZACAO * (0.0 if ok else 1.0)
            if ok:
                c.ok += 1
                c.tokens += tokens
            else:
                c.erros += 1
            if modelo_esgotado:
                c.esgotados.add(modelo_esgotado)
            c.esgotados.update(esgotar)
            if pausa is not None:
                c.livre_em = max(c.livre_em, self._agora() + pausa)
            self._cond.notify_all()

    def chat(self, mensagens: list[dict], *, json_saida: bool = True, temperatura: float = 0.2, max_tokens: int = 1200,
             prazo: float = 900.0, evitar_provedores=(), evitar_modelos=()) -> dict:
        """Uma resposta do próximo provedor/chave. Devolve {conteudo, modelo, chave, provedor, tokens}.

        Pausa por minuto (429 curto, 413, erro de rede) só espera a chave voltar, sem segurar as outras; LimiteEsgotado
        sai quando todas as chaves esgotaram os modelos no dia ou quando `prazo` segundos passam sem resposta.
        `evitar_*`: preferência (não proibição) por outro provedor/modelo, usada na nova tentativa após reprovação.
        """
        evitar_provedores, evitar_modelos = set(evitar_provedores or ()), set(evitar_modelos or ())
        fim = self._agora() + prazo
        while True:
            if self._agora() >= fim:
                raise LimiteEsgotado("nenhuma chave respondeu no prazo")
            c, modelo, espera = self._escolher(evitar_provedores, evitar_modelos)
            if c is None:
                if espera:
                    self._dormir(max(0.05, min(espera, fim - self._agora())))  # fora do lock: as outras threads seguem
                else:
                    with self._cond:  # todas ocupadas por outras chamadas: espera uma terminar
                        self._cond.wait(0.05)
                continue
            corpo = {"model": modelo, "messages": mensagens, "temperature": temperatura, "max_tokens": max_tokens}
            if json_saida and self.provedores[c.provedor].get("json", True):  # NVIDIA: JSON pela instrução
                corpo["response_format"] = {"type": "json_object"}
            req = urllib.request.Request(
                base_url(self.provedores[c.provedor], self.env) + "/chat/completions",
                data=json.dumps(corpo).encode(),
                headers={"authorization": f"Bearer {c.valor}", "content-type": "application/json", "user-agent": AGENTE},
                method="POST",
            )
            t0 = self._relogio()
            try:
                with self._abrir(req, timeout=90) as r:
                    j = json.loads(r.read().decode("utf-8"))
                uso = (j.get("usage") or {}).get("total_tokens", 0)
                conteudo = j["choices"][0]["message"]["content"] or ""
                self._registrar(c, ok=True, segundos=self._relogio() - t0, tokens=uso)
                return {"conteudo": conteudo, "modelo": modelo, "chave": c.rotulo, "provedor": c.provedor, "tokens": uso}
            except urllib.error.HTTPError as e:
                c.ultimo_erro = f"HTTP {e.code}"
                ra = float(e.headers.get("retry-after") or 0) if e.headers else 0
                extra = {"segundos": self._relogio() - t0, "ok": False}
                if e.code == 429:
                    self._registrar(c, pausa=max(ra, 5), modelo_esgotado=modelo if ra > 600 else None, **extra)  # >10 min: limite diário
                elif e.code in (401, 403):
                    self._registrar(c, esgotar=self.provedores[c.provedor].get("preferidos", []), **extra)
                elif e.code == 413:  # pedido grande demais para o limite por minuto: espera, sem esgotar o modelo
                    self._registrar(c, pausa=max(ra, 20), **extra)
                elif e.code in (400, 404, 410):  # 410: o provedor desligou o modelo
                    self._registrar(c, modelo_esgotado=modelo, **extra)  # modelo retirado ou sem suporte a JSON
                else:
                    self._registrar(c, pausa=10, **extra)
            except (urllib.error.URLError, TimeoutError, KeyError, IndexError, TypeError, json.JSONDecodeError) as e:
                c.ultimo_erro = type(e).__name__
                self._registrar(c, ok=False, segundos=self._relogio() - t0, pausa=10)

    def uso(self) -> list[dict]:
        with self._cond:
            return [{"chave": c.rotulo, "provedor": c.provedor, "chamadas": c.chamadas, "ok": c.ok, "tokens": c.tokens, "erros": c.erros,
                     "segundos": round(c.tempo, 3), "esgotados": sorted(c.esgotados), "ultimo_erro": c.ultimo_erro} for c in self.chaves]

    def uso_por_provedor(self) -> dict:
        return agregar_por_provedor(self.uso())


def agregar_por_provedor(uso: list[dict]) -> dict:
    """{provedor: {chaves, chamadas, ok, erros, tokens, tempo_medio_s}} a partir do uso por chave (sem expor chave)."""
    out: dict = {}
    for u in uso:
        p = u.get("provedor") or str(u.get("chave", "?")).split("…")[0]
        a = out.setdefault(p, {"chaves": 0, "chamadas": 0, "ok": 0, "erros": 0, "tokens": 0, "segundos": 0.0})
        a["chaves"] += 1
        for k in ("chamadas", "ok", "erros", "tokens"):
            a[k] += int(u.get(k, 0))
        a["segundos"] += float(u.get("segundos", 0.0))
    for a in out.values():
        feitas = a["ok"] + a["erros"]
        a["tempo_medio_s"] = round(a["segundos"] / feitas, 2) if feitas else 0.0
        del a["segundos"]
    return out


def mesclar_uso(a: list[dict], b: list[dict]) -> list[dict]:
    """Soma dois relatórios de uso por chave (mesmo rótulo = mesma chave)."""
    por = {u["chave"]: dict(u) for u in a}
    for u in b:
        if u["chave"] in por:
            x = por[u["chave"]]
            for k in ("chamadas", "ok", "erros", "tokens", "segundos"):
                x[k] = round(x.get(k, 0) + u.get(k, 0), 3)
            x["esgotados"] = sorted(set(x.get("esgotados", [])) | set(u.get("esgotados", [])))
        else:
            por[u["chave"]] = dict(u)
    return list(por.values())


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
