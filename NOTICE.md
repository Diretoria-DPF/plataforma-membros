# NOTICE — Plataforma de Membros LAIFT

Copyright (c) 2026 Daniel Pires Francisco. Todos os direitos reservados ao
código próprio, nos termos do arquivo [LICENSE](LICENSE).

Este repositório reúne **materiais com regimes jurídicos diferentes**. A
licença proprietária do `LICENSE` vale somente para o código e os conteúdos
originais do titular. Os itens abaixo seguem as licenças de seus autores.

## 1. Código e conteúdo próprios (licença proprietária)
- `frontend/` (exceto `frontend/modulos/anatomia-3d/vendor/`, `frontend/vendor/` e `frontend/modulos/anatomia-3d/models/`)
- `worker/src/`, `worker/test/`, `worker/scripts/`
- `sql/`, `tools/`, `docs/`

> Atenção: parte de `frontend/modulos/` veio do antigo repositório
> `o-bala-vip`, mesclado com histórico preservado. A autoria desses módulos
> deve ser confirmada antes do registro no INPI (ver
> `docs/juridico/REGISTRO_INPI_SOFTWARE.md`).

## 2. Modelos 3D e dados com licença própria
| Material | Onde | Licença | Obrigação principal |
|---|---|---|---|
| Z-Anatomy (arquivos GLB por sistema, com versões LOD1 derivadas; sem as peças NC ou sem licença, retiradas em 05/12/2026 — ver `tools/atlas-pipeline/exclusoes-licenca.json`) | `frontend/modulos/anatomia-3d/models/zanatomy/` | CC BY-SA 4.0 | Atribuição e compartilhamento pela mesma licença das adaptações |
| Human Reference Atlas / HuBMAP (17 arquivos GLB) | `frontend/modulos/anatomia-3d/models/hra/` | CC BY 4.0 | Atribuição |
| Textos derivados da Wikipédia PT (fichas do Atlas) | `frontend/modulos/anatomia-3d/data/atlas/content/` | CC BY-SA 4.0 | Atribuição e mesma licença |
| Dados da Wikidata | idem | CC0 | Nenhuma |
| Catálogo de substâncias do Laboratório: campos do ChEMBL (EMBL-EBI) | `frontend/modulos/laboratorio/catalogo/chembl/` | CC BY-SA 3.0 | Atribuição (vai em cada arquivo e na ficha) e mesma licença; **pacote separado** |
| Catálogo de substâncias: papéis e identificadores do ChEBI (EMBL-EBI) | `frontend/modulos/laboratorio/catalogo/`, `tools/lab/catalogo/sementes/` | CC BY 4.0 | Atribuição (página do catálogo) |
| Catálogo de substâncias: PubChem e HSDB (NLM), FDA Inactive Ingredient Database, CAMEO Chemicals (NOAA), NIOSH/OSHA, EPA, PAC Chemical Database (Depto. de Energia), NCI (EUA) | idem | Domínio público | Citar a fonte de cada valor (feito na ficha) |
| Catálogo de substâncias: Fichas Internacionais de Segurança Química (ICSC), OIT/OMS | ILO/WHO | Uso autorizado pela Diretoria em 04/12/2026 | Citar "ICSC, OIT/OMS" em cada valor (feito na ficha) |
| Catálogo de substâncias: Wikidata | idem | CC0 | Nenhuma |
| Catálogo de substâncias: logP experimental, SangsterLogP (Cirino, Sangster, Charochkina, Tetko; doi:10.5281/zenodo.19387552) | `tools/lab/catalogo/externas/dados/` e fichas | CC BY 4.0 | Atribuição (citação na lista de fontes da ficha) |
| Catálogo de substâncias: logP e pKa experimentais, Bertsch, Suñer, Pinheiro e Zamora (doi:10.5281/zenodo.13208946) | idem | CC BY 4.0 | Atribuição (idem) |
| Catálogo de substâncias: logP experimental do EPI Suite (EPA), curado por NovaMechanics (doi:10.5281/zenodo.14333718) | idem | CC BY 4.0 | Atribuição (idem) |
| Catálogo de substâncias: solubilidade aquosa, AqSolDB (Sorkun, Khetan e Er, Sci Data 2019; doi:10.7910/DVN/OVHAW8), sem as linhas vindas do eChemPortal | idem | CC0 1.0 | Nenhuma (citamos mesmo assim) |
| Catálogo de substâncias: propriedades experimentais do EPA CompTox Chemicals Dashboard (Williams et al. 2017, doi:10.1186/s13321-017-0247-6; OPERA/PHYSPROP, Mansouri et al. 2018, doi:10.1186/s13321-018-0263-1) | idem | Dados abertos da EPA, sem restrição de copyright | Citação (feita na ficha) |
| Catálogo de substâncias: 109 fotos das substâncias, do Wikimedia Commons (achadas pela propriedade P18 do Wikidata), reduzidas a 240 px de largura e recomprimidas em JPEG | `frontend/modulos/laboratorio/catalogo/fotos/` (lista com autor, licença e página em `fotos.json`) | por foto: domínio público, CC0, CC BY 4.0 ou CC BY-SA 2.0/2.5/3.0/4.0 (FAL, GFDL-only, NC e ND recusadas) | Autor, licença com link, página do arquivo e indicação das alterações, junto da foto e nos créditos da ficha; as fotos BY-SA continuam BY-SA |
| Catálogo de substâncias: classificação GHS do ECHA (C&L Inventory, via PubChem) | idem | Reuso autorizado com citação da fonte | Citar a fonte (feito na ficha) |
| Catálogo de substâncias: DCB (Anvisa) e RENAME 2024 (Ministério da Saúde) | `tools/lab/catalogo/sementes/` | Atos e documentos públicos | Só nomes, nº DCB e código ATC |
| Catálogo de substâncias: lista de medicamentos essenciais da OMS | `tools/lab/catalogo/sementes/eml-oms.csv` | CC BY-NC-SA 3.0 IGO | **Só os nomes**, como lista-semente; nenhum texto da OMS é copiado nem publicado |

Textos das licenças e a atribuição detalhada de cada arquivo estão em
`frontend/modulos/anatomia-3d/models/LICENSES/` (`ATTRIBUTION.md`,
`CC-BY-4.0.txt`, `CC-BY-SA-4.0.txt`). Esses arquivos **não** podem ser
relicenciados como proprietários e **ficam fora** do objeto de registro de
programa de computador.

## 3. Bibliotecas de terceiros
Lista completa, com versões e licenças, em
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## 4. Marcas
"LAIFT" e o logotipo não são licenciados. Ver `LICENSE`, item 5.
