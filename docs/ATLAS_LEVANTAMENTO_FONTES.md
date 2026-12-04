# Atlas: levantamento e linhas de extração (do órgão à escala nano)

> 04/12/2026. Registro de fontes em `tools/atlas-content/registro-fontes.json` (mesmo vocabulário do catálogo do Laboratório).
> Regras que valem para tudo abaixo: só licenças abertas (nunca NC); share-alike em pacote separado; robots.txt respeitado;
> nenhum dado inventado; texto de saúde só a partir de fonte aberta conferida e com revisão humana; lista de bloqueio CBRN.

## 1. O que o Atlas tem hoje

| Camada | Hoje | Lacuna |
|---|---|---|
| Estruturas 3D (Z-Anatomy + HRA) | 2.427 estruturas, 12 sistemas | rim, cóclea e vestíbulo com licença NC; 174 nós de cérebro sem licença (`ATLAS_LICENCAS_PENDENTES.md`) |
| Fichas de conteúdo | 215 (143 geradas automaticamente, 72 herdadas; nenhuma revisada) | 9% das estruturas com ficha |
| IDs de ontologia nas fichas | Wikidata 99, MeSH 85, CID-10 72, TA2 67, FMA 26, UBERON 23 | sem UBERON, não há ponte para células e genes |
| Células | 150 menções em 126 fichas; Atlas celular só do sangue (Cell Ontology) | demais sistemas sem hierarquia celular |
| Receptores e proteínas | 24 estruturas do PDB, herdadas e sem revisão | nenhum mapa receptor → célula → órgão |
| Compostos, processos, vias | 45 compostos, 15 processos, 19 vias, 1 cenário | sem ligação a alvos moleculares com fonte |

## 2. As oito escalas e as fontes de cada uma

A ligação entre as escalas é por identificador aberto, não por texto: UBERON (estrutura) → CL (célula) → UniProt (proteína/receptor)
→ PDB/AlphaFold (estrutura 3D atômica) → ChEBI/InChIKey (substância, a mesma chave do Laboratório).

| Escala | Fontes | Situação da licença (lida na fonte em 04/12) |
|---|---|---|
| E1 órgão e estrutura | UBERON, FMA, HRA 3D, Wikidata | UBERON CC BY 3.0 ✔; HRA CC BY 4.0 ✔; Wikidata CC0 ✔; FMA não lida |
| E2 tecido e célula | Cell Ontology, ASCT+B (HRA), Human Protein Atlas, CELLxGENE | CL CC BY 4.0 ✔; HPA CC BY 4.0 ✔ (menos terceiros); ASCT+B e CELLxGENE não lidas |
| E3 função e processo | Gene Ontology, Reactome, WikiPathways | GO CC BY 4.0 ✔; Reactome e WikiPathways não lidas |
| E4 receptor e alvo | UniProt (1.657 receptores humanos revisados), IUPHAR/BPS GtoPdb, HPA | UniProt não lida; GtoPdb aparece como BY-SA na página do HPA (iria para pacote separado) |
| E5 estrutura molecular (nano) | PDB, AlphaFold DB, EMDB, ChEBI | ChEBI CC BY 4.0 ✔; EMDB "distribuído sem restrição" (sem licença formal); PDB e AlphaFold não lidas |
| E6 interação e reação | ChEMBL (já em pacote BY-SA), Rhea, IntAct, STRING, HMDB | ChEMBL ✔ separado; as demais não lidas |
| E7 doença e fenótipo | Mondo, HPO | Mondo CC BY 4.0 ✔; HPO não lida |
| E8 literatura | Europe PMC OA, PMC, OpenAlex, SciELO, BDTD, DOAB, J-STAGE | licença **por item**: só entram artigos, teses e livros CC BY ou CC0 |

Fora, com evidência:
- **OpenStax Anatomy and Physiology 2e**: o repositório dos fontes declara CC BY-NC-SA 4.0.
- **AlphaFold 3**: CC BY-NC-SA 4.0, segundo a página de licença do HPA.
- **Livros-texto** (Gray's, Moore, Netter, Junqueira, Guyton, Silverthorn): servem só para o revisor conferir; nada é copiado.

## 3. Literatura do mundo: como a varredura funciona

Teses, livros e artigos não viram texto copiado. A varredura faz três coisas:

1. **Índice** (metadados): título, autores, país, ano, DOI, licença, órgão/célula/proteína citados. Fontes: OpenAlex, Europe PMC, SciELO, BDTD, DOAB, J-STAGE. Metadados entram mesmo quando o texto é fechado; o link leva à fonte.
2. **Fatos com citação**: só de itens CC BY ou CC0, com a licença lida no próprio item. O fato vira um registro (`sujeito, relação, objeto, referência, trecho curto`), não um parágrafo.
3. **Texto da ficha**: escrito a partir dos fatos, marcado como gerado, e só sai do rascunho com o revisor credenciado (`ATLAS_CONTENT_POLICY.md` §5).

Cobertura por país:
- **Brasil**: BDTD, SciELO, BVS/LILACS.
- **Europa**: Europe PMC, DART-Europe.
- **EUA**: PMC.
- **Japão**: J-STAGE.
- **Austrália**: Research Data Australia.
- **Mundo**: OpenAlex e DOAB.

CNKI (China) e bases pagas ficam só no índice, se os metadados forem abertos.

## 4. Modelo para a integração futura (substância dentro do corpo)

Grafo com uma aresta por fato, sempre com `fonte`, `licenca`, `referencia` e `evidencia`:

```
Substância (InChIKey) ─liga-se a (Ki/IC50/EC50, ChEMBL ou GtoPdb)→ Receptor (UniProt)
Receptor ─expresso em (nível, HPA/ASCT+B)→ Tipo celular (CL) ─parte de→ Estrutura (UBERON ↔ sid do 3D)
Receptor ─participa de (GO/Reactome)→ Processo ─efeito→ Fenótipo/Doença (HPO/Mondo)
Receptor ─estrutura atômica (PDB/AlphaFold)→ visor 3D molecular (já existe no Laboratório)
```

Com isso, a tela do futuro faz o caminho "remédio → em que receptores atua → em que células eles estão → em que órgão do 3D ficam
→ que processo muda". Cada passo mostra a fonte.

## 5. Processo de cada fonte (igual ao do catálogo)

1. Ler a licença e o robots.txt na fonte; gravar a evidência no registro.
2. Guardar o bruto no acervo privado R2 (`laift-acervo-fontes`), com SHA-256.
3. Converter para o formato do Atlas, com IDs, fonte e referência por valor.
4. Validar: ID bem formado, fonte cadastrada, filtro NC, lista CBRN e orçamento de peso.
5. Publicar dados; texto só depois da revisão humana.

## 6. Bloqueio atual

O proxy deste ambiente recusa a maioria dos sites das bases. O pedido de liberação de 20 domínios foi recusado pelo serviço de ambientes em 04/12.
O que funciona hoje:
- EBI: OLS, ChEBI, EMDB, IntAct e PDBe;
- API do UniProt;
- Human Protein Atlas;
- cdn.humanatlas.io;
- Wikidata;
- Europe PMC e PMC;
- J-STAGE, figshare, Zenodo e GitHub raw.

Para destravar o resto, libere estes domínios nas configurações do ambiente:
- www.uniprot.org, www.rcsb.org, alphafold.ebi.ac.uk;
- www.guidetopharmacology.org, reactome.org, humanatlas.io;
- obofoundry.org, cellxgene.cziscience.com, api.openalex.org;
- scielo.org, bdtd.ibict.br, www.doabooks.org;
- www.wikipathways.org, string-db.org, www.rhea-db.org.

## 7. Linhas de desenvolvimento, em ordem

| # | Linha | Entra com o que já está liberado | Entrega |
|---|---|---|---|
| L1 | Ponte de IDs | UBERON e CL via OLS; Wikidata | UBERON em cada sid do 3D (hoje 23 de 2.427) |
| L2 | Atlas celular por sistema | CL + HPA (tipo celular) | hierarquia de células de cada órgão, como a do sangue |
| L3 | Receptoma | HPA (licença lida) + lista UniProt (após ler a licença) | mapa receptor → célula → órgão, com nível de expressão e fonte |
| L4 | Escala nano | PDBe (EBI) + ChEBI | estrutura atômica dos receptores no visor 3D próprio |
| L5 | Índice da literatura | Europe PMC OA (licença por artigo) | referências abertas por estrutura, célula e receptor |
| L6 | Integração com o Laboratório | ChEMBL (pacote separado) + L3 | "onde esta substância age no corpo" |
| L7 | Licenças do 3D | `ATLAS_LICENCAS_PENDENTES.md` | rim e cérebro pelo HRA; decisão sobre a orelha interna |
