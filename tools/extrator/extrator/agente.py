# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
agente.py — agente navegador do extrator (docs/PLANO_EXTRATOR.md, X5).

A partir das páginas iniciais do pedido, a IA (rodízio de chaves) escolhe quais links da página valem a pena para o
objetivo da coleção; o extrator segue esses links até a profundidade e o limite de páginas do pedido.

Limites fixos (não dependem da IA):
- só links http(s) do MESMO domínio das páginas iniciais ou dos `dominios` declarados na coleção;
- a IA só escolhe entre os links oferecidos (qualquer outro endereço na resposta é descartado);
- cada página passa pelo mesmo buscador (robots.txt, vazão por domínio, cache); nada de login, CAPTCHA ou paywall;
- nada de link para arquivo grande que não seja documento (vídeo, áudio, compactado, executável).
"""
from __future__ import annotations

import json
import re
import threading
from urllib.parse import urldefrag, urlparse

SISTEMA = """Você ajuda um robô de pesquisa a escolher links numa página, para uma base de estudo de Farmácia.
Responda só com JSON: {"links": [url, ...]}, no máximo N endereços, em ordem de utilidade, só entre os oferecidos.
Prefira páginas com o conteúdo pedido (fichas, normas, artigos, monografias); evite menus, login, busca, redes sociais,
política de privacidade e páginas genéricas."""

EVITAR = re.compile(r"\.(zip|gz|rar|7z|exe|dmg|mp4|mp3|avi|mov|wav|iso|apk)(\?|$)|/(login|signin|entrar|cadastro|logout)\b|[?&](q|query|search)=", re.I)


def dominio(url: str) -> str:
    h = (urlparse(url).hostname or "").lower()
    return h[4:] if h.startswith("www.") else h


def permitido(url: str, dominios: set[str]) -> bool:
    p = urlparse(url)
    if p.scheme not in ("http", "https") or EVITAR.search(url):
        return False
    d = dominio(url)
    return any(d == x or d.endswith("." + x) for x in dominios)


def candidatos(links: list[dict], dominios: set[str], vistos: set[str], maximo: int = 40) -> list[dict]:
    out, ja = [], set()
    for l in links or []:
        u = urldefrag(str(l.get("url") or ""))[0]
        if not u or u in vistos or u in ja or not permitido(u, dominios):
            continue
        ja.add(u)
        out.append({"url": u, "texto": str(l.get("texto") or "")[:120]})
        if len(out) >= maximo:
            break
    return out


def escolher(rodizio, colecao: dict, pagina_titulo: str, opcoes: list[dict], n: int) -> list[str]:
    """A IA escolhe até n links entre as opções; sem IA (ou resposta ruim), fica com os primeiros n."""
    if not opcoes or n <= 0:
        return []
    if rodizio is None:
        return [o["url"] for o in opcoes[:n]]
    campos = ", ".join(c["nome"] for c in colecao.get("campos", []))
    lista = "\n".join(f"- {o['url']} | {o['texto']}" for o in opcoes)
    msgs = [{"role": "system", "content": SISTEMA.replace("N endereços", f"{n} endereços")},
            {"role": "user", "content": f"Coleção: {colecao.get('nome')} — {colecao.get('descricao', '')}\nCampos: {campos}\n"
                                        f"Página atual: {pagina_titulo}\nLinks oferecidos:\n{lista}"}]
    try:
        r = rodizio.chat(msgs, max_tokens=600)
        m = re.search(r"\{[\s\S]*\}", r.get("conteudo") or "")
        escolhidos = json.loads(m.group(0)).get("links", []) if m else []
    except Exception:  # noqa: BLE001 - sem IA agora: segue a ordem da página
        escolhidos = []
    oferecidos = [o["url"] for o in opcoes]
    validos = [u for u in escolhidos if isinstance(u, str) and u in oferecidos]
    return list(dict.fromkeys(validos))[:n] or oferecidos[:n]


class Agenda:
    """Fila de páginas do agente: (url, profundidade), sem repetir, com teto de páginas. Segura para várias threads:
    a escolha de links pela IA (lenta) acontece fora do lock; `adicionar` (rápido) decide o que entra, na ordem certa."""

    def __init__(self, iniciais: list[str], colecao: dict, profundidade: int = 2, por_pagina: int = 5, limite: int = 50):
        self.fila = [(urldefrag(u)[0], 0) for u in iniciais]
        self.vistos = {u for u, _ in self.fila}
        self.dominios = {dominio(u) for u in iniciais} | {d.lower().removeprefix("www.") for d in colecao.get("dominios", [])}
        self.profundidade = max(0, min(int(profundidade), 4))
        self.por_pagina = max(1, min(int(por_pagina), 10))
        self.limite = max(1, int(limite))
        self.visitadas = 0
        self._trava = threading.Lock()

    def proxima(self):
        with self._trava:
            if not self.fila or self.visitadas >= self.limite:
                return None
            self.visitadas += 1
            return self.fila.pop(0)

    def escolher_links(self, rodizio, colecao: dict, conteudo, prof: int) -> list[str]:
        """Parte lenta (chama a IA): links que a IA quer seguir a partir da página. Não altera a fila."""
        with self._trava:
            if prof >= self.profundidade or self.visitadas + len(self.fila) >= self.limite:
                return []  # o total enfileirado só cresce: se já estourou agora, estoura também na hora de adicionar
            opcoes = candidatos(getattr(conteudo, "links", []), self.dominios, self.vistos)
            vagas = min(self.por_pagina, self.limite - self.visitadas - len(self.fila))
        return escolher(rodizio, colecao, getattr(conteudo, "titulo", ""), opcoes, vagas)

    def adicionar(self, novos: list[str], prof: int) -> list[str]:
        """Parte rápida: entra no fim da fila o que ainda não foi visto, até o teto de páginas."""
        entrou = []
        with self._trava:
            for u in novos:
                if u in self.vistos or self.visitadas + len(self.fila) >= self.limite:
                    continue
                self.vistos.add(u)
                self.fila.append((u, prof + 1))
                entrou.append(u)
        return entrou

    def seguir(self, rodizio, colecao: dict, conteudo, prof: int) -> list[str]:
        """Depois de ler uma página: a IA escolhe os próximos links, que entram no fim da fila."""
        return self.adicionar(self.escolher_links(rodizio, colecao, conteudo, prof), prof)
