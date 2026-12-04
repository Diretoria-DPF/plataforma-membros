# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Promoção para a Guia (X4): só licença aberta, resumo da IA só aprovado, baldes, envio só do que mudou."""
import datetime as dt
import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from extrator import promover as pm  # noqa: E402
from extrator.armazenar import Base  # noqa: E402

COLECOES = {
    "substancias": {"modulos": ["lab", "farmaco", "toxico", "guia"]},
    "literatura": {"modulos": ["farmaco"]},
}


def item(i, **extra):
    base = {"id": f"{i:016x}", "nome": f"Item {i}", "etiquetas": [], "url": f"https://www.ebi.ac.uk/x/{i}", "licenca": "CC BY 4.0",
            "uso": "publicavel", "status": "em_revisao", "resumo": "Resumo escrito pela IA.", "data": "2026-12-04", "hash_conteudo": f"h{i}",
            "campos": {"definicao": {"valor": "analgésico", "trecho": "Paracetamol is an analgesic."}}}
    base.update(extra)
    return base


class TestRegras(unittest.TestCase):
    def test_licencas(self):
        for ok in ["CC BY 4.0", "CC0", "domínio público", "documento público", "CC-BY"]:
            self.assertTrue(pm.licenca_aberta(ok), ok)
        for nao in ["CC BY-NC 4.0", "CC BY-SA 4.0", "CC BY-NC-ND", "uso interno", "Todos os direitos reservados", "", "conforme o artigo"]:
            self.assertFalse(pm.licenca_aberta(nao), nao)
        art = item(1, licenca="conforme o artigo (filtrar CC BY/CC0 para publicar)", campos={"licenca_artigo": {"valor": "CC BY 4.0", "trecho": "x"}})
        self.assertTrue(pm.pode_promover(art))
        art["campos"]["licenca_artigo"]["valor"] = "CC BY-NC 4.0"
        self.assertFalse(pm.pode_promover(art))
        self.assertFalse(pm.pode_promover(item(2, uso="interno")))

    def test_url_publica_prefere_o_doi(self):
        self.assertEqual(pm.url_publica(item(1, campos={"doi": {"valor": "10.1021/acs.jcim.8b00653"}})), "https://doi.org/10.1021/acs.jcim.8b00653")
        self.assertEqual(pm.url_publica(item(1, campos={"doi": {"valor": "não sei"}})), "https://www.ebi.ac.uk/x/1")
        self.assertIsNone(pm.url_publica(item(1, url="http://inseguro.org")))

    def test_trecho_sem_resumo_da_ia_ate_aprovar(self):
        t = pm.trecho_do_item(item(1), "chebi")
        self.assertIn('definicao: analgésico ("Paracetamol is an analgesic.")', t)
        self.assertNotIn("Resumo escrito pela IA", t)
        self.assertIn("Resumo escrito pela IA", pm.trecho_do_item(item(1, status="aprovado"), "chebi"))
        self.assertIn("licença: CC BY 4.0; https://www.ebi.ac.uk/x/1", t)


class TestFluxo(unittest.TestCase):
    def test_baldes_pacotes_por_modulo_e_envio_so_do_que_mudou(self):
        with tempfile.TemporaryDirectory() as t:
            raiz = Path(t)
            b = Base(raiz, "substancias")
            b.guardar([item(1), item(2, licenca="CC BY-NC 4.0"), item(0x0100000000000003)], "chebi", hoje=dt.date(2026, 12, 4))
            enviados = []
            r = pm.promover(raiz, COLECOES, enviar=lambda p, tr: enviados.append((p, [x["id"] for x in tr], tr[0]["modulos"] if tr else None)), saida=lambda *_: None)
            self.assertEqual(r["trechos"], 2)  # o NC ficou de fora
            self.assertEqual(sorted(e[0] for e in enviados), ["substancias/chebi/00", "substancias/chebi/01"])
            self.assertEqual(enviados[0][2], ["lab", "farmaco", "toxico"])  # "guia" não é módulo da plataforma
            with gzip.open(raiz / "pacotes" / "farmaco.jsonl.gz", "rt") as f:
                self.assertEqual(len(f.readlines()), 2)
            # Nada mudou: nada é enviado.
            enviados.clear()
            self.assertEqual(pm.promover(raiz, COLECOES, enviar=lambda p, tr: enviados.append(p), saida=lambda *_: None)["enviados"], 0)
            # O item do balde 01 deixa de ser publicável: o balde vai vazio (sai da base da Guia).
            b.guardar([item(0x0100000000000003, uso="interno")], "chebi", hoje=dt.date(2026, 12, 5))
            enviados.clear()
            pm.promover(raiz, COLECOES, enviar=lambda p, tr: enviados.append((p, len(tr))), saida=lambda *_: None)
            self.assertEqual(enviados, [("substancias/chebi/01", 0)])
            self.assertNotIn("substancias/chebi/01", json.loads((raiz / ".promovidos.json").read_text()))


if __name__ == "__main__":
    unittest.main()
