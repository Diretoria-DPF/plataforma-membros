# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
destinos.py — cópia das coletas na nuvem (docs/PLANO_EXTRATOR.md, X2): Cloudflare R2 e Google Drive.

- **sincronizar:** envia só o que mudou (sha256 de cada arquivo comparado com o manifesto do destino); o manifesto
  (`_manifesto.json`) também vai para o destino, então outra máquina ou o Actions sabe o que existe lá.
- **restaurar:** baixa do destino o que falta localmente (o Actions começa vazio): a coleta seguinte reconhece os itens
  e não chama a IA de novo para conteúdo que não mudou.
- **limpar:** apaga lotes com mais de N meses, local e nos destinos (o índice da coleção é refeito pelo armazenamento).
- Nada aqui apaga no destino um arquivo só porque ele falta localmente: isso apagaria a nuvem num Actions vazio.

R2: API compatível com S3 (assinatura SigV4 feita aqui, sem dependência). Variáveis: R2_ACCOUNT_ID (ou
CLOUDFLARE_ACCOUNT_ID), R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET; prefixo opcional R2_PREFIXO (padrão
"coletas/").
Drive: OAuth da conta do dono (refresh token; conta de serviço não tem cota no Drive pessoal). Variáveis:
GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET e GOOGLE_DRIVE_REFRESH_TOKEN; opcional GOOGLE_DRIVE_PASTA (id da
pasta-raiz). Sem ela, o extrator cria e reusa a pasta "LAIFT coletas" no Meu Drive (com o escopo drive.file ele só enxerga
o que ele mesmo criou).
Nenhum segredo é impresso.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

MANIFESTO = "_manifesto.json"
AGENTE = "LAIFT-extrator/1.0 (+https://laift.com.br)"
PADRAO = re.compile(r"^[a-z0-9_-]+/(indice\.json\.gz|[^/]+/\d{4}-\d{2}/lote-\d+\.jsonl\.gz)$")


def arquivos_locais(raiz: Path) -> dict[str, str]:
    """{caminho relativo: sha256} dos lotes e índices das coleções (o resto da pasta não sai daqui)."""
    out: dict[str, str] = {}
    if not raiz.exists():
        return out
    for arq in sorted(raiz.rglob("*.gz")):
        rel = arq.relative_to(raiz).as_posix()
        if PADRAO.match(rel):
            out[rel] = hashlib.sha256(arq.read_bytes()).hexdigest()
    return out


def plano_envio(locais: dict[str, str], remoto: dict[str, str]) -> list[str]:
    """O que enviar: arquivo novo ou com hash diferente do manifesto do destino."""
    return sorted(k for k, h in locais.items() if remoto.get(k) != h)


def plano_restauro(locais: dict[str, str], remoto: dict[str, str]) -> list[str]:
    """O que baixar: está no destino e falta localmente (o local nunca é sobrescrito)."""
    return sorted(k for k in remoto if k not in locais and PADRAO.match(k))


def meses_velhos(caminhos, reter_meses: int, hoje: dt.date | None = None) -> list[str]:
    """Lotes cujo mês (AAAA-MM no caminho) ficou mais de `reter_meses` para trás. Índices nunca saem."""
    hoje = hoje or dt.date.today()
    limite = hoje.year * 12 + hoje.month - 1 - reter_meses
    out = []
    for c in caminhos:
        m = re.search(r"/(\d{4})-(\d{2})/lote-", c)
        if m and int(m.group(1)) * 12 + int(m.group(2)) - 1 <= limite:
            out.append(c)
    return sorted(out)


# ---------------------------------------------------------------------------------------------------------------------
# R2 (S3 compatível)


class R2:
    nome = "r2"

    def __init__(self, conta: str, chave: str, segredo: str, balde: str, prefixo: str = "coletas/", abrir=None, agora=None):
        self.host = f"{conta}.r2.cloudflarestorage.com"
        self.regiao = "auto"
        self.chave, self.segredo, self.balde = chave, segredo, balde
        self.prefixo = prefixo.strip("/") + "/" if prefixo.strip("/") else ""
        self._abrir = abrir or urllib.request.urlopen
        self._agora = agora or (lambda: dt.datetime.now(dt.timezone.utc))

    @classmethod
    def do_ambiente(cls, env=None):
        env = os.environ if env is None else env
        conta = env.get("R2_ACCOUNT_ID") or env.get("CLOUDFLARE_ACCOUNT_ID")
        campos = [conta, env.get("R2_ACCESS_KEY_ID"), env.get("R2_SECRET_ACCESS_KEY"), env.get("R2_BUCKET")]
        if not all(campos):
            return None
        return cls(*campos, prefixo=env.get("R2_PREFIXO", "coletas/"))

    def _assinar(self, metodo: str, caminho: str, corpo: bytes, extra: dict | None = None) -> dict:
        """Cabeçalhos com a assinatura AWS SigV4 (serviço s3, região auto)."""
        agora = self._agora()
        data_hora = agora.strftime("%Y%m%dT%H%M%SZ")
        data = agora.strftime("%Y%m%d")
        hash_corpo = hashlib.sha256(corpo).hexdigest()
        cab = {"host": self.host, "x-amz-content-sha256": hash_corpo, "x-amz-date": data_hora, **(extra or {})}
        nomes = sorted(cab)
        canonico = "\n".join([metodo, caminho, "", "".join(f"{n}:{cab[n]}\n" for n in nomes), ";".join(nomes), hash_corpo])
        escopo = f"{data}/{self.regiao}/s3/aws4_request"
        texto = "\n".join(["AWS4-HMAC-SHA256", data_hora, escopo, hashlib.sha256(canonico.encode()).hexdigest()])
        k = ("AWS4" + self.segredo).encode()
        for parte in (data, self.regiao, "s3", "aws4_request"):
            k = hmac.new(k, parte.encode(), hashlib.sha256).digest()
        assinatura = hmac.new(k, texto.encode(), hashlib.sha256).hexdigest()
        cab["authorization"] = f"AWS4-HMAC-SHA256 Credential={self.chave}/{escopo}, SignedHeaders={';'.join(nomes)}, Signature={assinatura}"
        return cab

    def _pedido(self, metodo: str, rel: str, corpo: bytes = b"", tipo: str | None = None):
        caminho = "/" + self.balde + "/" + urllib.parse.quote(self.prefixo + rel, safe="/-_.~")
        extra = {"content-type": tipo} if tipo else None
        cab = self._assinar(metodo, caminho, corpo, extra)
        cab["user-agent"] = AGENTE
        req = urllib.request.Request(f"https://{self.host}{caminho}", data=corpo if metodo == "PUT" else None, headers=cab, method=metodo)
        return self._abrir(req, timeout=120)

    def enviar(self, rel: str, dados: bytes) -> None:
        tipo = "application/json" if rel.endswith(".json") else "application/gzip"
        with self._pedido("PUT", rel, dados, tipo) as r:
            r.read()

    def baixar(self, rel: str) -> bytes | None:
        try:
            with self._pedido("GET", rel) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise

    def apagar(self, rel: str) -> None:
        try:
            with self._pedido("DELETE", rel) as r:
                r.read()
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise


# ---------------------------------------------------------------------------------------------------------------------
# Google Drive (OAuth da conta do dono)


class Drive:
    nome = "drive"
    API = "https://www.googleapis.com/drive/v3"
    UPLOAD = "https://www.googleapis.com/upload/drive/v3"

    PASTA_PADRAO = "LAIFT coletas"

    def __init__(self, cliente: str, segredo: str, refresh: str, pasta: str | None = None, abrir=None):
        self.cliente, self.segredo, self.refresh = cliente, segredo, refresh
        self._abrir = abrir or urllib.request.urlopen
        self._token = None
        self._pastas: dict[str, str] = {"": pasta} if pasta else {}
        self._ids: dict[str, str] = {}

    @classmethod
    def do_ambiente(cls, env=None):
        env = os.environ if env is None else env
        campos = [env.get("GOOGLE_DRIVE_CLIENT_ID"), env.get("GOOGLE_DRIVE_CLIENT_SECRET"), env.get("GOOGLE_DRIVE_REFRESH_TOKEN")]
        return cls(*campos, pasta=env.get("GOOGLE_DRIVE_PASTA") or None) if all(campos) else None

    def _json(self, req) -> dict:
        with self._abrir(req, timeout=120) as r:
            corpo = r.read()
        return json.loads(corpo.decode("utf-8")) if corpo else {}

    def _autorizacao(self) -> dict:
        if not self._token:
            corpo = urllib.parse.urlencode({"client_id": self.cliente, "client_secret": self.segredo, "refresh_token": self.refresh, "grant_type": "refresh_token"}).encode()
            req = urllib.request.Request("https://oauth2.googleapis.com/token", data=corpo, headers={"content-type": "application/x-www-form-urlencoded", "user-agent": AGENTE}, method="POST")
            self._token = self._json(req)["access_token"]
        return {"authorization": f"Bearer {self._token}", "user-agent": AGENTE}

    def _procurar(self, nome: str, pai: str, pasta: bool) -> str | None:
        nome_q = nome.replace("\\", "\\\\").replace("'", "\\'")
        q = f"name = '{nome_q}' and '{pai}' in parents and trashed = false"
        q += " and mimeType = 'application/vnd.google-apps.folder'" if pasta else " and mimeType != 'application/vnd.google-apps.folder'"
        url = f"{self.API}/files?" + urllib.parse.urlencode({"q": q, "fields": "files(id)", "pageSize": 1, "supportsAllDrives": "true", "includeItemsFromAllDrives": "true"})
        achados = self._json(urllib.request.Request(url, headers=self._autorizacao())).get("files", [])
        return achados[0]["id"] if achados else None

    def _pasta(self, rel_dir: str) -> str:
        """Id da pasta (criada se faltar) que espelha o caminho relativo."""
        if rel_dir in self._pastas:
            return self._pastas[rel_dir]
        if rel_dir == "":
            pai, nome = "root", self.PASTA_PADRAO
        else:
            pai_rel, _, nome = rel_dir.rpartition("/")
            pai = self._pasta(pai_rel)
        fid = self._procurar(nome, pai, True)
        if not fid:
            corpo = json.dumps({"name": nome, "mimeType": "application/vnd.google-apps.folder", "parents": [pai]}).encode()
            req = urllib.request.Request(f"{self.API}/files?supportsAllDrives=true&fields=id", data=corpo, headers={**self._autorizacao(), "content-type": "application/json"}, method="POST")
            fid = self._json(req)["id"]
        self._pastas[rel_dir] = fid
        return fid

    def _arquivo(self, rel: str) -> tuple[str, str | None]:
        pasta_rel, _, nome = rel.rpartition("/")
        pai = self._pasta(pasta_rel)
        if rel not in self._ids:
            fid = self._procurar(nome, pai, False)
            if fid:
                self._ids[rel] = fid
        return pai, self._ids.get(rel)

    def enviar(self, rel: str, dados: bytes) -> None:
        pai, fid = self._arquivo(rel)
        nome = rel.rpartition("/")[2]
        tipo = "application/json" if rel.endswith(".json") else "application/gzip"
        fronteira = "laift-" + hashlib.sha1(dados[:64] + rel.encode()).hexdigest()[:16]
        meta = {"name": nome} if fid else {"name": nome, "parents": [pai]}
        corpo = (f"--{fronteira}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n{json.dumps(meta)}\r\n"
                 f"--{fronteira}\r\ncontent-type: {tipo}\r\n\r\n").encode() + dados + f"\r\n--{fronteira}--\r\n".encode()
        if fid:
            url, metodo = f"{self.UPLOAD}/files/{fid}?uploadType=multipart&supportsAllDrives=true&fields=id", "PATCH"
        else:
            url, metodo = f"{self.UPLOAD}/files?uploadType=multipart&supportsAllDrives=true&fields=id", "POST"
        req = urllib.request.Request(url, data=corpo, headers={**self._autorizacao(), "content-type": f"multipart/related; boundary={fronteira}"}, method=metodo)
        self._ids[rel] = self._json(req)["id"]

    def baixar(self, rel: str) -> bytes | None:
        _, fid = self._arquivo(rel)
        if not fid:
            return None
        req = urllib.request.Request(f"{self.API}/files/{fid}?alt=media&supportsAllDrives=true", headers=self._autorizacao())
        with self._abrir(req, timeout=120) as r:
            return r.read()

    def apagar(self, rel: str) -> None:
        _, fid = self._arquivo(rel)
        if fid:
            req = urllib.request.Request(f"{self.API}/files/{fid}?supportsAllDrives=true", headers=self._autorizacao(), method="DELETE")
            with self._abrir(req, timeout=120) as r:
                r.read()
            self._ids.pop(rel, None)


# ---------------------------------------------------------------------------------------------------------------------
# Operações


def destinos_do_ambiente(env=None, nomes: list[str] | None = None) -> list:
    todos = [d for d in (R2.do_ambiente(env), Drive.do_ambiente(env)) if d]
    return [d for d in todos if not nomes or d.nome in nomes]


def _manifesto(destino) -> dict[str, str]:
    bruto = destino.baixar(MANIFESTO)
    if not bruto:
        return {}
    j = json.loads(bruto.decode("utf-8"))
    return dict(j.get("arquivos") or {})


def _gravar_manifesto(destino, arquivos: dict[str, str]) -> None:
    corpo = json.dumps({"v": 1, "atualizado": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "arquivos": dict(sorted(arquivos.items()))}, ensure_ascii=False, indent=0)
    destino.enviar(MANIFESTO, corpo.encode("utf-8"))


def sincronizar(raiz: Path, destinos: list, saida=print) -> dict:
    locais = arquivos_locais(raiz)
    resumo = {}
    for d in destinos:
        remoto = _manifesto(d)
        enviar = plano_envio(locais, remoto)
        for rel in enviar:
            d.enviar(rel, (raiz / rel).read_bytes())
            remoto[rel] = locais[rel]
        if enviar or not remoto:
            _gravar_manifesto(d, remoto)
        resumo[d.nome] = {"enviados": len(enviar), "no_destino": len(remoto)}
        saida(f"{d.nome}: {len(enviar)} arquivo(s) enviado(s); {len(remoto)} no destino")
    return resumo


def restaurar(raiz: Path, destinos: list, saida=print) -> dict:
    """Baixa do primeiro destino que responder o que falta localmente (confere o hash de cada arquivo)."""
    for d in destinos:
        try:
            remoto = _manifesto(d)
        except (urllib.error.URLError, OSError, ValueError) as e:
            saida(f"{d.nome}: sem acesso ({type(e).__name__}); tentando o próximo destino")
            continue
        faltam = plano_restauro(arquivos_locais(raiz), remoto)
        baixados = 0
        for rel in faltam:
            dados = d.baixar(rel)
            if dados is None or hashlib.sha256(dados).hexdigest() != remoto[rel]:
                saida(f"{d.nome}: {rel} ausente ou diferente do manifesto; ignorado")
                continue
            arq = raiz / rel
            arq.parent.mkdir(parents=True, exist_ok=True)
            tmp = arq.with_suffix(".tmp")
            tmp.write_bytes(dados)
            tmp.replace(arq)
            baixados += 1
        saida(f"{d.nome}: {baixados} arquivo(s) restaurado(s)")
        return {"destino": d.nome, "restaurados": baixados}
    return {"destino": None, "restaurados": 0}


def limpar(raiz: Path, destinos: list, reter_meses: int, hoje: dt.date | None = None, saida=print) -> dict:
    """Apaga lotes mais velhos que `reter_meses`, local e nos destinos, e tira do índice da coleção os itens deles."""
    from .armazenar import Base

    velhos_local = meses_velhos(arquivos_locais(raiz), reter_meses, hoje)
    colecoes = sorted({c.split("/", 1)[0] for c in velhos_local})
    for rel in velhos_local:
        (raiz / rel).unlink(missing_ok=True)
    for col in colecoes:
        b = Base(raiz, col)
        sobra = {k: v for k, v in b.indice.items() if (b.dir / v[4]).exists()}
        if len(sobra) != len(b.indice):
            b.indice = sobra
            b._gravar_indice()
    resumo = {"local": len(velhos_local)}
    for d in destinos:
        remoto = _manifesto(d)
        velhos = meses_velhos(remoto, reter_meses, hoje)
        for rel in velhos:
            d.apagar(rel)
            remoto.pop(rel, None)
        if velhos:
            _gravar_manifesto(d, remoto)
        resumo[d.nome] = len(velhos)
    saida(f"limpeza: {json.dumps(resumo, ensure_ascii=False)} (mais de {reter_meses} meses)")
    return resumo
