import json
import pathlib
import unittest

import tempos

ROTEIROS = pathlib.Path(__file__).resolve().parent.parent / "roteiros"


class TemposTest(unittest.TestCase):
    def test_nao_acelera_quando_cabe(self):
        self.assertEqual(tempos.fator_de_aceleracao([5.0] * 6), 1.0)

    def test_aceleracao_tem_teto(self):
        self.assertEqual(tempos.fator_de_aceleracao([20.0] * 6), tempos.ACELERACAO_MAXIMA)

    def test_legendas_cobrem_a_fala_sem_buraco(self):
        saida = tempos.dividir_legendas(["aa", "bbbbbb"], 1.0, 4.0)
        self.assertEqual([(l["ini"], l["fim"]) for l in saida], [(1.0, 2.0), (2.0, 5.0)])

    def test_cenas_sao_contiguas_e_srt_numerado(self):
        cena = {"visual": "v", "titulo": "t", "destaques": [], "legenda": ["oi"]}
        linha = tempos.linha_do_tempo([cena, cena], [2.0, 3.0])
        self.assertEqual(linha[0]["fim"], linha[1]["ini"])
        self.assertTrue(tempos.para_srt(linha).startswith("1\n00:00:00,175 --> "))

    def test_roteiros_tem_os_campos_obrigatorios(self):
        for arquivo in ROTEIROS.glob("*.json"):
            roteiro = json.loads(arquivo.read_text(encoding="utf-8"))
            for cena in roteiro["cenas"]:
                for campo in ("visual", "titulo", "destaques", "fala", "legenda"):
                    self.assertIn(campo, cena, f"{arquivo.name}: falta {campo}")
            self.assertIn("inteligência artificial", roteiro["publicacao"])
            for campo in ("slug", "selo", "rodape", "voz_do_video"):
                self.assertIn(campo, roteiro, f"{arquivo.name}: falta {campo}")
            self.assertEqual(roteiro["slug"], arquivo.stem)

    def test_roteiro_atual_existe(self):
        nome = (ROTEIROS.parent / "roteiro-atual.txt").read_text(encoding="utf-8").strip()
        self.assertTrue((ROTEIROS / f"{nome}.json").exists())


if __name__ == "__main__":
    unittest.main()
