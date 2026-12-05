# Catálogo do Laboratório: relatório da etapa E1 (sementes)

Gerado por `tools/lab/catalogo/resolver.mjs`. Não edite à mão: rode `sementes.mjs` e depois `resolver.mjs`.

**5299 substâncias únicas por InChIKey** (meta da E1: ≥ 5.000).

## Sementes por fonte

| Fonte | Linhas no CSV | Pedidos de resolução | Não resolvidos |
|---|---|---|---|
| RENAME 2024 (Apêndice A, nomes DCB) | 420 | 420 | 32 |
| EML da OMS (só nomes; sem vacinas e biológicos) | 650 | 676 | 74 |
| Wikidata, itens com ATC (CC0) | 3150 | 3150 | 241 |
| FDA IID (por UNII) + DCB excipientes (EXA) | 974 + 353 | 1327 | 448 |
| ChEBI, papéis de reagente e de toxicologia (CC BY 4.0) | 2946 | 2946 | 111 |
| PubChem/HSDB com antídoto e tratamento | 3766 | 3766 | 36 |
| DCB consolidada (Anvisa), dicionário de nomes PT | 10463 | — | — |

## Substâncias por família (principal)

| Família | Total | Com nome DCB | Com nome PT do Wikidata (revisão) | Sem nome PT (IA traduz na E3) |
|---|---|---|---|---|
| farmaco | 3152 | 2648 | 118 | 386 |
| excipiente | 647 | 445 | 40 | 162 |
| reagente | 800 | 8 | 151 | 641 |
| toxicologia | 700 | 52 | 523 | 125 |

- Na RENAME: 388; na EML: 503; com ATC: 2904.
- Em mais de uma família: 1235 (a família principal segue a prioridade RENAME → EML → ATC → excipiente → reagente → toxicologia).
- Retiradas pela lista de bloqueio CBRN: 27 (`bloqueados.csv`).
- Fora do teto das famílias de cauda longa (reagente 800, toxicologia 700; ficam as mais citadas na Wikipédia): 3210.
- Não resolvidos: 942 (`nao-resolvidos.csv`). A maioria é biológico, mistura ou forma farmacêutica sem estrutura única no PubChem.

## Licenças

- PubChem, HSDB e FDA IID: domínio público. Wikidata: CC0. ChEBI: CC BY 4.0 (atribuição na página de créditos).
- DCB e RENAME: atos e documentos públicos; guardamos só o nome, o nº DCB e o código ATC.
- EML da OMS (CC BY-NC-SA): **só os nomes**, como semente; nenhum texto da OMS é copiado.
