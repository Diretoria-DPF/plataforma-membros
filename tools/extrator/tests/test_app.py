# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Aplicativo local (extrator/app.py): cofre, chaves nunca devolvidas, token e Host exigidos, pedido saneado, nuvem."""
import io
import json
import sys
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from extrator import app  # noqa: E402

CHAVE = "gsk_" + "s" * 40 + "WXYZ"


class CofreFalso:
    def __init__(self):
        self.d = {}

    def get_password(self, s, u):
        return self.d.get((s, u))

    def set_password(self, s, u, v):
        self.d[(s, u)] = v

    def delete_password(self, s, u):
        self.d.pop((s, u))


class Resp(io.BytesIO):
    status = 200

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class TestCofreEChaves(unittest.TestCase):
    def setUp(self):
        self.cofre = app.Cofre(CofreFalso())

    def test_guarda_e_mostra_so_o_final(self):
        r = app.salvar_chave(self.cofre, "GROQ_API_KEYS", CHAVE)
        self.assertEqual(r["mostra"], "…WXYZ")
        tudo = json.dumps(app.estado_chaves(self.cofre))
        self.assertNotIn(CHAVE, tudo)
        groq = next(s for s in app.estado_chaves(self.cofre) if s["id"] == "groq")
        self.assertTrue(groq["pronto"])
        self.assertEqual(self.cofre.ambiente()["GROQ_API_KEYS"], CHAVE)

    def test_campo_desconhecido_e_apagar(self):
        with self.assertRaises(ValueError):
            app.salvar_chave(self.cofre, "PATH", "x")
        app.salvar_chave(self.cofre, "GROQ_API_KEYS", CHAVE)
        self.assertTrue(app.salvar_chave(self.cofre, "GROQ_API_KEYS", "")["apagado"])
        self.assertNotIn("GROQ_API_KEYS", self.cofre.ambiente())

    def test_testar_conexao_sem_vazar(self):
        app.salvar_chave(self.cofre, "GROQ_API_KEYS", CHAVE)
        visto = {}

        def abrir(req, timeout):
            visto["auth"] = req.get_header("Authorization")
            visto["ua"] = req.get_header("User-agent")
            return Resp(b"{}")
        r = app.testar(self.cofre, "groq", abrir=abrir)
        self.assertTrue(r["ok"])
        self.assertEqual(visto["auth"], f"Bearer {CHAVE}")
        self.assertNotIn("LAIFT", visto["ua"])
        self.assertNotIn(CHAVE, r["msg"])

        def recusa(req, timeout):
            raise urllib.error.HTTPError(req.full_url, 401, "x", {}, None)
        self.assertIn("recusada", app.testar(self.cofre, "groq", abrir=recusa)["msg"])

    def test_nuvem_dispara_o_workflow(self):
        app.salvar_chave(self.cofre, "GITHUB_TOKEN", "github_pat_" + "a" * 30)
        visto = {}

        def abrir(req, timeout):
            visto["url"] = req.full_url
            visto["corpo"] = json.loads(req.data)
            return Resp(b"")
        app.disparar_nuvem(self.cofre, {"colecao": "normas", "urls": ["https://a.b/c"], "limite": 9999}, abrir=abrir)
        self.assertTrue(visto["url"].endswith("/actions/workflows/extrator.yml/dispatches"))
        self.assertEqual(visto["corpo"]["inputs"]["limite"], "500")
        self.assertEqual(visto["corpo"]["ref"], "main")


class TestExecucao(unittest.TestCase):
    def test_pedido_saneado_e_progresso(self):
        cofre = app.Cofre(CofreFalso())
        app.salvar_chave(cofre, "GROQ_API_KEYS", CHAVE)
        visto = {}

        class Proc:
            stdout = iter(["  ok: Norma A (https://a)\n", "  erro em https://b: X\n", "  robots.txt: proibido\n"])

            def wait(self):
                return 0

        def popen(cmd, **kw):
            visto["cmd"] = cmd
            visto["env"] = kw["env"]
            return Proc()
        ex = app.Execucoes()
        with self.assertRaises(ValueError):
            ex.iniciar({"colecao": "../../etc"}, cofre, popen=popen)
        eid = ex.iniciar({"colecao": "normas", "urls": ["https://a", "javascript:x", "https://b", "https://c"], "limite": 3}, cofre, popen=popen)
        for _ in range(50):
            r = ex.ver(eid)
            if r["fim"]:
                break
            threading.Event().wait(0.02)
        self.assertEqual((r["ok"], r["erros"], r["bloqueados"], r["total"], r["codigo"]), (1, 1, 1, 3, 0))
        self.assertEqual(r["pedido"]["urls"], ["https://a", "https://b", "https://c"])
        self.assertEqual(visto["env"]["GROQ_API_KEYS"], CHAVE)
        self.assertEqual(visto["cmd"][1:4], ["-m", "extrator", "coletar"])


class TestServidor(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv, cls.token = app.criar_servidor(0, cofre=app.Cofre(CofreFalso()), token="tok-de-teste")
        cls.porta = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def pedir(self, caminho, token=None, host=None, corpo=None):
        req = urllib.request.Request(f"http://127.0.0.1:{self.porta}{caminho}", data=json.dumps(corpo).encode() if corpo else None)
        if token:
            req.add_header("X-Laift-Token", token)
        if host:
            req.add_header("Host", host)
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)

    def test_pagina_com_csp_e_api_com_token(self):
        st, corpo, cab = self.pedir("/")
        self.assertEqual(st, 200)
        self.assertIn("script-src 'self'", cab["content-security-policy"])
        self.assertIn(b"Extrator LAIFT", corpo)
        self.assertEqual(self.pedir("/api/estado")[0], 401)
        self.assertEqual(self.pedir("/api/estado", token="errado")[0], 401)
        st, corpo, _ = self.pedir("/api/estado", token="tok-de-teste")
        self.assertEqual(st, 200)
        self.assertIn("chaves", json.loads(corpo))

    def test_host_estranho_recusado_e_sem_sair_da_pasta(self):
        self.assertEqual(self.pedir("/", host="evil.example")[0], 403)
        self.assertEqual(self.pedir("/../app.py")[0], 404)
        self.assertEqual(self.pedir("/%2e%2e/app.py")[0], 404)


if __name__ == "__main__":
    unittest.main()
