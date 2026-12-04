# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""Testes do extrator (X1), sem rede: provedores e sites simulados. Rodar: cd tools/extrator && python -m unittest -v"""
import gzip
import io
import json
import os
import tempfile
import unittest
import urllib.error
from datetime import date
from pathlib import Path

from extrator import chaves as ch
from extrator.armazenar import Base, compactar, expandir, id_estavel
from extrator.estruturar import numeros_fora, validar
from extrator.extrair import de_html, de_resposta
from extrator.rede import Bloqueado, Buscador, Ritmo, estado_throttling

PROV = {
    "a": {"nome": "A", "base": "https://a.test/v1", "env": "A_KEYS", "preferidos": ["m1", "m2"]},
    "b": {"nome": "B", "base": "https://b.test/{CONTA}/v1", "env": "B_KEYS", "preferidos": ["x"]},
}


class RespostaFalsa(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def resposta_chat(conteudo="{}", tokens=10):
    return RespostaFalsa(json.dumps({"choices": [{"message": {"content": conteudo}}], "usage": {"total_tokens": tokens}}).encode())


def erro_http(codigo, retry=None):
    cab = {"retry-after": str(retry)} if retry is not None else {}
    return urllib.error.HTTPError("u", codigo, "x", cab, None)


class TestChaves(unittest.TestCase):
    def test_separar_e_mascarar(self):
        self.assertEqual(ch.separar_chaves(' "k1", k2;k1\nk3 '), ["k1", "k2", "k3"])
        self.assertEqual(ch.mascarar("gsk_" + "x" * 30 + "ABCD"), "…ABCD")
        self.assertEqual(ch.mascarar("curta"), "…")

    def test_chaves_do_ambiente_e_url_com_variavel(self):
        env = {"A_KEYS": "a1,a2", "B_KEYS": "b1"}
        self.assertEqual([c.valor for c in ch.chaves_do_ambiente(PROV, env)], ["a1", "a2"])  # B sem CONTA fica de fora
        env["CONTA"] = "123"
        self.assertEqual(len(ch.chaves_do_ambiente(PROV, env)), 3)
        self.assertEqual(ch.base_url(PROV["b"], env), "https://b.test/123/v1")

    def test_rodizio_igual_entre_chaves_e_provedores(self):
        usadas = []

        def abrir(req, timeout):
            usadas.append((req.full_url.split("/")[2], req.headers["Authorization"][-2:]))
            return resposta_chat('{"ok":1}')

        env = {"A_KEYS": "a1,a2", "B_KEYS": "b1", "CONTA": "9"}
        r = ch.Rodizio(ch.chaves_do_ambiente(PROV, env), PROV, env, abrir=abrir)
        for _ in range(6):
            r.chat([{"role": "user", "content": "oi"}])
        self.assertEqual([u[1] for u in usadas], ["a1", "a2", "b1", "a1", "a2", "b1"])

    def test_429_pausa_a_chave_e_limite_diario_esgota_o_modelo(self):
        relogio = [1000.0]
        seq = [erro_http(429, retry=5), resposta_chat(), erro_http(429, retry=3600), resposta_chat()]

        def abrir(req, timeout):
            x = seq.pop(0)
            if isinstance(x, Exception):
                raise x
            return x

        env = {"A_KEYS": "a1,a2"}
        r = ch.Rodizio(ch.chaves_do_ambiente(PROV, env), PROV, env, abrir=abrir, agora=lambda: relogio[0], dormir=lambda s: None)
        r.chat([])
        self.assertGreater(r.chaves[0].livre_em, relogio[0])  # a1 em pausa; a2 respondeu
        relogio[0] += 10
        out = r.chat([])
        self.assertIn("m1", r.chaves[0].esgotados | r.chaves[1].esgotados)
        self.assertIn(out["modelo"], ("m1", "m2"))

    def test_muitas_pausas_por_minuto_esperam_sem_desistir(self):
        relogio = [0.0]
        seq = [erro_http(429, retry=2)] * 40 + [resposta_chat(tokens=3)]

        def abrir(req, timeout):
            x = seq.pop(0)
            if isinstance(x, Exception):
                raise x
            return x

        def dormir(s):
            relogio[0] += s

        env = {"A_KEYS": "a1,a2"}
        r = ch.Rodizio(ch.chaves_do_ambiente(PROV, env), PROV, env, abrir=abrir, agora=lambda: relogio[0], dormir=dormir)
        self.assertEqual(r.chat([])["tokens"], 3)  # antes desistia após 8 tentativas ("nenhuma chave respondeu")
        seq[:] = [erro_http(429, retry=2)] * 1000
        with self.assertRaises(ch.LimiteEsgotado):
            r.chat([], prazo=30)

    def test_chave_recusada_sai_e_sem_chaves_levanta(self):
        def abrir(req, timeout):
            raise erro_http(401)

        env = {"A_KEYS": "a1"}
        r = ch.Rodizio(ch.chaves_do_ambiente(PROV, env), PROV, env, abrir=abrir, dormir=lambda s: None)
        with self.assertRaises(ch.LimiteEsgotado):
            r.chat([])
        self.assertEqual(r.uso()[0]["erros"], 1)

    def test_modelos_gratuitos_do_openrouter(self):
        prov = {"or": {"base": "https://o.test", "env": "K", "excluir": ["embed"]}}
        dados = {"data": [{"id": "x/y:free"}, {"id": "x/z", "pricing": {"prompt": "0", "completion": "0"}},
                          {"id": "x/pago", "pricing": {"prompt": "0.001", "completion": "0.002"}}, {"id": "x/embed:free"}]}
        self.assertTrue(ch.eh_gratuito("openrouter", prov["or"], dados["data"][0]))
        out = ch.listar_modelos({"openrouter": prov["or"]}, [ch.Chave("openrouter", "k" * 30)], {}, abrir=lambda req, timeout: RespostaFalsa(json.dumps(dados).encode()))
        self.assertEqual(out["openrouter"], ["x/y:free", "x/z"])

    def test_provedores_do_repositorio_sem_chave_no_arquivo(self):
        txt = ch.ARQ_PROVEDORES.read_text(encoding="utf-8")
        prov = json.loads(txt)["provedores"]
        self.assertTrue({"groq", "openrouter", "gemini", "workers-ai"} <= set(prov))
        self.assertNotRegex(txt, r"gsk_[A-Za-z0-9]{20}|sk-or-[A-Za-z0-9-]{20}|AIza[0-9A-Za-z_-]{20}")


class TestRede(unittest.TestCase):
    def test_estado_throttling(self):
        self.assertEqual(estado_throttling("Request Count status: Green (1%), Request Time status: Yellow (60%)"), "yellow")
        self.assertIsNone(estado_throttling(None))

    def test_ritmo_aprende_desacelera_e_volta(self):
        rt = Ritmo(agora=lambda: 0.0, dormir=lambda s: None)
        h = "x.test"
        rt.aprender(h, 429, {"Retry-After": "7"})
        self.assertEqual(rt.intervalo[h], 2.0)
        self.assertEqual(rt.proximo[h], 7.0)
        rt.aprender(h, 200, {})
        self.assertLess(rt.intervalo[h], 2.0)
        rt.aprender(h, 200, {"X-Throttling-Control": "Request Count status: Red (90%)"})
        self.assertGreater(rt.intervalo[h], 1.8)

    def test_cache_robots_e_retentativa(self):
        chamadas = []

        def baixar(url, cab, corpo):
            chamadas.append(url)
            if url.endswith("/robots.txt"):
                return 200, {}, b"User-agent: *\nDisallow: /privado\n"
            if url.endswith("/instavel") and chamadas.count(url) == 1:
                return 503, {}, b""
            return 200, {"content-type": "text/html"}, b"<html><body><main>ok</main></body></html>"

        with tempfile.TemporaryDirectory() as d:
            b = Buscador(Path(d), baixar=baixar, ritmo=Ritmo(agora=lambda: 0.0, dormir=lambda s: None))
            with self.assertRaises(Bloqueado):
                b.buscar("https://s.test/privado/x")
            r1 = b.buscar("https://s.test/instavel")
            self.assertEqual(r1.status, 200)
            r2 = b.buscar("https://s.test/instavel")
            self.assertTrue(r2.do_cache)
            self.assertEqual(chamadas.count("https://s.test/instavel"), 2)


class TestExtrair(unittest.TestCase):
    HTML = """<html><head><title>RDC 1/2024</title><script>lixo()</script></head><body><nav>menu</nav>
    <main><h1>Resolução</h1><p>Dispõe sobre a lista 1.</p><table><tr><th>Item</th><th>Dose</th></tr><tr><td>A</td><td>5 mg</td></tr></table>
    <a href="/norma/2">Próxima</a><p class="numero">RDC nº 1</p></main><footer>rodapé</footer></body></html>"""

    def test_html_texto_links_tabelas_e_seletor(self):
        c = de_html("https://g.test/a/b", self.HTML, {"numero": "p.numero"})
        self.assertEqual(c.titulo, "RDC 1/2024")
        self.assertIn("Dispõe sobre a lista 1.", c.texto)
        self.assertNotIn("lixo", c.texto)
        self.assertNotIn("menu", c.texto)
        self.assertEqual(c.links[0]["url"], "https://g.test/norma/2")
        self.assertEqual(c.tabelas[0][1], ["A", "5 mg"])
        self.assertEqual(c.campos["numero"], ["RDC nº 1"])

    def test_json_de_api_vai_podado_para_a_ia(self):
        from extrator.estruturar import MAX_PARA_IA, texto_para_ia

        c = de_resposta("https://api.test/x", "application/json", json.dumps({"a": list(range(100)), "b": "x" * 5000, "c": None}).encode())
        t = texto_para_ia(c)
        self.assertLessEqual(len(t), MAX_PARA_IA)
        self.assertEqual(json.loads(t)["a"], list(range(8)))
        self.assertNotIn('"c"', t)

    def test_json_de_api(self):
        c = de_resposta("https://api.test/x", "application/json", b'{"a": 1}')
        self.assertEqual(c.tipo, "json")
        self.assertEqual(c.dados, {"a": 1})


COL = {"nome": "normas", "campos": [{"nome": "titulo", "obrigatorio": True}, {"nome": "numero"}]}


class TestEstruturar(unittest.TestCase):
    def test_numeros_so_da_fonte(self):
        self.assertEqual(numeros_fora("RDC 1 de 2024, dose 5,0 mg", "RDC 1/2024 dose 5 mg"), [])
        self.assertEqual(numeros_fora("dose 50 mg", "dose 5 mg"), ["50"])

    def test_validar(self):
        fonte = "Resolução RDC nº 1 de 2024 sobre medicamentos."
        bom = json.dumps({"nome": "RDC nº 1/2024", "etiquetas": ["Regulação"], "campos": {"titulo": {"valor": "RDC nº 1", "trecho": "x"}, "extra": {"valor": 1}}, "resumo": "Norma de 2024."})
        v = validar(bom, COL, fonte)
        self.assertTrue(v["ok"])
        self.assertNotIn("extra", v["item"]["campos"])
        self.assertEqual(v["item"]["etiquetas"], ["regulação"])
        self.assertFalse(validar(json.dumps({"nome": "x", "campos": {}}), COL, fonte)["ok"])  # falta obrigatório
        ruim = json.dumps({"nome": "x", "campos": {"titulo": {"valor": "RDC 99"}}})
        self.assertIn("números", validar(ruim, COL, fonte)["motivo"])


class TestArmazenar(unittest.TestCase):
    def test_compacto_sem_duplicata_e_atualizacao(self):
        with tempfile.TemporaryDirectory() as d:
            b = Base(Path(d), "normas")
            it = {"id": id_estavel("https://g.test/1", "rdc-1"), "nome": "RDC 1", "etiquetas": ["regulação"], "campos": {"titulo": {"valor": "RDC 1"}}, "resumo": "r", "url": "https://g.test/1"}
            self.assertEqual(b.guardar([it], "gov-br", date(2026, 12, 4))["novos"], 1)
            self.assertEqual(b.guardar([it], "gov-br", date(2026, 12, 5))["iguais"], 1)
            it2 = {**it, "resumo": "novo"}
            self.assertEqual(Base(Path(d), "normas").guardar([it2], "gov-br", date(2027, 1, 2))["atualizados"], 1)
            todos = list(Base(Path(d), "normas").itens())
            self.assertEqual(len(todos), 1)
            self.assertEqual(todos[0]["resumo"], "novo")
            arq = next(Path(d).glob("normas/gov-br/2026-12/lote-01.jsonl.gz"))
            linha = json.loads(gzip.open(arq, "rt", encoding="utf-8").readline())
            self.assertIn("n", linha)  # chaves curtas
            self.assertEqual(expandir(compactar({"nome": "a", "vazio": ""})), {"nome": "a"})
            self.assertEqual(id_estavel("u1", "abc"), id_estavel("u2", "ABC"))


class TestColetaPontaAPonta(unittest.TestCase):
    def test_pedido_completo_com_ia_e_site_simulados(self):
        from extrator import cli

        chamadas_ia = [0]

        class RodizioFalso:
            def chat(self, msgs, **k):
                chamadas_ia[0] += 1
                return {"conteudo": json.dumps({"nome": "Relação Nacional de Medicamentos 2024", "etiquetas": ["rename"], "campos": {"titulo": {"valor": "RENAME 2024", "trecho": "RENAME 2024"}}, "resumo": "Lista oficial."}), "modelo": "m", "chave": "a…1"}

            def uso(self):
                return []

        def baixar(url, cab, corpo):
            if url.endswith("/robots.txt"):
                return 404, {}, b""
            if url.endswith("/verificacao"):
                return 200, {"content-type": "text/html"}, b"<html><title>pmc</title><body><main>Preparing to download...</main></body></html>"
            corpo = "RENAME 2024 lista oficial dos medicamentos essenciais do SUS. " * 6
            return 200, {"content-type": "text/html"}, f"<html><title>RENAME</title><body><main>{corpo}</main></body></html>".encode()

        with tempfile.TemporaryDirectory() as d:
            os.environ["EXTRATOR_DADOS"] = str(Path(d) / "coletas")
            try:
                bus = Buscador(Path(d) / "cache", baixar=baixar, ritmo=Ritmo(agora=lambda: 0.0, dormir=lambda s: None))
                r = cli.coletar({"colecao": "normas", "urls": ["https://gov.test/rename"], "fonte": "gov-br"}, buscador=bus, rodizio=RodizioFalso(), saida=lambda *a: None)
                self.assertEqual(r["ok"], 1)
                st = cli.status("normas")
                self.assertEqual(st[0]["itens"], 1)
                r2 = cli.coletar({"colecao": "normas", "urls": ["https://gov.test/rename"], "fonte": "gov-br"}, buscador=bus, rodizio=RodizioFalso(), saida=lambda *a: None)
                self.assertEqual(r2["pulados"], 1)
                self.assertEqual(chamadas_ia[0], 1)  # conteúdo igual: a IA não foi chamada de novo
                # Página de verificação (conteúdo curto) não vira item.
                r3 = cli.coletar({"colecao": "normas", "urls": ["https://gov.test/verificacao"], "fonte": "gov-br"}, buscador=bus, rodizio=RodizioFalso(), saida=lambda *a: None)
                self.assertEqual((r3["ok"], r3["erros"]), (0, 1))
                self.assertEqual(cli.status("normas")[0]["itens"], 1)
            finally:
                del os.environ["EXTRATOR_DADOS"]


if __name__ == "__main__":
    unittest.main()
