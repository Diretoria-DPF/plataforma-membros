# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Destinos na nuvem (X2): plano de envio e restauro, limpeza por mês, assinatura do R2 e fluxo completo sem rede."""
import datetime as dt
import gzip
import hashlib
import io
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from extrator import destinos as dst  # noqa: E402
from extrator.armazenar import Base  # noqa: E402


class Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class Memoria:
    """Destino falso (mesma interface do R2 e do Drive), em memória."""

    def __init__(self, nome="r2"):
        self.nome = nome
        self.arqs: dict[str, bytes] = {}
        self.envios = 0

    def enviar(self, rel, dados):
        self.envios += 1
        self.arqs[rel] = dados

    def baixar(self, rel):
        return self.arqs.get(rel)

    def apagar(self, rel):
        self.arqs.pop(rel, None)


def item(n):
    return {"nome": f"item {n}", "etiquetas": ["t"], "campos": {}, "resumo": "", "url": f"https://x.test/{n}", "fonte": "f", "licenca": "CC0", "data": "2026-12-04", "status": "em_revisao", "ia": {}, "hash_conteudo": f"h{n}", "id": f"{n:016x}"}


class TestPlanos(unittest.TestCase):
    def test_envio_restauro_e_meses(self):
        loc = {"a/indice.json.gz": "1", "a/f/2026-12/lote-01.jsonl.gz": "2"}
        rem = {"a/indice.json.gz": "0", "a/f/2025-01/lote-01.jsonl.gz": "9", "../fora": "x"}
        self.assertEqual(dst.plano_envio(loc, rem), ["a/f/2026-12/lote-01.jsonl.gz", "a/indice.json.gz"])
        self.assertEqual(dst.plano_restauro(loc, rem), ["a/f/2025-01/lote-01.jsonl.gz"])  # caminho estranho nunca baixa
        caminhos = ["a/f/2025-11/lote-01.jsonl.gz", "a/f/2025-12/lote-01.jsonl.gz", "a/f/2026-12/lote-01.jsonl.gz", "a/indice.json.gz"]
        self.assertEqual(dst.meses_velhos(caminhos, 12, dt.date(2026, 12, 4)), ["a/f/2025-11/lote-01.jsonl.gz", "a/f/2025-12/lote-01.jsonl.gz"])


class TestR2(unittest.TestCase):
    def test_assinatura_sigv4_bate_com_o_exemplo_da_aws(self):
        # Exemplo "GET Object" da documentação do S3 (Signature Version 4), com o cabeçalho Range.
        r2 = dst.R2("x", "AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", "b",
                    agora=lambda: dt.datetime(2013, 5, 24, tzinfo=dt.timezone.utc))
        r2.host, r2.regiao = "examplebucket.s3.amazonaws.com", "us-east-1"
        cab = r2._assinar("GET", "/test.txt", b"", {"range": "bytes=0-9"})
        self.assertTrue(cab["authorization"].endswith("Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41"), cab["authorization"])
        self.assertIn("SignedHeaders=host;range;x-amz-content-sha256;x-amz-date", cab["authorization"])

    def test_pedidos_no_balde_com_prefixo_e_404_vira_none(self):
        vistos = []

        def abrir(req, timeout):
            vistos.append((req.get_method(), req.full_url))
            if req.get_method() == "GET":
                raise urllib.error.HTTPError(req.full_url, 404, "x", {}, None)
            return Resp(b"")

        r2 = dst.R2("conta", "k", "s", "balde", abrir=abrir)
        r2.enviar("lit/indice.json.gz", b"x")
        self.assertIsNone(r2.baixar("_manifesto.json"))
        self.assertEqual(vistos[0], ("PUT", "https://conta.r2.cloudflarestorage.com/balde/coletas/lit/indice.json.gz"))
        self.assertIsNone(dst.R2.do_ambiente({"R2_BUCKET": "b"}))  # sem credenciais: destino desligado


class TestFluxo(unittest.TestCase):
    def test_sincroniza_so_o_que_mudou_restaura_e_limpa(self):
        with tempfile.TemporaryDirectory() as t1, tempfile.TemporaryDirectory() as t2:
            raiz = Path(t1)
            b = Base(raiz, "lit")
            b.guardar([item(1), item(2)], "f", hoje=dt.date(2025, 10, 1))
            b.guardar([item(3)], "f", hoje=dt.date(2026, 12, 4))
            nuvem = Memoria()
            r = dst.sincronizar(raiz, [nuvem], saida=lambda *_: None)
            self.assertEqual(r["r2"]["enviados"], 3)  # 2 lotes + índice
            antes = nuvem.envios
            self.assertEqual(dst.sincronizar(raiz, [nuvem], saida=lambda *_: None)["r2"]["enviados"], 0)  # nada mudou
            self.assertEqual(nuvem.envios, antes)
            # gzip determinístico: regravar o mesmo conteúdo dá os mesmos bytes.
            lote = next(raiz.glob("lit/f/2026-12/lote-*.jsonl.gz"))
            h = hashlib.sha256(lote.read_bytes()).hexdigest()
            Base(raiz, "lit")._gravar_indice()
            self.assertEqual(hashlib.sha256(lote.read_bytes()).hexdigest(), h)
            self.assertEqual(dst.sincronizar(raiz, [nuvem], saida=lambda *_: None)["r2"]["enviados"], 0)
            # Máquina nova (Actions vazio): restaura tudo, com o hash conferido.
            vazio = Path(t2)
            self.assertEqual(dst.restaurar(vazio, [nuvem], saida=lambda *_: None)["restaurados"], 3)
            self.assertEqual(dst.arquivos_locais(vazio), dst.arquivos_locais(raiz))
            self.assertEqual(len(Base(vazio, "lit").indice), 3)
            # Sincronizar uma pasta vazia nunca apaga a nuvem.
            with tempfile.TemporaryDirectory() as t3:
                dst.sincronizar(Path(t3), [nuvem], saida=lambda *_: None)
            self.assertEqual(len(json.loads(nuvem.arqs[dst.MANIFESTO])["arquivos"]), 3)
            # Limpeza: o lote de 2025-10 sai daqui e da nuvem; o índice perde os itens dele.
            res = dst.limpar(raiz, [nuvem], 12, hoje=dt.date(2026, 12, 4), saida=lambda *_: None)
            self.assertEqual(res, {"local": 1, "r2": 1})
            self.assertEqual(sorted(Base(raiz, "lit").indice), [f"{3:016x}"])
            self.assertFalse(any("2025-10" in k for k in nuvem.arqs))
            # Arquivo corrompido na nuvem não é restaurado.
            with tempfile.TemporaryDirectory() as t4:
                rel = next(k for k in nuvem.arqs if k.endswith(".jsonl.gz"))
                nuvem.arqs[rel] = gzip.compress(b"outro")
                self.assertEqual(dst.restaurar(Path(t4), [nuvem], saida=lambda *_: None)["restaurados"], 1)  # só o índice


class TestDrive(unittest.TestCase):
    def test_cria_pasta_raiz_e_sobe_por_multipart_sem_vazar_token(self):
        pedidos = []

        def abrir(req, timeout):
            url, metodo = req.full_url, req.get_method()
            pedidos.append((metodo, url.split("?")[0]))
            if "oauth2" in url:
                return Resp(json.dumps({"access_token": "tok-123"}).encode())
            if metodo == "GET" and "/files?" in url:
                return Resp(json.dumps({"files": []}).encode())
            if metodo == "POST":
                return Resp(json.dumps({"id": f"id{len(pedidos)}"}).encode())
            return Resp(b"{}")

        d = dst.Drive("cli", "seg", "ref", abrir=abrir)
        d.enviar("lit/indice.json.gz", b"dados")
        self.assertEqual(pedidos[0][1], "https://oauth2.googleapis.com/token")
        subidas = [p for p in pedidos if "upload" in p[1]]
        self.assertEqual(len(subidas), 1)
        criadas = [p for p in pedidos if p == ("POST", "https://www.googleapis.com/drive/v3/files")]
        self.assertEqual(len(criadas), 2)  # "LAIFT coletas" e "lit"
        self.assertIsNone(dst.Drive.do_ambiente({"GOOGLE_DRIVE_CLIENT_ID": "x"}))


if __name__ == "__main__":
    unittest.main()
