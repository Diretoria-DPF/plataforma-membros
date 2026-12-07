"""Testes das regras puras da conversao de nervos (sem Blender): python -m unittest."""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import nervos_curvas as nc  # noqa: E402

RELACOES = os.path.join(os.path.dirname(__file__), "..", "..", "..", "docs", "atlas-conteudo", "nervos", "relacoes.json")


class NomesTest(unittest.TestCase):
    def test_normalizar(self):
        self.assertEqual(nc.normalizar_nome("Median nerve.L (curva)"), "median nerve")
        self.assertEqual(nc.normalizar_nome("Vagus  nerve_r"), "vagus nerve")

    def test_parece_nervo(self):
        for n in ("Sciatic nerve.l", "Brachial plexus", "Superior cervical ganglion.r", "Ansa cervicalis", "Sympathetic trunk.l"):
            self.assertTrue(nc.parece_nervo(n), n)
        for n in ("Femur", "Aorta", "Artery accompanying sciatic nerve", "Vein of nerve", "Nucleus of vagus nerve", "Nerve label"):
            self.assertFalse(nc.deve_converter(n), n)

    def test_relacoes_incluem_nome_sem_palavra_chave(self):
        self.assertFalse(nc.deve_converter("Cauda"))
        self.assertTrue(nc.deve_converter("Cauda", {"cauda"}))


class SelecaoTest(unittest.TestCase):
    def test_so_curvas_sem_malha_homonima(self):
        objs = [
            ("Median nerve.l", "CURVE"),
            ("Median nerve.r", "CURVE"),
            ("Cochlear nerve.l", "CURVE"),
            ("Cochlear nerve.l", "MESH"),  # nome repetido nao existe no Blender; simula malha homonima
            ("Radial nerve.l", "MESH"),
            ("Aorta", "CURVE"),
            ("Ulnar nerve.l (curva)", "CURVE"),
        ]
        self.assertEqual(nc.selecionar_curvas(objs), ["Median nerve.l", "Median nerve.r"])


class OrcamentoTest(unittest.TestCase):
    def test_triangulos(self):
        self.assertEqual(nc.triangulos_da_curva(11, 2, 0), 10 * 2 * 4 * 2)

    def test_escolhe_maior_resolucao_que_cabe(self):
        pts = [20] * 155
        r3 = sum(nc.triangulos_da_curva(p, 3) for p in pts)
        self.assertEqual(nc.escolher_resolucao_u(pts, teto=r3), 3)
        self.assertEqual(nc.escolher_resolucao_u(pts, teto=r3 - 1), 2)
        self.assertEqual(nc.escolher_resolucao_u(pts, teto=1), 1)

    def test_cenario_tipico_cabe(self):
        # 155 curvas x ~40 pontos: deve caber no teto de triangulos e em ~2 MiB estimados.
        pts = [40] * 155
        res = nc.escolher_resolucao_u(pts)
        total = sum(nc.triangulos_da_curva(p, res) for p in pts)
        self.assertLessEqual(total, nc.NERVOS_MAX_TRIANGULOS)
        self.assertLess(nc.estimar_bytes(total), 2 * 1024 * 1024)

    def test_bevel_minimo_para_curva_fina(self):
        self.assertEqual(nc.parametros_bevel(0, False)["bevel_depth"], nc.NERVO_RAIO_M)
        # espessura propria menor que o minimo: engrossa
        self.assertEqual(nc.parametros_bevel(0.0005, False)["bevel_depth"], nc.NERVO_RAIO_M)
        self.assertIsNone(nc.parametros_bevel(0.01, False))
        # perfil de bevel: vale o raio do perfil; afinamento por ponto reduz o raio efetivo
        self.assertIsNone(nc.parametros_bevel(0, True, raio_perfil=0.01))
        self.assertEqual(nc.parametros_bevel(0, True, raio_perfil=0.001)["bevel_mode"], "ROUND")
        self.assertIsNotNone(nc.parametros_bevel(0.003, False, raio_pontos=0.3))


class CoberturaTest(unittest.TestCase):
    def test_cobertura_com_relacoes_reais(self):
        with open(RELACOES, encoding="utf-8") as f:
            nos = json.load(f)["nos"]
        alvo = next(n for n in nos if n["nivel"] == "nervo" and n.get("nome_en"))
        cob = nc.cobertura_relacoes([alvo["nome_en"].title() + ".l", "Nome inventado nerve"], nos)
        self.assertIn(alvo["id"], cob["com_3d"])
        self.assertIn("nome inventado nerve", cob["convertidos_fora_das_relacoes"])
        self.assertTrue(len(cob["sem_3d"]) > 0)

    def test_cobertura_ignora_algarismo_romano_e_artigo(self):
        nos = [
            {"id": "nc-06", "nivel": "par craniano", "nome_en": "abducens nerve"},
            {"id": "pb-x", "nivel": "ramo", "nome_en": "palmar branch of the median nerve"},
        ]
        r = nc.cobertura_relacoes(["Abducens nerve (VI).l", "Palmar branch of median nerve.r"], nos)
        self.assertEqual(r["com_3d"], ["nc-06", "pb-x"])
        self.assertEqual(r["convertidos_fora_das_relacoes"], [])


if __name__ == "__main__":
    unittest.main()
