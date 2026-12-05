# Catálogo do Laboratório: relatório da etapa E1 (sementes)

Gerado por `tools/lab/catalogo/resolver.mjs`. Não edite à mão: rode `sementes.mjs` e depois `resolver.mjs`.

> Correção de identidade de 05/12/2026 aplicada sem o PubChem (`corrigir-identidade.mjs`): polímeros e misturas já separados; a rejeição das sementes resolvidas por nome ou UNII depois que o CAS falhou entra na próxima execução completa do `resolver.mjs`.

**5227 substâncias únicas por InChIKey** (meta da E1: ≥ 5.000).

## Sementes por fonte

| Fonte | Linhas no CSV | Pedidos de resolução | Não resolvidos |
|---|---|---|---|
| RENAME 2024 (Apêndice A, nomes DCB) | 420 | 420 | 30 |
| EML da OMS (só nomes; sem vacinas e biológicos) | 650 | 676 | 69 |
| Wikidata, itens com ATC (CC0) | 3150 | 3150 | 229 |
| FDA IID (por UNII) + DCB excipientes (EXA) | 973 + 353 | 1326 | 125 |
| ChEBI, papéis de reagente e de toxicologia (CC BY 4.0) | 2946 | 2946 | 109 |
| PubChem/HSDB com antídoto e tratamento | 3766 | 3766 | 36 |
| DCB consolidada (Anvisa), dicionário de nomes PT | 10463 | — | — |

## Substâncias por família (principal)

| Família | Total | Com nome DCB | Com nome PT do Wikidata (revisão) | Sem nome PT (IA traduz na E3) |
|---|---|---|---|---|
| farmaco | 3140 | 2640 | 116 | 384 |
| excipiente | 587 | 413 | 37 | 137 |
| reagente | 800 | 8 | 152 | 640 |
| toxicologia | 700 | 52 | 523 | 125 |

- Na RENAME: 388; na EML: 501; com ATC: 2893.
- Em mais de uma família: 1228 (a família principal segue a prioridade RENAME → EML → ATC → excipiente → reagente → toxicologia).
- Retiradas pela lista de bloqueio CBRN: 27 (`bloqueados.csv`).
- Fora do teto das famílias de cauda longa (reagente 800, toxicologia 700; ficam as mais citadas na Wikipédia): 3214.
- Polímeros e misturas: 423 fichas sem estrutura (313 polímeros, 110 misturas; `polimeros-misturas.csv`, regra de nome em `lib/identidade.mjs`). Não recebem 3D de monômero nem propriedades de molécula pequena.
- Não resolvidos: 598 (`nao-resolvidos.csv`). A maioria é biológico, mistura ou forma farmacêutica sem estrutura única no PubChem.

## Licenças

- PubChem, HSDB e FDA IID: domínio público. Wikidata: CC0. ChEBI: CC BY 4.0 (atribuição na página de créditos).
- DCB e RENAME: atos e documentos públicos; guardamos só o nome, o nº DCB e o código ATC.
- EML da OMS (CC BY-NC-SA): **só os nomes**, como semente; nenhum texto da OMS é copiado.
