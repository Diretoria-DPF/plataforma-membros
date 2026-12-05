# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Fluxos do n8n (X5): estrutura válida, só as ações do token do n8n, nenhum segredo no arquivo, n8n só em localhost."""
import json
import re
import unittest
from pathlib import Path

PASTA = Path(__file__).resolve().parent.parent / "n8n"


class TestFluxos(unittest.TestCase):
    def fluxos(self):
        return {p.name: json.loads(p.read_text(encoding="utf-8")) for p in sorted(PASTA.glob("*.json"))}

    def test_estrutura_e_ligacoes(self):
        fl = self.fluxos()
        self.assertEqual(sorted(fl), ["agenda-semanal.json", "pedido-de-coleta.json"])
        for nome, f in fl.items():
            nomes = {n["name"] for n in f["nodes"]}
            self.assertEqual(len(nomes), len(f["nodes"]), nome)
            self.assertTrue(all({"id", "name", "type", "typeVersion", "position", "parameters"} <= set(n) for n in f["nodes"]), nome)
            for origem, saidas in f["connections"].items():
                self.assertIn(origem, nomes)
                for lista in saidas["main"]:
                    for alvo in lista:
                        self.assertIn(alvo["node"], nomes, f"{nome}: {origem} → {alvo['node']}")
            self.assertFalse(f.get("active"), "importa desligado; o dono liga depois de conferir")

    def test_so_acoes_do_n8n_e_nenhum_segredo(self):
        for nome, f in self.fluxos().items():
            txt = json.dumps(f, ensure_ascii=False)
            acoes = set(re.findall(r"action: '(api\w+)'", txt))
            self.assertTrue(acoes and acoes <= {"apiExtratorN8nPedir", "apiExtratorN8nStatus"}, f"{nome}: {acoes}")
            self.assertIn("$env.EXTRATOR_N8N_TOKEN", txt)
            self.assertNotRegex(txt, r"(gsk_|sk-or-|AIza|ghp_|github_pat_)[A-Za-z0-9_]{10,}")
            for n in f["nodes"]:
                if n["type"] == "n8n-nodes-base.httpRequest":
                    url = n["parameters"]["url"]
                    self.assertTrue(url.startswith("={{ $env.EXTRATOR_API") or "api.github.com" in url, url)

    def test_compose_localhost_versao_fixa_e_env_fora_do_git(self):
        c = (PASTA / "docker-compose.yml").read_text(encoding="utf-8")
        self.assertRegex(c, r"image: docker\.n8n\.io/n8nio/n8n:\d+\.\d+\.\d+\n")
        self.assertIn('"127.0.0.1:5678:5678"', c)
        self.assertIn("env_file: .env", c)
        gi = (Path(__file__).resolve().parents[3] / ".gitignore").read_text(encoding="utf-8")
        self.assertRegex(gi, r"(?m)^\.env$|^\*\*/\.env$|^tools/extrator/n8n/\.env$")


if __name__ == "__main__":
    unittest.main()
