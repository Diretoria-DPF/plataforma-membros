# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
app.py — aplicativo local do extrator (decisão da Diretoria, 05/12/2026): uma tela no navegador da própria máquina.

Etapas na tela: 1. Chaves (assistente por serviço, guardadas no cofre do sistema) → 2. Pedido (coleção, endereços,
limite) → 3. Rodar aqui ou na nuvem (GitHub Actions) com progresso ao vivo → 4. Painel das coletas. Mais: atualizar o
aplicativo pelo repositório (git pull --ff-only).

Segurança: escuta só em 127.0.0.1, porta livre; cada sessão tem um token aleatório exigido em toda chamada /api (cabeçalho
X-Laift-Token) e o cabeçalho Host precisa ser 127.0.0.1/localhost (contra DNS rebinding). Chave nenhuma volta para a tela:
só os 4 últimos caracteres. As chaves ficam no cofre do sistema (biblioteca keyring) e só entram no ambiente do processo
de coleta. Uso: `laift-extrator` (instalado por instalar.sh / instalar.ps1) ou `python -m extrator app`.
"""
from __future__ import annotations

import json
import os
import secrets
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import chaves as ch

AQUI = Path(__file__).resolve().parent
RAIZ_EXTRATOR = AQUI.parent
RAIZ_REPO = RAIZ_EXTRATOR.parent.parent
WEB = AQUI / "app_web"
SERVICO_COFRE = "laift-extrator"
WORKFLOW = "extrator.yml"
UA = "Mozilla/5.0 (compatible; pesquisa-academica)"  # agente genérico: nada do projeto em pedidos a serviços externos
TIPOS = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8"}
CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


def servicos() -> list[dict]:
    return json.loads((RAIZ_EXTRATOR / "servicos.json").read_text(encoding="utf-8"))["servicos"]


class Cofre:
    """Chaves no cofre do sistema. `backend` permite trocar o keyring nos testes."""

    def __init__(self, backend=None):
        if backend is None:
            import keyring  # dependência do aplicativo (requirements-app.txt)
            backend = keyring
        self.k = backend

    SEM_COFRE = ("Este sistema não tem cofre de senhas ativo. No Linux, instale e abra o 'gnome-keyring' ou o 'KWallet' "
                 "e abra o aplicativo de novo; no Windows e no macOS o cofre já vem no sistema.")

    def ler(self, env: str) -> str | None:
        try:
            return self.k.get_password(SERVICO_COFRE, env)
        except Exception:  # noqa: BLE001 - sem cofre ativo: a tela mostra o aviso ao gravar
            return None

    def gravar(self, env: str, valor: str) -> None:
        try:
            self.k.set_password(SERVICO_COFRE, env, valor)
        except Exception as e:  # noqa: BLE001
            raise ValueError(self.SEM_COFRE) from e

    def apagar(self, env: str) -> None:
        try:
            self.k.delete_password(SERVICO_COFRE, env)
        except Exception:  # noqa: BLE001 - apagar o que não existe não é erro
            pass

    def ambiente(self) -> dict:
        """Variáveis para o processo de coleta: tudo o que está no cofre, sem tocar no ambiente da própria tela."""
        out = {}
        for s in servicos():
            for c in s["campos"]:
                v = self.ler(c["env"])
                if v:
                    out[c["env"]] = v
        return out


def final(valor: str | None) -> str | None:
    return None if not valor else "…" + valor.strip()[-4:]


def estado_chaves(cofre: Cofre) -> list[dict]:
    out = []
    for s in servicos():
        campos = []
        for c in s["campos"]:
            v = cofre.ler(c["env"])
            campos.append({"env": c["env"], "rotulo": c["rotulo"], "ok": bool(v),
                           "mostra": (v if c.get("publico") else final(v)) if v else None, "padrao": c.get("padrao")})
        out.append({"id": s["id"], "nome": s["nome"], "grupo": s["grupo"], "cadastro": s["cadastro"], "ajuda": s.get("ajuda"),
                    "campos": campos, "testavel": bool(s.get("teste")), "pronto": all(c["ok"] for c in campos)})
    return out


def salvar_chave(cofre: Cofre, env: str, valor: str) -> dict:
    validos = {c["env"] for s in servicos() for c in s["campos"]}
    if env not in validos:
        raise ValueError("campo desconhecido")
    valor = (valor or "").strip()
    if not valor:
        cofre.apagar(env)
        return {"ok": True, "apagado": True}
    if len(valor) > 4096 or any(ord(x) < 32 for x in valor.replace("\n", "").replace(",", "")):
        raise ValueError("valor inválido")
    cofre.gravar(env, valor)
    return {"ok": True, "mostra": final(valor)}


def testar(cofre: Cofre, sid: str, *, abrir=None) -> dict:
    s = next((x for x in servicos() if x["id"] == sid), None)
    if not s or not s.get("teste"):
        return {"ok": False, "msg": "Este serviço não tem teste automático."}
    t = s["teste"]
    v = cofre.ler(t["env"])
    if not v:
        return {"ok": False, "msg": "Falta a chave."}
    chave = (ch.separar_chaves(v) or [""])[0]
    cab = {"user-agent": UA}
    if t["auth"] == "bearer":
        cab["authorization"] = f"Bearer {chave}"
    else:
        cab[t["auth"]] = chave
    abrir = abrir or urllib.request.urlopen
    try:
        with abrir(urllib.request.Request(t["url"], headers=cab), timeout=20) as r:
            return {"ok": 200 <= r.status < 300, "msg": f"Conexão ok (HTTP {r.status})."}
    except urllib.error.HTTPError as e:
        return {"ok": False, "msg": "Chave recusada (HTTP %d)." % e.code if e.code in (401, 403) else f"O serviço respondeu HTTP {e.code}."}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "msg": f"Sem conexão: {type(e).__name__}."}


# ---- execução local ----
class Execucoes:
    def __init__(self):
        self.lista: dict[str, dict] = {}
        self.trava = threading.Lock()

    def iniciar(self, pedido: dict, cofre: Cofre, *, popen=None) -> str:
        cols = {p.stem for p in (RAIZ_EXTRATOR / "colecoes").glob("*.json")}
        if pedido.get("colecao") not in cols:
            raise ValueError("coleção desconhecida")
        urls = [u for u in pedido.get("urls", []) if isinstance(u, str) and u.startswith(("https://", "http://"))]
        limpo = {"colecao": pedido["colecao"], "fonte": pedido.get("fonte") or "app", "urls": urls,
                 "limite": max(1, min(int(pedido.get("limite") or 20), 500)), "agente": bool(pedido.get("agente"))}
        pasta = Path(os.environ.get("EXTRATOR_DADOS") or RAIZ_REPO / "coletas") / "_app"
        pasta.mkdir(parents=True, exist_ok=True)
        eid = time.strftime("%Y%m%d-%H%M%S") + "-" + secrets.token_hex(2)
        arq = pasta / f"pedido-{eid}.json"
        arq.write_text(json.dumps(limpo, ensure_ascii=False, indent=1), encoding="utf-8")
        env = {**os.environ, **cofre.ambiente(), "PYTHONUNBUFFERED": "1"}
        popen = popen or subprocess.Popen
        proc = popen([sys.executable, "-m", "extrator", "coletar", str(arq)], cwd=str(RAIZ_EXTRATOR), env=env,
                     stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
        total = len(urls) or limpo["limite"]
        reg = {"id": eid, "pedido": limpo, "total": min(total, limpo["limite"]), "linhas": [], "ok": 0, "erros": 0, "bloqueados": 0,
               "fim": None, "codigo": None, "inicio": time.time()}
        with self.trava:
            self.lista[eid] = reg
        threading.Thread(target=self._ler, args=(proc, reg), daemon=True).start()
        return eid

    def _ler(self, proc, reg):
        for linha in proc.stdout:
            linha = linha.rstrip()
            with self.trava:
                reg["linhas"] = (reg["linhas"] + [linha])[-300:]
                s = linha.strip()
                if s.startswith("ok:"):
                    reg["ok"] += 1
                elif s.startswith("erro em") or s.startswith("HTTP"):
                    reg["erros"] += 1
                elif s.startswith("robots.txt"):
                    reg["bloqueados"] += 1
        reg["codigo"] = proc.wait()
        reg["fim"] = time.time()

    def ver(self, eid: str) -> dict | None:
        with self.trava:
            r = self.lista.get(eid)
            return None if r is None else {**r, "linhas": r["linhas"][-80:]}


# ---- nuvem (GitHub Actions) ----
def _github(cofre: Cofre, caminho: str, *, metodo="GET", corpo=None, abrir=None):
    token = cofre.ler("GITHUB_TOKEN")
    repo = cofre.ler("GITHUB_REPO") or "Diretoria-DPF/plataforma-membros"
    if not token:
        raise ValueError("Falta o token do GitHub (etapa 1, serviço GitHub).")
    req = urllib.request.Request(f"https://api.github.com/repos/{repo}/{caminho}", method=metodo,
                                 data=json.dumps(corpo).encode() if corpo is not None else None,
                                 headers={"authorization": f"Bearer {token}", "accept": "application/vnd.github+json",
                                          "user-agent": UA, "content-type": "application/json"})
    with (abrir or urllib.request.urlopen)(req, timeout=30) as r:
        txt = r.read().decode("utf-8")
        return json.loads(txt) if txt else {}


def disparar_nuvem(cofre: Cofre, pedido: dict, *, abrir=None) -> dict:
    entradas = {"colecao": str(pedido.get("colecao") or "normas"), "urls": " ".join(pedido.get("urls") or []),
                "limite": str(max(1, min(int(pedido.get("limite") or 50), 500))), "apenas_fila": "false"}
    _github(cofre, f"actions/workflows/{WORKFLOW}/dispatches", metodo="POST", corpo={"ref": "main", "inputs": entradas}, abrir=abrir)
    return {"ok": True, "msg": "Coleta enviada para a nuvem. Ela aparece na lista em alguns segundos."}


def execucoes_nuvem(cofre: Cofre, *, abrir=None) -> list[dict]:
    j = _github(cofre, f"actions/workflows/{WORKFLOW}/runs?per_page=10", abrir=abrir)
    return [{"id": r["id"], "status": r["status"], "conclusao": r.get("conclusion"), "inicio": r.get("created_at"),
             "url": r.get("html_url"), "evento": r.get("event")} for r in j.get("workflow_runs", [])]


# ---- painel das coletas e atualização ----
def painel_coletas() -> dict:
    from . import cli
    try:
        cols = cli.status()
    except Exception as e:  # noqa: BLE001
        cols = [{"erro": f"{type(e).__name__}"}]
    return {"colecoes": cols, "disponiveis": sorted(p.stem for p in (RAIZ_EXTRATOR / "colecoes").glob("*.json"))}


def versao(*, rodar=None) -> dict:
    rodar = rodar or subprocess.run
    def git(*a):
        r = rodar(["git", *a], cwd=str(RAIZ_REPO), capture_output=True, text=True, timeout=60)
        return r.stdout.strip() if r.returncode == 0 else None
    atual = git("rev-parse", "--short", "HEAD")
    if atual is None:
        return {"git": False}
    git("fetch", "--quiet", "origin")
    ramo = git("rev-parse", "--abbrev-ref", "HEAD") or "main"
    atras = git("rev-list", "--count", f"HEAD..origin/{ramo}")
    return {"git": True, "versao": atual, "ramo": ramo, "atras": int(atras or 0)}


def atualizar(*, rodar=None) -> dict:
    rodar = rodar or subprocess.run
    r = rodar(["git", "pull", "--ff-only"], cwd=str(RAIZ_REPO), capture_output=True, text=True, timeout=120)
    return {"ok": r.returncode == 0, "msg": (r.stdout or r.stderr).strip()[-400:] or "Sem mudanças."}


# ---- servidor ----
def criar_servidor(porta: int = 0, *, cofre: Cofre | None = None, token: str | None = None):
    cofre = cofre or Cofre()
    token = token or secrets.token_urlsafe(24)
    execs = Execucoes()

    class H(BaseHTTPRequestHandler):
        server_version = "laift-extrator"

        def log_message(self, *a):  # sem log de requisição no terminal (nada de token em log)
            pass

        def _host_ok(self):
            host = (self.headers.get("host") or "").split(":")[0]
            return host in ("127.0.0.1", "localhost")

        def _resp(self, codigo, corpo, tipo="application/json; charset=utf-8"):
            dados = corpo if isinstance(corpo, bytes) else json.dumps(corpo, ensure_ascii=False).encode("utf-8")
            self.send_response(codigo)
            self.send_header("content-type", tipo)
            self.send_header("cache-control", "no-store")
            self.send_header("content-security-policy", CSP)
            self.send_header("x-content-type-options", "nosniff")
            self.send_header("referrer-policy", "no-referrer")
            self.end_headers()
            self.wfile.write(dados)

        def _api_ok(self):
            return self._host_ok() and secrets.compare_digest(self.headers.get("x-laift-token") or "", token)

        def _corpo(self):
            n = int(self.headers.get("content-length") or 0)
            return json.loads(self.rfile.read(min(n, 1_000_000)) or b"{}")

        def do_GET(self):  # noqa: N802
            if not self._host_ok():
                return self._resp(403, {"erro": "host"})
            caminho = self.path.split("?")[0]
            if not caminho.startswith("/api/"):
                nome = "index.html" if caminho in ("/", "/index.html") else caminho.lstrip("/")
                arq = (WEB / nome).resolve()
                if WEB.resolve() not in arq.parents or not arq.is_file() or arq.suffix not in TIPOS:
                    return self._resp(404, {"erro": "não encontrado"})
                return self._resp(200, arq.read_bytes(), TIPOS[arq.suffix])
            if not self._api_ok():
                return self._resp(401, {"erro": "token"})
            try:
                if caminho == "/api/estado":
                    return self._resp(200, {"chaves": estado_chaves(cofre), "painel": painel_coletas()})
                if caminho == "/api/versao":
                    return self._resp(200, versao())
                if caminho.startswith("/api/execucao/"):
                    r = execs.ver(caminho.rsplit("/", 1)[1])
                    return self._resp(200 if r else 404, r or {"erro": "não encontrada"})
                if caminho == "/api/nuvem":
                    return self._resp(200, {"execucoes": execucoes_nuvem(cofre)})
            except Exception as e:  # noqa: BLE001
                return self._resp(400, {"erro": str(e)[:300]})
            return self._resp(404, {"erro": "não encontrado"})

        def do_POST(self):  # noqa: N802
            if not self._api_ok():
                return self._resp(401, {"erro": "token"})
            try:
                c = self._corpo()
                if self.path == "/api/chave":
                    return self._resp(200, salvar_chave(cofre, c.get("env", ""), c.get("valor", "")))
                if self.path == "/api/testar":
                    return self._resp(200, testar(cofre, c.get("servico", "")))
                if self.path == "/api/rodar":
                    if c.get("onde") == "nuvem":
                        return self._resp(200, disparar_nuvem(cofre, c))
                    return self._resp(200, {"ok": True, "id": execs.iniciar(c, cofre)})
                if self.path == "/api/atualizar":
                    return self._resp(200, atualizar())
            except Exception as e:  # noqa: BLE001
                return self._resp(400, {"erro": str(e)[:300]})
            return self._resp(404, {"erro": "não encontrado"})

    srv = ThreadingHTTPServer(("127.0.0.1", porta), H)
    return srv, token


def main(argv=None) -> int:
    srv, token = criar_servidor(0)
    url = f"http://127.0.0.1:{srv.server_address[1]}/#t={token}"
    print("Aplicativo do extrator da LAIFT aberto no navegador.")
    print(f"Se não abriu, copie este endereço (vale só nesta sessão): {url}")
    print("Para fechar: Ctrl+C nesta janela.")
    try:
        webbrowser.open(url)
    except Exception:  # noqa: BLE001
        pass
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
