# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Agente navegador (X5): só links do mesmo domínio, a IA só escolhe entre os oferecidos, profundidade e limite."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from extrator import agente as ag  # noqa: E402
from extrator.rede import Buscador, Ritmo  # noqa: E402


class TestRegras(unittest.TestCase):
    def test_candidatos_so_do_dominio_sem_lixo(self):
        links = [{"url": "https://www.gov.br/anvisa/a#topo", "texto": "A"}, {"url": "https://gov.br/anvisa/a", "texto": "A de novo"},
                 {"url": "https://evil.example/x", "texto": "fora"}, {"url": "https://www.gov.br/login", "texto": "Entrar"},
                 {"url": "https://www.gov.br/x.zip", "texto": "zip"}, {"url": "javascript:alert(1)", "texto": "js"},
                 {"url": "https://servicos.gov.br/b", "texto": "subdomínio"}, {"url": "https://www.gov.br/busca?q=x", "texto": "busca"}]
        c = ag.candidatos(links, {"gov.br"}, set())
        self.assertEqual([x["url"] for x in c], ["https://www.gov.br/anvisa/a", "https://gov.br/anvisa/a", "https://servicos.gov.br/b"])

    def test_ia_so_escolhe_entre_os_oferecidos(self):
        class R:
            def chat(self, msgs, **k):
                return {"conteudo": json.dumps({"links": ["https://evil.example/x", "https://gov.br/b", "https://gov.br/b"]})}
        op = [{"url": "https://gov.br/a", "texto": "a"}, {"url": "https://gov.br/b", "texto": "b"}]
        self.assertEqual(ag.escolher(R(), {"nome": "normas", "campos": []}, "t", op, 3), ["https://gov.br/b"])

        class Quebrada:
            def chat(self, msgs, **k):
                raise RuntimeError("sem cota")
        self.assertEqual(ag.escolher(Quebrada(), {"nome": "normas"}, "t", op, 1), ["https://gov.br/a"])


class TestColetaComAgente(unittest.TestCase):
    def test_segue_links_ate_a_profundidade_e_o_limite(self):
        from extrator import cli

        paginas = {
            "https://site.test/inicio": ["https://site.test/a", "https://site.test/b", "https://outro.test/c"],
            "https://site.test/a": ["https://site.test/a1"],
            "https://site.test/b": [],
            "https://site.test/a1": ["https://site.test/a2"],
        }
        visitadas = []

        def baixar(url, cab, corpo):
            if url.endswith("/robots.txt"):
                return 404, {}, b""
            visitadas.append(url)
            links = "".join(f'<a href="{u}">{u}</a>' for u in paginas.get(url, []))
            texto = f"Página {url} com conteúdo de norma sanitária relevante para a coleção. " * 5
            return 200, {"content-type": "text/html"}, f"<html><title>{url}</title><body><main>{texto}{links}</main></body></html>".encode()

        class R:
            def chat(self, msgs, **k):
                if "Links oferecidos" in msgs[-1]["content"]:
                    ofertas = [l.split(" | ")[0][2:] for l in msgs[-1]["content"].split("\n") if l.startswith("- ")]
                    return {"conteudo": json.dumps({"links": ofertas})}
                return {"conteudo": json.dumps({"nome": "Norma", "etiquetas": ["x"], "campos": {"titulo": {"valor": "Norma", "trecho": "norma"}}, "resumo": ""}), "modelo": "m", "chave": "k"}

            def uso(self):
                return []

        with tempfile.TemporaryDirectory() as d:
            os.environ["EXTRATOR_DADOS"] = str(Path(d) / "coletas")
            try:
                bus = Buscador(Path(d) / "cache", baixar=baixar, ritmo=Ritmo(agora=lambda: 0.0, dormir=lambda s: None))
                r = cli.coletar({"colecao": "normas", "urls": ["https://site.test/inicio"], "agente": True, "profundidade": 2, "limite": 4},
                                buscador=bus, rodizio=R(), saida=lambda *a: None)
            finally:
                del os.environ["EXTRATOR_DADOS"]
        paginas_lidas = [u for u in visitadas if not u.endswith("robots.txt")]
        self.assertEqual(paginas_lidas, ["https://site.test/inicio", "https://site.test/a", "https://site.test/b", "https://site.test/a1"])
        self.assertNotIn("https://outro.test/c", visitadas)  # outro domínio
        self.assertNotIn("https://site.test/a2", visitadas)  # passou da profundidade 2
        self.assertEqual(r["ok"], 4)


if __name__ == "__main__":
    unittest.main()
