# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Coleta concorrente, rodízio thread-safe com saúde por chave e menos desperdício de IA. Sem rede (tudo simulado)."""
import hashlib
import io
import json
import os
import tempfile
import threading
import time
import unittest
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from extrator import agente as ag
from extrator import chaves as ch
from extrator.estruturar import estruturar, montar_pedido, validar
from extrator.extrair import Conteudo
from extrator.rede import Buscador, Ritmo

PROV = {
    "a": {"nome": "A", "base": "https://a.test/v1", "env": "A_KEYS", "preferidos": ["m1", "m2"]},
    "b": {"nome": "B", "base": "https://b.test/v1", "env": "B_KEYS", "preferidos": ["x"]},
}
LONGA = "k" * 20  # rótulo da chave só mostra os 4 últimos caracteres quando a chave tem 20 ou mais
COL = {"nome": "normas", "campos": [{"nome": "titulo", "obrigatorio": True}, {"nome": "numero"}]}


class Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def ok(tokens=7):
    return Resp(json.dumps({"choices": [{"message": {"content": "{}"}}], "usage": {"total_tokens": tokens}}).encode())


def http(codigo, retry=None):
    return urllib.error.HTTPError("u", codigo, "x", {"retry-after": str(retry)} if retry is not None else {}, None)


def rodizio(abrir, env=None, **kw):
    env = env or {"A_KEYS": ",".join(LONGA + k for k in ("a1", "a2", "a3")), "B_KEYS": ",".join(LONGA + k for k in ("b1", "b2"))}
    return ch.Rodizio(ch.chaves_do_ambiente(PROV, env), PROV, env, abrir=abrir, **kw)


class TestRodizioConcorrente(unittest.TestCase):
    def test_quatro_threads_sem_perder_chamadas_e_uma_por_chave(self):
        lock, ativos, picos_por_chave, vistos = threading.Lock(), {}, [0], []

        def abrir(req, timeout):
            k = req.headers["Authorization"]
            with lock:
                ativos[k] = ativos.get(k, 0) + 1
                picos_por_chave[0] = max(picos_por_chave[0], ativos[k])
                vistos.append((req.full_url.split("/")[2], k))
            time.sleep(0.01)
            with lock:
                ativos[k] -= 1
            return ok()

        r = rodizio(abrir)
        with ThreadPoolExecutor(4) as ex:
            saidas = list(ex.map(lambda _: r.chat([]), range(60)))
        self.assertEqual(len(saidas), 60)
        print({u["chave"]: u["chamadas"] for u in r.uso()}, picos_por_chave)
        self.assertEqual(sum(u["chamadas"] for u in r.uso()), 60)
        self.assertEqual(sum(u["ok"] for u in r.uso()), 60)
        self.assertEqual(picos_por_chave[0], 1)  # nunca duas chamadas simultâneas na mesma chave
        self.assertEqual({v[0] for v in vistos}, {"a.test", "b.test"})  # os dois provedores trabalham
        self.assertTrue(all(c.em_voo == 0 for c in r.chaves))
        self.assertTrue(all(u["chamadas"] >= 8 for u in r.uso()))  # sem chave encostada

    def test_chave_esgotada_nao_bloqueia_as_outras(self):
        dormiu = []
        a1_chamadas = [0]

        def abrir(req, timeout):
            if req.headers["Authorization"].endswith("a1"):
                a1_chamadas[0] += 1
                raise http(429, retry=7200)  # limite diário: esgota o modelo e pausa a chave
            return ok()

        r = rodizio(abrir, dormir=lambda s: dormiu.append(s))
        t0 = time.monotonic()
        with ThreadPoolExecutor(4) as ex:
            saidas = list(ex.map(lambda _: r.chat([]), range(30)))
        self.assertLess(time.monotonic() - t0, 5)
        self.assertEqual(len(saidas), 30)
        self.assertEqual(dormiu, [])  # ninguém dormiu: sempre havia outra chave livre
        self.assertLessEqual(a1_chamadas[0], 2)  # a1 sai de cena logo (1 chamada, depois pausada)
        self.assertNotIn("a1", {s["chave"][-2:] for s in saidas[3:]})

    def test_pausa_longa_dorme_fora_do_lock(self):
        """Todas as chaves em pausa: a thread dorme sem segurar o lock (outra thread consegue ler o uso)."""
        relogio = [100.0]
        dormindo = threading.Event()
        liberar = threading.Event()

        def dormir(s):
            dormindo.set()
            liberar.wait(5)
            relogio[0] += 60

        seq = [http(429, retry=30), ok()]

        def abrir(req, timeout):
            x = seq.pop(0)
            if isinstance(x, Exception):
                raise x
            return x

        r = rodizio(abrir, env={"A_KEYS": LONGA + "a1"}, agora=lambda: relogio[0], dormir=dormir)
        out = []
        t = threading.Thread(target=lambda: out.append(r.chat([])))
        t.start()
        self.assertTrue(dormindo.wait(5))
        inicio = time.monotonic()
        r.uso()  # pega o lock: só passa se a thread dormindo o soltou
        self.assertLess(time.monotonic() - inicio, 1)
        liberar.set()
        t.join(5)
        self.assertEqual(len(out), 1)

    def test_saude_recente_prefere_quem_acerta_e_evitar_muda_o_provedor(self):
        seq = {"a1": [http(500), http(500)], }

        def abrir(req, timeout):
            k = req.headers["Authorization"][-2:]
            if seq.get(k):
                raise seq[k].pop(0)
            return ok()

        relogio = [0.0]
        r = rodizio(abrir, env={"A_KEYS": LONGA + "a1," + LONGA + "a2", "B_KEYS": LONGA + "b1"}, agora=lambda: relogio[0], dormir=lambda s: None)
        for _ in range(9):
            r.chat([])
            relogio[0] += 30  # pausas curtas passam
        uso = {u["chave"][-2:]: u for u in r.uso()}
        self.assertEqual(uso["a1"]["erros"], 1)  # errou uma vez, caiu na preferência e nunca mais foi a vez dela por erro repetido
        self.assertGreater(uso["a2"]["chamadas"], uso["a1"]["chamadas"])
        # evitar provedor: a tentativa seguinte vai para o outro provedor
        for _ in range(5):
            self.assertEqual(r.chat([], evitar_provedores={"a"})["provedor"], "b")
            self.assertEqual(r.chat([], evitar_provedores={"b"})["provedor"], "a")

    def test_relatorio_por_chave_e_por_provedor_sem_expor_chave(self):
        r = rodizio(lambda req, timeout: ok(tokens=5), env={"A_KEYS": "a" * 24 + "WXYZ", "B_KEYS": "b" * 24 + "1234"})
        for _ in range(4):
            r.chat([])
        por = r.uso_por_provedor()
        self.assertEqual(por["a"]["chamadas"], 2)
        self.assertEqual(por["b"]["tokens"], 10)
        self.assertEqual(set(por["a"]), {"chaves", "chamadas", "ok", "erros", "tokens", "tempo_medio_s"})
        texto = json.dumps(r.uso()) + json.dumps(por)
        self.assertNotIn("a" * 24, texto)
        self.assertIn("WXYZ", texto)  # só os 4 últimos
        soma = ch.mesclar_uso(r.uso(), r.uso())
        self.assertEqual(sum(u["chamadas"] for u in soma), 8)


class TestMenosDesperdicio(unittest.TestCase):
    def test_titulo_da_pagina_completa_obrigatorio_ausente(self):
        bruto = json.dumps({"nome": "", "campos": {}, "etiquetas": [], "resumo": "x"})
        self.assertFalse(validar(bruto, COL, "texto")["ok"])
        v = validar(bruto, COL, "texto", titulo="RDC ABC")
        self.assertTrue(v["ok"])
        self.assertEqual(v["item"]["nome"], "RDC ABC")
        self.assertEqual(v["item"]["campos"]["titulo"]["valor"], "RDC ABC")

    def test_prompt_reforca_obrigatorio(self):
        msgs = montar_pedido(COL, Conteudo("https://x.test", "texto", "Titulo", "corpo"))
        self.assertIn("titulo (OBRIGATÓRIO)", msgs[1]["content"])
        self.assertIn("título da página", msgs[0]["content"])

    def test_nova_tentativa_vai_para_outro_provedor_e_modelo(self):
        chamadas = []

        class R:
            def chat(self, msgs, **k):
                chamadas.append(k)
                if len(chamadas) == 1:
                    return {"conteudo": json.dumps({"nome": "N", "campos": {}}), "modelo": "m1", "chave": "a…1", "provedor": "a"}
                return {"conteudo": json.dumps({"nome": "N", "campos": {"titulo": {"valor": "T", "trecho": "T"}}}), "modelo": "x", "chave": "b…2", "provedor": "b"}

        item = estruturar(R(), COL, Conteudo("https://x.test", "texto", "", "corpo"))
        self.assertEqual(item["nome"], "N")
        self.assertEqual(chamadas[0], {})
        self.assertEqual(chamadas[1], {"evitar_provedores": {"a"}, "evitar_modelos": {"m1"}})


class TestAgendaConcorrente(unittest.TestCase):
    def test_adicionar_respeita_vistos_e_limite(self):
        a = ag.Agenda(["https://s.test/i"], {"nome": "n"}, profundidade=2, por_pagina=5, limite=3)
        a.proxima()
        self.assertEqual(a.adicionar(["https://s.test/a", "https://s.test/i", "https://s.test/b", "https://s.test/c"], 0), ["https://s.test/a", "https://s.test/b"])
        self.assertEqual([u for u, _ in a.fila], ["https://s.test/a", "https://s.test/b"])
        self.assertEqual(a.escolher_links(None, {}, Conteudo("u", "html", links=[{"url": "https://s.test/z", "texto": "z"}]), 0), [])  # teto atingido


def _texto(url: str) -> str:
    return f"Norma sanitaria oficial da pagina {url.rsplit('/', 1)[-1]} com texto suficiente para a coleta. " * 5


class TestColetaConcorrente(unittest.TestCase):
    URLS = [f"https://gov.test/p{c}" for c in "abcdefghijklmn"]

    def _rodar(self, trab, atraso=True):
        from extrator import cli

        picos = {"ia": 0, "agora": 0}
        lock = threading.Lock()

        class Falso:
            def chat(self, msgs, **k):
                with lock:
                    picos["agora"] += 1
                    picos["ia"] = max(picos["ia"], picos["agora"])
                url = msgs[1]["content"].split("URL: ")[1].split("\n")[0]
                if atraso:
                    time.sleep(0.03 - 0.002 * (ord(url[-1]) - ord("a")))  # termina fora de ordem
                with lock:
                    picos["agora"] -= 1
                nome = "Norma " + url[-1].upper()
                return {"conteudo": json.dumps({"nome": nome, "etiquetas": ["rdc"], "campos": {"titulo": {"valor": nome, "trecho": nome}}, "resumo": "Resumo."}),
                        "modelo": "m", "chave": "k", "provedor": "a"}

            def uso(self):
                return []

        def baixar(url, cab, corpo):
            if url.endswith("/robots.txt"):
                return 404, {}, b""
            return 200, {"content-type": "text/plain"}, _texto(url).encode()

        with tempfile.TemporaryDirectory() as d:
            os.environ["EXTRATOR_DADOS"] = str(Path(d) / "coletas")
            try:
                bus = Buscador(Path(d) / "cache", baixar=baixar, ritmo=Ritmo(agora=lambda: 0.0, dormir=lambda s: None))
                msgs = []
                r = cli.coletar({"colecao": "normas", "urls": self.URLS, "fonte": "gov-br"}, buscador=bus, rodizio=Falso(), saida=msgs.append, trabalhadores=trab)
                arqs = sorted((Path(d) / "coletas" / "normas").rglob("*.gz"))
                hashes = {str(a.relative_to(Path(d))).split("coletas")[1]: hashlib.sha256(a.read_bytes()).hexdigest() for a in arqs}
            finally:
                del os.environ["EXTRATOR_DADOS"]
        return r, hashes, msgs, picos["ia"]

    def test_lotes_identicos_com_1_e_com_4_trabalhadores(self):
        r1, h1, m1, pico1 = self._rodar(1)
        r4, h4, m4, pico4 = self._rodar(4)
        self.assertEqual((r1["ok"], r4["ok"]), (14, 14))
        self.assertEqual(pico1, 1)
        self.assertGreaterEqual(pico4, 2)  # de fato em paralelo
        self.assertTrue(h1)
        self.assertEqual(h1, h4)  # mesmos arquivos, mesmos bytes (gzip determinístico e hash por lote)
        self.assertEqual(m1, m4)  # e as mensagens saem na ordem do pedido

    def test_retomada_nao_chama_ia_de_novo(self):
        from extrator import cli

        chamadas = [0]

        class Falso:
            def chat(self, msgs, **k):
                chamadas[0] += 1
                return {"conteudo": json.dumps({"nome": "N", "campos": {"titulo": {"valor": "T", "trecho": "T"}}}), "modelo": "m", "chave": "k"}

        baixar = lambda url, cab, corpo: (404, {}, b"") if url.endswith("/robots.txt") else (200, {"content-type": "text/plain"}, _texto(url).encode())  # noqa: E731
        with tempfile.TemporaryDirectory() as d:
            os.environ["EXTRATOR_DADOS"] = str(Path(d) / "coletas")
            try:
                bus = Buscador(Path(d) / "cache", baixar=baixar, ritmo=Ritmo(agora=lambda: 0.0, dormir=lambda s: None))
                ped = {"colecao": "normas", "urls": self.URLS[:6], "fonte": "gov-br"}
                cli.coletar(ped, buscador=bus, rodizio=Falso(), saida=lambda *a: None, trabalhadores=3)
                antes = chamadas[0]
                r = cli.coletar(ped, buscador=bus, rodizio=Falso(), saida=lambda *a: None, trabalhadores=3)
            finally:
                del os.environ["EXTRATOR_DADOS"]
        self.assertEqual(chamadas[0], antes)
        self.assertEqual(r["pulados"], 6)

    def test_sem_cota_para_de_despachar_e_guarda_o_que_ja_veio(self):
        from extrator import cli

        class Falso:
            def chat(self, msgs, **k):
                if "pagina f" in msgs[1]["content"] or "/pf" in msgs[1]["content"]:
                    raise ch.LimiteEsgotado("sem cota")
                return {"conteudo": json.dumps({"nome": "N", "campos": {"titulo": {"valor": "T", "trecho": "T"}}}), "modelo": "m", "chave": "k"}

        baixar = lambda url, cab, corpo: (404, {}, b"") if url.endswith("/robots.txt") else (200, {"content-type": "text/plain"}, _texto(url).encode())  # noqa: E731
        with tempfile.TemporaryDirectory() as d:
            os.environ["EXTRATOR_DADOS"] = str(Path(d) / "coletas")
            try:
                bus = Buscador(Path(d) / "cache", baixar=baixar, ritmo=Ritmo(agora=lambda: 0.0, dormir=lambda s: None))
                msgs = []
                r = cli.coletar({"colecao": "normas", "urls": self.URLS, "fonte": "gov-br"}, buscador=bus, rodizio=Falso(), saida=msgs.append, trabalhadores=2)
            finally:
                del os.environ["EXTRATOR_DADOS"]
        self.assertGreaterEqual(r["ok"], 5)
        self.assertLess(r["ok"], 14)
        self.assertTrue(any("sem cota" in m for m in msgs))

    def test_trabalhadores_padrao(self):
        from extrator import cli

        class R:
            def __init__(self, n):
                self.n = n

            def ativas(self):
                return [0] * self.n

        self.assertEqual(cli.trabalhadores_padrao(R(9)), 6)
        self.assertEqual(cli.trabalhadores_padrao(R(3)), 3)
        self.assertEqual(cli.trabalhadores_padrao(R(0)), 1)
        self.assertEqual(cli.trabalhadores_padrao(object()), 1)


if __name__ == "__main__":
    unittest.main()
