# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
cli.py — linha de comando do extrator (roda igual na máquina do dono e no GitHub Actions).

  python -m extrator modelos                    lista os modelos gratuitos de cada provedor com chave configurada
  python -m extrator coletar <pedido.json>      executa um pedido de coleta (coleção, fontes/URLs, limite)
  python -m extrator status [coleção]           resumo das coleções guardadas (itens, fontes, tamanho)

Pastas: EXTRATOR_DADOS (padrão: coletas/ na raiz do repositório, fora do site e do Git) e EXTRATOR_CACHE (padrão:
.cache/extrator). Chaves: ver provedores.json (várias por variável). Nunca imprime chave.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

from . import chaves as ch
from . import destinos as dst
from .agente import Agenda, dominio
from .armazenar import Base, id_estavel
from .estruturar import estruturar
from .extrair import de_resposta
from .rede import Bloqueado, Buscador

RAIZ = Path(__file__).resolve().parents[3]
DIR_COLECOES = Path(__file__).resolve().parent.parent / "colecoes"
MIN_TEXTO = 200  # menos que isso: página de verificação, vazia ou só menu


def pastas() -> tuple[Path, Path]:
    dados = Path(os.environ.get("EXTRATOR_DADOS") or RAIZ / "coletas")
    cache = Path(os.environ.get("EXTRATOR_CACHE") or RAIZ / ".cache" / "extrator")
    return dados, cache


def carregar_colecao(nome: str) -> dict:
    return json.loads((DIR_COLECOES / f"{nome}.json").read_text(encoding="utf-8"))


def coletar(pedido: dict, *, buscador: Buscador | None = None, rodizio=None, saida=print) -> dict:
    """Executa um pedido: para cada URL (ou fonte da coleção) baixa, extrai, estrutura e guarda. Retomável."""
    dados, cache = pastas()
    col = carregar_colecao(pedido["colecao"])
    buscador = buscador or Buscador(cache / "http")
    if rodizio is None:
        prov = ch.carregar_provedores()
        rodizio = ch.Rodizio(ch.chaves_do_ambiente(prov), prov)
    base = Base(dados, col["nome"])
    resumo = {"ok": 0, "pulados": 0, "bloqueados": 0, "erros": 0}
    alvos = pedido.get("urls") or [u for f in col.get("fontes", []) for u in f.get("urls", [])]
    limite = int(pedido.get("limite") or len(alvos))
    # Agente navegador (X5): a IA escolhe os próximos links de cada página, no mesmo domínio, até o limite de páginas.
    agenda = Agenda(alvos, col, pedido.get("profundidade", 2), pedido.get("por_pagina", 5), limite) if pedido.get("agente") else None
    fila = iter(alvos[:limite])
    fonte_do_dominio = {dominio(u): f["nome"] for f in col.get("fontes", []) for u in f.get("urls", [])}
    while True:
        if agenda:
            proxima = agenda.proxima()
            if proxima is None:
                break
            url, prof = proxima
        else:
            url, prof = next(fila, None), 0
            if url is None:
                break
        fonte = pedido.get("fonte") or next((f["nome"] for f in col.get("fontes", []) if url in f.get("urls", [])), None) or fonte_do_dominio.get(dominio(url), "web")
        licenca = next((f.get("licenca") for f in col.get("fontes", []) if f["nome"] == fonte), pedido.get("licenca", "uso interno"))
        try:
            r = buscador.buscar(url, render=bool(pedido.get("render")))
            if r.status >= 400:
                resumo["erros"] += 1
                saida(f"  HTTP {r.status}: {url}")
                continue
            cont = de_resposta(url, r.tipo, r.corpo, col.get("seletores"), adaptativo=bool(col.get("seletores")))
            if len(cont.texto) < MIN_TEXTO:
                # Página de verificação, vazia ou só com menu: não vira item (a próxima execução tenta de novo).
                resumo["erros"] += 1
                saida(f"  conteúdo insuficiente ({len(cont.texto)} caracteres): {url}")
                continue
            if agenda:
                novos = agenda.seguir(rodizio, col, cont, prof)
                if novos:
                    saida(f"  agente: +{len(novos)} link(s) a seguir a partir de {url}")
            hash_conteudo = hashlib.sha1(cont.texto.encode("utf-8")).hexdigest()[:16]
            if base.conteudo_igual(url, hash_conteudo):
                resumo["pulados"] += 1  # mesma página, mesmo conteúdo: não gasta IA
                continue
            item = estruturar(rodizio, col, cont)
            chave_nat = next((str(v.get("valor")) for k, v in item["campos"].items() if k == col.get("chave_natural")), None)
            item.update({"id": id_estavel(url, chave_nat), "url": url, "hash_conteudo": hash_conteudo, "licenca": licenca, "uso": "interno" if licenca == "uso interno" else "publicavel"})
            c = base.guardar([item], fonte)
            resumo["ok"] += c["novos"] + c["atualizados"]
            resumo["pulados"] += c["iguais"]
            saida(f"  ok: {item['nome']} ({url})")
        except Bloqueado as e:
            resumo["bloqueados"] += 1
            saida(f"  robots.txt: {e}")
        except ch.LimiteEsgotado as e:
            saida(f"  IA sem cota agora ({e}); o restante fica para a próxima execução")
            break
        except Exception as e:  # noqa: BLE001 - um item com erro não derruba o pedido
            resumo["erros"] += 1
            saida(f"  erro em {url}: {type(e).__name__}: {str(e)[:200]}")
    resumo["uso_ia"] = rodizio.uso() if hasattr(rodizio, "uso") else []
    return resumo


def status(nome: str | None = None) -> list[dict]:
    dados, _ = pastas()
    out = []
    for d in sorted(p for p in dados.glob("*") if p.is_dir() and (not nome or p.name == nome)):
        b = Base(dados, d.name)
        tam = sum(f.stat().st_size for f in d.rglob("*.gz"))
        out.append({"colecao": d.name, "itens": len(b.indice), "fontes": sorted({r[3] for r in b.indice.values()}), "kb": round(tam / 1024, 1)})
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="extrator", description="Extrator de dados da plataforma LAIFT")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("modelos")
    c = sub.add_parser("coletar")
    c.add_argument("pedido")
    s = sub.add_parser("status")
    s.add_argument("colecao", nargs="?")
    for nome, ajuda in (("sincronizar", "envia ao R2/Drive só o que mudou"), ("restaurar", "baixa do R2/Drive o que falta localmente")):
        d = sub.add_parser(nome, help=ajuda)
        d.add_argument("--destinos", default="", help="r2,drive (padrão: os configurados no ambiente)")
    lp = sub.add_parser("limpar", help="apaga lotes antigos, local e nos destinos")
    lp.add_argument("--meses", type=int, default=12)
    lp.add_argument("--destinos", default="")
    sub.add_parser("drive-autorizar", help="na máquina do dono: obtém o refresh token do Google Drive")
    pr = sub.add_parser("promover", help="pacotes por módulo e trechos na base da Guia (só licença aberta)")
    pr.add_argument("--sem-enviar", action="store_true", help="só grava os pacotes locais")
    sub.add_parser("app", help="abre o aplicativo local (tela no navegador: chaves, coleta aqui ou na nuvem, painel)")
    pn = sub.add_parser("painel", help="roda a fila de pedidos do painel admin (EXTRATOR_TOKEN)")
    pn.add_argument("--contar", action="store_true", help="só imprime quantos pedidos esperam (sem dependências)")
    a = ap.parse_args(argv)
    if a.cmd == "app":
        from . import app as aplicativo
        return aplicativo.main()
    if a.cmd in ("sincronizar", "restaurar", "limpar"):
        dados, _ = pastas()
        destinos = dst.destinos_do_ambiente(nomes=[x for x in a.destinos.split(",") if x])
        if not destinos and a.cmd != "limpar":
            print("nenhum destino configurado (R2_* ou GOOGLE_DRIVE_*): nada a fazer")
            return 0
        if a.cmd == "sincronizar":
            dst.sincronizar(dados, destinos)
        elif a.cmd == "restaurar":
            dst.restaurar(dados, destinos)
        else:
            dst.limpar(dados, destinos, a.meses)
        return 0
    if a.cmd == "promover":
        from .painel import chamar_api
        from .promover import promover
        dados, _ = pastas()
        colecoes = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in DIR_COLECOES.glob("*.json")}
        token = os.environ.get("EXTRATOR_TOKEN", "")
        enviar = None
        if token and not a.sem_enviar:
            def enviar(pacote, trechos):
                r = chamar_api("apiExtratorIndexar", [token, {"pacote": pacote, "trechos": trechos}])
                print(f"  {pacote}: {r.get('aceitos', 0)} trecho(s) na base da Guia")
        promover(dados, colecoes, enviar=enviar)
        return 0
    if a.cmd == "painel":
        from .painel import pendentes, rodar
        if a.contar:
            print(pendentes())
            return 0
        r = rodar()
        return 0 if r["falhas"] == 0 else 1
    if a.cmd == "drive-autorizar":
        from .drive_autorizar import autorizar
        return autorizar()
    if a.cmd == "modelos":
        prov = ch.carregar_provedores()
        chaves = ch.chaves_do_ambiente(prov)
        print(json.dumps({"chaves": [k.rotulo for k in chaves], "modelos_gratis": ch.listar_modelos(prov, chaves)}, ensure_ascii=False, indent=1))
    elif a.cmd == "coletar":
        pedido = json.loads(Path(a.pedido).read_text(encoding="utf-8"))
        partes = [{k: v for k, v in pedido.items() if k != "extras"}] + list(pedido.get("extras") or [])
        prov = ch.carregar_provedores()
        rodizio = ch.Rodizio(ch.chaves_do_ambiente(prov), prov)  # um rodízio só para o pedido inteiro
        total = {"ok": 0, "pulados": 0, "bloqueados": 0, "erros": 0}
        for parte in partes:
            print(f"coleção {parte['colecao']} ({parte.get('fonte', 'fontes da coleção')})")
            r = coletar(parte, rodizio=rodizio)
            for k in total:
                total[k] += r[k]
        total["uso_ia"] = rodizio.uso()
        print(json.dumps(total, ensure_ascii=False, indent=1))
        return 0 if total["erros"] == 0 or total["ok"] > 0 else 1
    else:
        print(json.dumps(status(a.colecao), ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
