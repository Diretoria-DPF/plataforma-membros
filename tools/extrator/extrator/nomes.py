# Plataforma de Membros LAIFT
# © 2026 Daniel Pires Francisco. Todos os direitos reservados.
# Licença proprietária: ver LICENSE na raiz do repositório.
"""
nomes.py — nome legível de um item coletado (usado na estruturação e na promoção).

A IA às vezes devolve no lugar do nome um texto vazio ("None"), um objeto inteiro ({'valor': ..., 'trecho': ...}), só o
código da base (P28223, CHEBI:16865) ou uma tradução errada ("Natrium channel"). Aqui cada caso cai para uma opção melhor.
"""
from __future__ import annotations

import ast
import json
import re

PLACEHOLDERS_NOME = frozenset({
    "none", "null", "nan", "nil", "undefined", "n/a", "na", "-", "--", "—",
    "sem nome", "desconhecido", "indefinido", "não informado", "nao informado",
})
# Só o código: ChEBI, Reactome ou acesso do UniProt (formato oficial do UniProt).
CODIGO = re.compile(r"^(?:CHEBI:\d+|R-[A-Z]{3}-\d+|(?:UniProt(?:KB)?:\s*)?(?:[OPQ]\d[A-Z0-9]{3}\d|[A-NR-Z]\d(?:[A-Z][A-Z0-9]{2}\d){1,2}))$", re.I)
PAGINA_TECNICA = re.compile(r"django rest framework|swagger|\bapi\b.*\bframework\b", re.I)
NOME_OFICIAL = re.compile(r"fullName\W+value\W+?\"((?:[^\"\\]|\\.)+)\"")
CHAVE_NA_URL = re.compile(r"CHEBI:\d+|(?<=gene_exact:)[A-Z0-9]+", re.I)  # composto do ChEBI ou gene do UniProt

# Nomes em português conferidos à mão, para itens em que a IA errou ou não achou o nome.
NOMES_CONFERIDOS = {
    "CHEBI:16015": "Ácido L-glutâmico",
    "CHEBI:16865": "Ácido gama-aminobutírico (GABA)",
    "SLC17A7": "Transportador vesicular de glutamato 1 (VGLUT1)",
}


def limpar(v) -> str:
    """Texto do nome: desembrulha {'valor': ...} (objeto ou texto) e tira marcação HTML."""
    if isinstance(v, str) and re.match(r"^\s*\{.*valor", v, re.S):
        for ler in (json.loads, ast.literal_eval):
            try:
                v = ler(v)
                break
            except (ValueError, SyntaxError):
                continue
    if isinstance(v, dict):
        v = v.get("valor")
    if v is None or isinstance(v, (dict, list)):
        return ""
    return re.sub(r"\s+", " ", re.sub(r"</?[a-z]+>", "", str(v), flags=re.I)).strip()


def serve(n: str) -> bool:
    return bool(n) and not n.startswith("{") and n.lower() not in PLACEHOLDERS_NOME and not CODIGO.match(n) and not PAGINA_TECNICA.search(n)


def nome_oficial(campos: dict) -> str:
    """Nome que o UniProt publica, quando está na citação literal do campo nome (evita erro de digitação ou tradução)."""
    v = (campos or {}).get("nome")
    m = NOME_OFICIAL.search(str(v.get("trecho") or "")) if isinstance(v, dict) else None
    return limpar(m.group(1)) if m else ""


def nome_legivel(nome, campos: dict | None, titulo: str = "", url: str = "") -> str:
    """Conferido à mão > oficial da fonte > o da IA > título da página > campos nome/titulo. Vazio se nada serve."""
    campos = campos if isinstance(campos, dict) else {}
    m = CHAVE_NA_URL.search(str(url or ""))
    if m and m.group(0).upper() in NOMES_CONFERIDOS:
        return NOMES_CONFERIDOS[m.group(0).upper()]
    candidatos = [nome_oficial(campos), limpar(nome), limpar(campos.get("nome")), limpar(titulo), limpar(campos.get("titulo"))]
    return next((c for c in candidatos if serve(c)), "")
