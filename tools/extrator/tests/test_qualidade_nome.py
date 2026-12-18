# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Qualidade do material coletado: nome-placeholder ('None', 'null'...) não vira trecho 'None (fonte)'."""
import json
import unittest

from extrator.estruturar import validar
from extrator.promover import nome_do_item, trecho_do_item

COL = {"nome": "substancias", "campos": [{"nome": "nome"}, {"nome": "descricao"}]}


class NomePlaceholderNaEstruturacao(unittest.TestCase):
    def test_nome_placeholder_cai_para_campo(self):
        bruto = json.dumps({"nome": "None", "campos": {"nome": {"valor": "serotonina", "trecho": "serotonin"}}, "resumo": "amina"})
        v = validar(bruto, COL, "serotonina serotonin amina", titulo="")
        self.assertTrue(v["ok"], v)
        self.assertEqual(v["item"]["nome"], "serotonina")

    def test_nome_bom_passa_intacto(self):
        v = validar(json.dumps({"nome": "Serotonina", "campos": {}}), COL, "Serotonina", "")
        self.assertTrue(v["ok"], v)
        self.assertEqual(v["item"]["nome"], "Serotonina")

    def test_placeholder_sem_fallback_eh_sem_nome(self):
        v = validar(json.dumps({"nome": "null", "campos": {}, "resumo": ""}), COL, "texto qualquer", titulo="")
        self.assertFalse(v["ok"])
        self.assertEqual(v["motivo"], "sem nome")

    def test_titulo_placeholder_nao_vira_nome(self):
        v = validar(json.dumps({"campos": {}, "resumo": ""}), COL, "texto", titulo="None")
        self.assertFalse(v["ok"])
        self.assertEqual(v["motivo"], "sem nome")


class NomePlaceholderNaPromocao(unittest.TestCase):
    def test_nome_do_item_cai_para_campo(self):
        self.assertEqual(nome_do_item({"nome": "None", "campos": {"nome": {"valor": "serotonina"}}}), "serotonina")

    def test_nome_do_item_vazio_quando_nada_serve(self):
        self.assertEqual(nome_do_item({"nome": "None", "campos": {}}), "")

    def test_trecho_nao_comeca_com_None(self):
        item = {"nome": "None", "campos": {"nome": {"valor": "serotonina", "trecho": "x"}}, "url": "https://e.test", "licenca": "CC0"}
        t = trecho_do_item(item, "chebi")
        self.assertFalse(t.startswith("None"))
        self.assertTrue(t.startswith("serotonina"))


if __name__ == "__main__":
    unittest.main()
