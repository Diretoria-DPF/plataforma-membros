# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
armazenar.py — base compacta do extrator: coletas/<coleção>/<fonte>/<AAAA-MM>/lote-NN.jsonl.gz.

- Uma linha por item, chaves curtas (i id, n nome, e etiquetas, c campos, r resumo, u url, f fonte, l licença, d data,
  s status, a ia); JSON minificado e gzip nível 9.
- id estável: sha1 da chave natural (InChIKey, DOI, CID…) quando houver; senão da URL. Item repetido não entra de novo
  (atualiza só se o conteúdo mudou, no lote do mês corrente).
- indice.json.gz por coleção: [id, nome, etiquetas, fonte, caminho do lote] para a busca e para a promoção (Guia/Tutor).
"""
from __future__ import annotations

import gzip
import hashlib
import json
from datetime import date
from pathlib import Path

LOTE_MAX = 500  # itens por lote
CURTAS = {"id": "i", "nome": "n", "etiquetas": "e", "campos": "c", "resumo": "r", "url": "u", "fonte": "f", "licenca": "l", "data": "d", "status": "s", "ia": "a", "uso": "x"}
LONGAS = {v: k for k, v in CURTAS.items()}


def id_estavel(url: str, chave_natural: str | None = None) -> str:
    base = (chave_natural or "").strip().upper() or url.strip()
    return hashlib.sha1(base.encode("utf-8")).hexdigest()[:16]


def compactar(item: dict) -> dict:
    return {CURTAS.get(k, k): v for k, v in item.items() if v not in (None, "", [], {})}


def expandir(linha: dict) -> dict:
    return {LONGAS.get(k, k): v for k, v in linha.items()}


def _dump(o) -> str:
    return json.dumps(o, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def _ler_lote(arq: Path) -> list[dict]:
    if not arq.exists():
        return []
    with gzip.open(arq, "rt", encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def gravar_gz(arq: Path, texto: str) -> None:
    """gzip determinístico (sem data nem nome no cabeçalho): mesmo conteúdo, mesmos bytes. Assim a sincronia com o R2 e o
    Drive compara pelo hash e não reenvia o que não mudou. Gravação atômica (arquivo temporário + rename)."""
    arq.parent.mkdir(parents=True, exist_ok=True)
    tmp = arq.with_suffix(".tmp")
    with open(tmp, "wb") as bruto, gzip.GzipFile(filename="", mode="wb", fileobj=bruto, compresslevel=9, mtime=0) as f:
        f.write(texto.encode("utf-8"))
    tmp.replace(arq)


def _gravar_lote(arq: Path, linhas: list[dict]) -> None:
    gravar_gz(arq, "".join(_dump(l) + "\n" for l in linhas))


class Base:
    def __init__(self, raiz: Path, colecao: str):
        self.raiz = Path(raiz)
        self.colecao = colecao
        self.dir = self.raiz / colecao
        self.arq_indice = self.dir / "indice.json.gz"
        self.indice = self._ler_indice()

    def _ler_indice(self) -> dict:
        if not self.arq_indice.exists():
            return {}
        with gzip.open(self.arq_indice, "rt", encoding="utf-8") as f:
            return {r[0]: r for r in json.load(f)["itens"]}

    def tem(self, id_: str) -> bool:
        return id_ in self.indice

    def conteudo_igual(self, url: str, hash_conteudo: str) -> bool:
        """A URL já foi estruturada com este mesmo conteúdo (não precisa gastar IA de novo)."""
        return any(len(r) > 7 and r[6] == url and r[7] == hash_conteudo for r in self.indice.values())

    def guardar(self, itens: list[dict], fonte: str, hoje: date | None = None) -> dict:
        """Grava itens novos ou mudados no lote do mês; devolve {novos, atualizados, iguais}."""
        hoje = hoje or date.today()
        mes = self.dir / fonte / f"{hoje:%Y-%m}"
        lotes = sorted(mes.glob("lote-*.jsonl.gz"))
        atual = lotes[-1] if lotes else mes / "lote-01.jsonl.gz"
        linhas = _ler_lote(atual)
        if len(linhas) >= LOTE_MAX:
            atual = mes / f"lote-{len(lotes) + 1:02d}.jsonl.gz"
            linhas = []
        pos = {l["i"]: k for k, l in enumerate(linhas)}
        cont = {"novos": 0, "atualizados": 0, "iguais": 0}
        for it in itens:
            c = compactar({**{k: v for k, v in it.items() if k != "hash_conteudo"}, "fonte": fonte, "data": it.get("data") or hoje.isoformat()})
            antigo = self.indice.get(c["i"])
            if antigo and antigo[5] == _hash(c):
                cont["iguais"] += 1
                continue
            if c["i"] in pos:
                linhas[pos[c["i"]]] = c
            else:
                pos[c["i"]] = len(linhas)
                linhas.append(c)
            cont["atualizados" if antigo else "novos"] += 1
            rel = str(atual.relative_to(self.dir))
            self.indice[c["i"]] = [c["i"], c.get("n", ""), c.get("e", []), fonte, rel, _hash(c), c.get("u", ""), it.get("hash_conteudo", "")]
        if cont["novos"] or cont["atualizados"]:
            _gravar_lote(atual, linhas)
            self._gravar_indice()
        return cont

    def _gravar_indice(self) -> None:
        gravar_gz(self.arq_indice, _dump({"v": 1, "colecao": self.colecao, "campos": ["id", "nome", "etiquetas", "fonte", "lote", "hash", "url", "hash_conteudo"], "itens": sorted(self.indice.values())}))

    def itens(self):
        """Todos os itens da coleção (expandidos), lote a lote."""
        for arq in sorted(self.dir.glob("*/*/lote-*.jsonl.gz")):
            rel = str(arq.relative_to(self.dir))
            for l in _ler_lote(arq):
                if self.indice.get(l["i"], [None] * 5)[4] == rel:  # versão vigente (atualização vai para o lote do mês)
                    yield expandir(l)


def _hash(c: dict) -> str:
    sem_data = {k: v for k, v in c.items() if k not in ("d", "a")}
    return hashlib.sha1(_dump(sem_data).encode("utf-8")).hexdigest()[:12]
