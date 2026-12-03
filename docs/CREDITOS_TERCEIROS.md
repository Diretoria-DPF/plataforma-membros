# Créditos de terceiros: o que precisa de crédito e onde ele aparece

**Inventário de 01/12/2026** (pedido do dono: "listar todas as partes que precisam ofertar os créditos"). Fonte única
para a futura página "Créditos e licenças" da plataforma e para o espaço de créditos de cada módulo.
Coluna **Situação**: "conferida" = licença lida na fonte; "a confirmar" = registrada de memória ou por terceiros, a
conferir antes da página pública.

## 1. Bibliotecas de código embutidas (vão junto com o site)
| Parte | Licença | Situação | Onde é usada | Crédito hoje |
|---|---|---|---|---|
| three.js 0.186.1 | MIT | conferida (`THIRD_PARTY_LICENSES.md`) | Atlas 3D | só no arquivo de licenças |
| 3Dmol.js 2.5.5 | BSD-3-Clause | conferida | Atlas (moléculas), Laboratório, Estúdio, Reações químicas (janela 3D) | arquivo de licenças; na janela 3D das Reações, nota "Visualização: 3Dmol.js (BSD-3)" |
| Chart.js 4.5.1 | MIT | conferida | Atlas (farmacocinética) | só no arquivo de licenças |
| Draco decoder (Google) | Apache-2.0 | conferida (página do projeto google/draco, 01/12) | Atlas (descompactar modelos) | página /licencas |
| meshoptimizer decoder | MIT | conferida (cabeçalho do arquivo distribuído, 01/12) | Atlas | página /licencas |
| SmilesDrawer 2.1.7 e 2.3.0 | MIT | conferida | Laboratório, Quiz | só no arquivo de licenças |
| OpenChemLib 8.6.0 | BSD-3-Clause | conferida | Estúdio; gera os modelos 3D das Reações (no build, `tools/lab/gerar-desenhos-reacoes.mjs`) | arquivo de licenças; nota na janela 3D das Reações |
| RDKit MinimalLib 2026.3.6 (pelo CDN jsDelivr) | BSD-3-Clause | conferida | Estúdio (e o motor de grupos funcionais) | só no arquivo de licenças |
| html5-qrcode 2.3.8 | Apache-2.0 | conferida | Terminal de presença | só no arquivo de licenças |
| qrcode-generator (Kazuhiko Arase) | MIT | conferida | Crachá (QR) | cabeçalho do arquivo |

MIT, BSD e Apache pedem que o aviso de licença acompanhe o código distribuído. Hoje isso está em `THIRD_PARTY_LICENSES.md`
e nas pastas `vendor/`; falta uma página pública que liste essas bibliotecas.

## 2. Modelos 3D do Atlas
| Parte | Licença | Situação | Crédito hoje |
|---|---|---|---|
| Z-Anatomy (Lluís Vinent), 20 arquivos GLB | CC BY-SA 4.0 | conferida (`models/LICENSES/ATTRIBUTION.md`) | painel de créditos do Atlas |
| Human Reference Atlas (HuBMAP) | CC BY 4.0 | conferida | painel de créditos do Atlas |
| Estruturas com origem NC ou sem licença (8 suspeitas de NC e 174 nós de cérebro) | — | pendente (`docs/ATLAS_LICENCAS_PENDENTES.md`) | — |
| `body.glb` (modelo de reserva) | sem licença documentada | pendente | — |

CC BY-SA exige crédito **e** que obras derivadas desses modelos mantenham a mesma licença.

## 3. Dados consultados ao vivo (aparecem na tela)
| Fonte | Usada em | Licença ou termos | Situação |
|---|---|---|---|
| PubChem (NCBI/NIH) | Laboratório, Quiz, Estúdio (nomes, estruturas, propriedades) | dados majoritariamente de domínio público; o NCBI pede citação | a confirmar |
| NCI CACTUS | Laboratório (estrutura e imagem de reserva) | termos do NCI | a confirmar |
| Wikidata | Laboratório (nº CAS) | CC0 | a confirmar |
| ChEBI (EBI) | Quiz, Laboratório (papel biológico), conferência das Reações | CC BY 4.0 | conferida (ebi.ac.uk/chebi, 01/12) |
| ChEMBL (EBI) | Estúdio (atividades biológicas) | CC BY-SA 3.0 | conferida (ebi.ac.uk/chembl, 01/12) |
| UniChem (EBI) | Estúdio (identificadores cruzados) | termos de uso do EMBL-EBI (atribuição pela boa prática científica) | termos do EMBL-EBI conferidos (01/12); página própria do UniChem não carregou |
| RxNav / RxClass (NLM) | Quiz (classe ATC, RxCUI) | termos de uso da NLM (pedem atribuição) | a confirmar |
| openFDA | Toxicologia (alertas) | domínio público, com aviso de isenção | a confirmar |
| RCSB PDB | Atlas (estruturas de proteínas, pelo proxy) | CC0, com pedido de citação | a confirmar |
| Europe PMC, OpenAlex, Crossref, Semantic Scholar, SciELO | Biblioteca LAIFT (metadados de artigos) | variam (OpenAlex é CC0) | a confirmar |

## 4. Previstas no plano das reações e do Atlas celular (`docs/planos/QUIMICA-E-ATLAS-CELULAR.md`)
| Fonte | Para quê | Licença | Situação |
|---|---|---|---|
| Acervo PBC de células do sangue (Acevedo et al., Data in Brief 2020; Hospital Clínic de Barcelona) | **em uso**: 144 fotos (24 por tipo: neutrófilo, linfócito, monócito, eosinófilo, basófilo, plaqueta) na rodada "uma célula por vez" do Microscópio, com crédito na legenda; lista em `frontend/modulos/microscopio/fotos/sangue/fotos.json`, gerada por `tools/atlas-content/fotos-pbc.py` | CC BY 4.0 | conferida na API do Mendeley Data (`data_licence`) e no artigo (Europe PMC) em 02/12. Fotos do analisador CellaVision DM96, coloração May Grünwald-Giemsa, rótulos de patologistas clínicos; 4 fotos recusadas na conferência visual (`fotos-pbc-excluir.txt`) |
| Berkshire Community College Bioscience Image Library (via Wikimedia Commons) | **em uso**: 5 fotos reais no módulo Lâminas (epitélio colunar com caliciformes, músculo liso, músculo esquelético, neurônio motor, esfregaço de sangue), com crédito na legenda; lista em `frontend/modulos/laminas/fotos/fotos.json` | CC0 1.0 | conferida na API do Commons arquivo por arquivo em 02/12. A foto do músculo cardíaco (preto e branco) foi recusada na conferência visual |
| Fotos de lâminas de outros autores no Commons: Dr. S. Girod e Anton Becker (músculo cardíaco, `Glanzstreifen.jpg`), Kilbad e Mikael Häggström (pele, H&E), Yale Rosen (alvéolos pulmonares) | **em uso**: 3 fotos no módulo Lâminas, com crédito na legenda; lista em `frontend/modulos/laminas/fotos/fotos.json` | CC BY 2.5; CC0; CC BY-SA 2.0 | conferidas na API do Commons em 02/12 (consulta única em lote). A da pele foi recortada para tirar os rótulos; a de CC BY-SA segue a mesma licença na versão convertida |
| Fotos de parasitologia e urinálise no Commons: Ajay Kumar Chaurasiya, Joel Mills, Rian Kabir, Dr Graham Beards e CDC/PHIL | **em uso**: 23 fotos no Microscópio (4 em 03/12, 2º lote: Cryptococcus na tinta da China, cisto de Entamoeba no tricrômico de Stefan Walkowski, levedura na urina de Mediocreclementine em CC0 e SARS-CoV-2 do NIAID em CC BY 2.0); (fase de desafio das áreas M2, M3 e M4; 9 de microbiologia e cristais em 03/12, de Dr Graham Beards, Ajay Kumar Chaurasiya, Lance Wheeler, Doruk Salancı e Y tambe), com crédito na legenda; lista em `frontend/modulos/microscopio/fotos/areas/fotos.json` | CC BY 4.0; CC BY-SA 4.0; CC BY-SA 3.0; CC BY 2.0; domínio público | conferidas na API do Commons em 03/12 (consulta em lote). Escolhidas na conferência visual entre 31 candidatas; recusadas as compostas, os desenhos, as de microscopia eletrônica e as que não mostravam a estrutura com clareza |
| Human Protein Atlas (fotos de tecidos e células) | **em uso**: 7 fotos na aba Células do sangue (Lâminas), com crédito na legenda de cada foto (anticorpo, link da página do HPA, licença com link e alterações feitas); lista em `anatomia-3d/data/atlas/celulas/sangue-fotos.json` | CC BY 4.0 | conferida no texto da [página de licença do HPA](https://www.proteinatlas.org/about/licence) em 01/12 (**corrigido**: a 1ª versão deste inventário dizia CC BY-SA 4.0). O HPA pede "image credit: Human Protein Atlas", link direto para a imagem na versão do atlas (v26.proteinatlas.org) e a citação de Uhlén et al., Science 2015 |
| Rhea | reações bioquímicas | CC BY 4.0 | conferida (página de licença do Rhea, 01/12) |
| Gene Ontology (organelas da aba Células do sangue) | componentes celulares | CC BY 4.0 | conferida ([política do GO](https://geneontology.org/docs/go-citation-policy/), 01/12) |
| Cell Ontology (tipos celulares da aba Células do sangue) | tipos celulares | CC BY 4.0 | conferida no [Bioregistry](https://bioregistry.io/cl) (registro de terceiros), 01/12 |
| Uberon | anatomia (tecidos e órgãos) | a confirmar | a confirmar |
| UniProt | proteínas | CC BY 4.0 | a confirmar |
| Tabelas ASCT+B do Human Reference Atlas | órgão → estrutura → tipo celular | CC BY 4.0 (a confirmar para as tabelas) | a confirmar |
| Wikidata (propriedades dos 118 elementos) | base de conhecimento interna (`conhecimento/`), não exibida | CC0 1.0 | a confirmar (CC0 não exige crédito; citar por boa prática) |
| SureChEMBL (EMBL-EBI) | busca de patentes como critério de veracidade (interno) | CC BY-SA 3.0 (a confirmar) | a confirmar |

## 5. Onde os créditos devem aparecer
1. **Página pública "Créditos e licenças"** (`/licencas`, criada em 01/12): gerada de `frontend/licencas-dados.js` por
   `frontend/scripts/gerar-licencas.mjs`. Só mostra licença conferida; o que não deu para ler na fonte aparece com o
   link dos termos da fonte. Pendente de leitura (hosts fora da rede desta sessão): PubChem, CACTUS, RxNav, openFDA,
   RCSB PDB, Europe PMC, OpenAlex, Crossref.
2. **Espaço de créditos de cada módulo** (rodapé ou botão "Créditos"): só as fontes daquele módulo. O Atlas já tem o
   dele; a tela Reações químicas e a aba Células do sangue já têm o seu (01/12; o da aba cita o HPA quando a célula tem
   foto); faltam Laboratório (bancada), Estúdio,
   Quiz, Toxicologia e Biblioteca.
3. **Na própria imagem** quando for foto de terceiros (ex.: Human Protein Atlas): legenda com autor ou fonte, licença e
   link, como pedem a licença e a própria fonte (o HPA pede "image credit" e o link da imagem na versão do atlas).
4. **Livros do acervo**: citação (autor, título, edição, capítulo e página) na ficha que se apoia neles. Não são
   créditos de licença; o texto da plataforma é próprio.
