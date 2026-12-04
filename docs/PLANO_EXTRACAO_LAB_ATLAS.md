# Plano de extração: Laboratório e Atlas completos

> 04/12/2026. Decisões da Diretoria nas três rodadas de alinhamento. Levantamento das fontes em `docs/ATLAS_LEVANTAMENTO_FONTES.md`.

## 1. Decisões

| Tema | Decisão |
|---|---|
| Fontes não comerciais (NC) | Entram. Extraímos fatos e números com citação; o texto é reescrito do zero, sem cópia nem paráfrase colada, e figuras nunca são copiadas. Cada registro de fonte NC leva `nc: true`, para desligar num clique antes de qualquer cobrança. |
| Público | Laboratório e Atlas abertos ao público geral. Créditos discretos, numa seção própria. |
| Fotos | Abertas (inclusive NC, com marca) e próprias aparecem na tela. Fotos de fabricante com direitos reservados ficam só no acervo privado R2, como referência: o crédito não autoriza exibi-las. |
| Texto da IA | Publica com selo "gerado automaticamente" e entra na fila de revisão do conselho. |
| Prioridade | 1. Receptoma do Atlas. 2. Completar o Laboratório. 3. Atlas celular por sistema. 4. Ponte substância→corpo. |
| Cloudflare | D1 para o grafo consultável; Workers AI no rodízio de reescrita (com Gemini, Groq e NVIDIA); Vectorize para a busca semântica da literatura. O R2 continua como acervo bruto. |
| Vectorize | Indexa tudo que for acessível. Texto completo sem licença declarada serve só para a busca interna; a tela mostra apenas trecho curto citado. |
| Patentes | Lens.org, WIPO PATENTSCOPE, Espacenet (EPO OPS), USPTO (PatentsView), INPI Brasil e SureChEMBL. |
| Chaves novas (formulário seguro do ambiente, nunca no chat) | NCBI E-utilities, Semantic Scholar, CORE, Lens.org, EPO OPS, Flickr e Openverse. A da NVIDIA fica com a Diretoria. |
| Idiomas | Todos. Os nomes e textos publicados são em PT-BR; a fonte original fica citada no idioma de origem. |

## 2. Domínios a liberar (5 linhas)

O serviço de ambientes aceitou 3 domínios (www.uniprot.org, www.rcsb.org, alphafold.ebi.ac.uk) e recusou os lotes seguintes.
Para incluir o resto, abra as configurações do ambiente **LAIFT (plataforma e DPF Labs)**, em **Network access → Allowed domains**, e cole as linhas abaixo.

**L1. Bases moleculares e vias**
files.rcsb.org, data.rcsb.org, www.guidetopharmacology.org, reactome.org, string-db.org, www.rhea-db.org, hmdb.ca, go.drugbank.com,
www.bindingdb.org, www.wikipathways.org, dgidb.org, pharos.nih.gov, rest.kegg.jp, obofoundry.org, purl.obolibrary.org, geneontology.org,
www.ebi.ac.uk (já liberado), ftp.ebi.ac.uk, www.pdbe.org (opcional), www.ensembl.org

**L2. Atlas celular e anatomia**
humanatlas.io, apps.humanatlas.io, cellxgene.cziscience.com, api.cellxgene.cziscience.com, data.humancellatlas.org, service.azul.data.humancellatlas.org,
portal.brain-map.org, api.brain-map.org, tabula-sapiens.sf.czbiohub.org, bodyparts3d.dbcls.jp, lifesciencedb.jp, anatomography.dbcls.jp,
www.ebi.ac.uk/gxa (dentro do EBI), hpo.jax.org, ontology.jax.org, www.informatics.jax.org, www.proteinatlas.org (já), dbarchive.biosciencedbc.jp,
www.kenhub.com (só referência), teachmeanatomy.info (só referência)

**L3. Literatura mundial**
api.openalex.org, api.semanticscholar.org, core.ac.uk, api.core.ac.uk, scielo.org, search.scielo.org, bdtd.ibict.br, catalogodeteses.capes.gov.br,
www.doabooks.org, directory.doabooks.org, oatd.org, www.dart-europe.org, pesquisa.bvsalud.org, lilacs.bvsalud.org, ci.nii.ac.jp, www.koreascience.kr,
arxiv.org, www.medrxiv.org, eutils.ncbi.nlm.nih.gov, www.base-search.net

**L4. Patentes**
api.lens.org, www.lens.org, patentscope.wipo.int, www.wipo.int, ops.epo.org, worldwide.espacenet.com, search.patentsview.org, api.patentsview.org,
data.uspto.gov, ppubs.uspto.gov, busca.inpi.gov.br, www.gov.br/inpi (já em www.gov.br), patents.google.com (só consulta), www.j-platpat.inpit.go.jp,
www.kipris.or.kr, cprs.patentstar.com.cn, www.surechembl.org (já)

**L5. Imagens e farmacologia**
api.openverse.org, openverse.org, www.flickr.com, api.flickr.com, live.staticflickr.com, openi.nlm.nih.gov, collections.nlm.nih.gov, ihm.nlm.nih.gov,
www.mindat.org, rruff.info, consultas.anvisa.gov.br, www.anvisa.gov.br, www.ema.europa.eu (já), dailymed.nlm.nih.gov (já), www.sigmaaldrich.com (acervo),
www.merckmillipore.com (acervo), www.fishersci.com (acervo), www.thermofisher.com (acervo), images.nasa.gov (amostras minerais), www.si.edu

## 3. Ordem de execução

1. **Receptoma (L1 + L2).**
   - UniProt: 1.657 receptores humanos revisados.
   - Expressão por tipo celular: HPA e ASCT+B.
   - Ligantes e afinidades: GtoPdb e ChEMBL.
   - Estruturas: PDB e AlphaFold, no visor 3D próprio.
   - Tudo gravado no D1, com fonte, licença e marca `nc` por aresta.
2. **Laboratório (L1 + L3 + L4).**
   - Completar as propriedades físico-químicas e a toxicologia com as fontes novas.
   - Ligar as patentes pelo SureChEMBL e pelo Lens.
   - Fotos: Openverse/Flickr, NLM e Mindat/RRUFF.
3. **Atlas celular por sistema.** Cell Ontology, HPA e CELLxGENE, um sistema por vez, como o do sangue.
4. **Ponte substância→corpo.** Consulta no D1 que liga substância → alvo → célula → estrutura 3D; a tela vem depois do portão visual.
5. **Literatura.** OpenAlex e as bases nacionais indexadas no Vectorize; a Guia e o tutor citam os trechos.

Em todas as linhas: robots.txt respeitado, UA genérico, nada de contornar bloqueio, lista CBRN, bruto no R2 com SHA-256, e o registro de fontes atualizado a cada base nova.
