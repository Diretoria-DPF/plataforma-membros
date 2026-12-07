# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
painel.py — liga o extrator ao painel admin (docs/PLANO_EXTRATOR.md, X3).

`python -m extrator painel`: pede à API a fila (pedidos feitos pela Diretoria) e as chaves de IA cadastradas no painel;
junta essas chaves às do ambiente (segredos do GitHub/.env, que seguem valendo como reserva), roda cada pedido e devolve
o status e o resumo; no fim informa os modelos gratuitos por provedor e o uso de cada chave do painel.
Variáveis: EXTRATOR_TOKEN (o mesmo secret do Worker) e EXTRATOR_API (padrão https://api.laift.com.br).
Nenhuma chave é impressa: no Actions, cada uma é mascarada no log (::add-mask::) antes de qualquer uso.
"""
from __future__ import annotations

import json
import os
import urllib.request

from . import chaves as ch

API_PADRAO = "https://api.laift.com.br"


def chamar_api(acao: str, args: list, *, env=None, abrir=None) -> dict:
    env = os.environ if env is None else env
    abrir = abrir or urllib.request.urlopen
    corpo = json.dumps({"action": acao, "args": args}).encode("utf-8")
    req = urllib.request.Request(env.get("EXTRATOR_API") or API_PADRAO, data=corpo, method="POST",
                                 headers={"content-type": "application/json", "user-agent": ch.AGENTE})
    with abrir(req, timeout=60) as r:
        j = json.loads(r.read().decode("utf-8"))
    if not j.get("success"):
        raise RuntimeError(f"{acao}: {j.get('message', 'falhou')}")
    return j


def pendentes(*, env=None, abrir=None) -> int:
    """Quantos pedidos esperam na fila do painel (0 sem token ou se a API não responder)."""
    env = os.environ if env is None else env
    if not env.get("EXTRATOR_TOKEN"):
        return 0
    try:
        return int(chamar_api("apiExtratorPendentes", [env["EXTRATOR_TOKEN"]], env=env, abrir=abrir).get("pendentes") or 0)
    except Exception:  # noqa: BLE001 - na dúvida, não instala nada
        return 0


def mascarar_no_actions(chaves: list[dict], saida=print) -> None:
    if os.environ.get("GITHUB_ACTIONS") == "true":
        for c in chaves:
            saida(f"::add-mask::{c['chave']}")


def chaves_do_painel(fila: dict, provedores: dict, env: dict) -> list:
    """Chaves ativas do painel como Chave do rodízio (ref = id da linha, para devolver o uso)."""
    out = []
    for c in fila.get("chaves") or []:
        prov = c.get("provedor")
        if prov in provedores and ch.base_url(provedores[prov], env) is not None and c.get("chave"):
            k = ch.Chave(prov, c["chave"])
            k.ref = c.get("id")
            out.append(k)
    return out


def rodar(*, env=None, abrir=None, coletar=None, saida=print) -> dict:
    """Uma passada pela fila do painel. Devolve {pedidos, ok, falhas}."""
    from .cli import coletar as coletar_padrao

    env = dict(os.environ if env is None else env)
    token = env.get("EXTRATOR_TOKEN", "")
    if not token:
        saida("EXTRATOR_TOKEN ausente: fila do painel desligada")
        return {"pedidos": 0, "ok": 0, "falhas": 0}
    coletar = coletar or coletar_padrao
    fila = chamar_api("apiExtratorFila", [token], env=env, abrir=abrir)
    mascarar_no_actions(fila.get("chaves") or [], saida)
    prov = ch.carregar_provedores()
    do_painel = chaves_do_painel(fila, prov, env)
    todas = do_painel + [k for k in ch.chaves_do_ambiente(prov, env) if k.valor not in {p.valor for p in do_painel}]
    rodizio = ch.Rodizio(todas, prov, env)
    resumo = {"pedidos": len(fila.get("pedidos") or []), "ok": 0, "falhas": 0}
    saida(f"fila do painel: {resumo['pedidos']} pedido(s); chaves: {len(do_painel)} do painel + {len(todas) - len(do_painel)} do ambiente")
    for p in fila.get("pedidos") or []:
        pedido = {"colecao": p["colecao"], "limite": p.get("limite") or 50}
        if p.get("urls"):
            pedido["urls"] = p["urls"]
        if p.get("agente"):
            pedido["agente"] = True
        try:
            r = coletar(pedido, rodizio=rodizio)
            status = "concluido" if r.get("ok", 0) > 0 or r.get("erros", 0) == 0 else "falhou"
            res = {k: r.get(k, 0) for k in ("ok", "pulados", "bloqueados", "erros")}
        except Exception as e:  # noqa: BLE001 - o pedido falha, a fila segue
            status, res = "falhou", {"erros": 1, "mensagem": f"{type(e).__name__}: {str(e)[:200]}"}
        chamar_api("apiExtratorResultado", [token, {"id": p["id"], "status": status, "resultado": res}], env=env, abrir=abrir)
        resumo["ok" if status == "concluido" else "falhas"] += 1
        saida(f"pedido {p['id']} ({p['colecao']}): {status} {json.dumps(res, ensure_ascii=False)}")
    try:
        modelos = ch.listar_modelos(prov, todas, env)
    except Exception:  # noqa: BLE001 - lista de modelos é informativa
        modelos = {}
    uso = [{"id": k.ref, "chamadas": k.chamadas, "tokens": k.tokens, "erros": k.erros} for k in todas if getattr(k, "ref", None)]
    if resumo["pedidos"]:
        try:
            from .cli import gravar_uso
            gravar_uso(rodizio.uso())  # relatório do `status --uso`
        except Exception:  # noqa: BLE001 - relatório é informativo
            pass
    chamar_api("apiExtratorEstado", [token, {"modelos": {p: [m for m in ms if not m.startswith("(erro")] for p, ms in modelos.items()}, "uso": uso}], env=env, abrir=abrir)
    return resumo
