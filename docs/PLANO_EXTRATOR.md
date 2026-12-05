# Plano: extrator de dados e bot de pesquisa da plataforma

Plano aprovado em 04/12/2026, depois de 4 sessões de perguntas ao dono. Executar nesta ordem; ao fim de cada etapa, marcar aqui
e registrar em `docs/CHANGELOG.md`. Primeiro termina o catálogo do Laboratório (`docs/PLANO_CATALOGO_LAB.md`), que já é um caso
de uso desta ferramenta e serve de modelo (cache retomável, vazão adaptativa, coleta em lote, JSONL compacto, rodízio de chaves).

## 1. Objetivo
Uma ferramenta que **busca, extrai, nomeia e organiza** informação de APIs, bancos de dados abertos, sites públicos e literatura,
com agentes de IA, para alimentar as bases da plataforma (catálogo do Laboratório, Biblioteca, Guia e Tutor). Funciona como um
**bot de pesquisa**: recebe um pedido ("colete X das fontes Y"), descobre as páginas, extrai, estrutura em JSON, resume em PT e
guarda tudo compacto e organizado para consulta.

## 2. Decisões do dono (4 sessões)
| Tema | Decisão |
|---|---|
| Onde roda | **Na máquina do dono e no GitHub Actions**, gravando numa **pasta exclusiva** (`coletas/`, fora do site) |
| Fontes | APIs científicas abertas, sites públicos do governo (gov.br, Anvisa, MS, FDA, EMA), artigos e literatura, web em geral |
| Licença | **Coleta tudo para uso interno.** Publicar na plataforma só o que tem licença aberta (regra fixa do dono, como no catálogo) |
| Quem aciona | Agendamento automático e a Diretoria pelo painel admin |
| Provedores de IA | Groq, OpenRouter (modelos `:free`), Google Gemini, Cloudflare Workers AI e **qualquer outro com chave de API** (cadastro aberto, formato compatível com OpenAI) |
| Papel da IA | Estruturar em JSON (esquema fixo, fonte de cada valor), nomear e classificar, resumir em PT, **agente navegador** (decide os próximos links) |
| Rodízio de chaves | **Rodízio igual** entre todas as chaves ativas (alterna a cada chamada), pulando chave em pausa (429/limite diário) e trocando de modelo quando um esgota; lista os modelos gratuitos de cada provedor |
| Onde ficam as chaves | **Os dois:** painel admin (cifradas no banco, mostra só os 4 últimos caracteres e o uso) e segredos do GitHub/`.env` local como reserva |
| Comportamento nos sites | **Adaptativo ao máximo, por meios legítimos** (ver §4) |
| Formato | **JSONL compactado por coleção** (`.jsonl.gz`, chaves curtas) + índice leve |
| Destino | **Cloudflare R2**, **Google Drive** (cópia na nuvem) e **local/Actions**; o **Neon fica de fora** para não sobrecarregar o banco |
| Organização | `<coleção>/<fonte>/<AAAA-MM>/lote-NN.jsonl.gz`; id estável (hash do endereço + chave natural: InChIKey, DOI, CID…), nome padronizado, etiquetas, fonte, licença, data; sem duplicatas |
| Automação | **n8n self-hosted na máquina do dono (Docker)**; fluxos prontos para importar |
| Guia e Tutor | **Pacotes por módulo + RAG**: cada coleção vira trechos com fonte e etiqueta de módulo (Farmaco, Toxico, Lab, Biblioteca…); a Guia e o Tutor buscam só no módulo em uso |
| Revisão | **Como no catálogo:** dado de fonte entra com a fonte; texto da IA só aparece depois de aprovado pela Diretoria (planilha em lote); dado de uso interno nunca vai para a parte pública |
| Ordem | **Núcleo primeiro** → painel admin → Guia/Tutor → n8n e agente navegador |

## 3. Arquitetura
```
pedido (agenda, painel, n8n)  →  fila (coletas/fila/*.json)
   ↓
planejador (IA)   → escolhe fontes e consultas; agente navegador decide os próximos links
   ↓
buscador          → API/download em lote quando há; senão Scrapling (Fetcher; DynamicFetcher só quando a página exige JS)
                    vazão por domínio, cache retomável, robots.txt, fontes alternativas
   ↓
extrator          → Scrapling (seletores adaptativos) + PDF/xlsx/zip (leitores do catálogo) → texto e tabelas
   ↓
estruturador (IA) → JSON no esquema da coleção, com a fonte de cada valor; nome padronizado, etiquetas, resumo PT (ia:true)
   ↓
validador         → esquema, duplicatas, números só da fonte, lista de bloqueio CBRN, licença por item
   ↓
armazenamento     → coletas/<coleção>/<fonte>/<AAAA-MM>/lote-NN.jsonl.gz + indice.json.gz → R2 + Google Drive
   ↓
promoção          → pacotes por módulo (RAG da Guia/Tutor) e bases do site, só com licença aberta e revisão
```
- **Código:** `tools/extrator/` (Python para o Scrapling e o navegador; o núcleo de rodízio de chaves também em Node para o Worker
  e o painel). Testes em `tools/extrator/tests/` e no CI.
- **Rodízio de chaves (`chaves`):** provedores declarados num arquivo (`provedores.json`: URL, formato OpenAI-compatível, como
  listar modelos, como ler a cota). `listar-modelos` consulta cada provedor e marca os gratuitos. Chaves vêm do painel (token
  só de leitura) e/ou de `GROQ_API_KEYS`, `OPENROUTER_API_KEYS`, `GEMINI_API_KEYS`, `CLOUDFLARE_AI_TOKEN`… (várias por variável).
  Nunca imprime chave; registra uso por chave (4 últimos caracteres).
- **Pasta exclusiva:** `coletas/` fica no `.gitignore` do site; no Actions vai para o R2 (e Drive) e para o cache; na máquina do
  dono fica local e sincroniza com o R2/Drive.

## 4. Comportamento nos sites: adaptativo ao máximo, dentro das regras
O dono pediu "fazer o que precisa sem ser bloqueado, adaptativo ao máximo". A ferramenta faz isso assim:
- **Prefere o caminho oficial:** API, download em lote, sitemap, feed, dumps abertos (no catálogo isso reduziu ~20 mil
  requisições a centenas e resolveu o bloqueio do PubChem).
- **Vazão adaptativa por domínio:** lê `Retry-After`, `X-RateLimit-*` e cabeçalhos próprios (ex.: `X-Throttling-Control` do PubChem),
  desacelera no 429/503, pausa e retoma; nunca martela o mesmo site.
- **Cache e retomada:** nada é baixado duas vezes; execução interrompida continua de onde parou.
- **Fontes alternativas:** se uma fonte cai ou bloqueia, troca para outra que tem o mesmo dado (ex.: PubChem → ChEBI/Wikidata).
- **Navegador só quando precisa** (página com JavaScript), com os seletores adaptativos do Scrapling, que se recuperam quando o
  site muda o leiaute.
- **Identifica o bot e respeita `robots.txt`.**
- **Fica de fora:** resolver CAPTCHA, contornar login ou paywall, rodízio de proxies ou de impressão digital do navegador para
  fugir de bloqueio. Isso viola os termos dos sites e pode levar a bloqueio permanente do IP da plataforma e do Actions.

## 5. Etapas
| # | Etapa | Entrega | Aceite |
|---|---|---|---|
| X1 ✅ | Núcleo | `tools/extrator/`: rodízio de chaves (provedores, listar modelos free, várias chaves), buscador adaptativo, Scrapling, estruturador por IA, JSONL compacto, CLI (`coletar`, `modelos`, `status`); roda local e no Actions (`extrator.yml`, sob demanda e agendado) | Coleta de teste em 3 fontes (API, gov.br, artigo) com nome, fonte e licença por item; testes no CI |
| X2 ✅ | Armazenamento | Envio para R2 e Google Drive; índice por coleção; limpeza de lotes antigos | Coleta aparece no R2 e no Drive; retomada sem rebaixar |
| X3 ✅ | Painel admin | Chaves por provedor (cifradas), lista de modelos free, fila de pedidos, status e resultado | Adicionar/remover chave e pedir coleta pelo painel; e2e |
| X4 ✅ | Guia e Tutor | Pacotes por módulo (trechos com fonte e etiqueta) e reindexação da Guia; o Tutor busca no módulo em uso | A Guia responde com fonte vinda de uma coleta |
| X5 ✅ | n8n e agente | Fluxos n8n (Docker) para agenda, avisos e pedidos; agente navegador (planeja e segue links) | Pedido no n8n vira coleta completa |

## 5.1 Andamento
- **X1 concluída em 04/12/2026** (branch `feat/extrator-x1`). Coleta de aceite no Actions: RENAME (gov.br), ChEBI (API) e artigo
  da Europe PMC (API), sem erros; 17 testes sem rede no CI. Aprendizados: o `robots.txt` vale para tudo (o do `query.wikidata.org`
  proíbe `/sparql` e o do `www.wikidata.org` proíbe `Special:EntityData`; usar só fontes que ele permite); o PMC devolve página de
  verificação a robôs (usar a API da Europe PMC); JSON grande de API passa do limite por minuto do Groq (o conteúdo vai podado,
  ~10 mil caracteres).

- **X2 construída em 04/12/2026** (branch `feat/pendencias-plataforma`): `extrator/destinos.py` com R2 (S3 com assinatura
  SigV4 própria, conferida no exemplo oficial da AWS) e Google Drive (OAuth da conta do dono, escopo `drive.file`, pasta
  "LAIFT coletas"); `sincronizar` (só o que mudou, por hash; gzip determinístico), `restaurar` (o Actions começa vazio e
  retoma sem coletar de novo) e `limpar --meses 12`; `drive-autorizar` obtém o refresh token na máquina do dono.
  `extrator.yml` restaura antes e sincroniza depois. 23 testes sem rede. **Aceite pendente do dono:** criar o balde R2 e o
  token, o cliente OAuth do Drive e os segredos (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`,
  `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`; roteiro no README do extrator).
  Sem eles, os destinos ficam desligados e o resto funciona como na X1.

- **X3 construída em 04/12/2026** (branch `feat/pendencias-plataforma`): cartão "Extrator de dados" no painel admin de
  IA (`admin-extrator.js`, pacote `admin` sob demanda): chaves por provedor cifradas no banco (AES-256-GCM,
  `worker/src/extrator/caixa.js`, sql/061; o painel só vê os 4 últimos caracteres e o uso), modelos gratuitos, fila de
  coletas (pedir, acompanhar, cancelar). O Actions (`extrator.yml`, a cada 3 h; sai em segundos com a fila vazia) lê a
  fila e as chaves com o token próprio `EXTRATOR_TOKEN`, roda os pedidos e devolve status, uso por chave e modelos
  (`python -m extrator painel`). Testes: 9 no Worker (PGlite com as migrações), 5 unitários e e2e `admin-extrator`
  (375/1280, CSP, 44 px). Capturas em `docs/extrator/capturas/`. **Para ligar:** os segredos `EXTRATOR_CHAVES_SEGREDO`
  e `EXTRATOR_TOKEN` no Worker e `EXTRATOR_TOKEN` no GitHub (valores longos e aleatórios, ex.: `openssl rand -hex 32`).

- **X4 construída em 04/12/2026** (branch `feat/pendencias-plataforma`): `python -m extrator promover` monta os pacotes
  por módulo (`coletas/pacotes/<módulo>.jsonl.gz`) só com item de **licença aberta** (CC0, CC BY, domínio público,
  documento público; NC, SA e ND ficam de fora) e resumo da IA **só aprovado**; o trecho leva as frases literais da
  fonte, a licença e o endereço (DOI quando há). Os trechos vão para a base da Guia por `apiExtratorIndexar` (token
  próprio), em baldes de até 150 itens (só o que mudou). Migração 062: `kb_chunks.modulos` e `url`; a busca da Guia
  usa o módulo em uso (`context.module`, que o app já mandava): documentação sempre, coleta só no módulo dela; a
  reindexação da plataforma não toca nos trechos das coletas. A citação leva à página de origem, só para hosts de
  uma lista fixa (EBI, Europe PMC, gov.br, PubChem, DOI, PubMed). Módulos das coleções alinhados aos ids da
  plataforma (`lab`, `farmaco`, `toxico`, `clinica`, `bulario`). **O Tutor** (agentes, ADR 0007) também usa: no módulo
  de estudo em uso, até 2 trechos das coletas entram como fontes citáveis (o texto vai ao prompt como dado; a resposta
  leva título e endereço). Testes: Worker (busca por módulo, baldes, escopo da
  reindexação, citação), 30 do extrator, e2e `guia-coletas`.
- **X5 construída em 04/12/2026** (branch `feat/pendencias-plataforma`): **agente navegador** (`extrator/agente.py`: a IA
  escolhe os próximos links de cada página, só no mesmo domínio e só entre os oferecidos, até a profundidade e o
  limite; opção "Seguir os links" no painel, no n8n e nos pedidos) e **n8n** (`tools/extrator/n8n/`: compose com a
  versão fixa 2.49.1 só em localhost e os fluxos "Pedido de coleta" e "Agenda semanal"). O n8n tem token próprio
  (`EXTRATOR_N8N_TOKEN`) que só pede coleta e consulta status (`apiExtratorN8nPedir`, `apiExtratorN8nStatus`) e pode
  disparar o extrator na hora (`extrator.yml` com `apenas_fila`). Conferido no n8n 2.49.1 de verdade (Node 24): os dois
  fluxos importam e rodam contra uma API simulada (a agenda pede as 3 coleções; o pedido manda coleção, endereços,
  limite e "seguir links", consulta o status até terminar). **Aceite no ambiente real** depende dos segredos do Worker
  e do GitHub (X3) e do n8n rodando na máquina do dono.

## 6. Riscos e cuidados
- **Termos de uso e LGPD:** coleta para uso interno; nada de dado pessoal; o que não tem licença aberta nunca vai para o site.
- **Cotas gratuitas de IA:** rodízio entre provedores e chaves; o pipeline guarda cada resultado e retoma.
- **Usar várias contas para multiplicar cota** pode violar os termos do provedor (ver `docs/AI_KEYS.md`): a capacidade não é
  planejada contando com isso.
- **n8n:** licença "Sustainable Use" (uso interno permitido, self-hosted); não revender.
- **Scrapling:** licença BSD-3-Clause (confirmar a versão ao vendorizar e registrar em `THIRD_PARTY_LICENSES.md`).
- **CBRN:** a lista de bloqueio do servidor vale também nas coletas.

## 7. Para retomar
> Leia `docs/PLANO_EXTRATOR.md` e comece pela etapa X1, depois que o catálogo do Laboratório (`docs/PLANO_CATALOGO_LAB.md`) for mesclado.
