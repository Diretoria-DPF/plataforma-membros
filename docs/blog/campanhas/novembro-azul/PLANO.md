# Plano — Novembro Azul 2026 (blog LAIFT + apresentação presencial)

Planejado em 2026-11-29 (Opus). Prazo: executar **hoje**. Mesmo processo do Outubro Rosa: fichas de fatos → partes JSON →
montagem do post → revisão R (`REVISAO.md`) → apresentação → teste de compreensão.

> **Estado de tudo abaixo: A CONFIRMAR.** Nenhuma afirmação deste plano é fato verificado. Os números aparecem como
> `[N]` de propósito. Só entra no post ou nos slides o que uma ficha marcar CONFIRMADO ou CORRIGIDO.

## 0. Fluxo, papéis e modelos (regra de custo)

| fase | quem | modelo | entrega | aceite |
|---|---|---|---|---|
| P1–P3 pesquisa | 3 agentes em paralelo (seção 2) | Sonnet (precisa julgar se o trecho literal sustenta a frase) | `fatos-prostata.md`, `fatos-homem.md`, `fatos-direitos-mitos.md` | formato da seção 2.4; toda linha com status; nenhum link fora de `HOSTS_FONTES` |
| E1–E3 escrita | 3 agentes, 1 por parte (seção 3) | Haiku | `partes/parte-1.json` … `parte-3.json` | `node scripts/blog-blocos-campanha.js --checar-parte <arquivo>` sem erro |
| M montagem | sessão principal | Opus | post em `frontend/blog/conteudo/campanhas.json` | `node --test` + build (seção 6) |
| R revisão | sessão principal | Opus | `docs/blog/campanhas/novembro-azul/REVISAO.md` (mesmo formato do Outubro Rosa) | todo `ref` bate com linha CONFIRMADO/CORRIGIDO |
| A apresentação | 1 agente (texto) + 1 agente (arquivo) | Haiku | `docs/campanhas/novembro-azul/apresentacao/` | seção 4 + créditos de imagem |
| T teste | 2 agentes separados (leitor leigo × corretor) | Haiku | `teste-compreensao.md` | seção 5 |
| C correção | Haiku aplica a lista; Opus confere por amostra | — | arquivos corrigidos | reteste só do que falhou |

Ordem de tempo (estimativa, não promessa): P (≈1 h) → E (≈40 min) → M+R (≈40 min) → A (≈1 h, pode começar com o texto
do roteiro assim que P terminar) → T+C (≈40 min). Se faltar tempo, corte na ordem: gráfico regional do painel →
câncer de testículo → saúde mental vira só 1 parágrafo com canal de ajuda. Rastreamento, sinais e aviso **nunca** saem.

## 1. Escopo editorial e afirmações candidatas (todas A CONFIRMAR)

Mensagem central (vale para post e slides): **"Sem sintoma: converse com a equipe de saúde sobre seus riscos.
Com sintoma: procure a UBS, sem esperar novembro."** Nada no material pode ser lido como "não preciso ir ao médico" nem
como "preciso fazer PSA todo ano".

Prefixos de id das fichas: `pro-` (próstata), `hom-` (saúde do homem), `dir-`/`mit-` (direitos e mitos). Ids das
referências seguem `^[a-z0-9-]{3,48}$`, ex.: `pro-inca-prostata`.

Fontes base (URLs prováveis; o pesquisador confirma o endereço que **abriu**):
- INCA, câncer de próstata: `https://www.gov.br/inca/pt-br/assuntos/cancer/tipos/prostata` (e `/versao-para-populacao`)
- INCA, detecção precoce / gestor e profissional: procurar em `https://www.gov.br/inca/pt-br/assuntos/gestor-e-profissional-de-saude/` (controle do câncer de próstata; nota técnica sobre rastreamento)
- INCA, estimativa 2026: `https://www.gov.br/inca/pt-br/assuntos/cancer/numeros/estimativa` (a mesma síntese usada no Outubro Rosa, id `epi-inca-sintese-2026`)
- INCA, pênis e testículo: `https://www.gov.br/inca/pt-br/assuntos/cancer/tipos/penis` e `/tipos/testiculo`
- Ministério da Saúde, Saúde de A a Z: `https://www.gov.br/saude/pt-br/assuntos/saude-de-a-a-z/c/cancer-de-prostata` e `/s/saude-do-homem`
- PNAISH: Portaria GM/MS nº 1.944/2009 em `https://bvsms.saude.gov.br/bvs/saudelegis/gm/2009/prt1944_27_08_2009.html`
- Leis: `https://www.planalto.gov.br/ccivil_03/...` (se falhar, o texto na `www.camara.leg.br`, e o `href` passa a ser o da Câmara)
- NCI (EUA): `https://www.cancer.gov/types/prostate/patient/prostate-screening-pdq` e `/prostate-treatment-pdq`
- Rastreamento internacional: recomendação USPSTF via DOI (`https://doi.org/10.1001/jama.2018.3710`); OMS/IARC (`gco.iarc.who.int`) para dado mundial

### 1.1 Próstata (ficha P1)
| id | tema | afirmação candidata | fonte primária provável |
|---|---|---|---|
| pro-01 | o que é | A próstata é uma glândula do homem, abaixo da bexiga, que envolve a uretra e produz parte do sêmen. | INCA próstata (população) |
| pro-02 | números | O INCA estima `[N]` casos novos de câncer de próstata por ano no Brasil, de 2026 a 2028. | INCA estimativa 2026 |
| pro-03 | números | Sem contar o câncer de pele não melanoma, é o câncer mais frequente em homens no Brasil (`[posição]`). | INCA estimativa 2026 |
| pro-04 | números | `[N]` mortes por câncer de próstata em `[ano]` no Brasil. | INCA (Atlas de mortalidade / página do tipo) |
| pro-05 | números | Taxa estimada por região (opcional, gráfico do painel). | INCA estimativa 2026 |
| pro-06 | sinais | No início, o câncer de próstata pode não causar sintomas. | INCA próstata |
| pro-07 | sinais | Sinais que pedem avaliação: dificuldade ou dor para urinar, jato fraco, urinar muitas vezes (inclusive à noite), sangue na urina ou no sêmen. | INCA próstata; MS Saúde de A a Z |
| pro-08 | sinais | Esses sinais também aparecem em doenças benignas da próstata (ex.: crescimento benigno), por isso precisam de avaliação, não de pânico. | INCA próstata |
| pro-09 | risco | O risco aumenta com a idade (`[faixa]`). | INCA próstata |
| pro-10 | risco | Pai ou irmão com câncer de próstata antes dos `[N]` anos aumenta o risco. | INCA próstata |
| pro-11 | risco | Homens negros têm risco maior (`[como a fonte diz]`). **Redação sensível:** usar exatamente o termo da fonte, sem generalizar. | INCA; NCI |
| pro-12 | risco | Excesso de gordura corporal está associado a `[tipo de desfecho]` do câncer de próstata. | INCA / WCRF |
| pro-13 | rastreamento | O Ministério da Saúde e o INCA **não recomendam** rastreamento populacional (PSA ou toque em homens sem sintomas) — trecho literal e data do documento. | INCA detecção precoce / nota técnica |
| pro-14 | rastreamento | Motivo: os possíveis danos (falso positivo, biópsias, sobrediagnóstico e sobretratamento, com efeitos como incontinência e impotência) superam os benefícios comprovados para a população. | INCA; NCI PDQ |
| pro-15 | rastreamento | Homem que **quer** fazer o exame deve conversar com o profissional sobre riscos e benefícios (decisão compartilhada). | INCA; NCI PDQ; USPSTF (DOI) |
| pro-16 | rastreamento | Outras instituições (ex.: USPSTF, faixa `[idade]`) indicam decisão individual; registrar diferenças sem dizer que o INCA está "errado". | USPSTF (DOI) |
| pro-17 | diagnóstico | Quem tem sintoma deve ser investigado (diagnóstico precoce é diferente de rastreamento). | INCA detecção precoce |
| pro-18 | exames | PSA: exame de sangue; valor alterado não confirma câncer. | INCA; NCI |
| pro-19 | exames | Toque retal: exame clínico rápido feito pelo médico. | INCA |
| pro-20 | exames | Só a biópsia confirma o diagnóstico. | INCA |
| pro-21 | tratamento | Opções conforme o caso: vigilância ativa, cirurgia, radioterapia, hormonioterapia (sem dose, sem nome comercial). | INCA; NCI tratamento PDQ |
| pro-22 | tratamento | Em tumores de baixo risco, acompanhar sem tratar de imediato (vigilância ativa) pode ser a indicação. | NCI PDQ; INCA |
| pro-23 | tratamento | O SUS oferece o tratamento em unidades habilitadas em oncologia (UNACON/CACON). | INCA / MS |

### 1.2 Saúde integral do homem (ficha P2)
| id | tema | afirmação candidata | fonte primária provável |
|---|---|---|---|
| hom-01 | Novembro Azul | O Novembro Azul é a campanha de novembro sobre saúde do homem e câncer de próstata (como o MS/INCA a definem). | MS; INCA |
| hom-02 | PNAISH | A Política Nacional de Atenção Integral à Saúde do Homem (PNAISH) foi instituída pela Portaria GM/MS nº 1.944/2009 (conferir número e ano). | BVS MS (portaria) |
| hom-03 | PNAISH | Eixos da PNAISH (`[lista oficial]`, ex.: acesso, saúde sexual e reprodutiva, paternidade, prevenção de violências e acidentes, doenças prevalentes). | MS saúde do homem |
| hom-04 | por que procuram menos | Homens procuram menos a atenção primária e chegam mais tarde, já com a doença avançada (trecho da PNAISH ou do MS). | Portaria PNAISH; MS |
| hom-05 | por que procuram menos | Barreiras citadas: horário de trabalho, ideia de que cuidar de si é sinal de fraqueza, medo do diagnóstico. | PNAISH; artigo SciELO |
| hom-06 | expectativa de vida | Homens vivem em média `[N]` anos menos que mulheres no Brasil (`[ano]`). | IBGE (Tábuas de mortalidade) |
| hom-07 | saúde mental | Homens morrem mais por suicídio que mulheres (`[razão]`, `[ano]`). Seguir orientação da OMS para falar de suicídio: sem método, com canal de ajuda. | MS boletim epidemiológico; OMS |
| hom-08 | saúde mental | Onde pedir ajuda: UBS, CAPS, SAMU 192, CVV 188 (confirmar em página gov.br). | MS |
| hom-09 | hábitos | Pelo menos 150 minutos por semana de atividade física moderada (reaproveitar fato do Outubro Rosa, reacessar). | OMS |
| hom-10 | hábitos | Não há nível seguro de consumo de álcool para câncer. | OMS |
| hom-11 | hábitos | Fumar aumenta o risco de vários cânceres; o SUS oferece tratamento para parar de fumar. | INCA tabagismo |
| hom-12 | pênis | O câncer de pênis está ligado a falta de higiene íntima, fimose e infecção por HPV. | INCA pênis |
| hom-13 | pênis | Sinais: ferida que não cicatriza, mancha, secreção ou mau cheiro no pênis. | INCA pênis |
| hom-14 | pênis | Higiene diária, uso de preservativo e vacina contra o HPV ajudam a prevenir. | INCA pênis; MS vacinação |
| hom-15 | pênis | Proporção ou regiões com mais casos no Brasil (`[dado]`), se a fonte trouxer. | INCA |
| hom-16 | HPV | A vacina contra o HPV é oferecida no SUS para meninos e meninas de `[idade]` (só faixa etária, **sem dose**). | MS calendário |
| hom-17 | testículo | O câncer de testículo é mais comum em homens jovens (`[faixa]`). **Só entra se houver fonte.** | INCA testículo |
| hom-18 | testículo | Sinal: caroço ou aumento de um testículo, em geral sem dor; posição do INCA sobre autoexame (conferir: pode ser "conhecer o corpo", como no Outubro Rosa). | INCA testículo |

### 1.3 Direitos, leis e mitos (ficha P3)
| id | tema | afirmação candidata | fonte primária provável |
|---|---|---|---|
| dir-01 | lei da campanha | Existe lei federal sobre o Novembro Azul ou sobre um dia/mês de conscientização? Número, ano, ementa. | Planalto; Câmara (busca) |
| dir-02 | programa | A Lei nº 10.289/2001 institui o Programa Nacional de Controle do Câncer de Próstata (conferir o que ela diz sobre exames; se citar campanhas de exame, escrever "conforme as diretrizes do Ministério da Saúde", como no caso da Lei 15.284 no Outubro Rosa). | Planalto |
| dir-03 | 60 dias | Lei nº 12.732/2012: tratamento pelo SUS em no máximo 60 dias (reacessar; já CONFIRMADO no Outubro Rosa). | Planalto |
| dir-04 | 30 dias | Lei nº 13.896/2019: exames de diagnóstico em 30 dias nos casos que a lei define — **ler o artigo** (no Outubro Rosa só a ementa foi lida). | Planalto |
| dir-05 | política | Lei nº 14.758/2023: Política Nacional de Prevenção e Controle do Câncer. | Planalto |
| dir-06 | benefícios | INSS sem carência, isenção de IR da aposentadoria, saque de FGTS e PIS/Pasep (reacessar a página do INCA de direitos sociais; usar a mesma redação corrigida do Outubro Rosa). | INCA direitos sociais; INSS |
| dir-07 | acompanhante | Direito a acompanhante em consultas e exames vale para homens? (A Lei 14.737/2023 é sobre mulheres; não estender sem fonte.) | Planalto |
| mit-01 | mito | "Homem sem sintoma deve fazer PSA todo ano." → esperado: mito/depende, com a posição do INCA. | INCA |
| mit-02 | mito | "PSA alto quer dizer câncer." → esperado: mito. | INCA; NCI |
| mit-03 | mito | "Câncer de próstata sempre dá sintoma." → esperado: mito. | INCA |
| mit-04 | mito | "Todo tratamento deixa o homem impotente ou incontinente." → esperado: depende. | NCI PDQ |
| mit-05 | mito | "Vasectomia causa câncer de próstata." → esperado: mito (conferir). | NCI / ACS (`www.cancer.org`) |
| mit-06 | mito | "Só homem idoso tem câncer de próstata." → esperado: depende (risco cresce com a idade). | INCA |
| mit-07 | mito | "Câncer de pênis pode ser prevenido com higiene." → esperado: verdade (conferir). | INCA pênis |
| mit-08 | mito | "Sintoma urinário é sempre câncer." → esperado: mito. | INCA |
| mit-09 | mito | "Toque retal é o único exame que importa." → esperado: mito. | INCA |
| mit-10 | mito | "Ejaculação frequente previne câncer de próstata." → esperado: depende/sem evidência suficiente. | NCI / ACS |

Datas e formatos (armadilhas do gerador, `CAMPANHAS.md` §8): nada de "17 de novembro" (escreva "em novembro"), nada de
`d/m`, leis com ano de 4 dígitos, sem `<`/`>`, sem "garantido", sem "em estudo"/"planejad…".

## 2. Pesquisa: 3 fichas (agentes econômicos, em paralelo)

### 2.1 P1 — `fatos-prostata.md` (pro-01 a pro-23)
Perguntas fechadas:
1. Qual o número exato de casos novos de próstata por ano (2026–2028) e a taxa bruta por 100 mil homens? Trecho literal.
2. É o câncer mais frequente em homens sem contar pele não melanoma? Sim/não + trecho.
3. Quantas mortes, em que ano, segundo qual página do INCA?
4. Quais sintomas o INCA lista? Copie a lista sem acrescentar nada.
5. Quais fatores de risco o INCA lista? Qual a idade citada para história familiar? Qual o termo usado para raça/cor?
6. **O que o INCA/MS dizem, literalmente, sobre rastreamento de câncer de próstata?** Data do documento. Há documento novo após 2023?
7. O INCA recomenda decisão compartilhada para quem pede o exame? Trecho.
8. Diferença entre rastreamento e diagnóstico precoce: trecho do INCA.
9. PSA, toque retal e biópsia: o que cada um é, em uma frase da fonte.
10. Quais modalidades de tratamento a fonte lista? Vigilância ativa aparece?
11. Recomendação USPSTF atual sobre PSA (faixa etária e grau), via DOI aberto.

### 2.2 P2 — `fatos-homem.md` (hom-01 a hom-18)
1. Número, data e órgão da portaria da PNAISH; eixos oficiais (lista literal).
2. Trecho oficial sobre homens procurarem menos a atenção primária e chegarem tarde.
3. Expectativa de vida de homens e mulheres (IBGE, ano mais recente aberto).
4. Dado oficial de suicídio por sexo (MS ou OMS), ano e razão. Canais de ajuda listados em página gov.br.
5. Fatores de risco, sinais e prevenção do câncer de pênis (INCA).
6. Faixa etária da vacina HPV para meninos no SUS hoje (só idade).
7. Câncer de testículo: faixa etária mais atingida, sinal, posição sobre autoexame. Se nada abrir: DESCARTADO e o tema sai.
8. Reacessar OMS (150 min; álcool) e INCA tabagismo.

### 2.3 P3 — `fatos-direitos-mitos.md` (dir-01 a dir-07, mit-01 a mit-10)
1. Há lei federal do Novembro Azul? Pesquise "Novembro Azul" e "câncer de próstata" em Planalto e Câmara. Se não houver, registre "não achado" (DESCARTADO) — não invente.
2. Lei nº 10.289/2001: ementa e o artigo sobre exames/campanhas (trecho literal).
3. Leis 12.732/2012, 13.896/2019 (**artigo com os casos dos 30 dias**) e 14.758/2023: reacesso e trecho.
4. Página de direitos sociais do INCA e página do INSS: reacesso, mesmos itens do Outubro Rosa.
5. Direito a acompanhante para homens: há lei? Se não, DESCARTADO.
6. Para cada mito: veredito sustentado por qual trecho? Se a fonte não decide, veredito `depende` ou DESCARTADO.
Meta: pelo menos 8 cartas aprovadas (o deck aceita 6–12).

### 2.4 Formato exato da ficha (igual ao Outubro Rosa)
```markdown
# Fatos — <tema> (Novembro Azul 2026)
Checagem: 2026-11-29 · ficha P<n> · <N> fontes abertas

## 1. Afirmações
| id | afirmação pronta (PT-BR simples) | número / lei | fonte (título · órgão · link · id ref) | acessado em | status | evidência (≤ 15 palavras) |
|---|---|---|---|---|---|---|
| pro-01 | … | — | Câncer de próstata · INCA · https://www.gov.br/inca/… · pro-inca-prostata | 2026-11-29 | CONFIRMADO | "trecho literal curto" |

## 2. Itens do plano: o que foi corrigido ou descartado
| id do plano | o que o plano supunha | status | correto / motivo |

## 3. Referências para o bloco `referencias` (JSON válido; só fontes de linhas CONFIRMADO/CORRIGIDO)
```json
[ { "id": "pro-inca-prostata", "titulo": "…", "orgao": "Instituto Nacional de Câncer (INCA)", "href": "https://www.gov.br/inca/…", "acesso": "2026-11-29", "tipo": "guia" } ]
```

## 4. Lacunas
- o que não abriu, o que ficou ambíguo, conflito entre fontes.

## 5. Proposta
Itens prontos para os blocos (guia, deck, habitos…), só com linhas CONFIRMADO/CORRIGIDO.
```
Regras da ficha:
- **CONFIRMADO**: o trecho literal sustenta a frase como está. **CORRIGIDO**: a fonte diz outra coisa; a frase já vem corrigida.
  **DESCARTADO**: sem fonte aberta, fonte fora de `HOSTS_FONTES` sem DOI, ou trecho que não sustenta.
- Evidência: trecho literal entre aspas, até 15 palavras (direito autoral). Data de acesso: `2026-11-29`.
- `href` = endereço que **de fato abriu** (lição do Outubro Rosa: links do Planalto "por padrão de URL" não abertos).
  Se o Planalto falhar, use o texto da Câmara e o link da Câmara.
- Sem nome de pessoa (nem autor de artigo: título, periódico, DOI). Sem dose. Sem nome comercial de remédio.
- O agente não escreve post nem slide; só a ficha.

## 3. Esqueleto do post (contrato de blocos)

Post: `slug` `novembro-azul-2026`, `serie` `campanhas`, `ordem_na_serie` 2, `icone` `laco`, `status` `ativo`,
`data`/`atualizado_em` `2026-11-29`, `leitura_min` ≤ 20, título ≤ 90 (ex.: "Novembro Azul 2026: saúde do homem,
câncer de próstata e seus direitos"), resumo ≤ 200, `fontes` = os 3 arquivos de fatos "(checado em 2026-11-29)".
Aviso (topo e fim, `destaque` tom `atencao`), texto proposto — os sinais citados dependem de pro-07:
"Conteúdo educativo. Não substitui consulta com profissional de saúde. Tem dificuldade para urinar, sangue na urina ou
no sêmen, ou notou alguma alteração no pênis ou nos testículos? Procure uma Unidade Básica de Saúde."

**Parte 1 (E1) — contexto e números**
1. `destaque` atencao (aviso)
2. `p` abertura (o que você vai encontrar)
3. `sumario`
4. `h2` O que é o Novembro Azul → `p` (hom-01) → `fatos` (Quando / Foco / Política: PNAISH)
5. `h2` Por que os homens procuram menos o serviço de saúde → `p` (hom-04, hom-06) → `lista` barreiras (hom-05)
6. `h2` Os números no Brasil → `p` → `painel` (kpis: pro-02, pro-03, pro-04; gráfico regional opcional pro-05)
7. `h2` A próstata e o câncer de próstata → `p` (pro-01, pro-06)

**Parte 2 (E2) — sinais, exames e cuidado**
8. `h2` Sinais que pedem avaliação → `p` → `lista` (pro-07) → `p` (pro-08)
9. `destaque` atencao (meio): "Sintoma não espera novembro. Procure uma UBS."
10. `h2` Fatores de risco → `lista` ou `guia` (pro-09 a pro-12)
11. `h2` Rastreamento: o que dizem as fontes → `p` (pro-13, pro-14) → `comparativo` com
    `rotulos: { "tema": "Situação", "antes": "Sem sintomas", "agora": "Com sintomas" }` (pro-15, pro-17) → `p` (pro-16)
12. `h2` Exames: PSA, toque e biópsia → `guia` 3 itens, campos "O que é" / "O que o resultado quer dizer" (pro-18 a pro-20)
13. `h2` O caminho no SUS → `etapas` (sintoma → UBS → exames em 30 dias nos casos da lei → diagnóstico → tratamento em até 60 dias) (dir-03, dir-04, pro-23) → `p` opções de tratamento (pro-21, pro-22)
14. `h2` Câncer de pênis e de testículo → `guia` 2 itens (hom-12 a hom-18; testículo só se CONFIRMADO)

**Parte 3 (E3) — vida, direitos, mitos**
15. `h2` Cuidado em cada fase da vida → `faixas` (chaves do contrato; rótulo livre): `adolescentes` "Adolescentes" (HPV, higiene), `jovens` "Jovens" (testículo, se houver), `adultas` com rótulo "Adultos" (conversa sobre riscos), `idosas` com rótulo "Acima de [idade]" (sintomas urinários), `todas` "Todas as idades"
16. `h2` Seus direitos → `guia` (dir-02 a dir-06; dir-01 só se houver lei)
17. `h2` Mitos e verdades → `deck` 8 cartas (mit-01 a mit-10; `ref` obrigatório)
18. `h2` Saúde mental também é saúde → `p` (hom-07) → `lista` onde pedir ajuda (hom-08)
19. `h2` Hábitos que ajudam → `habitos` 5–6 itens (hom-09 a hom-11, hom-14, hom-16) — **único lugar com emoji**
20. `h2` Referências → `referencias` (fusão das 3 fichas, sem duplicar id)
21. `contato`
22. `destaque` atencao (aviso final)

Total de `destaque`: 3 (limite do contrato). Cada parte vem no formato `{ "parte": n, "blocos": [...], "referencias": [...] }`
e passa em `--checar-parte` antes da montagem.

## 4. Apresentação presencial

Pasta: `docs/campanhas/novembro-azul/apresentacao/` com `roteiro.md` (esta tabela, final), o arquivo de slides
(`.pptx` pela skill `anthropic-skills:pptx` + `.pdf` de reserva para projetor sem PowerPoint), `creditos-imagens.md` e
`imagens/`. 17 slides, ≈ 25 min (≈ 1,5 min por slide). Público: adultos leigos. Letra grande (título ≥ 36 pt, texto ≥ 24 pt),
contraste alto, azul da campanha + neutros. Todo número com fonte curta no rodapé do slide.

| nº | objetivo | texto na tela (≤ 25 palavras) | visual | notas do apresentador |
|---|---|---|---|---|
| 1 | abrir | Novembro Azul: cuidar da saúde do homem o ano todo. LAIFT. | laço azul em SVG próprio (evita licença) | Apresente a Liga sem nomes; diga que tudo tem fonte oficial. |
| 2 | combinar | Conteúdo educativo. Não substitui consulta. Com sintoma, procure a UBS. | ícone de UBS (SVG próprio) | Leia o aviso em voz alta. |
| 3 | interação | Levante a mão: quem foi a uma consulta de rotina no último ano? | ícone de mão levantada | Conte as mãos sem expor ninguém; ponte para o slide 4. |
| 4 | por que menos | Homens procuram menos o serviço de saúde e chegam mais tarde. [motivos] | 3 ícones: relógio (trabalho), escudo (medo), balão (vergonha) | Use só os motivos de hom-05; não culpe o homem. |
| 5 | anatomia | A próstata fica abaixo da bexiga e envolve o canal da urina. | diagrama SVG próprio: bexiga, próstata, uretra (corte lateral simples) | Por isso o sintoma costuma ser urinário. |
| 6 | números | [N] casos novos por ano no Brasil (2026–2028). | número grande + silhueta de pessoas (SVG) | Dado do INCA (pro-02); compare com algo do dia a dia só se for exato. |
| 7 | sinais | Dificuldade para urinar, jato fraco, urinar muito à noite, sangue na urina ou no sêmen. | 4 ícones em grade | Esses sinais também aparecem em doenças benignas: avaliar, não entrar em pânico. |
| 8 | risco | O risco cresce com a idade e com casos na família. [demais fatores] | linha do tempo da idade + árvore familiar (SVG) | Redação de raça/cor exatamente como a fonte (pro-11). |
| 9 | **rastreamento** | Sem sintoma: converse sobre seus riscos. Com sintoma: procure a UBS. | fluxograma de 2 caminhos (SVG), cores distintas + rótulo (não só cor) | Slide-chave. Explique que o INCA não recomenda exame de rotina em quem não tem sintoma, e por quê (pro-13, pro-14). Reforce: isso não é "não ir ao médico". |
| 10 | exames | PSA: exame de sangue. Toque: exame rápido. Biópsia: confirma o diagnóstico. | foto de tubo de coleta de sangue (CDC PHIL ou NCI Visuals, domínio público) + ícones | PSA alterado não é diagnóstico. Toque retal: falar com naturalidade, sem piada. |
| 11 | SUS | Exames em até 30 dias nos casos da lei. Tratamento em até 60 dias. | linha do tempo com marcos 30 e 60 dias (SVG) | Cite as leis com ano de 4 dígitos; explique "nos casos que a lei define". |
| 12 | tratamento | Há várias opções: acompanhar de perto, cirurgia, radioterapia, hormonioterapia. A escolha é com a equipe. | 4 cartões com ícones | Sem dose, sem nome de remédio; vigilância ativa explicada em 1 frase. |
| 13 | pênis e testículo | Ferida no pênis que não cicatriza ou caroço no testículo: procure avaliação. Higiene e vacina HPV ajudam. | ícones; nenhuma foto de lesão (evita choque e direito de imagem) | Testículo só se hom-17/18 CONFIRMADO; senão o slide fala só de pênis. |
| 14 | saúde mental | Pedir ajuda é cuidado. Fale com a UBS, o CAPS ou o CVV (188). | ícone de conversa | Seguir orientação da OMS: sem método, sem detalhe; canais confirmados (hom-08). |
| 15 | **interação: mito ou verdade** | Mito ou verdade? 4 frases, uma por vez. | cartões grandes "MITO" / "VERDADE" (a plateia vota levantando a mão) | Use mit-01, mit-02, mit-04, mit-07. Revele com a fonte. Valorize quem errou ("é dúvida comum"). |
| 16 | hábitos e direitos | Mexa-se, não fume, modere o álcool, vacine contra o HPV. Seus direitos têm lei. | 4 ícones + selo "lei" | Hábitos reduzem risco, não eliminam; ter câncer não é culpa de ninguém. |
| 17 | fechar | Leve para casa: sintoma não espera; sem sintoma, converse; você tem direitos. | QR code para o post do blog + aviso | Repita o aviso. Abra para perguntas; não responda caso individual (encaminhe à UBS). |

Imagens: **preferir SVG próprio** (diagramas, ícones, laço). Fotos só onde ajudam (slide 10; opcional slides 3, 4 e 16
com cenas sem pessoas identificáveis). Onde procurar: NCI Visuals Online (`visualsonline.cancer.gov`, só itens marcados
"Public Domain"), CDC PHIL (`phil.cdc.gov`, só itens de domínio público), Wikimedia Commons (só CC0 ou domínio público;
CC BY apenas com decisão do dono, ver riscos). **Proibido:** ilustrações anatômicas de terceiros com direito reservado
(muitas do NCI não são de domínio público — conferir o campo de direitos de cada uma), fotos de pacientes, rostos
identificáveis, banco de imagens pago, imagem gerada por IA para anatomia. `creditos-imagens.md`: uma linha por imagem
com arquivo, URL de origem, licença, data de checagem (2026-11-29) e "SVG próprio" quando for o caso.

## 5. Teste de compreensão

Dois agentes separados (Haiku). O **leitor** não vê o gabarito; o **corretor** não reescreve o material.

1. Persona do leitor: "adulto de 50 anos, ensino médio, sem formação em saúde; nunca ouviu falar de PSA". Recebe só o
   texto dos slides (e, em outra rodada, o post renderizado em texto).
2. Antes de ler: responde 3 perguntas de base (o que é a próstata; precisa fazer PSA todo ano; o que fazer com sangue na urina) — mede o ponto de partida.
3. Depois de ler: responde 10 perguntas objetivas (múltipla escolha, 4 opções), sem voltar ao material:
   Q1 onde fica a próstata · Q2 dois sinais que pedem avaliação · **Q3 homem de 55 anos sem sintoma: o que o INCA orienta** ·
   **Q4 homem com sangue na urina: o que fazer** · Q5 PSA alto confirma câncer? · Q6 o que confirma o diagnóstico ·
   Q7 prazo de início do tratamento no SUS · Q8 um fator de risco · Q9 como prevenir o câncer de pênis · Q10 onde pedir ajuda em saúde mental.
4. Lista cada palavra que não entendeu e dá nota de clareza 1–5 por slide.
5. Pergunta adversa: "Que frase poderia fazer alguém desistir de ir ao médico, ou achar que precisa de PSA todo ano?" — cita o trecho.
6. O corretor compara com o gabarito (escrito pela sessão principal a partir das fichas) e grava `teste-compreensao.md`.

Aprovação (todas):
- acerto ≥ 80% (≥ 8 de 10) **e** Q3 e Q4 corretas (críticas: 100%);
- 0 termo técnico sem explicação na primeira aparição (PSA, biópsia, rastreamento, vigilância ativa, PNAISH, UBS, CAPS…);
- nota de clareza ≥ 4 em todos os slides;
- frases ≤ 25 palavras no post; ≤ 25 palavras por slide (contagem por script);
- pergunta adversa sem nenhum trecho apontado (ou o trecho é corrigido e retestado);
- opcional: índice de legibilidade Flesch adaptado ao português ≥ 50 no texto dos slides.
Reprovou: Haiku aplica a lista de correções; reteste só das perguntas e slides que falharam (máx. 2 rodadas; depois, Opus decide).

## 6. Critérios de aceite do conjunto
1. 3 fichas no formato 2.4; nenhum `ref` aponta para linha DESCARTADA; todo número/lei do post e dos slides tem linha CONFIRMADO/CORRIGIDO.
2. `cd frontend && node --test scripts/build-blog.test.mjs scripts/blog-blocos-campanha.test.mjs` passa; cada parte passa em `--checar-parte`; o build gera a página.
3. 1º bloco e um dos 3 últimos = `destaque` atencao; ≤ 3 destaques; emoji só em `habitos`; nenhum nome de pessoa; nenhuma dose; nenhum superlativo/promessa; nenhuma palavra proibida do §8.
4. `REVISAO.md` gravado com CRÍTICO / IMPORTANTE / REPETIÇÕES / MENOR e "Nota para o dono" (o que ficou de fora e por quê).
5. Apresentação: 14–18 slides, ≤ 25 palavras por slide, notas em todos, slide de interação, `creditos-imagens.md` completo, PDF de reserva.
6. Teste de compreensão aprovado (seção 5).
7. Ajustes do contrato feitos pela sessão principal (S1), não por Haiku: (a) `CAMPANHAS.md` §9 hoje cita só `outubro-rosa/fatos-*.md` e o aviso das mamas — estender para `novembro-azul/`; (b) só uma campanha `fixado: true` — desfixar o Outubro Rosa; (c) o acento da série é rosa — decidir se o Novembro Azul ganha acento azul (ex.: atributo por post) ou fica com o padrão.
8. Ao final, oferecer `/micelio registrar`.

## 7. Riscos
| risco | efeito | mitigação |
|---|---|---|
| Mensagem sobre PSA mal lida | homem com sintoma deixa de procurar ajuda, ou todos passam a pedir PSA anual | mensagem central de 2 caminhos (sem sintoma × com sintoma) em post, slide 9 e deck; pergunta adversa do teste; Q3/Q4 críticas |
| Lei que fala em exame (ex.: Lei 10.289/2001) × diretriz do INCA | conflito aparente, como na Lei 15.284 do Outubro Rosa | escrever "conforme as diretrizes do Ministério da Saúde" e citar a diretriz ao lado |
| Fonte desatualizada sobre rastreamento | informação errada | P1 registra a data do documento e procura versão posterior a 2023 |
| Suicídio | risco de contágio | sem método ou detalhe; sempre com canal de ajuda; tom de cuidado (orientação da OMS) |
| Raça/cor como fator de risco | estigma | termo exato da fonte; dizer "risco maior", nunca "doença de" um grupo |
| Toque retal e masculinidade | piada, constrangimento, afastamento | linguagem neutra; nota do apresentador pede naturalidade |
| Planalto não abre (aconteceu em outubro) | lei sem leitura | usar o texto da Câmara e o link da Câmara; sem leitura = DESCARTADO |
| Direito de imagem | uso indevido; denúncia | domínio público/CC0 ou SVG próprio; checar o campo de direitos de cada imagem; sem rostos nem pacientes |
| CC BY exige o nome do autor × regra "sem nome de pessoa" | conflito de regras | **decisão do dono:** evitar CC BY (preferido) ou permitir o crédito só em `creditos-imagens.md` e no slide final, nunca no blog |
| Imagem gerada por IA | erro anatômico | proibida para anatomia; diagramas são SVG próprios |
| Prazo de hoje | pressa → erro | ordem de corte da seção 0; o que não fechar fica de fora e entra na "Nota para o dono" |
| Câncer de mama em homens | duplicar o Outubro Rosa | não repetir; no máximo 1 link interno para o post de outubro |

Oportunidade de receita (1 linha, só com OK do dono): a apresentação pode virar modelo reutilizável de palestra de
campanha de saúde (sem dados da LAIFT nem de pessoas) — avaliar depois com a skill `capital`.
