# Registro de mudanças

Mudanças relevantes da plataforma, da mais recente para a mais antiga. As datas são as de mescla na `main` (UTC). Detalhes e decisões ficam em `docs/ANDAMENTO.md`, `docs/riscos-residuais.md` e `docs/adr/`.

## [Não publicado]

### Adicionado (04/12/2026: emblema nas esperas e textos do catálogo sem tirar a cota da Guia)
- **Emblema animado da LAIFT nas telas de carregamento:** na abertura do app, no cartão "Carregando o módulo…" e ao lado de "Guia está digitando…".
  - É o mesmo emblema das telas de erro (cálice, naja coroada, louros e moléculas), já formado e só com os ciclos sutis; com movimento reduzido fica parado.
  - Componente sob demanda (`modulos/shared/emblema/`, pacote `emblema` do `lazy-bundles.js`): fora do carregamento inicial, sem `innerHTML`, decorativo para leitores de tela. O SVG e o CSS são gerados das telas de erro por `scripts/gerar-emblema.mjs`, e um teste falha se os dois se afastarem.
- **Blog com a tela de falha da LAIFT:** o service worker do blog passa a mostrar a mesma tela do app quando o servidor falha (5xx) ou não há rede e a página não está guardada ("Sem conexão"); posts já lidos continuam abrindo da cópia. O 503 de manutenção passa como veio.
- **HSTS de 1 ano** no site e na API (era 30 dias), ainda sem `includeSubDomains` e `preload` (SEC-06, último degrau antes deles).
- **Textos do catálogo sem esgotar a Guia:** o lote do Laboratório usa no máximo 60 mil tokens por modelo do Groq em cada execução (a cota é a mesma da Guia) e passa a usar o Google Gemini como provedor principal quando houver o segredo `GEMINI_API_KEYS`. `compactar.mjs --textos` junta textos novos sem precisar da coleta.

### Adicionado (04/12/2026: extrator de dados, etapa X5)
- **Agente navegador:** com "Seguir os links das páginas" (painel, n8n ou pedido), a IA escolhe os links mais úteis de cada página e o extrator segue até o limite, só no mesmo site e sempre respeitando o `robots.txt` e o ritmo de cada site.
- **Fluxos do n8n** para a máquina da Diretoria (`tools/extrator/n8n/`): formulário de pedido de coleta que acompanha até o fim e agenda semanal. O n8n usa um token próprio que só pede coleta e consulta o status.

### Adicionado (04/12/2026: extrator de dados, etapa X4)
- **A Guia passa a usar as coletas do extrator no módulo em uso**: dentro do Laboratório, da Farmacologia, da Toxicologia etc., ela busca também os trechos das coletas daquele módulo e cita a página de origem (link só para fontes de uma lista fixa: EBI/ChEBI, Europe PMC, gov.br, PubChem, DOI e PubMed).
  - Só entra conteúdo de licença aberta (CC0, CC BY, domínio público, documento público) e o resumo escrito pela IA só depois de aprovado pela Diretoria; o trecho leva as frases da própria fonte.
  - Pacotes por módulo em `coletas/pacotes/`; a reindexação da base da Guia não apaga os trechos das coletas. Nova migração `sql/062_kb_coletas.sql`.
  - O Tutor também usa os trechos do módulo de estudo em uso como fontes citáveis, ao lado dos artigos da Biblioteca.

### Adicionado (04/12/2026: extrator de dados, etapa X3)
- **Painel do extrator** no painel admin de IA: a Diretoria cadastra chaves de IA por provedor (Groq, OpenRouter, Gemini, Workers AI), liga, desliga e remove; vê os modelos gratuitos e o uso de cada chave; pede coletas (coleção, endereços e limite de páginas) e acompanha o status.
  - A chave é cifrada no servidor (AES-256-GCM) e nunca volta para a tela; aparecem só os 4 últimos caracteres.
  - O extrator no GitHub Actions confere a fila a cada 3 horas com um token próprio, roda os pedidos e devolve o resultado; com a fila vazia, termina em segundos.
  - Nova migração `sql/061_extrator.sql` (chaves, fila e estado). Liga com os segredos `EXTRATOR_CHAVES_SEGREDO` e `EXTRATOR_TOKEN`.

### Adicionado (04/12/2026: extrator de dados, etapa X2)
- **Cópia das coletas no Cloudflare R2 e no Google Drive** (`python -m extrator sincronizar | restaurar | limpar`): envia só o que mudou, restaura numa máquina vazia conferindo o hash e apaga lotes com mais de 12 meses. Uma pasta local vazia nunca apaga a nuvem. Roda no `extrator.yml` antes e depois da coleta; cada destino liga quando os segredos dele existem (roteiro em `tools/extrator/README.md`).
- Lotes e índices gravados com gzip determinístico (mesmo conteúdo, mesmos bytes), para a sincronia não reenviar nada à toa.

### Adicionado (04/12/2026: extrator de dados, etapa X1)
- **Extrator de dados e bot de pesquisa** (`tools/extrator/`, plano em `docs/PLANO_EXTRATOR.md`), que roda na máquina da Diretoria e no GitHub Actions (`extrator.yml`: sob demanda, semanal e por pedido).
  - **Rodízio de chaves de IA:** Groq, OpenRouter (modelos `:free`), Google Gemini, Cloudflare Workers AI e qualquer provedor compatível com OpenAI (`provedores.json`); várias chaves por provedor, em rodízio igual. Respeita 429 e o limite diário; `python -m extrator modelos` lista os modelos gratuitos.
  - **Busca adaptativa:** Scrapling, vazão que aprende com cada site (`Retry-After`, cabeçalhos de limite), `robots.txt`, cache e retomada, navegador só para páginas com JavaScript. Não contorna CAPTCHA, login ou paywall.
  - **IA estrutura cada item:** JSON no esquema da coleção (nome, etiquetas, campos com o trecho de origem, resumo em PT marcado como texto de IA). Número que não está na fonte reprova.
  - **Base compacta:** `coletas/<coleção>/<fonte>/<AAAA-MM>/lote-NN.jsonl.gz`, com id estável, índice e sem duplicatas. Conteúdo que não mudou não gasta IA de novo; página de verificação ou vazia não vira item.
  - **Aceite:** coleta real no Actions na página da RENAME (gov.br), na API do ChEBI e em artigo da Europe PMC, sem erros. 18 testes sem rede no CI (`extrator-testes.yml`).

### Adicionado (04/12/2026: catálogo do Laboratório, etapas E2 a E7)
- **Catálogo de substâncias no Laboratório** (`modulos/laboratorio/substancias/`): 5.299 fichas com busca no aparelho por nome, sinônimo ou fórmula e filtros por família (fármacos, excipientes, reagentes e solventes, toxicologia).
  - Cada valor mostra a sua fonte (PubChem/NLM, HSDB, ECHA, DCB/Anvisa, FDA IID, Wikidata, ChEBI); só entram fontes de licença aberta.
  - Propriedades físico-químicas, segurança (GHS), toxicologia, farmacologia e usos; "Uso em formulação" só quando o papel e a faixa estão documentados (FDA IID).
  - Estrutura 3D do PubChem em 4.170 fichas, guardada em pacotes leves no próprio site: o Estúdio abre o 3D do catálogo sem internet depois do primeiro acesso ("Ver em 3D no Estúdio").
  - Dados do ChEMBL (CC BY-SA) em pacote separado, com atribuição; nada do catálogo entra no pré-cache do aplicativo.
- **Textos em português por IA, só depois da revisão da Diretoria:** gerados a partir dos fatos coletados (nenhum número fora deles) e publicados só com a aprovação na planilha de revisão (`tools/lab/catalogo/revisao/`).
- **Pipeline na Action `catalogo-lab.yml`** (sob demanda e mensal): sementes, coleta em lote com vazão adaptativa, textos, pacotes, validação de orçamento e planilha.

### Adicionado (03/12/2026: catálogo do Laboratório, etapa E1, sementes)
- **5.299 substâncias únicas** (por InChIKey) para o catálogo ampliado do Laboratório, em `tools/lab/catalogo/sementes/` (relatório em `RELATORIO_E1.md`).
  - Fontes abertas: RENAME 2024, DCB da Anvisa (nome oficial em português e nº DCB), nomes da lista da OMS, FDA IID (excipientes e faixas de uso), ChEBI, PubChem/HSDB e Wikidata.
  - Famílias: 3.152 fármacos (RENAME primeiro), 647 excipientes, 800 reagentes e solventes, 700 de toxicologia.
  - A lista de bloqueio CBRN do servidor vale no pipeline (27 agentes de guerra retirados), casando o termo inteiro para não derrubar fármacos como a anfotericina B.
  - Ferramentas: `sementes.mjs` (baixa e lê PDF, xlsx e zip sem dependências) e `resolver.mjs` (PubChem, cache retomável, 4 req/s).

### Adicionado (03/12/2026: catálogo do Laboratório, etapa E0)
- **Teste da IA na Action** (`catalogo-lab-ia-teste.yml` e `tools/lab/catalogo/ia-teste.mjs`), primeira etapa do catálogo ampliado de substâncias (`docs/PLANO_CATALOGO_LAB.md`).
  - Confere que o GitHub Actions lê o pool `GROQ_API_KEYS` e recebe uma resposta em JSON, e registra os limites que o Groq informa (1.000 req/dia e 8.000 tokens/min por modelo).
  - Testa também a reserva Workers AI, sem reprovar. Hoje ela responde 401: falta um token com a permissão de Workers AI (segredo opcional `CLOUDFLARE_AI_TOKEN`).
  - Nenhum valor de segredo vai para o log; o teste mostra só o número de chaves e os 4 últimos caracteres da chave usada.

### Adicionado (03/12/2026: identidade das telas de erro, Cloudflare e SRI do RDKit)
- **Emblema animado da LAIFT nas telas de erro (404 e falha), com a naja coroada.**
  - O desenho tem o cálice de Hígia dourado, a naja enrolada na haste, a coroa de louros com bagas, moléculas em traço dourado ao fundo (paracetamol, uma xantina, um modelo de bolas e varetas, um indol e um anel aromático), o anel duplo com contas e o selo da LAIFT na base.
  - **A naja:** corpo escuro em camadas (contorno, base, volume) com anéis dourados, cabeça de víbora com olhos de pupila em fenda, sobrancelhas, narinas, presas e língua bifurcada.
  - **Animação:**
    - entrada (~6 s): o anel, os louros e as moléculas se desenham; o cálice se forma (o pé cresce, a taça se desenha e acende); folhas caem em volta; a naja sobe enrolada na haste, com a cabeça seguindo o corpo; no topo, uma luz dourada acende atrás do cálice e ela pinga o próprio veneno na taça vazia, que enche;
    - depois, em ciclo: folhas caindo devagar, moléculas flutuando, os anéis deslizando pelo corpo, um brilho que percorre a naja, a respiração e a língua, uma gota de veneno de tempos em tempos (com onda na superfície), bolhas e um brilho no aro.
  - **Selo nítido:** a tela usava a imagem de 80 px esticada; agora usa uma de 200 px em WebP (~13 KB, fundo creme no lugar da transparência), que também vai embutida nas páginas do Cloudflare.
  - Funciona nos temas claro e escuro. Com movimento reduzido, o emblema aparece parado e completo.
  - Leiaute novo, sem caixas: tipografia serifada, botão principal arredondado e links com ícones.
- **Páginas de erro personalizadas do Cloudflare.**
  - O build gera `/cf-erro-500` e `/cf-erro-1000`, autossuficientes, e o workflow `cloudflare-paginas-erro.yml` as liga na zona depois de cada publicação.
  - Assim, quem nunca abriu o site também vê a tela da LAIFT, **quando a zona estiver num plano pago**: no plano Free a Cloudflare recusa (1219, "Please upgrade"). O workflow passou a rodar só sob demanda.
- **SRI do `.wasm` do RDKit.** O Estúdio busca o `.wasm` com `integrity` (sha384) antes de instanciar, e um `.wasm` adulterado é recusado.
  - Com isso fica fechada a última lacuna de integridade dos arquivos de terceiros.
  - O e2e `rdkit` entrou no CI.
- Teto do precache: 1006 KB (+38 KB: o emblema animado e o selo de 200 px da tela de falha).

### Corrigido (03/12/2026: tela de falha, revisão por 3 revisores)
- **A tela de falha não aparecia em produção.**
  - **Causa:** o Cloudflare responde `/erro.html` com 307 para `/erro`. O service worker guardava a resposta redirecionada, e o navegador recusa entregá-la a uma navegação.
  - **Correção:** a página agora entra no PRECACHE pela URL limpa (`/erro`) e é gravada e servida sem o sinal de redirect.
- **Um 5xx podia gravar a tela de falha no cache no lugar da página**, inclusive da casca do Início. A troca agora acontece só na entrega, e o 5xx nunca é gravado.
- **Nova ordem com o site fora do ar** (sem rede ou com 5xx):
  1. a cópia da página;
  2. para o Início, mesmo com `?query`, a casca do app;
  3. a tela de falha.
- **Manutenção:** um 503 proposital com `X-LAIFT-Manutencao` passa como veio.
- **Textos honestos:** "Instabilidade na plataforma" (servidor) ou "Sem conexão" (aparelho).
  - Saiu a promessa "Seus dados estão guardados".
  - O botão passou a se chamar "Início".
  - Sem rede, o blog e o Instagram ficam ocultos, e "Tentar novamente" avisa em vez de recarregar a mesma tela.
  - O logo ficou legível no tema escuro.
- **Cache v62**, para limpar as entradas v61 gravadas com o problema.
- **E2E com service worker real** e o 307 do Cloudflare imitado.

### Adicionado (03/12/2026: telas de erro da LAIFT)
- **Tela de falha (`erro.html`)**: aparece quando o servidor responde com erro 5xx ou a rede cai e a página não está no aparelho.
  - Tem a logo da LAIFT, "Tentar novamente", Página inicial, Blog, Instagram (@laift.liga) e Voltar.
  - Volta sozinha quando a conexão retorna.
  - O service worker guarda a tela no aparelho (cache v61), então ela abre sem rede.
- **404 redesenhado** no mesmo padrão: logo, "Ir para a página inicial", Blog, Instagram e Voltar. Funciona no claro e no escuro.
- **E2E `paginas-erro` no CI**: confere logo, links, alvos de 44 px, axe, rolagem e o "Tentar novamente" no celular e no desktop.
- **Limitação:** quem nunca abriu o site (sem service worker) e pega o Cloudflare fora do ar vê a página padrão do Cloudflare. Para cobrir esse caso, configure as páginas de erro personalizadas no painel do Cloudflare.

### Adicionado (03/12/2026: operação)
- **Monitor de produção (OPS-01)** em `.github/workflows/monitor.yml`: a cada 30 minutos roda `tools/ci/smoke.mjs` contra o site e a API, com 3 tentativas espaçadas.
  - Se falhar, abre (ou comenta) a issue "Monitor: produção fora do ar", e o GitHub avisa por e-mail quem acompanha o repositório.
  - Quando voltar, fecha a issue sozinho.
  - O repositório é público, então as execuções não consomem cota.
- **E2E `onboarding` no CI dos módulos.** Estava fora porque falhava; foi corrigido nesta rodada, porque media o botão no meio da animação de entrada.

### Adicionado (03/12/2026: mais 4 fotos no Microscópio)
- **Cryptococcus na tinta da China, cisto de Entamoeba no tricrômico, levedura brotando na urina e SARS-CoV-2 na microscopia eletrônica**, com licença aberta conferida e a técnica de cada foto na legenda. Agora são 23 fotos em 23 estruturas das áreas M2 a M4.
- **Ficaram com o desenho:** 13 estruturas sem foto adequada, recusadas por coloração diferente, por estar pequenas, borradas ou misturadas no campo, ou por só haver esquemas.

### Adicionado (03/12/2026: fotos reais na microbiologia)
- **Mais 9 fotos reais no Microscópio:**
  - **Microbiologia:** estafilococos, estreptococos, gonococo intracelular, E. coli, BAAR no Ziehl-Neelsen, Candida com pseudo-hifas e efeito citopático (arredondamento).
  - **Urinálise:** cristais de cistina e de fosfato triplo.
  - Escolhidas entre 14 candidatas. Ficaram de fora a de Bacillus (Gram variável), a de coronavírus (pouco clara), a de Cryptococcus (sem tinta da China) e a de cisto de Giardia (pequena demais).
  - Agora são 19 fotos nas três áreas.

### Adicionado (03/12/2026: fotos reais nas áreas novas e Mapa ligado ao Atlas 3D)
- **Fotos reais na fase de desafio do Microscópio:** 10 fotos de licença aberta conferida no Commons.
  - **Parasitologia:** ovos de Ascaris, ancilostomídeo, Enterobius e Schistosoma mansoni, e Plasmodium falciparum em anel.
  - **Urinálise:** cilindros granuloso, hemático e hialino, oxalato de cálcio e piócitos.
  - A rodada mostra a foto inteira na ocular, com o botão "Comparar com o desenho".
  - O crédito traz autor, técnica e licença; o link da página do arquivo só aparece depois da resposta.
  - Escolhidas entre 31 candidatas. Microbiologia segue com os desenhos.
- **Mapa do corpo → Atlas 3D:** 10 órgãos (coração, pulmão, duodeno, fígado, rim, bexiga, medula espinal, bíceps, pele e medula óssea no fêmur) abrem a estrutura no Atlas pelo link `#sid=`.

### Adicionado (02/12/2026: C1, mapa em níveis)
- **Mapa do corpo**, aba nova do Lâminas e célula: o caminho vai do corpo humano ao sistema, ao órgão, ao tecido e ao tipo celular. Uma trilha clicável permite subir de nível a qualquer momento.
- **O que entra:** 8 sistemas, 14 órgãos, 16 tecidos e 26 tipos celulares.
- **Ligações com o resto da plataforma:**
  - cada tecido com lâmina mostra a foto real, com crédito;
  - as células do sangue abrem a ficha na árvore;
  - cada tipo celular mostra as organelas que se destacam, que abrem já selecionadas na Célula interativa;
  - os sistemas e tecidos ligados a uma área abrem o Microscópio direto nela (`#area=...`).
- Textos próprios, conferidos com Junqueira. Testes: integridade da árvore e das ligações (`laminas-mapa.test.mjs`) e o e2e `laminas-mapa` (375 e 1280 px, axe, capturas).

### Adicionado (02/12/2026: Microscópio M2 a M4)
- **Três áreas novas no Microscópio**, com seletor de área na tela inicial:
  - **Parasitologia (M2):** ovos de Ascaris, ancilostomídeo, Trichuris, Enterobius, Schistosoma e Taenia; cistos e trofozoíto de Giardia; cisto de Entamoeba; larva de Strongyloides; Plasmodium falciparum em anel; tripomastigota de T. cruzi.
  - **Urinálise (M3):** hemácia, leucócito, célula escamosa; cilindros hialino, hemático e granuloso; cristais de oxalato, ácido úrico, fosfato triplo e cistina; levedura e Trichomonas.
  - **Microbiologia e virologia (M4):** cocos em cachos e em cadeias, diplococos Gram-negativos intracelulares, bacilos Gram-negativos e Gram-positivos esporulados, BAAR (Ziehl-Neelsen), leveduras com pseudo-hifas, hifas septadas, Cryptococcus na tinta da China, efeito citopático (sincício e arredondamento) e coronavírus na microscopia eletrônica.
- **Desenhos científicos próprios em escala**, com a barra de escala e o fundo de cada técnica (`jogo-desenho-areas.js`); dados, pistas e obra de referência em `jogo-dados-areas.js`. Obras novas em `fontes.json`: Neves (parasitologia), Strasinger (urinálise), Tortora (microbiologia) e Santos (virologia).
- **Em cada área:** rodada de uma estrutura por vez (10 imagens) e 3 casos clínicos curtos (história, imagem do exame e o que ela mostra, sem conduta); uma conquista por área (8 ou mais acertos numa rodada).

### Adicionado (02/12/2026: fechamento da M1 do Microscópio e testes)
- **Campo com fotos reais** no Microscópio, a quinta modalidade: mosaico de 8 leucócitos do acervo PBC (CellaVision DM96, CC BY 4.0), sorteados pela composição normal, sem repetir foto e com nome de arquivo neutro. Tocar numa foto abre os 5 tipos; a marcação mostra o nome e a cor de certo ou errado. Conta XP, conquistas e o desempenho da conta. Com isso a etapa M1 (hematologia) fica completa.

### Corrigido (02/12/2026)
- **Voltar do Android depois de escolher um item do menu:** quando o menu fechava pela tela e o Voltar vinha antes da sincronização do próximo frame, o app tratava o Voltar como fechar o menu de novo e ficava em Mensagens. Agora, sem diálogo aberto, o Voltar é navegação (`panel-history.js`). O e2e `voltar` falhava 2 em 5 vezes e passou 8 de 8.
- **Linha de base de geometria do `visual-qa`:** estava desde o #254, antes das mudanças intencionais da Início (módulos novos, Para hoje, auditorias). Regravada depois de conferir as capturas e estável em duas rodadas.

### Adicionado (02/12/2026: as 8 lâminas com foto real)
- **Fotos das 3 lâminas que faltavam** no módulo Lâminas: músculo cardíaco com o disco intercalar em detalhe (Girod e Becker, CC BY 2.5), pele em H&E (Kilbad e Häggström, CC0, recortada sem os rótulos) e alvéolos pulmonares (Yale Rosen, CC BY-SA 2.0). Agora as 8 lâminas abrem na foto real, com o esquema ao lado.
- **Dados das fotos conferidos no Commons** (consulta única em lote): músculo esquelético é 200x (não 400x); os músculos não têm a coloração informada, então ela sai da legenda; o esfregaço é H&E.
- **wrangler 4.170.0** no Worker e nos deploys do front (era 4.86.0): de 7 avisos de segurança para 3, todos dentro do próprio wrangler e só em desenvolvimento. O e2e `laminas-fotos` passa a rodar no CI.

### Adicionado (02/12/2026: fotos reais nas Lâminas e auditoria do Microscópio)
- **Fotos reais de microscopia no módulo Lâminas**: 5 fotos em alta resolução (até 1600 px) da Berkshire Community College Bioscience Image Library, CC0, via Wikimedia Commons: epitélio colunar com caliciformes, músculo liso, músculo esquelético, neurônio motor e esfregaço de sangue. Crédito na legenda e na página /licencas. As lâminas sem foto adequada (pavimentoso, estratificado e cardíaco) seguem com o esquema desenhado.
- **Auditoria do Microscópio**: o caso de parasitose passa a ser de helmintos que atravessam os tecidos (oxiúros quase não dão eosinofilia); dicas do basófilo e da objetiva 40x mais precisas; sai "conferir no exemplar" da tela; bônus do cronometrado só com a rodada inteira sem erro; o visor remove o ouvinte de resize ao sair da tela.

### Adicionado (02/12/2026: Microscópio, jogo de identificação com a Guia — etapas M0 e M1)
- **Microscópio** (`modulos/microscopio/`) vira o módulo principal do item `laminas` do catálogo (mesmo id e mesma estatística `laminas` no desempenho, sem migração); **Lâminas e célula** passa a submódulo, aberto pelo link "Estudo" e com "← Microscópio" para voltar. Plano e decisões do dono em `docs/planos/MICROSCOPIO-JOGO.md`.
- **A Guia mentora e protagonista**: fala na tela com dica, acerto e explicação no erro; nível, XP e 7 conquistas salvos só no aparelho (`laift_microscopio_perfil_v1`); placar da rodada no desempenho da conta (`apiLearnSubmitQuizAttempt`, módulo `laminas`, `estudo` sem tempo e `prova` cronometrado).
- **Quatro modalidades (hematologia)**: uma célula por vez (10 células, 4 alternativas); campo do microscópio (arrastar a lâmina, setas, objetivas 10x/40x/100x com o campo visível de cada uma, régua em µm, tocar ou Enter para marcar); contagem diferencial de 100 leucócitos com o contador, comparada com o que havia no campo e com a referência (Zago, a conferir); 3 casos clínicos com contagem de 50 e a pergunta do laudo; missão da semana (um caso por semana ISO).
- **Inventário**: objetivas, régua, contador e campo claro desde o início; atlas de bolso (nível 2), imuno-histoquímica com as fotos do HPA (nível 3) e contador hematológico automático (nível 4).
- **Fotos reais de microscópio digital** na rodada "uma célula por vez": 144 células (24 por tipo) do acervo PBC (Acevedo et al., Hospital Clínic de Barcelona; analisador CellaVision DM96, May Grünwald-Giemsa; CC BY 4.0), com crédito na legenda e na página /licencas, nomes de arquivo neutros e o botão "Comparar com o desenho" (`tools/atlas-content/fotos-pbc.py`).
- **Desenhos científicos próprios em SVG** em escala real (diâmetros em µm do Hoffbrand), variando pela semente; sem imagem de terceiros nova.
- **Casca**: o iframe do módulo aceita qualquer página de `modulos/` (submódulos); `_headers` com `frame-ancestors` para `/modulos/microscopio/*`.
- **Testes**: `microscopio-motor.test.mjs` (campo, XP, níveis, desbloqueios, contagem, casos) e o E2E `microscopio` (375 e 1280 px, axe, sem domínio externo), incluído no portão do CI; `laminas-sangue` e `modulos-nativos` abrem Lâminas pelo Microscópio.
- **Reversão:** reverter o commit e publicar.

### Alterado (29/11/2026: módulos integrados à LAIFT, sem cópia de outro app)
- **Saiu a cópia estática do outro app** (`frontend/modulos/treino/`) e o módulo "Treino OSCE", que duplicava a Clínica Virtual. Nenhuma tela da LAIFT mostra outra marca.
- **OSCE farmacêutico dentro da Clínica Virtual**: aba nova "Farmacoterapia (PW)" no caso (`clinic-farmacoterapia.js`, regras puras, e `clinic-farmacoterapia-ui.js`):
  - **Tabela PW** por caixas: 4 necessidades e 7 categorias;
  - **Plano de cuidado**: problema, objetivo terapêutico, intervenção (só educar, encaminhar ao prescritor, monitorar ou orientar urgência/192) e monitoramento;
  - devolutiva com acertou, faltou e marcado a mais, mais a explicação curta. Não muda a nota do preceptor.
  - **Gabarito** no campo `farmacoterapia` dos 8 casos do plantão, em rascunho (`revisado_por: null`). Fonte: Cipolle, Strand e Morley, *Pharmaceutical Care Practice*, 3ª ed., 2012. Caso gerado por IA ou do acervo não tem gabarito, e a tela avisa.
- **Quatro módulos nativos**, cada um com pasta, `index.html` (CSP em `<meta>`, `laift-identity.js`, tokens da LAIFT) e tela próprios. A base comum fica em `modulos/shared/laift-modulo.css` e `laift-modulo.js`:
  - **Bulário** (`modulos/bulario/`): 18 fichas com busca, filtros por classe, parte do corpo e condição, "como funciona" e ficha detalhada (linguagem simples ou técnica, termos explicáveis, embalagem fictícia, analogias). Selo "Conteúdo educativo — não substitui a bula oficial nem o farmacêutico";
  - **Saúde** (`modulos/saude/`): atalhos oficiais (Meu SUS Digital, ANS, 136, 192, 188), guias da consulta e do exame e lembretes só no aparelho (`localStorage`, título sem dado pessoal, "Apagar toda a agenda");
  - **Lâminas e célula** (`modulos/laminas/`): quiz de 8 lâminas desenhadas em SVG (macro, micro e zoom) e célula interativa com 13 organelas e o citosol;
  - **Mapa de saúde** (`modulos/mapa/`): mapa-múndi com camadas da OMS e do Banco Mundial. Os dados ficam em `dados/*.json` no próprio site, sem chamada a terceiros.
- **Catálogo com 9 módulos** (os 5 de antes mais os 4 nativos, caminhos `modulos/<id>/index.html`), com arte e cor na Início v3 e no Aprender, contexto da Guia e `frame-ancestors` no `_headers` para cada pasta. Cache `v55`.
- **Conteúdo**: portado do app de origem para JavaScript simples, sem TypeScript nem build, só em português e todo em rascunho até a revisão do farmacêutico.
- **Testes**: novos `clinic-farmacoterapia.test.mjs` e `modulos-nativos.test.mjs` (PW, plano de cuidado, filtros do bulário, agenda, lâminas, célula, mapa e padrão das páginas) e o E2E `modulos-nativos` (cada módulo aberto pela Início, no computador e no celular). Os testes que contavam módulos agora contam 9.
- **Reversão:** reverter os commits do ramo `claude/modulos-nativos` e publicar.

### Alterado (Memória de estudo: texto final e jornada guiada)
- **Consentimento**: texto conferido com o código (`docs/memoria-consentimento.md`), com declaração de 18 anos na tela (não gravada no servidor), cartão do Perfil em 3 passos e "Agora não" sem reabrir na sessão; passo opcional no onboarding de membro e admin, só quando o cartão está disponível. Sem telemetria nova, flags desligadas.
- **Política de Privacidade**: seções sobre Tutor, memória de estudo e página pública de verificação de certificados. `LEGAL_VERSIONS` não mudou.

### Alterado (Worker: telemetria do Atlas e endereço workers.dev)
- **Telemetria do Atlas recusada no servidor (F-029)**: `apiLearnAtlasTelemetry` responde fixo (`stored: 0, disabled: true`) sem conferir sessão, sem limite de taxa e sem gravar no banco, mesmo que o cliente seja forçado com `?flags=telemetry`. Tabela e migração 014 continuam como estão.
- **URL `*.workers.dev` da API de produção desligada (F-030)**: `workers_dev = false` em `worker/wrangler.toml`; a API segue em `api.laift.com.br` e o staging não muda. Reversão: voltar para `true` e publicar.

Rodada 3 (operação e Liga), em andamento nas branches `docs/ops-rotina-2026-10` e `feat/liga-identidade`.

### Adicionado (Início v3, atrás da flag `home_v2_enabled`, desligada)
- **Nova tela Início**: topo com saudação e atalhos (Guia, crachá, avisos), um único cartão de foco "Continuar de onde parou", resumo do dia (anel da meta, sete pontos da semana, sequência), lista "Para hoje", faixa "Seus assuntos" e o bloco "Na Liga". Navegação responsiva só por CSS (barra embaixo, coluna de 88 px a partir de 768 px, menu com rótulos a partir de 1100 px). O bloco de gráficos antigo vira "Meu desempenho" no Perfil. Migração `049` (flags `home_v2_enabled` e `entrada_v2_enabled`, ambas desligadas) **pendente de aplicação**; pacote sob demanda `inicio3`. Com a flag desligada nada muda. Ver `docs/inicio-v3.md`.

### Adicionado (Destaques da Liga, atrás da flag `highlights_enabled`, desligada)
- **Bloco "Na Liga" na Início**, gerenciado por admin ou cargo gestor (capacidade nova `home.curate`): adicionar, ocultar, ordenar, remover e data de saída automática; teto de 8 itens visíveis; próximos eventos e blog recente entram como "Automático", sem gravação. Migração `048` (`home_highlights` + flag) **pendente de aplicação**; sem ela o Worker devolve lista vazia, sem erro. Seis ações novas (`apiListHighlights`, `apiAdminListHighlights`, `apiAdminSaveHighlight`, `apiAdminSetHighlightActive`, `apiAdminReorderHighlights`, `apiAdminDeleteHighlight`), pacote sob demanda `destaques`, cache do shell v29. Ver `docs/destaques.md`.

### Adicionado (Mentoria, ROL-04, atrás da flag `mentoring_enabled`, desligada)
- **Tela "Mentoria"** no menu Participação (só com a flag): a pessoa escolhe um mentor e acompanha o pedido; o mentor vê pedidos recebidos e mentorados; interruptores "Estou disponível como mentor" e "Compartilhar meu progresso" (por mentoria). O mentor só recebe o **resumo agregado** (módulos, % de acerto, sequência), nunca respostas individuais, e só com vínculo ativo e compartilhamento ligado. Migração `039` (`mentorships`, `profiles.mentoring_available`, flag) **pendente de aplicação**; sem ela o Worker devolve lista vazia e a escrita recusa com mensagem clara. Oito ações novas (`apiMentoring*`), pacote sob demanda `mentoria`. Conversa pelo chat cifrado existente quando já há conexão. Ver `docs/mentoria.md`.

### Alterado (nome do assistente: Lia passa a se chamar Guia)
- O assistente da plataforma agora se chama **Guia** ("a Guia", "Guia da plataforma") em telas, respostas, blog, documentação viva, Política de Privacidade, dossiê jurídico e registros históricos. Motivo: nome mais amplo, que cobre a plataforma inteira, no feminino para combinar com a representação visual. Por isso, entradas antigas deste arquivo agora também dizem Guia.
- Identificadores internos **não mudaram** (`window.Lia`, classes `lia-*`, nomes de arquivo, flag `lia_visitor_ai_enabled`, ações `apiAssistant*`, slug do post `lia-a-guia`). A intenção da base "por onde começar" deixou de usar a palavra-chave `guia` sozinha, para não colidir com o nome. O documento-fonte passou de "Guia da plataforma" a "Manual da plataforma". A versão da Política de Privacidade não foi alterada (só o nome do assistente).
- Depois de publicar: reindexar a base da Guia (Admin → IA → Reindexar), porque os trechos guardados no banco ainda citam o nome antigo.

### Adicionado (direitos do titular, LGPD art. 18, backend)
- **Exportar meus dados e pedir exclusão da conta**: seis ações (`apiPrivacyExportMyData`, `apiPrivacyRequestDeletion`, `apiPrivacyGetDeletionStatus`, `apiPrivacyCancelDeletion`, `apiAdminListDeletionRequests`, `apiAdminCompleteDeletion`), migração 044 (`account_deletion_requests`, prazo de 180 dias, sem dado pessoal além do primeiro nome, zerado ao concluir). A exportação omite segredos e anotações internas da comissão. Front ainda por fazer.

### Adicionado (Guia móvel e respostas mais úteis)
- **A Guia pode ser movida para qualquer ponto da tela.** Arraste a bolha (a Guia não abre ao arrastar); no computador o cabeçalho do painel também arrasta o painel. Teclado: Alt + setas (Shift = passo maior). A posição fica só no aparelho (localStorage) e acompanha o tamanho da janela; "Voltar ao canto" no rodapé do painel desfaz. A dica da Guia acompanha a bolha. `frontend/assistant-drag.js`, e2e `assistant-drag`.
- Respostas da Guia: os módulos (Laboratório, Atlas, Farmacologia, Toxicologia, Clínica) agora dizem **como abrir** ("entre na plataforma, toque em Aprender e escolha…"), e a busca por trigramas ignora palavras de pergunta ("e quanto custa?" puxava o trecho de limites clínicos por causa de "quanto"; agora responde que não encontrou, de forma honesta).

### Adicionado (processo seletivo contínuo dentro da plataforma, fatia 1, atrás da flag `selection_enabled`)
- **Jornada do candidato**: menu Liga → Processo seletivo (só visitante, só com a flag). Aceite, perfil, análise de cenário, 4 perguntas abertas sobre a forma de pensar (v2, sem objetivas), 3 situações de conduta em texto curto, revisão e envio com comprovante. Rascunho salvo no servidor, prazo individual (padrão 7 dias), uma inscrição ativa por pessoa, nova tentativa só depois de 14 dias. Migração `042`, `selectionService.js`, `selection.js/css`, banco de perguntas v2 (revisão pela diretoria administrativa).
- **Segurança da jornada**: limites por perfil (começar, salvar, enviar), etapas em ordem validadas no servidor, objetivas respondidas uma vez, isca e tempo mínimo de preenchimento, e-mail/telefone/CPF bloqueados no texto livre, dado de saúde e tentativa de manipular a IA viram **sinal** (nunca punição), eventos só com metadados, auditoria.
- **Datas**: as páginas públicas (/processo-seletivo, /edital, /liga) mostram "Inscrições abertas o ano todo" e a próxima análise da comissão no lugar de "a divulgar"; o botão leva à jornada (#inscricao).
- **Guia guia do processo**: explica etapas, prazo, triagem por IA e o que a comissão espera; **não responde o teste nem escreve a análise**. Contexto por tela (Processo seletivo) e botão para a jornada.
- **Fatia 2**: painel da comissão (menu Admin; fila, ficha, decisões, configurações), triagem por IA opcional (`selection_ai_enabled`; só resume, nunca decide), e-mail de status, pedido de revisão do candidato. Migração `043`, `selectionCommitteeService.js`, `selection/triage.js`. Aprovar torna a pessoa membro.
- **Retenção do processo seletivo (LGPD, 12 meses)**: o cron diário anonimiza inscrições finais antigas (respostas, resumo da IA e observações viram vazio; fica a linha mínima), expira rascunhos parados há 60 dias e apaga os eventos delas; em lotes de 200, idempotente. `selectionRetentionService.js`, `SELECTION_RETENTION`, sem migração.

### Corrigido (Atlas abrindo sempre, repositório privado e crédito)
- **Atlas: "a página pode estar com problemas" depois de cada atualização.** O service worker do Atlas guardava o shell pela URL `index.html`, que o servidor responde com 307 para o diretório; o navegador recusa entregar uma resposta que passou por redirecionamento a uma navegação (`ERR_FAILED`). Reproduzido em Chromium com um servidor que imita o 307. Agora o shell é guardado pela URL do diretório, qualquer entrada redirecionada é entregue limpa, e o worker novo **assume sozinho** (`skipWaiting`) em vez de esperar todas as abas fecharem. A aba aberta recebe o aviso "Há uma versão nova do Atlas" (`watchTakeover`). Não é mais preciso tocar em "Atualizar o aplicativo" a cada versão. Testes em `scripts/atlas/offline.test.mjs`.
- Repositório privado: o GitHub Pages saiu do ar (esperado) e `deploy-frontend.yml` virou **só manual**, para não falhar a cada push. O site de verdade (`laift.com.br`, Worker `laift-web`) e a API não dependem dele.
- Rodapé: © 2026 LAIFT na tela de entrada, na área logada e nas páginas públicas (liga, blog, edital, processo seletivo, biblioteca). A autoria técnica passou a aparecer só em Perfil > Sobre, na abertura, nos créditos e no 404 (cache v39).

### Adicionado
- **Atualizar o aplicativo** (Perfil): botão que apaga as cópias guardadas do app e do Atlas, desregistra os service workers e recarrega, sem desconectar nem apagar dados. O Atlas também avisa sozinho ("Há uma versão nova do Atlas", com **Atualizar**) quando sai versão nova, em vez de esperar todas as abas fecharem.
- Cookie de sessão HttpOnly (SEC-08, ADR 0011) **ligado em produção** em 2026-10-17 (`session_cookie_enabled`).
- Biblioteca do membro: chips de filtro rápido (áreas e **Só em português**) sempre à vista, e itens da lista separados por divisória. O guia da Guia ganhou a apresentação da Biblioteca, os chips, o fluxo de pedido de remoção e as quatro abas da curadoria; a Política de Privacidade ganhou o parágrafo da Biblioteca (favoritos, sugestões, buscas não guardadas, fontes de metadados e resumos revisados). Depois do deploy, o admin precisa tocar em **Reindexar base da Guia** para a Guia ler o guia novo.
- Biblioteca: abas simples da curadoria (**Para revisar**, **No ar**, **Pedidos de remoção**), publicação em lote, áreas em lote, mudança de estado só para o admin e pedidos de remoção (curador e mentor pedem, o admin decide). Seis ações novas em `apiAdminLearnLibrary*`, sem migração.
- Simulação clínica com pacientes variados (ADR 0009, **desligada**: flag `clinical_sim_enabled`, sem revisor clínico definido). Módulos puros `worker/src/clinicalSim/` (eixos, PRNG determinístico, estado que evolui, catálogo fixo), parâmetro `simulation` em `apiLearnClinicalChat/Evaluate` (prompt atual byte a byte sem a flag), guardrail de saída do paciente, nota por componentes calculada pelo servidor (hipótese 30, conduta 30, processo 20, comunicação 20), migração `037_clinical_sim.sql` com a trava de revisão em dois passos no banco, persona `paciente-virtual` 0.2.0 e "Modo simulação (beta)" na Clínica (`clinic-sim.js`).
- Eventos: botão **Cancelar inscrição** (com confirmação). `apiCancelEventRegistration` apaga só a própria inscrição, antes de o evento começar e antes da presença; libera a vaga, invalida o cache, audita (`CANCEL_EVENT_REGISTRATION`) e limita a 20 por hora.
- Guia: sugestões por tela (na entrada: perguntas gerais como "O que tem no blog?" e "O que posso fazer na plataforma?"; logado: por painel), `frontend/assistant-suggestions.js`.
- Guia cita artigos da Biblioteca (flag `lia_library_enabled`), histórico de 8 turnos e registro de respostas para membros (flag `rag_cache_enabled`, migração 034, desligada).
- Guia: novos trechos de conteúdo (o que é a Biblioteca, Farmacologia x Toxicologia, farmacocinética, o que fazer na plataforma) e 60+ perguntas novas no conjunto de referência.

### Corrigido (Atlas 3D: cliques, fáscias, separar peças — auditoria de 13/10/2026)
- **Destaque do clique só aparecia em metade do corpo.** As peças do lado espelhado (matriz de determinante negativo: o Z-Anatomy modela o esquerdo como cópia do direito com escala -1 em X) eram desenhadas "por dentro" no BatchedMesh e o raycast acertava a face de fora. Agora cada camada tem um segundo batch para as espelhadas (`scale.x = -1` no batch, matriz da instância pré-multiplicada pelo espelho; posição final inalterada). Clique == peça que aparece: de 3% a 9% numa metade da tela para 94% a 98% (e2e `atlas-espelho`, limiar de 75% por metade). Orçamento de draw calls: 2 -> 4 com os sistemas padrão (limite 150). `registry.js` dividido em `registry-helpers.js` e `registry-pick.js`; o campo `side` do registro agora casa `.l`/`.r`.
- Revisão independente (M1-M5): a preferência pela estrutura sob a fáscia ignora pele translúcida na frente; limiar de "vidro" do clique 25%; o Corte (planos globais do renderer) vale no clique; o Raio-X também deixa as fáscias translúcidas; a vista Separar peças calcula as partes só da estrutura isolada (sem custo por movimento do slider). "Centralizar" desfaz a explosão.
- O clique atravessa estruturas quase transparentes (Raio-X, Fantasma, camada abaixo de 25%): o que se vê através delas é o que se seleciona.

### Adicionado (Atlas 3D: fáscias e Separar peças)
- Camada **Fáscias** no painel de camadas (desligada na abertura, translúcida a 45%) e botão **Somente fáscias** (`aria-pressed`). O clique **prefere a estrutura sob a fáscia** (decisão do dono, opção 2); clicar de novo no mesmo ponto alterna para a fáscia. Regra por nome, orientada a dados, em `fascia-rules.js`.
- Vista **Separar peças** (explodida) no menu Mais opções, atrás da flag `explode`: slider acessível, deslocamento radial por camada a partir do centro do corpo (ou da estrutura isolada), respeita as peças espelhadas, animação que respeita `prefers-reduced-motion`, sem custo no boot (carregamento sob demanda).
- `docs/ATLAS_LICENCAS_PENDENTES.md`: registro das 8 estruturas suspeitas de licença NC, dos 174 nós de cérebro de licença desconhecida, do `body.glb` sem origem, das lacunas de atribuição e do checklist "antes de cobrar". **Somente documentação: nenhum modelo nem a tela de Créditos foi alterado.**
- Testes: `registry-mirror`, `registry-fascia`, `registry-pick`, `fascia-rules`, `explode` (unitários) e e2e `atlas-espelho`, `atlas-fascias`, `atlas-explode`.

### Alterado
- Cotas diárias de IA dos membros mais generosas (chat 100, avaliar 25, caso 10, laboratório 80, Guia 60; administrador ~2x). O orçamento global de tokens continua sendo o freio.
- A Guia do membro usa o modelo inteligente (120B) enquanto o uso de tokens das últimas 24 h estiver abaixo de 50 % do orçamento e o 120B abaixo de 150 mil tokens.
- CI e ambiente (auditoria do Atlas, 13/10/2026): `.gitattributes` com `* text=auto eol=lf` e binários explícitos (corrige as falhas de CRLF dos testes de front no Windows); o workflow `atlas-e2e` pula só os passos pesados em PRs que não tocam `frontend/`, `tools/atlas-`, `.github/workflows/atlas-` nem `docs/atlas-conteudo/` (o job continua sempre existindo e concluindo, e roda tudo em `workflow_dispatch` ou se a detecção falhar); `STATUS.md` e `CONTINUIDADE.md` do Atlas atualizados (T00 e T09 feitos; e2e verdes no CI).

### Adicionado (Operação LAIFT Agêntica, front; API alfa `agents/v1-alpha`, atrás de flags desligadas)
- Tutor clínico na tela Aprender (`frontend/agents-tutor.js`): cartão "Falar com o Tutor" só aparece se `apiAgentsList` devolver o agente; conversa só na memória da página (8 turnos), resposta por `textContent`, fontes só de `doi.org` e PubMed, recusa de guardrail mostrada como resposta (não como erro) e mensagens amigáveis por `code`.
- Memória de estudo no Perfil (`frontend/memory.js`, `memory-core.js`, `memory.css`): cartão com o texto da finalidade (rascunho do dono em `docs/memoria-consentimento-RASCUNHO.md`, ainda não aprovado), ativar com confirmação enviando a `purposeVersion` do servidor, ver os itens em texto puro, apagar item, apagar tudo, desligar (revoga), baixar os dados em JSON (gerado no navegador, sem enviar a lugar nenhum) e escolher preferências só de listas fechadas. Texto que mudou (`needsReconsent`) pede novo aceite sem ler nada; `MEMORY_DISABLED` esconde o cartão. Nada vai ao armazenamento do navegador; trocar de conta ou sair limpa o cartão.
- Selo do Tutor "Usou sua memória de estudo" mostra quantos itens foram usados e ganhou o atalho "Gerenciar memória", que leva ao Perfil.
- Cache do service worker v8 -> v9 (arquivos novos no precache). As ações de memória e do Tutor continuam fora da ponte dos módulos.

### Adicionado (rodada 3)
- `tools/ci/registrar-segredos-backup.ps1`: cadastra os 6 secrets do workflow "Backup do banco" sem passar valores pelo chat (`-SomenteVerificar` lista só os nomes). Hoje os 6 estão em falta.
- `docs/LIGHTHOUSE_2026-10-08b.md`: medição da produção (`laift.com.br`). Mobile, mediana de 3 rodadas: Performance 94, Acessibilidade 100, Boas práticas 100, SEO 100, CLS 0,000.
- `docs/liga/`: fontes da Liga (Edital 2026 original e estrutura do Forms atual), referências de ligas acadêmicas, proposta de Edital v2 e resumo visual (propostas; a diretoria aprova).
- Seção "Rodada 3" em `docs/TIME_CONTRATO.md` (1 orquestrador Opus 5.5 e executores Haiku 5.5).

### Alterado
- A Guia passa a responder sobre o processo seletivo, as áreas e o contato da Liga (intenção `liga_processo` e fonte `liga` na base de conhecimento). Nenhum dado de candidato é lido.

### Corrigido
- Atlas, aba **Estruturas**: tocar num sistema cujo modelo 3D ainda não tinha carregado (todos além do esqueleto e do muscular) era descartado em silêncio; agora a lista abre na hora e o modelo carrega em seguida.
- Mensagens: a rotação da chave (entrar em navegador novo) violava o índice de chave ativa e dava erro em toda tentativa; agora funciona, com teste em Postgres real. Gráfico de barras com rótulo longo e visual da curadoria da Biblioteca.
- `docs/BACKUP_RESTORE.md`: o job agendado falha (fica vermelho) sem os secrets; só a execução manual termina com aviso.
- `docs/AMBIENTES.md`: lista de secrets do staging inclui `MFA_ENCRYPTION_KEY` e `NVIDIA_API_KEY`.
- `docs/SECURITY.md`: o site roda no Worker `laift-web` da Cloudflare, e o clickjacking está mitigado por `frame-ancestors 'self'` (`frontend/_headers`).

## #40: Guia ondas 2–4, rosto mais leve, onboarding e moderação admin (2026-10-08)
Branch `feat/v5-fechamento`. 100 arquivos, +9.637 −311.

### Adicionado
- Guia: 7 cenas em código (Laboratório, Clínica, Atlas, Aprender, aviso, suspensa e redenção, confusa), props sob demanda e efeito de digitação.
- Onboarding por papel, atalhos `Ctrl/Cmd+/` e `Ctrl/Cmd+K`, hero do login com a cabeça da Guia.
- Tela "Moderação da Guia" no painel admin (agregados e por pessoa, sem nome).
- Cobertura de assuntos da Guia (propostas, equipe, mensagens, feedback, redenção, limite de IA e telas de admin, estas só para admin).

### Alterado
- Rosto da Guia mais leve (variante "suave" aprovada pelo dono); partes do corpo sobrepostas corrigidas.
- Painel admin sem Chart.js/CDN (SVG próprio, tabela alternativa); CSP sem jsDelivr (O31).
- `openConfirm` acessível (foco preso, Esc, foco devolvido, fundo `inert`); `h1` por tela; alvos de 44 px; reduced-motion consolidado.

### Segurança
- Suspensão da Guia relida do banco (O17), alerta de reindex sem embeddings (O20), respostas com fontes fora do cache (O27); `profile.id` do próprio perfil nas respostas de login.

Verificação: worker 1506 testes; front 899 (2 falhas só no Windows, `_headers`); e2e 319 ✔.

## #39: CI verde na `main` após a #38 (2026-10-08)
Branch `fix/ci-pos-fusao`. 6 arquivos, +196 −128.

### Corrigido
- Cabeçalho de copyright em 3 testes (`lia-anim`, `nav-a11y`, `ux-v2`).
- `sharp` 0.35.4 → 0.35.5 em `tools/atlas-pipeline` (GHSA-wq5f-xc86-pv6w).

## #38: UX v2, Guia viva, RAG, feedback e moderação (2026-10-08)
Branch `feat/v5-ux-fundacao`. 128 arquivos, +21.484 −508.

### Adicionado
- Fundação visual (flag `ux_v2_enabled`): camadas por tom, motion tokens, cartões sem borda, vidro com fallback, skeletons, splash.
- Início editorial: números com contagem animada, gráficos em SVG próprio, tabela alternativa.
- Guia viva: personagem SVG modular (ADR 0003), estados, humor e variações, dicas por módulo.
- RAG com busca híbrida (pgvector e pg_trgm) e citações; feedback 👍/👎 e painel "Satisfação da Guia"; moderação em 4 níveis com redenção.
- Migrações 020 a 024 (ainda **não aplicadas em produção**; ver runbook em `docs/AMBIENTES.md`).

### Segurança
- Revisões de segurança, banco, RAG e acessibilidade; nenhum crítico; todos os altos corrigidos e cobertos por testes.

Verificação: worker 1424 testes; front 650 (2 falhas só no Windows); QA visual com 222 verificações.

## Treino de restauração

Registre aqui cada treino (a cada trimestre e depois de qualquer mudança no processo), conforme `docs/BACKUP_RESTORE.md`.

| Data | Dump (arquivo) | Branch de teste | Contagens conferidas | Resultado |
|---|---|---|---|---|
| — | — | — | — | Nenhum treino registrado ainda |
