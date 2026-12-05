# Plano: catálogo ampliado de substâncias do Laboratório (5.000+, com 3D)

Plano aprovado em 03/12/2026, depois de 3 rodadas de perguntas ao dono. É para ser executado num chat novo, nesta ordem.
Ao terminar cada etapa, marque-a aqui e registre em `docs/CHANGELOG.md`.

## 1. Como está hoje (03/12/2026)
- **Base própria:** `frontend/modulos/laboratorio/data/lab-seed.js`.
  - Tem 141 KB e **91 substâncias**.
  - É gerada por `tools/lab/gerar-seed.mjs` e validada por `tools/lab/validar-seed.mjs` (que roda no CI).
  - Cada substância é identificada pelo InChIKey, e cada valor traz a proveniência (fonte, data, unidade, confiança).
  - Contém também reações, processos, excipientes, formulações e `mapa_ingredientes`.
  - As bases antigas `lab-database.js` e `sinteses-database.js` continuam alimentando o motor de bancada.
- **3D no Estúdio:** a estrutura é buscada na hora, no navegador (`studio/studio.js`).
  - Ordem de busca: PubChem pelo SMILES, depois CACTUS do NIH, depois PubChem pelo nome em inglês.
  - O resultado fica no IndexedDB do aparelho. Não existe acervo 3D próprio, e sem internet não há 3D.
- **Proxy no Worker:** `worker/src/services/labChemService.js` consulta PubChem, ChEMBL e ChEBI.
  - Valida a entrada, bloqueia agentes CBRN e guarda as respostas por 7 dias na Cache API.
  - Está atrás da flag `lab_chem_proxy_enabled`, **desligada**.
- **Formulações:** usam os ingredientes do seed (`excipientes`, `formulacoes`, `mapa_ingredientes`).

## 2. Decisões do dono (3 rodadas)
| Tema | Decisão |
|---|---|
| Tamanho | **5.000+ substâncias**, entregues **de uma vez** (um lote só) |
| Famílias | Fármacos (RENAME/OMS), excipientes, reagentes e solventes, toxicologia |
| Papel da IA | **Só textos** (ficha didática em PT). Estrutura, 3D e números vêm **só** de fontes abertas, com a fonte junto. A IA não inventa nenhum dado numérico |
| Revisão | **A Diretoria revisa em lotes** (planilha). Dados de fonte aberta entram direto; texto de IA só aparece depois de aprovado |
| Armazenamento | **Pacotes estáticos** (JSON compactado, divididos em pacotes), publicados com o site no Cloudflare |
| 3D | **Confôrmero 3D do PubChem compactado**; sem 3D no PubChem, o RDKit ou o OpenChemLib gera no navegador |
| Coleta | **GitHub Action** (sob demanda e mensal) que gera os pacotes e abre um PR com o relatório |
| Busca | **Índice no navegador** (~300 KB compactado), funciona sem internet |
| Ficha | Propriedades físico-químicas, farmacologia, toxicologia e segurança (GHS), uso em formulação |
| Formulações | **Só substâncias com papel definido** (ativo ou excipiente, com função e faixa de uso documentadas) |
| Nomes em PT | **DCB da Anvisa** primeiro; onde ela não cobre, a IA traduz pela IUPAC e o nome vai para a revisão |

## 3. Fontes e licenças (só licenças abertas, nunca NC)
| Fonte | O que dá | Licença | Cuidado |
|---|---|---|---|
| PubChem (PUG REST e PUG View) | CID, SMILES, InChIKey, propriedades calculadas, 3D (SDF), sinônimos, GHS, toxicidade (HSDB/ChemIDplus) | Domínio público (NLM); as seções de GHS e toxicidade citam a fonte original | Guardar a fonte de cada seção; respeitar 5 req/s e 400 req/min |
| ChEBI | Papéis (role), classe química | CC BY 4.0 | Atribuição na página de créditos |
| ChEMBL | Mecanismo, alvos, ATC, fase máxima | **CC BY-SA 3.0** | Os campos do ChEMBL ficam num **pacote separado** sob CC BY-SA, com a atribuição; não se misturam ao código proprietário |
| RENAME (Ministério da Saúde) e EML da OMS | Lista-semente de fármacos | Documento público / CC BY-NC-SA (OMS) | **Usar só os nomes como semente**; não copiar texto da OMS (NC) |
| DCB (Anvisa) | Nome oficial em português | Ato público | Guardar o número DCB como referência |
| FDA Inactive Ingredient Database | Lista-semente de excipientes, faixa de uso | Domínio público (EUA) | Faixa por via de administração |

Segurança: a lista de bloqueio do servidor (`worker/src/ai/safetyBlocklist.js`, CBRN) é aplicada **também no pipeline**. Nenhuma
ficha leva rota de síntese de substância controlada; toxinas entram com dados de toxicidade e antídoto, nunca com preparo.

## 4. Arquitetura
```
GitHub Action "catalogo-lab" (sob demanda e mensal)
  1 sementes   → listas RENAME/EML, DCB, FDA IID, reagentes, toxicologia      (tools/lab/catalogo/sementes/*.csv)
  2 resolver   → nome → CID → InChIKey (PubChem, em lotes de 100)            (cache em .cache/, retomável)
  3 coletar    → propriedades, sinônimos, SDF 3D, GHS/DL50 (PUG View), ChEBI, ChEMBL
  4 mapear     → ficha normalizada por InChIKey, cada valor com {fonte, data, unidade}
  5 IA (texto) → resumo didático PT, nome PT quando não há DCB (Groq; reserva: Workers AI)
  6 compactar  → pacotes + índice + 3D compacto
  7 validar    → esquema, orçamento de peso, bloqueio CBRN, duplicatas
  8 relatório  → planilha de revisão (CSV) + PR com os pacotes
```
**Saída (publicada em `frontend/modulos/laboratorio/catalogo/`):**
- `indice.json`: nome PT/EN, sinônimos curtos, classe, fórmula, InChIKey e número do pacote (~300 KB gzip para 5.000).
- `p/NN.json`: ~60 pacotes de ~85 subst. Cada ficha leva propriedades, farmacologia, toxicologia/GHS, uso em formulação e texto PT com `status` (`aprovado` ou `em_revisao`).
- `3d/NN.json`: o 3D por pacote, no formato compacto `{e:"CCNO…", c:[inteiros ×100, em delta], b:[i,j,ordem…]}`, de ~1–2 KB por molécula.
- `chembl/NN.json`: campos do ChEMBL (CC BY-SA), separados.
- `revisao.json`: InChIKeys com texto aprovado pela Diretoria (gerado da planilha revisada).

**Peso estimado:** ~15 MB crus, ~4–5 MB com brotli (o Cloudflare comprime sozinho). **Nada disso entra no PRECACHE.** O
service worker guarda em cache só os pacotes abertos (rede primeiro). O índice entra em cache no primeiro uso do catálogo.

**Na plataforma:**
- **Estúdio:** busca no índice; ao abrir, lê o 3D do pacote local. Os caminhos antigos (PubChem → CACTUS) só valem quando o pacote não tem a molécula.
- **Catálogo:** a ficha mostra as seções escolhidas, com fonte e data em cada valor e o selo "texto revisado pela Diretoria".
- **Formulações:** entram como ativo ou excipiente só as fichas com `formulacao.papel` e `formulacao.faixa`. O `lab-seed.js` continua sendo o núcleo do simulador, e as 91 substâncias atuais migram para o catálogo pelo mesmo InChIKey.

## 5. Etapas
| # | Etapa | Entrega | Aceite |
|---|---|---|---|
| E0 ✅ | Segredos e limites | `GROQ_API_KEY` (e, opcional, um token da Cloudflare com Workers AI) nos segredos do GitHub; conferir os limites do Groq | Action de teste lê a chave e devolve 1 resposta |
| E1 ✅ | Sementes | CSVs: RENAME, núcleo da EML da OMS, DCB, FDA IID, reagentes/solventes (~600), toxicologia (~400); de-duplicação por InChIKey | ≥ 5.000 nomes únicos resolvíveis; relatório dos não resolvidos |
| E2 ✅ | Coleta e mapeamento | `tools/lab/catalogo/*.mjs` (resolver, coletar, mapear) com cache retomável, limite de 5 req/s e bloqueio CBRN | 5.000+ fichas com InChIKey; ≥ 90 % com 3D do PubChem; cada valor com fonte |
| E3 | Textos por IA | Prompt só com os fatos coletados, JSON com esquema, temperatura baixa; marca `ia:true` e `status:em_revisao` | 100 % das fichas com texto; nenhum número no texto que não esteja nos dados |
| E4 ✅ | Compactação e validação | Pacotes, índice, 3D compacto; validador e testes de orçamento (`lab-catalogo.test.mjs`) | Índice ≤ 350 KB gzip; pacote ≤ 150 KB gzip; CI verde |
| E5 | Revisão da Diretoria | Planilha única (CSV) com o nome PT, o texto e as fontes; volta como `revisao.json` | Diretoria devolve a planilha; textos aprovados viram `aprovado` |
| E6 | Integração na plataforma | Estúdio lendo o 3D local, tela de catálogo com busca, formulações com papel definido, créditos (ChEBI, ChEMBL) | e2e: busca, 3D sem internet, formulação só com papel definido, CSP sem violações; capturas aprovadas pelo dono |
| E7 ✅ | Action mensal | `catalogo-lab.yml` sob demanda e mensal; PR com o diff do lote e o relatório | Execução de ponta a ponta abre PR com o relatório |

**Ordem e esforço:** E0–E2 numa sessão; E3–E4 numa sessão (a IA roda na Action, em segundo plano); E5 depende da Diretoria; E6
em uma ou duas sessões. Como o lote é **um só**, a revisão (E5) é a etapa mais longa: a planilha deve vir agrupada por família e
ordenada por importância (RENAME primeiro), para a Diretoria revisar por partes, mesmo sendo uma entrega só.

## 5.1 Andamento
- **E0 concluída em 03/12/2026 (PR #284).** O workflow `catalogo-lab-ia-teste.yml` (sob demanda e quando o teste muda numa PR)
  lê o segredo `GROQ_API_KEYS` (o mesmo pool da Worker, **7 chaves**) e recebeu 1 resposta em JSON do `openai/gpt-oss-20b` (381 ms).
  - Limites informados pelo Groq por organização e modelo: **1.000 req/dia e 8.000 tokens/min** (e 200 mil tokens/dia, ver
    `docs/AI_KEYS.md`). Um texto de ficha gasta ~700–900 tokens, então 5.000 textos (~4 milhões de tokens) precisam de vários dias
    num só modelo. A E3 roda em lotes diários, retomáveis, alternando modelos e respeitando o teto de cada chave.
  - **Reserva Workers AI:** o `CLOUDFLARE_API_TOKEN` atual responde 401 (não tem a permissão "Workers AI"). Opcional: o dono cria um
    token só com "Conta → Workers AI → Ler/Editar" e o salva como segredo `CLOUDFLARE_AI_TOKEN`; o teste já o usa se existir.
- **E1 concluída em 03/12/2026** (branch `feat/catalogo-lab-e1`; a PR única sai no fim). **5.299 substâncias únicas por
  InChIKey** em `tools/lab/catalogo/sementes/consolidado.csv`; relatório em `tools/lab/catalogo/RELATORIO_E1.md`.
  - `sementes.mjs` baixa as fontes e grava um CSV por fonte: RENAME 2024 (PDF no gov.br/Conitec, Apêndice A: 420 nomes DCB),
    DCB consolidada (Anvisa, ago/2024: 10.463 IFA/INF/EXA com nº DCB e CAS), EML da OMS (só nomes), FDA IID (974 excipientes e
    9.076 faixas por via), ChEBI (papéis de reagente e de toxicologia), PubChem/HSDB (3.766 com antídoto) e Wikidata (ATC, CC0).
  - `resolver.mjs` resolve no PubChem (CAS, nome ou InChIKey → CID), de-duplica por InChIKey e ordena RENAME → EML → ATC →
    excipiente → reagente → toxicologia. Famílias: fármacos 3.152, excipientes 647, reagentes 800 e toxicologia 700 (tetos;
    ficam as mais citadas na Wikipédia). Nome PT: DCB em 3.153, Wikidata em 832 (vai para a revisão), sem nome em 1.314 (IA na E3).
  - **Bloqueio CBRN no pipeline:** a lista do servidor (`AGENT_TERMS` agora exportada, identificadores) casada por termo
    inteiro. A regra anti-burla do servidor (letras juntadas) derrubava falsos positivos como a anfotericina B ("ricin") e a
    fusarina ("sarin"). 27 agentes reais retirados (`bloqueados.csv`); 942 sementes sem estrutura única (`nao-resolvidos.csv`).
  - O ambiente da nuvem ganhou acesso a gov.br, bvsms.saude.gov.br, list.essentialmeds.org e fda.gov (para as sementes).
- **E2–E7 construídas em 03–04/12/2026** (mesma branch; a PR única sai no fim, depois das capturas aprovadas):
  - **Bloqueio do PubChem:** depois das ~6.000 consultas da E1, o IP de saída da nuvem passou a receber 503 "blacklisted"
    (com todos os indicadores de limite verdes). Correções, sem burlar nenhum limite: (1) a coleta do PUG View passou a ser
    **em lote por seção** (`annotations/heading`, 1.000 anotações por página, filtradas pelos nossos CIDs): centenas de
    requisições no lugar de ~20 mil; (2) vazão adaptativa ao cabeçalho `X-Throttling-Control` (amarelo desacelera,
    vermelho/preto pausa) e espera de 30 s a 5 min no 503; (3) a coleta roda na Action, com cache retomável.
  - **E2** `coletar.mjs` + `mapear.mjs` (+ `lib/pubchem.mjs`): propriedades calculadas, sinônimos, 3D (SDF em lotes de 50),
    experimentais, GHS, toxicologia e farmacologia **só de fontes abertas** (filtro de licença por fonte: DrugBank, HMDB e
    Haz-Map ficam de fora), usos do Wikidata e ChEMBL em arquivo separado. Relatório em `RELATORIO_E2.md`.
  - **E3** `textos.mjs`: Groq em rodízio de chaves (respeita 429 e limite diário; reserva Workers AI), JSON com esquema,
    temperatura 0,2, só fatos de fonte; reprova número que não esteja nos fatos e menção a síntese; `ia:true`,
    `status:'em_revisao'`; retomável por hash dos fatos (`tools/lab/catalogo/textos/ia.jsonl`).
  - **E4** `compactar.mjs` + `validar.mjs`: `indice.json`, `p/NN.json`, `3d/NN.json` (coordenadas ×100 em delta),
    `chembl/NN.json` (CC BY-SA, com atribuição), `fontes.json`, `revisao.json`; validador com orçamento gzip (índice ≤ 350 KB,
    pacote ≤ 150 KB, 3D ≤ 200 KB), fonte em cada valor, CBRN e duplicatas; teste `lab-catalogo.test.mjs` no CI.
  - **E5** `planilha.mjs` (planilha única agrupada por família, RENAME primeiro) e `aplicar-revisao.mjs` (APROVAR, CORRIGIR,
    RECUSAR → `revisao.json` com o hash do texto aprovado; texto que muda volta a ficar oculto). Falta a Diretoria revisar.
  - **E6** tela `modulos/laboratorio/substancias/` (busca no aparelho, ficha com a fonte de cada valor, selo "Texto conferido
    pela Diretoria" só no texto aprovado, uso em formulação só com papel e faixa), Estúdio lendo o 3D do pacote local
    (`?catalogo=<InChIKey>` e busca), atalho na bancada (flag `labCatalogo`), créditos no `NOTICE.md`; e2e `lab-catalogo`.
    O selo diz "conferido" porque a regra F-005 proíbe a palavra "revisado" nos arquivos publicados do Laboratório.
  - **E7** `.github/workflows/catalogo-lab.yml`: sob demanda e mensal (sementes → coleta → textos → pacotes → validação → PR
    com o relatório) e por `tools/lab/catalogo/execucao.json` numa branch (comita o resultado na própria branch).

- **Primeira execução completa do pipeline em 04/12/2026** (Action, ~3 h, resultado comitado na branch):
  - **5.299 fichas**, todas com propriedades calculadas e sinônimos; **3D em 4.170 (79 %)**: 3.654 com confôrmero próprio e 516
    com o do composto pai (sais e misturas). As 1.129 restantes não têm confôrmero 3D no PubChem (moléculas grandes ou muito
    flexíveis, metais, polímeros, misturas): a meta de 90 % não é alcançável só com dado aberto do PubChem; a ficha mostra a
    estrutura e o Estúdio gera o 3D pelo caminho de sempre (OCL/RDKit). **ChEMBL** em 2.752 dos 3.152 fármacos.
  - Anotações em lote (seção a seção): de 110 (valores de toxicidade em humanos) a 7.662 (GHS) por seção.
  - **Pacotes:** índice 263 KB gzip (teto 350), maior pacote 104 KB (teto 150), maior pacote 3D 30 KB (teto 200); 63 pacotes.
  - **E3:** 11 textos gerados nesta execução. O pool do Groq parava cedo: tratava várias pausas por minuto (429 curto) seguidas
    como "esgotado". Corrigido (espera a chave voltar; só para no limite diário de todas as chaves ou no prazo); o restante sai
    nas próximas execuções (`execucao.json`), dentro da cota gratuita.
  - **E6 conferida no e2e e nas capturas** (`docs/lab-catalogo/capturas/`). Corrigido no caminho: a ficha não abria (o
    auxiliar de DOM não aceitava lista de filhos), o Estúdio deixava o 3D do composto padrão sobrescrever o do catálogo
    (corrida), consultava o PubChem pelo InChIKey que o catálogo já tem, e as vias da FDA ganharam nome em português.
- **Cota de IA e a Guia (04/12/2026):** a cota do Groq é por organização e é a mesma da Guia em produção (~200 mil
  tokens/dia por modelo, `docs/AI_KEYS.md`). A segunda execução (só textos) achou a cota do dia já esgotada (0 textos). Para
  não tirar a Guia do ar: o lote usa no máximo 60 mil tokens por modelo do Groq em cada execução (`--teto-groq` /
  `CATALOGO_TETO_GROQ`) e passa a usar o **Google Gemini** como provedor principal quando existir o segredo `GEMINI_API_KEYS`
  (cota gratuita própria). Textos sem o cache da coleta: `compactar.mjs --textos` troca só o texto nos pacotes publicados,
  então qualquer branch roda a E3 (`execucao.json` com `"etapas": ["textos"]`).
- **Identidade das sementes (validação de 04/12/2026, correção em 05/12/2026):** fichas de excipiente com nome e CAS de
  polímero ou mistura e a estrutura de outra molécula (macrogol/PEG 20000 com a do etilenoglicol, PEG 200 com a do
  tetraetilenoglicol, dimeticona com a do octametiltrissiloxano, crospovidona com a da N-vinilpirrolidona, cocobetaína na
  ficha da sarcosina, "palmitostearic acid" na do ácido esteárico). **Causa:** o PubChem guarda polímeros e misturas como
  substâncias de depositantes padronizadas para o monômero ou um componente; a busca por nome ou UNII devolve esse CID
  (o CAS da fonte não acha composto nenhum) e o `resolver.mjs` aceitava, deixando a primeira semente dar nome, CAS e UNII à
  ficha. Um item do Wikidata (crospovidona) também traz o CID do monômero. O UNII "NA" da FDA IID juntava 1.596 registros
  de ingredientes diferentes num só.
  - **Representação decidida:** polímero e mistura viram ficha própria, marcada (`tipo: 'polimero' | 'mistura'`, marca
    `p`/`m` no índice), com id `UNII-…` (FDA IID), `WD-Q…` (Wikidata) ou `NOME-…`, **sem CID, estrutura, 2D, 3D, Estúdio
    nem propriedades de molécula pequena**; ficam nomes, CAS, UNII, ATC e a faixa da FDA IID. Uma ficha por ingrediente da
    FDA IID (o CAS não agrupa: povidona e crospovidona dividem 9003-39-8). A molécula definida fica com o próprio nome e CAS.
  - **Regras** (`tools/lab/catalogo/lib/identidade.mjs`): nome de polímero ou mistura da própria fonte nunca vira molécula;
    semente com CAS que só achou CID por nome ou UNII depois que o CAS falhou não tem identidade confirmada
    (`nao-resolvidos.csv`); nome PT da DCB ou do Wikidata que é de polímero não vai para molécula. O validador acusa nome de
    polímero em ficha de molécula e estrutura ou propriedade em ficha de polímero. A regra de nome em
    `externas/exclusoes.json` e os 4 bloqueios provisórios saíram (o tipo da ficha cobre).
  - **Aplicado em 05/12/2026 sem o PubChem** (o PubChem recusava o IP da sessão): `corrigir-identidade.mjs` +
    `ressemear.mjs`. 5.650 fichas: 5.227 moléculas e 423 polímeros/misturas; 9 fichas de molécula corrigidas (etilenoglicol,
    ácido esteárico, monoestearato de glicol e de propilenoglicol, lactato de laurila, Precirol, monolinoleína, sódio,
    hexilbiguanida), 72 saíram (68 eram só o monômero de um polímero ou mistura; tetraetilenoglicol e Elmiron passaram para
    trás do teto da toxicologia, e 2 outras pelo teto). **Falta:** rodar o `resolver.mjs` completo na Action
    (`execucao.json` com `"resolver": true` e `"etapas": ["coletar"]`), que aplica também a regra do CAS sem composto.

## 6. Riscos e cuidados
- **Limite do Groq** (5.000 textos ≈ 2–3 milhões de tokens): o pipeline guarda cada texto pronto e retoma de onde parou; o Workers AI é a reserva.
- **Licenças:** ChEMBL (BY-SA) separado; OMS (NC) só como lista de nomes; atualizar a página pública de créditos.
- **Dado de saúde errado:** a IA nunca gera número. A toxicologia mostra a fonte original (HSDB/ECHA via PubChem) e a data.
- **Peso no celular:** nada no PRECACHE; os testes de orçamento falham se o índice ou um pacote passar do teto.
- **PubChem fora:** cache da coleta no `.cache/` da Action (actions/cache), para retomar sem baixar tudo de novo.
- **CBRN e substâncias controladas:** bloqueio no pipeline e no validador; sem rotas de síntese no catálogo.

## 7. Para retomar
> Leia `docs/PLANO_CATALOGO_LAB.md` e comece pela etapa E0. Confirme comigo quais chaves de IA estão nos segredos do GitHub.
