# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Fila do painel admin (X3): chaves do painel no rodízio, status de cada pedido e uso devolvido, sem vazar chave."""
import io
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from extrator import painel  # noqa: E402

CHAVE = "gsk_" + "p" * 40 + "PAIN"


class Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class TestPainel(unittest.TestCase):
    def test_roda_a_fila_e_devolve_status_e_uso(self):
        enviados = []

        def abrir(req, timeout):
            corpo = json.loads(req.data.decode())
            enviados.append(corpo)
            if corpo["action"] == "apiExtratorFila":
                return Resp(json.dumps({"success": True, "pedidos": [{"id": 7, "colecao": "normas", "urls": ["https://www.gov.br/x"], "limite": 3}, {"id": 8, "colecao": "literatura", "urls": [], "limite": 50}], "chaves": [{"id": "uuid-1", "provedor": "groq", "chave": CHAVE}]}).encode())
            if corpo["action"] == "apiExtratorEstado" and "/models" in getattr(req, "full_url", ""):
                return Resp(b"{}")
            return Resp(json.dumps({"success": True}).encode())

        rodados = []

        def coletar(pedido, rodizio):
            rodados.append(pedido)
            k = next(c for c in rodizio.chaves if c.ref == "uuid-1")
            k.chamadas, k.tokens = 2, 300
            if pedido["colecao"] == "literatura":
                raise ValueError("site fora")
            return {"ok": 1, "pulados": 0, "bloqueados": 0, "erros": 0}

        linhas = []
        env = {"EXTRATOR_TOKEN": "t" * 40, "EXTRATOR_API": "https://api.test/", "GROQ_API_KEYS": ""}
        orig = painel.ch.listar_modelos
        painel.ch.listar_modelos = lambda prov, chaves, env=None, abrir=None: {"groq": ["llama-3.3-70b-versatile"]}
        try:
            r = painel.rodar(env=env, abrir=abrir, coletar=coletar, saida=linhas.append)
        finally:
            painel.ch.listar_modelos = orig
        self.assertEqual(r, {"pedidos": 2, "ok": 1, "falhas": 1})
        self.assertEqual(rodados[0], {"colecao": "normas", "limite": 3, "urls": ["https://www.gov.br/x"]})
        resultados = [e["args"][1] for e in enviados if e["action"] == "apiExtratorResultado"]
        self.assertEqual([(x["id"], x["status"]) for x in resultados], [(7, "concluido"), (8, "falhou")])
        self.assertIn("site fora", resultados[1]["resultado"]["mensagem"])
        estado = next(e["args"][1] for e in enviados if e["action"] == "apiExtratorEstado")
        self.assertEqual(estado["uso"], [{"id": "uuid-1", "chamadas": 2, "tokens": 300, "erros": 0}])
        self.assertEqual(estado["modelos"], {"groq": ["llama-3.3-70b-versatile"]})
        self.assertFalse(any(CHAVE in l for l in linhas), "chave nunca aparece no log (fora do Actions)")

    def test_sem_token_nao_chama_a_api(self):
        r = painel.rodar(env={}, abrir=lambda *a, **k: self.fail("não devia chamar"), saida=lambda *_: None)
        self.assertEqual(r["pedidos"], 0)

    def test_no_actions_cada_chave_e_mascarada(self):
        import os
        linhas = []
        os.environ["GITHUB_ACTIONS"] = "true"
        try:
            painel.mascarar_no_actions([{"chave": CHAVE}], linhas.append)
        finally:
            del os.environ["GITHUB_ACTIONS"]
        self.assertEqual(linhas, [f"::add-mask::{CHAVE}"])


if __name__ == "__main__":
    unittest.main()
