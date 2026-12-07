# Conversão das curvas de nervos do Z-Anatomy em malha 3D

Decisão do dono (05/12/2026): usar o Z-Anatomy (CC BY-SA 4.0) e converter os nervos em malha. A atribuição e a licença seguem exatamente o que o pipeline já faz para o Z-Anatomy (`SOURCES.md` §1, `write-licenses.mjs`, tela de Créditos); nada novo foi criado para os nervos. O risco de share-alike e de procedência por objeto continua em `docs/ATLAS_LICENCAS_PENDENTES.md` (P3) e na pesquisa (`PESQUISA_MALHAS_NERVOS.md`, §2.1 e §6): parecer jurídico antes de cobrar.

## O que muda

- `tools/atlas-pipeline/nervos_curvas.py`: regras puras (sem Blender): seleção por nome, bevel fixo, estimativa de triângulos/bytes, cobertura contra `relacoes.json`.
- `export_systems.py` (`nervos_para_malha`): converte, de qualquer coleção do arquivo, as curvas cujo nome é de nervo/plexo/gânglio (palavras-chave) ou igual a um `nome_en` de `relacoes.json`. Pula curva que já tem malha homônima (as 49 malhas de nervo já saem no `nervoso`) e nomes de vasos/núcleos. As malhas vão para a coleção `LAIFT nervos (curvas do Z-Anatomy)`, incluída no sistema `nervoso` em `systems-map.json`. A curva original recebe o sufixo ` (curva)` (o nome anatômico fica na malha, de onde sai o `sid`: `za:<nome>-l/-r`).
- Geometria (constantes em `nervos_curvas.py`): raio 2,5 mm, corte de 4 lados, tampas desligadas, `resolution_u` escolhido entre 3, 2 e 1 para caber em 120 mil triângulos. Curva que já tem espessura própria é mantida (como nos vasos).
- `budgets.json`: `nervoso.lod0` de 3 para 4 MiB (LOD1 segue 2 MiB). O total continua com teto de 45 MiB (último total medido: 37,85 MB; ver `SOURCES.md` §8j).
- Workflow: o passo de exportação passa `--relacoes` e `--relatorio-nervos out/nervos-conversao.json` (sobe no artefato).

## Por que não um sistema novo (`nervos-perifericos`)

Um sistema novo exige mexer em `contracts.js`, `store.js`, `registry-helpers.js`, `layers-panel.js`, `quiz-select.js`, `review-core.js`, `index.schema.json`, `index.json` e nos conteúdos: grande demais para esta etapa. Os nervos já pertencem à camada `nervos` do sistema `nervoso`. O custo esperado (alguns centenas de milhares de bytes) cabe subindo 1 MiB no LOD0. Só vale o sistema novo se o plano B (abaixo) falhar.

## Como disparar

O workflow já existe na `main` (aceita `workflow_dispatch`). Com a branch empurrada:

```
gh workflow run atlas-assets.yml --ref feat/atlas-nervos-3d -f systems=nervoso -f hra=false -f commit=false
gh run watch   # ou: gh run list --workflow atlas-assets.yml --limit 1
gh run download <id> -n atlas-assets-<n>   # baixa o artefato
```

Primeiro rode sem commit. Só depois de conferir, repita com `-f commit=true` (o bot commita `models/**` e `generated/structures.json` na branch).

## O que conferir no resultado

1. Log do passo "Exportar sistemas": linha `NERVOS_RESUMO: candidatas=… convertidos=… sem_espessura=… triangulos=… resolucao_u=… estimativa_bytes_lod0=…`. Esperado: `candidatas` perto de 155; `sem_espessura` baixo (se alto, as curvas não têm bevel nem o raio fixo foi aplicado: ver plano B); `triangulos` ≤ 120 mil.
2. `out/nervos-conversao.json`: `convertidos` (lista de nomes), `cobertura_relacoes.com_3d` / `sem_3d` (quais nós de `relacoes.json` ganharam 3D) e `convertidos_fora_das_relacoes` (nomes a revisar: possíveis falsos positivos de nervo).
3. Passo "Validar": `nervoso.glb` ≤ 4 MiB e `nervoso.lod1.glb` ≤ 2 MiB; total ≤ 45 MiB; sentinelas do nervoso (`brain`, `spinal cord`) intactas.
4. `out/structures.json`: contar `sid` do sistema `nervoso` com `layer: nervos` (antes: 499); procurar `za:vagus-nerve-*`, `za:median-nerve-*`, `za:sciatic-nerve-*`, `za:brachial-plexus*`. Nenhum sid duplicado.
5. Abrir o Atlas na camada Nervos: os tubos aparecem no lugar (posição vem do `matrix_world` da curva) e são clicáveis.

## Plano B

- Estourou o orçamento: (a) baixar `NERVOS_MAX_TRIANGULOS` e/ou `NERVO_RESOLUCOES_U` para (2, 1); (b) LOD1 mais agressivo (`--lod1-ratio 0.15` no passo de otimização do nervoso); (c) sistema novo `nervos-perifericos` com orçamento próprio (2 MiB / 1 MiB), `systems-map.json` e os arquivos de frontend listados acima.
- `sem_espessura` alto ou nervos "tortos": ajustar `NERVO_RAIO_M` / `parametros_bevel`; se as curvas forem NURBS/poly com `bevel_mode` incomum, inspecionar `obj.data.bevel_mode`.
- Falsos positivos ou nervos faltando: ajustar `_PADRAO_NERVO` / `_PADRAO_EXCLUIDO` com base em `convertidos_fora_das_relacoes` e `sem_3d`.
- Licença barrada no parecer jurídico: remover a coleção do `systems-map.json` (ou adicionar os nomes a `exclusoes-licenca.json`) e seguir com modelagem própria esquemática (PESQUISA §5, item 5).

## Não validado sem Blender

Chamadas `bpy` (`new_from_object` com a espessura nova, `bevel_resolution` e `use_fill_caps` em curvas poly/NURBS, atualização do depsgraph), contagem real de triângulos e bytes, nomes reais das 155 curvas (a heurística é por palavra-chave), colisão de `sid` com as 49 malhas, e o comportamento do otimizador sobre tubos finos (a simplificação pode achatá-los).
