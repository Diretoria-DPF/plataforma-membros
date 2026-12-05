# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
drive_autorizar.py — roda UMA vez, na máquina do dono, para o extrator gravar no Google Drive dele (X2).

1. No Google Cloud, crie um "ID do cliente OAuth" do tipo "App para computador" com a API do Google Drive ativada.
2. `GOOGLE_DRIVE_CLIENT_ID=... GOOGLE_DRIVE_CLIENT_SECRET=... python -m extrator drive-autorizar`
3. O navegador abre a tela de consentimento do Google; ao aceitar, o terminal mostra o refresh token.
4. Guarde-o como segredo GOOGLE_DRIVE_REFRESH_TOKEN no GitHub (Settings → Secrets → Actions) e no .env local.
   Não cole o token em chat, issue nem arquivo do repositório.
Escopo mínimo: drive.file (o extrator só enxerga os arquivos e pastas que ele mesmo criou ou que você abrir com ele).
"""
from __future__ import annotations

import http.server
import json
import os
import secrets
import threading
import urllib.parse
import urllib.request
import webbrowser

ESCOPO = "https://www.googleapis.com/auth/drive.file"


def autorizar() -> int:
    cliente = os.environ.get("GOOGLE_DRIVE_CLIENT_ID")
    segredo = os.environ.get("GOOGLE_DRIVE_CLIENT_SECRET")
    if not cliente or not segredo:
        print("defina GOOGLE_DRIVE_CLIENT_ID e GOOGLE_DRIVE_CLIENT_SECRET (cliente OAuth do tipo App para computador)")
        return 2
    estado = secrets.token_urlsafe(16)
    recebido: dict = {}

    class Retorno(http.server.BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802 - nome da API do http.server
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            if q.get("state", [""])[0] == estado:
                recebido["code"] = q.get("code", [""])[0]
            self.send_response(200)
            self.send_header("content-type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write("Pode fechar esta aba e voltar ao terminal.".encode("utf-8"))

        def log_message(self, *a):
            pass

    srv = http.server.HTTPServer(("127.0.0.1", 0), Retorno)
    volta = f"http://127.0.0.1:{srv.server_port}/"
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode({
        "client_id": cliente, "redirect_uri": volta, "response_type": "code", "scope": ESCOPO,
        "access_type": "offline", "prompt": "consent", "state": estado,
    })
    t = threading.Thread(target=srv.handle_request, daemon=True)
    t.start()
    print("abra no navegador (se não abrir sozinho):\n" + url)
    webbrowser.open(url)
    t.join(timeout=300)
    srv.server_close()
    if not recebido.get("code"):
        print("sem resposta do Google em 5 minutos")
        return 1
    corpo = urllib.parse.urlencode({"code": recebido["code"], "client_id": cliente, "client_secret": segredo, "redirect_uri": volta, "grant_type": "authorization_code"}).encode()
    with urllib.request.urlopen(urllib.request.Request("https://oauth2.googleapis.com/token", data=corpo, method="POST"), timeout=60) as r:
        j = json.loads(r.read().decode("utf-8"))
    if not j.get("refresh_token"):
        print("o Google não devolveu refresh token; revogue o acesso do app na sua conta e rode de novo")
        return 1
    print("\nrefresh token (guarde como segredo GOOGLE_DRIVE_REFRESH_TOKEN; não cole em chat nem em arquivo):\n" + j["refresh_token"])
    return 0
