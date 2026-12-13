# Bulário educativo LAIFT: método de curadoria e hierarquia

Versão 1, 12/12/2026. Tipo de trabalho: **revisão rápida estruturada, feita por IA, sem dupla revisão humana e sem registro de protocolo**. Não é revisão sistemática (ver seção 10). Conteúdo educativo: não substitui orientação de profissional de saúde e nunca traz dose ou conduta para uma pessoa.

Dados ligados a este método:
- `frontend/modulos/bulario/dados/protocolos/` (7 condições, `internacional.json`, `referencias.json`)
- `frontend/modulos/bulario/dados/guia/hierarquia.json` (grupos, ordem de relevância, níveis do guia)

## 1. Pergunta de revisão (formato PICO adaptado)

| Elemento | Definição |
|---|---|
| População | Adultos com uma das 7 condições: hipertensão, dor crônica, dislipidemia, depressão, diabetes tipo 2, doença coronariana, asma |
| Intervenção | Tratamento com medicamentos e medidas de base descritos em documento oficial |
| Comparação | O que o SUS adota (PCDT/Conitec) e o que a OMS e outros países adotam |
| Desfechos | Etapas do tratamento, classes e remédios, exames de acompanhamento, quando procurar especialista, pontos de divergência |
| Pergunta | "O que os documentos oficiais e a melhor evidência disponível dizem sobre o tratamento de [condição] em adultos, e onde divergem?" |

## 2. Fontes de busca

| Ordem | Fonte | Uso |
|---|---|---|
| 1 | Conitec/Ministério da Saúde (PCDT, Diretrizes Metodológicas) | O que vale no SUS |
| 2 | Bulário Eletrônico e dados abertos da ANVISA | Bula oficial, tipo do registro (referência, genérico, similar) |
| 3 | OMS e órgãos oficiais de outros países | Base geral e comparação entre países |
| 4 | PubMed (E-utilities), Europe PMC, Crossref, DataCite | Revisões e estudos, metadados e DOI |
| 5 | Repositórios de teses e acervo local (livros) | Contexto didático |

Regras de busca: registrar base, plataforma, data e termos de cada busca (itens 1, 8 e 13 do PRISMA-S). Site que recusar robô (403, captcha, 429 repetido) não é forçado; troca-se de fonte e a falha fica registrada. Sem Sci-Hub, proxy ou disfarce.

## 3. Critérios de inclusão e exclusão

| Inclui | Exclui |
|---|---|
| Documento oficial vigente (PCDT, bula, diretriz de órgão público ou sociedade científica) | Texto sem autoria ou órgão identificável |
| Revisão sistemática, ensaio clínico, estudo observacional com dado verificável (DOI, PMID ou URL oficial) | Metadado que não se confirma (autor, ano ou DOI divergentes) |
| Tese e dissertação de repositório institucional | Patente como prova de eficácia (pode entrar só como dado histórico) |
| Livro-texto do acervo, com página | Conteúdo comercial, publicidade, blog sem fonte |
| Português, inglês, espanhol | Sites que exigem burlar bloqueio |

Toda entrada diz **o que foi lido: "resumo" ou "texto completo"**. Dose, número ou critério só entra se foi lido no documento; caso contrário fica `null` e vai para `lacunas`.

## 4. Hierarquia de evidência usada no bulário

Base: GRADE (via Cochrane Handbook, cap. 14, e manual GRADE do Ministério da Saúde). Ensaios randomizados começam com certeza alta; estudos não randomizados começam baixa. Cinco fatores reduzem a certeza (risco de viés, inconsistência, evidência indireta, imprecisão, viés de publicação) e três podem elevar (efeito grande, gradiente dose-resposta, confundimento plausível que reduziria o efeito).

| Nível | Tipo de documento | Papel no bulário |
|---|---|---|
| A | Documento normativo brasileiro (PCDT/Conitec, bula ANVISA) | Define o que aparece como "no SUS". Não é "evidência" em si: é decisão baseada em evidência |
| B | Diretriz clínica de órgão oficial (OMS, outros países) | Comparação entre países |
| C | Revisão sistemática com ou sem metanálise | Sustenta afirmações de eficácia |
| D | Ensaio clínico randomizado | Sustenta afirmações pontuais |
| E | Estudo não randomizado (coorte, caso-controle, transversal) | Segurança, uso real, prevalência |
| F | Livro-texto, tese, dissertação, revisão narrativa | Contexto didático e definições |
| G | Opinião, notícia, patente | Só contexto; nunca sustenta eficácia |

Atenção: a "certeza GRADE" é por desfecho, não por documento. Como não fazemos síntese própria, o bulário **cita** a certeza informada pela diretriz ou revisão; não atribui GRADE próprio.

O Oxford CEBM (níveis de evidência 2011) não foi lido: o site respondeu 403 ao acesso automático. Fica fora até leitura humana.

## 5. Qual instrumento para qual tipo de documento

| Documento | Instrumento | Escopo do instrumento (o que foi lido) |
|---|---|---|
| Diretriz/PCDT | AGREE II | 23 itens, 6 domínios (escopo e finalidade; envolvimento das partes; rigor do desenvolvimento; clareza; aplicabilidade; independência editorial), escala de 7 pontos, 2 itens de avaliação global |
| Revisão sistemática de intervenção | AMSTAR 2 | 16 itens; 7 domínios críticos (itens 2, 4, 7, 9, 11, 13, 15); confiança geral alta, moderada, baixa ou criticamente baixa. Não gera escore somado |
| Revisão sistemática (risco de viés) | ROBIS | 3 fases (relevância opcional; 4 domínios: elegibilidade, identificação e seleção, coleta e avaliação, síntese; risco geral) |
| Ensaio randomizado | RoB 2 | 5 domínios (randomização; desvios da intervenção; dados faltantes; medida do desfecho; seleção do resultado relatado); julgamento baixo, algumas preocupações, alto. Geral = pior domínio. Versão de 22/08/2019; variantes cluster e crossover revisadas em 18/03/2021 |
| Estudo não randomizado de intervenção | ROBINS-I | 7 domínios (confundimento; seleção de participantes; classificação das intervenções; desvios; dados faltantes; medida dos desfechos; seleção do resultado). Níveis baixo, moderado, grave, crítico, sem informação. Ideia de "ensaio-alvo". Existe ROBINS-I V2 (não lido) |
| Outros desenhos (transversal, prevalência, caso, qualitativo, opinião) | Checklists JBI | 15 checklists; RCT revisado em 2023, quase-experimental em 2024, transversal analítico em 2026 (só a lista da página foi lida) |
| Relato de revisão | PRISMA 2020 / PRISMA-S | Diretrizes de **relato**, não de qualidade nem de conduta |
| Material para o público | PEMAT (P e A/V) | Mede compreensibilidade e "acionabilidade" de material educativo |

**Regra de aplicação:** instrumento com nota (AGREE II, AMSTAR 2, ROBIS, RoB 2, ROBINS-I, JBI) só é aplicado se o **texto completo** foi lido. Lido só o resumo: campo `avaliacao` fica `null` com o motivo. Como não há dupla avaliação humana, toda nota sai marcada "avaliação por IA, não validada".

## 6. Regra de relevância (ordem de exibição)

1. **Entre condições:** prevalência no Brasil pela PNS 2019 (IBGE), diagnóstico referido por adultos de 18 anos ou mais. Detalhe em `hierarquia.json`.
2. **Entre fontes de uma condição:** nível da hierarquia (A antes de G); depois vigência (mais recente); depois aplicabilidade ao Brasil.
3. **Entre remédios:** ordem das etapas do PCDT; depois presença na RENAME; o usuário pode mudar a ordem.
4. **No guia (macro para micro):** nível 1 Começar, 2 Tratamento, 3 Aprofundar, 4 Evidência.

Limites assumidos: "dor crônica" usa como aproximação o "problema crônico de coluna" da PNS (não é a mesma coisa); "doença coronariana" usa "alguma doença do coração" (categoria mais ampla). Ambos sinalizados no JSON.

## 7. Regras de apresentação

| Tema | Regra | Base lida |
|---|---|---|
| Citação no texto | Sistema autor-data: sobrenome em maiúsculas e minúsculas, ano e página na citação direta, ex.: (Brasil, 2025, p. 3) | Guia UFV 2025, conforme NBR 10520:2023 |
| Referências | Até 3 autores, todos; 4 ou mais, convém todos, permitido o primeiro + "et al." | Guia UFV 2025, conforme NBR 6023:2018 |
| Seções | Numeração progressiva em algarismos arábicos | Guia UFV 2025 (cita NBR 6024:2012 e NBR 14724:2024) |
| Trabalho acadêmico | Estrutura conforme NBR 14724 (o guia UFV usa a edição 2024; guias de outras universidades ainda citam 2011) | Guia UFV 2025 e busca em guias UFC/UFRGS |
| Linguagem | Frases curtas, voz ativa, termo técnico com glossário; leitor obtém o que precisa (princípio "relevante") | ISO 24495-1:2023 (só resumo e sumário públicos) |
| Material educativo | Checar compreensibilidade e "acionabilidade" com PEMAT antes de publicar | Resumo do artigo PEMAT (2014) |
| Avisos fixos | "Material de estudo. Não substitui orientação de profissional de saúde." / "Dose de bula ou protocolo, nunca recomendação pessoal." / "Revisão rápida por IA, sem revisão farmacêutica." | Decisões do dono (DECISOES.md) |

Atenção: as normas ABNT não foram lidas (são pagas). As regras acima vêm de guia aberto de biblioteca universitária. Antes de uso formal, conferir com a biblioteca da instituição.

## 8. Fluxo de atualização

| Gatilho | Ação |
|---|---|
| Nova portaria de PCDT (Conitec) | Reler o PCDT, atualizar linhas, exames e lacunas; manter versão anterior no histórico |
| Bula alterada na ANVISA | Atualizar a ficha e a data da informação |
| Nova diretriz OMS ou de país | Atualizar `internacional.json`; registrar divergência |
| Revisão (padrão) | Varredura semestral das fontes de nível A e B; anual para C a F |
| Contradição entre fontes | Não escolher em silêncio: registrar as duas e sinalizar |

Cada registro guarda: data de acesso, o que foi lido, quem leu (IA ou pessoa), situação (rascunho, conferido, aprovado).

## 9. Uso de critérios da CAPES

A CAPES avalia **programas de pós-graduação**, não a qualidade da evidência. O que se aproveita:
- Ciclo 2025-2028 (Avaliação Quadrienal 2029): ficha com 3 quesitos (Programa; Formação e produção intelectual; Impacto) e dimensões como ciência aberta.
- **Mudança no ciclo atual:** a classificação passa a ser **do artigo**, e não mais do periódico; dois artigos da mesma revista podem ter estratos diferentes. Escala A1 a A8 (classes de 12,5 percentis) mais estrato C. Três procedimentos: (1) indicadores do periódico (CiteScore, JIF, índice h), (2) critérios qualitativos do periódico e citações do próprio artigo, com indexação na SciELO como diretriz comum, (3) análise qualitativa de artigos em destaque (Muito bom a Insuficiente). DOI é "fundamental".
- Aplicação aqui: exigir DOI sempre que existir; **não usar Qualis/estrato como medida de certeza da evidência**.

## 10. O que falta para ser revisão sistemática de verdade

| Requisito | Situação |
|---|---|
| Protocolo registrado antes da triagem (PROSPERO aceita até o fim da extração; não aceita scoping) | Não há |
| Busca com especialista em informação e revisão por pares da estratégia (PRISMA-S) | Não há |
| Busca em CENTRAL, MEDLINE e Embase | Só PubMed/Europe PMC; sem Embase |
| Triagem e extração com dois revisores independentes | Uma IA, sem segundo revisor |
| Risco de viés por estudo com instrumento validado e verificação por segundo revisor | Não feito |
| Síntese (metanálise quando cabível) e GRADE por desfecho | Não feito; só se cita a certeza já publicada |
| Relato completo PRISMA 2020 (27 itens) com fluxograma | Não há |
| Declaração de conflitos e financiamento | A fazer |

Mesmo como **revisão rápida**, o guia da Cochrane pede protocolo, dupla triagem de ao menos 20% dos resumos e verificação por segundo revisor da extração, do risco de viés e da certeza. Hoje o bulário não cumpre isso. Caminho mínimo: um membro da LAIFT confere 20% das triagens e 100% das fichas antes de publicar.

## 11. Instrumentos citados: link e o que foi lido

| Instrumento | Link | O que foi lido (12/12/2026) |
|---|---|---|
| PRISMA 2020 | https://doi.org/10.1136/bmj.n71 · https://www.prisma-statement.org/prisma-2020 | Texto completo (Europe PMC, PMC8005924) e página oficial |
| PRISMA-S | https://doi.org/10.1186/s13643-020-01542-z | Texto completo (PMC7839230); 16 itens |
| PROSPERO | https://www.crd.york.ac.uk/prospero/ | Site não carregou para robô; só trechos de páginas oficiais via buscador (critérios de inclusão, momento do registro) |
| Cochrane Handbook v6.5 (2024) | https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current | Página de índice; capítulos 8 (RoB 2) e 14 (GRADE) na web, lidos por ferramenta de extração |
| Revisões rápidas Cochrane (Garritty et al., 2021) | https://doi.org/10.1016/j.jclinepi.2020.10.007 | Texto completo (PMC7557165); 26 recomendações |
| GRADE (Ministério da Saúde, 2014) | https://www.gov.br/conitec/pt-br/midias/artigos_publicacoes/diretrizes/sistema-grade.pdf | PDF lido em parte: extração de texto corrompida em vários trechos. Confirmados 4 níveis (alto, moderado, baixo, muito baixo), força forte ou fraca (condicional), Quadros 2 e 11 |
| AGREE II | https://www.agreetrust.org/agree-ii/ · https://doi.org/10.1503/cmaj.090449 | Página oficial e artigo (página PMC3001530) |
| AMSTAR 2 | https://doi.org/10.1136/bmj.j4008 | Texto completo (PMC5833365) |
| ROBIS | https://doi.org/10.1016/j.jclinepi.2015.06.005 | Texto completo (PMC4687950) |
| RoB 2 | https://www.riskofbias.info/welcome/rob-2-0-tool · https://doi.org/10.1136/bmj.l4898 | Página oficial (versões e datas) e cap. 8 do Handbook (domínios). Artigo BMJ: só metadados |
| ROBINS-I | https://doi.org/10.1136/bmj.i4919 | Texto completo (PMC5062054). ROBINS-I V2: só o nome no site |
| JBI | https://jbi.global/critical-appraisal-tools | Página com a lista de checklists; checklists em si não lidos |
| Oxford CEBM | https://www.cebm.ox.ac.uk/resources/levels-of-evidence/ocebm-levels-of-evidence | Não lido (403) |
| CAPES, Documento referencial 2025-2028 | https://www.gov.br/capes/pt-br/centrais-de-conteudo/documentos/avaliacao/27-03-2025-documento-referencial.pdf | PDF lido: sumário, preâmbulo e seção de classificação de artigos |
| ABNT NBR 6023, 10520, 6024, 14724 | Guia UFV 2025: https://www.bbt.ufv.br/wp-content/uploads/2025/01/Normalizacao-de-trabalhos-academicos-2025.pdf | Normas não lidas (pagas). Guia aberto lido em trechos (autores, autor-data, seções) |
| ISO 24495-1:2023 | https://www.iso.org/standard/78907.html | Norma não lida (paga; página da ISO deu 403). Só resumo e sumário públicos via buscador |
| PEMAT | https://www.ahrq.gov/health-literacy/patient-education/pemat.html · https://doi.org/10.1016/j.pec.2014.05.027 | Site da AHRQ deu 403; lido só o resumo do artigo |
| PNS 2019 (IBGE) | https://agenciadenoticias.ibge.gov.br/media/com_mediaibge/arquivos/6a25a69bd2bb7bdcdabd528a5bfb5f7d.pdf | Texto completo do capítulo de doenças crônicas |
