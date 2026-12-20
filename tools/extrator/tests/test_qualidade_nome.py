# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Qualidade do material coletado: nome-placeholder ('None', 'null'...) não vira trecho 'None (fonte)'."""
import json
import unittest

from extrator.estruturar import validar
from extrator.promover import nome_do_item, pode_promover, trecho_do_item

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

    def test_objeto_no_lugar_do_nome(self):
        n = "{'valor': 'Tyrosine 3-monooxygenase', 'trecho': '\"fullName\":{\"value\":\"x\"}'}"
        self.assertEqual(nome_do_item({"nome": n, "campos": {}}), "Tyrosine 3-monooxygenase")
        self.assertEqual(nome_do_item({"nome": {"valor": "Histamina"}, "campos": {}}), "Histamina")

    def test_codigo_da_base_cai_para_o_campo(self):
        for codigo in ("P28223", "P08913", "CHEBI:18243", "R-HSA-112315"):
            self.assertEqual(nome_do_item({"nome": codigo, "campos": {"nome": {"valor": "Nome real"}}}), "Nome real", codigo)

    def test_nome_comum_nao_parece_codigo(self):
        for nome in ("GABA", "Dopamina", "serotonina", "Relação Nacional de Medicamentos Essenciais (Rename)"):
            self.assertEqual(nome_do_item({"nome": nome, "campos": {}}), nome)

    def test_nome_oficial_da_fonte_vence_traducao_errada(self):
        campos = {"nome": {"valor": "Natrium channel", "trecho": '"fullName":{"value":"Sodium channel protein type 8 subunit alpha"}'}}
        item = {"nome": "Natrium channel", "campos": campos, "licenca": "CC BY 4.0", "url": "https://e.test"}
        self.assertEqual(nome_do_item(item), "Sodium channel protein type 8 subunit alpha")
        self.assertNotIn("Natrium", trecho_do_item(item, "uniprot"))

    def test_titulo_de_pagina_tecnica_nao_vira_nome(self):
        self.assertEqual(nome_do_item({"nome": "CHEBI:1", "campos": {"nome": {"valor": "Compound Detail Api – Django REST framework"}}}), "")

    def test_nome_conferido_a_mao(self):
        self.assertEqual(nome_do_item({"nome": "CHEBI:16865", "campos": {}, "url": "https://e.test/compound/CHEBI:16865/"}), "Ácido gama-aminobutírico (GABA)")

    def test_pagina_tecnica_sem_conteudo_nao_vai_para_a_guia(self):
        t = "Compound Detail Api – Django REST framework"
        item = {"uso": "publicavel", "licenca": "CC BY 4.0", "campos": {"nome": {"valor": t, "trecho": t}}}
        self.assertFalse(pode_promover(item))
        self.assertTrue(pode_promover({**item, "campos": {"nome": {"valor": "Glicina", "trecho": "glycine"}}}))

    def test_campo_sem_apoio_na_fonte_fica_fora(self):
        item = {"nome": "X", "campos": {"funcao": {"valor": "neurotransmissor", "trecho": "Nenhuma função específica é mencionada no texto fornecido."}}, "licenca": "CC0", "url": ""}
        self.assertNotIn("neurotransmissor", trecho_do_item(item, "chebi"))


if __name__ == "__main__":
    unittest.main()
