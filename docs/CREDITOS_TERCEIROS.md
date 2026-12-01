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
| Draco decoder (Google) | Apache-2.0 | a confirmar | Atlas (descompactar modelos) | nenhum |
| meshoptimizer decoder | MIT | a confirmar | Atlas | nenhum |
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
| ChEBI (EBI) | Quiz, Laboratório (papel biológico) | CC BY 4.0 | a confirmar |
| ChEMBL (EBI) | Estúdio (atividades biológicas) | CC BY-SA 3.0 | a confirmar |
| UniChem (EBI) | Estúdio (identificadores cruzados) | a confirmar | a confirmar |
| RxNav / RxClass (NLM) | Quiz (classe ATC, RxCUI) | termos de uso da NLM (pedem atribuição) | a confirmar |
| openFDA | Toxicologia (alertas) | domínio público, com aviso de isenção | a confirmar |
| RCSB PDB | Atlas (estruturas de proteínas, pelo proxy) | CC0, com pedido de citação | a confirmar |
| Europe PMC, OpenAlex, Crossref, Semantic Scholar, SciELO | Biblioteca LAIFT (metadados de artigos) | variam (OpenAlex é CC0) | a confirmar |

## 4. Previstas no plano das reações e do Atlas celular (`docs/planos/QUIMICA-E-ATLAS-CELULAR.md`)
| Fonte | Para quê | Licença | Situação |
|---|---|---|---|
| Human Protein Atlas (fotos de tecidos e células) | **em uso**: 7 fotos na aba Células do sangue (Lâminas), com crédito na legenda de cada foto (anticorpo, link da página do HPA, licença com link e alterações feitas); lista em `anatomia-3d/data/atlas/celulas/sangue-fotos.json` | CC BY-SA 4.0 (as fotos recortadas seguem a mesma licença) | conferida (página de licença do HPA, 01/12) |
| Rhea | reações bioquímicas | CC BY 4.0 | conferida (página de licença do Rhea, 01/12) |
| Gene Ontology (organelas da aba Células do sangue) | componentes celulares | CC BY 4.0 | conferida ([política do GO](https://geneontology.org/docs/go-citation-policy/), 01/12) |
| Cell Ontology (tipos celulares da aba Células do sangue) | tipos celulares | CC BY 4.0 | conferida no [Bioregistry](https://bioregistry.io/cl) (registro de terceiros), 01/12 |
| Uberon | anatomia (tecidos e órgãos) | a confirmar | a confirmar |
| UniProt | proteínas | CC BY 4.0 | a confirmar |
| Tabelas ASCT+B do Human Reference Atlas | órgão → estrutura → tipo celular | CC BY 4.0 (a confirmar para as tabelas) | a confirmar |
| Wikidata (propriedades dos 118 elementos) | base de conhecimento interna (`conhecimento/`), não exibida | CC0 1.0 | a confirmar (CC0 não exige crédito; citar por boa prática) |
| SureChEMBL (EMBL-EBI) | busca de patentes como critério de veracidade (interno) | CC BY-SA 3.0 (a confirmar) | a confirmar |

## 5. Onde os créditos devem aparecer
1. **Página pública "Créditos e licenças"** (a criar), gerada a partir de um registro único em código, com todas as
   linhas das seções 1 a 4 em uso.
2. **Espaço de créditos de cada módulo** (rodapé ou botão "Créditos"): só as fontes daquele módulo. O Atlas já tem o
   dele; a tela Reações químicas e a aba Células do sangue já têm o seu (01/12; o da aba cita o HPA quando a célula tem
   foto); faltam Laboratório (bancada), Estúdio,
   Quiz, Toxicologia e Biblioteca.
3. **Na própria imagem** quando for foto de terceiros (ex.: Human Protein Atlas): legenda com autor ou fonte, licença e
   link, como pede a CC BY-SA.
4. **Livros do acervo**: citação (autor, título, edição, capítulo e página) na ficha que se apoia neles. Não são
   créditos de licença; o texto da plataforma é próprio.
