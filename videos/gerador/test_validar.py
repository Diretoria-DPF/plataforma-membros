import pathlib
import unittest

import validar

RAIZ = pathlib.Path(__file__).resolve().parents[1]
BASE = {"slug": "teste", "selo": "T", "rodape": "r", "voz_do_video": ["kokoro-dora"],
        "publicacao": "Narração gerada por inteligência artificial.",
        "cenas": [{"visual": "marca", "titulo": "t", "destaques": [], "fala": "Olá, mundo.", "legenda": ["Olá"]}]}


class Validar(unittest.TestCase):
    def test_ok(self):
        self.assertEqual(validar.validar(BASE, RAIZ)[0], [])

    def test_rascunho_bloqueia(self):
        r = dict(BASE, status="rascunho")
        self.assertTrue(validar.validar(r, RAIZ)[0])
        self.assertEqual(validar.validar(r, RAIZ, True)[0], [])

    def test_dependencia_bloqueia(self):
        self.assertTrue(validar.validar(dict(BASE, depende_de=["x"]), RAIZ)[0])

    def test_exclusividade(self):
        c = dict(BASE["cenas"][0], fala="O melhor atlas.")
        self.assertTrue(validar.validar(dict(BASE, cenas=[c]), RAIZ)[0])

    def test_aviso_ia(self):
        self.assertTrue(validar.validar(dict(BASE, publicacao="oi"), RAIZ)[0])


if __name__ == "__main__":
    unittest.main()
