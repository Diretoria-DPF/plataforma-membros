# Pesquisa: malhas 3D de nervos periféricos para o Atlas

> 05/12/2026. Só leitura + `curl` em texto bruto. Onde não deu para confirmar, está escrito "não confirmado". Nenhum código do app foi alterado.

## 1. Por que o Atlas quase não tem nervos

**Fato (medido em `frontend/modulos/anatomia-3d/data/atlas/generated/structures.json`):** sistema `nervoso` = 499 estruturas (342 do HRA, 157 do Z-Anatomy). Entre as 157 do Z-Anatomy, os únicos "nervos" são: `Cochlear nerve`, raízes motora e sensitiva do trigêmeo (l/r), 9 núcleos de nervos cranianos, gânglios espinais e gânglios do tronco simpático. Não há nenhum nervo periférico: nem óptico, nem vago, nem ciático, nem plexos. (O `docs/atlas-conteudo/molecular/nervoso.json` citado na tarefa é a coleta molecular UniProt/ChEBI, não malhas.)

**Não foi por licença.** `tools/atlas-pipeline/exclusoes-licenca.json` só retira rim, pelve renal, cóclea, vestíbulo e os materiais `Brain-Inner`, `White matter` e `Brain`. Nenhum nervo está na lista.

**Causa provável (hipótese forte, não confirmada no .blend): filtro de tipo de objeto.** `tools/atlas-pipeline/export_systems.py` (função `is_exportable_object`, linhas ~140-143) descarta tudo que não seja `obj.type == "MESH"`. O próprio histórico do projeto já mostrou o mesmo problema com vasos e esôfago: `docs/AUDITORIA_ATLAS_2026-12-05.md` diz que no Z-Anatomy os vasos "são curvas com espessura, e o exportador só levava malhas"; o script ganhou `curvas_para_malha()` e `CURVAS_COLECOES`, mas só para `"Cardiovascular system"` e `"Oesophagus"`. A coleção `7: Nervous system & Sense organs` (460 malhas na listagem do CI, `SOURCES.md` §8c) nunca teve o mesmo tratamento, e a listagem `--list-collections` só conta `MESH`, então curvas de nervos nunca apareceram nos relatórios. Para confirmar: abrir o `Startup.blend` e contar objetos por `obj.type` dentro da coleção do sistema nervoso e das coleções de "Bonus collection" (não feito: exige baixar o `Z-Anatomy.zip`, 86.734.957 bytes, que não foi baixado nesta pesquisa).

Que o Z-Anatomy TEM nervos periféricos: não confirmado por contagem de objetos, mas há evidência indireta. A issue #16 do repositório (aberta por terceiros, 11/11/2026) descreve nominalmente "cranial nerves V–XII and their branches, the cervical plexus, the cervical sympathetic trunk and the greater occipital nerve" como objetos do repositório; e o `TA2.csv` da raiz do repo tem 475 linhas com "nerve" (terminologia, não prova de malha).

## 2. Fontes candidatas

### 2.1 Z-Anatomy (GitHub `Z-Anatomy/Models-of-human-anatomy`)
- Arquivo: `Z-Anatomy.zip` 86.734.957 B (`git/trees/master`), contém `Startup.blend`. Formato: Blender. Repositório com push em 04/12/2026.
- Nervos: existem segundo a issue #16 (cranianos V–XII e ramos, plexo cervical, tronco simpático cervical, n. occipital maior). Quantidade exata e tipo (malha/curva): **não confirmado** (precisa abrir o .blend). Plexo braquial, plexo lombossacral, ciático, nervos espinais dos membros: **não confirmado**.
- Licença (texto bruto de `License.txt`, https://raw.githubusercontent.com/Z-Anatomy/Models-of-human-anatomy/master/License.txt):
  > "All the code and content shared by 'Z-Anatomy' is under Creative Commons Attribution-ShareAlike 4.0 International License."
  > "You must distribute any derivative work based on part or whole of the data from this database under the same license."
  > modelos de referência "included and adapted": "Brainder" and "White matter" from the University of Washington; "Cranial Nerves and Foramina - by University of Dundee, CAHID - CC-BY 4.0"; "Anatomy of the Inner Ear - ... CC-BY-NC-SA 4.0"; "Kidney - by Lissie Cowley - CC-BY-NC 4.0".
  Texto da licença: http://creativecommons.org/licenses/by-sa/4.0/
- Mantenedor, na issue #16 (https://github.com/Z-Anatomy/Models-of-human-anatomy/issues/16, resposta de 11/11/2026), sobre exatamente os nervos/vasos da cabeça e do pescoço: "If your purpose is to create a proprietary app, please only use the original model from BodyParts3D and not the one modified by Z-Anatomy. Otherwise please share the code and modified models under a compatible license." Nas issues #12 e #13: "The code of an app that is meant to read the model can not be considered something separate. The whole things is a derivated solution and the code must therefore be shared." Documento de licenças do projeto (https://docs.google.com/document/d/1peWW_7IiVgTTAwcI_auv38YSJ6qGWRuTMxzzhkRpXIk): "(FAQ: Yes, the integration of (a part of) the model inside an app made to read it requires sharing the modified model and the code of this app...)". Essa é a interpretação do autor, não necessariamente o que a CC BY-SA 4.0 exige; mas sinaliza risco de disputa. Sobre a procedência por objeto, o mantenedor diz na #13 que "Some parts have been found/transmitted without more information; I already tried and failed knowing more about it."
- Compatibilidade comercial: **a CC BY-SA 4.0 em si permite uso comercial** (com atribuição e share-alike). Riscos: (a) a interpretação de share-alike do mantenedor (código do app aberto) conflita com o plano de pacote separado; (b) partes NC/sem licença embutidas no pacote declarado BY-SA (Dundee NC-SA, Cowley NC, Washington sem licença); (c) a procedência dos nervos cranianos é incerta (ver 2.4).

### 2.2 BodyParts3D (DBCLS, Japão)
- URLs: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html , lista de partes `.../data/bodyparts3d/LATEST/isa_parts_list_e.txt` (2.905 partes) e `partof_parts_list_e.txt` (1.368).
- Formato: OBJ (zip, redução 99%): `isa_BP3D_4.0_obj_99.zip` 136 MB; `partof_BP3D_4.0_obj_99.zip` 62 MB (tamanhos conforme a página de download). Não baixados.
- Nervos (contados na lista `isa_parts_list_e.txt`): só 55 nomes com "nerve", todos de cabeça/órbita: n. óptico (D/E), troclear (D/E), oftálmico, lacrimal, frontal, supratroclear, supra-orbital, nasociliar, etmoidal anterior e posterior, infratroclear, ciliar longo (D/E), ciliar curto, gânglio ciliar (D/E), mais genéricos ("nerve", "cranial nerve", "nerve trunk"); fora isso `spinal cord` (FMA7647) e `central canal of spinal cord`. **Não há** vago, facial, glossofaríngeo, hipoglosso, plexos, nervos espinais nem ciático. Ou seja, cobre ~28 folhas concretas e nenhum nervo de tronco/membros.
- Licença atual (página https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html, atualizada 27/02/2025), texto bruto: "The license for this database is specified in the Creative Commons Attribution 4.0 International. ... 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International'." Página de descrição: "License CC BY". Histórico: "2025/02/27 'License' is updated"; a Release 4.0 dos dados é de 19/06/2013. **Atenção:** o nosso `SOURCES.md` §3 e o `License.txt` do Z-Anatomy dizem CC BY-SA 2.1 Japan, e o modelo do Dundee ainda cita "CC Attribution-Share Alike 2.1 Japan" (Sketchfab). Se a CC BY 4.0 vale retroativamente para os arquivos da Release 4.0: **não confirmado juridicamente**; o site apresenta a licença vigente sem ressalva por versão. Texto: https://creativecommons.org/licenses/by/4.0/
- Comercial: CC BY 4.0 permite, com atribuição. É a fonte que o próprio mantenedor do Z-Anatomy indica para app proprietário.

### 2.3 HuBMAP / Human Reference Atlas (HRA) 3D Reference Objects
- API: https://apps.humanatlas.io/api/v1/reference-organs (81 entradas, lidas por `curl`). Rótulos: olho E/D, trompa, rim, pelve renal, joelho E/D, mama, ovário, tonsila, ureter, tecido adiposo, vasculatura (`blood vasculature`), **brain**, **spinal cord**, coração, laringe, fígado, pulmão, linfonodo, brônquio, boca, omento, pâncreas, pelve, placenta, próstata, pele, intestinos, baço, esterno, timo, traqueia, bexiga, útero etc.
- Nervos periféricos 3D: **nenhum**. Só encéfalo (Allen, `3d-allen-f-brain.glb` v1.4) e medula espinal (`3d-vh-f-spinal-cord.glb` v1.1, 17,9 x 408,8 x 81,9 mm; a medula já está no Atlas). A coleção `https://purl.humanatlas.io/collection/hra` tem tipos `2d-ftu, 3d-ftu, asct-b, ctann, millitome, omap, ref-organ, vascular-geometry`; o único item "nerve" é a tabela ASCT+B `peripheral-nervous-system` (tabela de células/biomarcadores, não malha).
- Formato: GLB. Licença, campo bruto do JSON-LD (https://purl.humanatlas.io/ref-organ/spinal-cord-female/v1.1 e `.../collection/hra`): `"license": "https://creativecommons.org/licenses/by/4.0/"`. CC BY 4.0, comercial permitido com atribuição.

### 2.4 Dundee CAHID "Cranial Nerves and Foramina" (via Sketchfab)
- https://sketchfab.com/3d-models/none-a9358ee7a6dd4ea18a3622114405a4c7 , autor "University of Dundee, CAHID", 3.465.160 faces, `isDownloadable: false`, campo `license` vazio na API (`https://api.sketchfab.com/v3/models/a9358ee7...`).
- Descrição bruta: "In this model, you can see where the 12 cranial nerves originate... Produced by Sophia Lappe. This model is based upon the BodyParts3D data set, © The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan."
- O Z-Anatomy credita esse modelo como "CC-BY 4.0". Isso é **inconsistente** com a nota do próprio autor (derivado de BodyParts3D SA 2.1 JP). Licença efetiva: **não confirmada**; não use sem contato com o Dundee/CAHID. Mesmo autor tem "The Nervous System" (nervos espinais + coluna, 5.646.998 faces, não baixável, mesma nota de BodyParts3D) e "Nerves of the Eye".

### 2.5 Sketchfab (só CC0/CC BY)
- API pública de busca funcionou. Há modelos avulsos CC BY com nervos (ex.: "Left Brachial Plexus", 3dCAMP, CC Attribution, 103.700 faces, https://sketchfab.com/3d-models/none-80ea658479b744f3ab7caea6ac41fbe6; "Brachial_plexus", docart3mis, CC Attribution, 9.560 faces; "Bony Pelvis with Neurovascular Supply from MRI", audreybyrd, CC Attribution, 970.024 faces). São peças isoladas, de autores diferentes, escalas e posições diferentes, sem nomenclatura TA2, sem garantia de que o autor tem direito sobre a base (muitos usam BodyParts3D/Z-Anatomy como molde). Também "Neurology" do próprio Z-Anatomy (CC Attribution-ShareAlike, 3.261.100 faces). Conjunto completo de nervos coerente: **não encontrado**. Download exige conta/token; não feito.

### 2.6 NIH 3D
- https://3d.nih.gov é aplicativo JS; a busca e as rotas de API testadas (`/api/search`, `/api/v1/search`, `/api/v1/entries`) retornaram 404/HTML. Malhas de nervos e licença por item: **não confirmado**.

## 3. Resumo comparativo

| Fonte | Nervos periféricos | Formato | Licença (bruta) | Uso comercial |
|---|---|---|---|---|
| Z-Anatomy | existem (cranianos V–XII, plexo cervical, simpático...) mas quantidade/tipo não confirmados; plexos de membros não confirmados | .blend (zip 86,7 MB) | CC BY-SA 4.0 + terceiros NC/NC-SA/sem licença | Sim pela BY-SA, mas: share-alike (mantenedor exige código aberto), procedência incerta |
| BodyParts3D | só órbita (~28 folhas) + medula | OBJ | CC BY 4.0 (site, 27/02/2025); histórico BY-SA 2.1 JP | Sim |
| HRA | nenhum (só encéfalo e medula) | GLB | CC BY 4.0 | Sim |
| Dundee Cranial Nerves | 12 pares (modelo) | Sketchfab, não baixável | vazio; credita BodyParts3D SA 2.1 JP | Não confirmado |
| Sketchfab CC BY | peças avulsas | variado | por modelo | Sim por item, qualidade/procedência irregular |
| NIH 3D | não confirmado | - | não confirmado | não confirmado |

## 4. Conclusão e recomendação

1. **Não existe, entre as fontes abertas conferidas, um conjunto pronto, coerente e sem ressalva de "todos os nervos"** (12 pares + espinais + plexos + ramos). O HRA e o BodyParts3D, que têm licença mais limpa (CC BY), quase não têm nervos.
2. **Melhor fonte para cobrir tudo: Z-Anatomy**, a única com nervos de cabeça, pescoço e provavelmente tronco/membros num esqueleto de nomes TA2 que já bate com os `sid`. O motivo de o Atlas não ter os nervos é, muito provavelmente, o filtro `obj.type != "MESH"` em `export_systems.py`; converter curvas de nervos em malha (como já feito para vasos) deve trazê-los. A licença permite uso comercial, mas o pacote tem de seguir o share-alike e o mantenedor sustenta que o código do app também deve ser aberto: esse risco já está no `docs/ATLAS_LICENCAS_PENDENTES.md` (P3) e precisa de parecer jurídico antes de cobrar.
3. **Complemento limpo (CC BY): BodyParts3D** só para o que ele cobre (óptico, troclear, ramos do oftálmico, ciliares).

## 5. Próximos passos (precisam de OK do Daniel)

1. Baixar `Z-Anatomy.zip` (86,7 MB, no commit já fixado em `sourceVersion`) em pasta isolada, e rodar um script Blender somente-leitura que liste, por coleção, `type` e nome dos objetos com "nerve|plexus|ganglion|ramus|branch" (confirma a hipótese das curvas e dá a contagem real).
2. Se forem curvas: estender `CURVAS_COLECOES` de `export_systems.py` para a coleção do sistema nervoso, converter com bevel, exportar `nervoso` (ou novo sistema `nervos-perifericos`) respeitando o orçamento de 3 MB/1 MB do nervoso (provável necessidade de LOD agressivo ou GLB separado).
3. Checar cada objeto de nervo contra a lista de terceiros do `License.txt`: nervos cranianos podem ter vindo do modelo do Dundee (CC BY 4.0 declarado, mas base BodyParts3D SA 2.1 JP). Escrever ao CAHID/Dundee e ao Z-Anatomy (issue #16 já aberta) perguntando por objeto.
4. Decisão jurídica sobre share-alike (pacote de modelos separado em CC BY-SA 4.0) antes de qualquer cobrança.
5. Plano B se o jurídico recusar o share-alike: modelar os nervos principais por conta própria (modelagem esquemática por trajeto, marcada como "esquema" como já foi feito com paratireoides) ou usar BodyParts3D + HRA para o que cobrem e deixar o resto sem 3D.

## 6. Riscos

- Share-alike e interpretação do mantenedor sobre abrir o código do app (risco alto para app comercial).
- Procedência por objeto desconhecida no Z-Anatomy; mesma situação que gerou as exclusões de rim, cóclea e cérebro.
- Licença do BodyParts3D mudou de BY-SA 2.1 JP para BY 4.0 em 2025; aplicação aos dados da Release 4.0 (2013) não confirmada juridicamente.
- Peso: 3 MB (LOD0) para o nervoso hoje já está no limite.
- A tarefa não confirmou se as 460 malhas de `7: Nervous system & Sense organs` incluem nervos além dos 157 exportados.

## Confirmação no arquivo (2026-12-05, Startup.blend, Blender 3.5)
Download de `Z-Anatomy.zip` (86.734.957 B, tamanho igual ao do repositório) em pasta isolada; leitura somente-leitura dos blocos do `.blend` por script (nomes de objetos, curvas e malhas; nada foi aberto nem executado).
- Totais: 7.184 objetos, 2.910 malhas (ME) e 1.898 curvas (CU).
- **Nervos estão como curvas:** 155 curvas e 49 malhas têm nome de nervo, plexo ou gânglio. Controle: artérias 219 curvas e 6 malhas; veias 140 curvas e 8 malhas, o mesmo padrão dos vasos, que o exportador já converte em `CURVAS_COLECOES`.
- Nomes-chave presentes como curva: vago (2), facial (1), mediano (6), ulnar (11), radial (5), femoral (5), isquiático (5), plexo braquial (18, entre troncos, divisões e fascículos).
- Conclusão: a hipótese do filtro `obj.type == "MESH"` se confirma. Falta estender a conversão de curvas para as coleções de nervos e rodar o exportador (Blender headless no Actions). Risco jurídico do share-alike segue em aberto (parecer antes de cobrar).
- Script de leitura: rascunho no scratchpad da sessão (não versionado).
