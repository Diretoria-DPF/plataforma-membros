# Revisão R — novembro-azul-2026 (revisor, 2026-11-29)

Base: `frontend/blog/conteudo/campanhas.json`, post `novembro-azul-2026`. Os índices #0–#76 são os **atuais**. Aplique os itens de baixo para cima, porque remover ou mover um bloco muda os índices. O item 22 (reordenação) vem por último.
Os blocos foram conferidos contra `fatos-prostata.md` (pro-), `fatos-homem.md` (hom-), `fatos-direitos-mitos.md` (dir-/mit-) e `fatos-brasil-mundo.md` (br-/anv-/mun-).

**Resultado da checagem.** Todo número, lei e prazo do post bate com uma linha CONFIRMADO ou CORRIGIDO. Nenhuma linha DESCARTADA entrou (hom-15, dir-01, dir-07d, br-x1 a br-x3, anv-x1, mun-x1 a mun-x3). Todo `ref` e todo `#ref-` aponta para a página que sustenta a frase. As exceções estão nos itens 3, 5, 11, 13 e 14.

**Fontes reabertas hoje por amostra (WebFetch):**
- INCA próstata para a população: os 4 sinais; "o INCA não recomenda a realização de exames de rotina"; idade 60; pai ou irmão antes dos 60; gordura e doença avançada; 17.826 mortes (SIM, 2024); 77.920 casos.
- INCA Bahia: 6.540, 90,43 e 63,16 são do ano de 2026, não do triênio. A taxa ajustada usa a população padrão mundial de 1960.
- Lei 13.896/2019: § 3º literal; vigência de 180 dias.
- MS, tratamento: "Unacon" e "Cacon" aparecem **literais**, com as expansões. A dúvida do redator está resolvida.
- Nota Técnica 9/2023: o PDF foi extraído com pdftotext. Ela diz "Não realizar campanhas para convocar homens assintomáticos para a realização de rastreamento com PSA e/ou toque retal". Traz também a decisão compartilhada, a "mortalidade específica" e o "elevado risco". A data aparente é outubro de 2023.
- Editorial ICU 2026 (UK NSC): "more harm than good". Ele traz BRCA2 **com** histórico familiar, 45–61 anos, a cada 2 anos, e o resultado da Cochrane "probably reduces".
- IARC, página do tema: variação entre países e sobrediagnóstico.
- IARC fact sheet de próstata: GLOBOCAN 2024, 1.546.112 casos e 419.849 mortes.
- NCI PDQ para profissionais: "The evidence is insufficient…", atualizado em 8 de abril de 2025.
- Agência Gov / IBGE: 73,5, 80,1 e 6,6.
- INCA testículo para profissionais: a frase de rastreamento **está** nesta página; o autoexame não aparece. O `ref` de #60 está certo.

## CRÍTICO

1. **#45 — a posição do INCA não aparece na seção de rastreamento.** Hoje ela só está escondida na carta 1 de #66. A pergunta crítica Q3 do teste pede justamente "o que o INCA orienta".
   - **Texto atual:** "Rastreamento é examinar quem não tem sintoma ([INCA](#ref-pro-inca-profissionais)). O Ministério da Saúde não recomenda o rastreamento populacional do câncer de próstata ([Nota Técnica nº 9/2023](#ref-pro-ms-nt-9-2023))."
   - **Texto novo:** "Rastreamento é examinar quem não tem sintoma ([INCA](#ref-pro-inca-profissionais)). O Ministério da Saúde não recomenda o rastreamento populacional do câncer de próstata ([Nota Técnica nº 9/2023](#ref-pro-ms-nt-9-2023)). O INCA também não recomenda exames de rotina com essa finalidade ([INCA](#ref-pro-inca-populacao))."
   - Fatos: pro-13 e pro-17.

2. **#50 e #51 — USPSTF sem ano e sem âncora no Brasil.** Um homem de 55 anos sem sintoma pode ler "decisão individual dos 55 aos 69" como convite ao PSA, e #51 ("decidir caso a caso") reforça essa leitura. Isso viola a mensagem central e o §10.
   - **Novo #50:** "Nos Estados Unidos, a [USPSTF](#ref-pro-uspstf-2018), força-tarefa de especialistas, publicou em 2018 que, dos 55 aos 69 anos, a decisão sobre o PSA de rastreamento é individual. A partir dos 70 anos, ela é contra esse exame."
   - **Novo #51:** "Órgãos de outros países pesam benefícios e danos de formas diferentes. No Brasil, vale a orientação do Ministério da Saúde e do INCA: sem sintoma, não há exame de rotina, e quem quiser o exame conversa com a equipe sobre riscos e benefícios ([Nota Técnica nº 9/2023](#ref-pro-ms-nt-9-2023)). Com sintoma, procure a UBS."
   - Fatos: pro-13, pro-15 e pro-16. "Pesam benefícios e danos de formas diferentes" é a redação sugerida pela ficha P4 (§5) e por mun-x1.

## IMPORTANTE — fatos, atribuição e segurança

3. **#16 — "primeiro" sem ano e ambíguo.** A palavra pode ser lida como "primeiro em mortes".
   - **Texto novo:** "Sem contar o câncer de pele não melanoma, um dos tipos de câncer de pele, o câncer de próstata é o mais frequente entre os homens no Brasil e em todas as regiões, segundo a estimativa do [INCA](#ref-pro-inca-sintese-2026) para 2026 a 2028."
   - Fato: pro-03.

4. **#17 — KPI 2 e gráfico.** O KPI usa "risco" e o gráfico tem o título "Casos estimados". Os dois mostram taxa bruta, e o post compara regiões sem a ressalva que a tabela de #22 faz.
   - **KPI 2, `rotulo`:** "taxa bruta estimada de casos novos no Brasil".
   - **Gráfico, `titulo`:** "Taxa bruta estimada por região".
   - **Gráfico, `nota`:** "Estimativa do INCA para 2026 a 2028, por região. A taxa bruta não é ajustada pela idade da população: sozinha, não mostra se um homem de uma região tem mais risco que outro."
   - Fatos: pro-02 e pro-05; a ressalva vem das lacunas da ficha P4. É o mesmo ajuste do item 6 do Outubro Rosa.

5. **#11 — atribuição.** O `ref` é a Agência Gov, não o IBGE. A tábua original do IBGE não foi aberta (deu 403).
   - **Texto novo:** "…segundo dados do IBGE divulgados pela [Agência Gov](#ref-hom-ibge-vida-2025). A diferença é de 6,6 anos."
   - Fato: hom-06.

6. **#29, KPI 3 (OPAS) — comparação indevida.** Um dado geral de 2019 sobre os homens das Américas está dentro do painel "Câncer de próstata no mundo". Além disso, o contador anima de 0 até 5.
   - **Ação:** tirar o KPI 3 do painel e inserir um `p` novo depois de #13.
   - **Texto do `p`:** "Fora do Brasil, o quadro é parecido. Em relatório divulgado em 2019, a [OPAS](#ref-mun-opas-masculinidades-2019) (Organização Pan-Americana da Saúde) estimou que 1 em cada 5 homens nas Américas não chegaria aos 50 anos. Segundo ela, os homens tendem a cuidar menos de si e a demorar a buscar atendimento."
   - Fatos: mun-06 e mun-07.

7. **#30 — redação editorial do comparativo e anos ausentes.** O rótulo "Posição" não serve para a linha da IARC, porque ela não tem posição sobre rastreamento.
   - **Novos rótulos:** `{ "tema": "Órgão", "antes": "O que diz", "agora": "Detalhe" }`.
   - **Linha 1, tema:** "Reino Unido: comitê nacional de rastreamento (UK NSC), 2026".
     - antes: "Não recomenda rastrear todos os homens com o PSA (antígeno prostático específico)."
     - agora: "Concluiu que rastrear toda a população provavelmente faria mais mal que bem (segundo editorial científico de 2026)."
   - **Linha 2, tema:** "EUA: Instituto Nacional do Câncer (NCI), resumo para profissionais, 2025".
     - antes e agora: manter o texto atual.
   - **Linha 3, tema:** "Agência Internacional de Pesquisa em Câncer (IARC)".
     - antes: "Aponta grandes diferenças de casos e mortes entre países."
     - agora: "Considera o sobrediagnóstico (achar tumor que não causaria problema) uma preocupação séria."
   - **Remover #31.** A mensagem dele passa para o novo #51 (item 2).
   - Fatos: mun-04, mun-08 e mun-10.

8. **#66, carta 3 — leitura de "faça exame".** "Costuma não dar sinais. Por isso, conversar sobre riscos é importante" leva o leigo a concluir que precisa de exame.
   - **Nova explicação:** "No começo, o câncer de próstata costuma não dar sinais ([INCA](#ref-pro-inca-populacao)). Mesmo assim, o INCA não recomenda exames de rotina para quem não tem sintoma. Converse com a equipe sobre seus riscos, sobretudo se houver casos na família."
   - Fatos: pro-06, pro-13 e pro-10. O `ref` continua `pro-inca-populacao`.

9. **#60, testículo, campo "Exame de rotina".** Esta é a dúvida do redator. O campo cala o autoexame, que o INCA chama de hábito importante (hom-18b). Um jovem pode ler o campo como "não preciso me examinar".
   - **Novo rótulo:** "Exame sem sinais".
   - **Novo texto:** "O INCA não recomenda rastreamento do câncer de testículo em quem não tem sinais ([INCA](#ref-hom-inca-testiculo-prof)). Mas considera o autoexame dos testículos um hábito importante para notar alterações cedo, mesmo sem um jeito padrão de fazê-lo ([INCA](#ref-hom-inca-testiculo))."
   - Fatos: hom-18b e hom-18c.

10. **#68 — saúde mental.** "Se você se sente assim" não tem antecedente: nenhum sentimento foi descrito antes.
    - **Texto novo:** "Pedir ajuda é cuidado. Em 2021, o Brasil registrou 15.507 suicídios, e 77,8% deles foram de homens ([Boletim Epidemiológico](#ref-hom-ms-boletim-suicidio)). Se você está sofrendo ou pensa em tirar a própria vida, fale com alguém de confiança e procure ajuda agora. Veja onde, segundo o [Ministério da Saúde](#ref-hom-ms-suicidio-prevencao):"
    - O texto novo fica sem método e sem detalhe. Fatos: hom-07 e hom-08.

11. **#72, item "Movimente-se" — o rótulo "protege" não tem fonte de efeito.** Esta é a dúvida do redator. hom-09 é só uma recomendação de quantidade. Proposta: trocar o item por:
    - emoji: 🏃
    - titulo: "Cuide do peso e mexa-se"
    - efeito: `reduz-risco`
    - texto: "Sobrepeso e obesidade aumentam o risco de câncer de próstata avançado, segundo o INCA. A [OMS](#ref-hom-oms-atividade) recomenda pelo menos 150 minutos por semana de atividade física moderada para adultos."
    - ref: `pro-inca-populacao`
    - Fatos: pro-12 e hom-09.
    - Os outros rótulos estão sustentados. Higiene e vacina têm `protege` (hom-14a, hom-14b). Álcool e fumo têm `evitar` (hom-10, hom-11).

12. **#64, item 3 (60 dias) — falta a condição de início.** O post lista vigilância ativa e terapia hormonal logo depois (#57, #58), e a ficha manda não dizer que o prazo vale para elas.
    - **Acrescentar ao campo "O que a lei prevê":** "Para a lei, o tratamento começa com a cirurgia, a radioterapia ou a quimioterapia."
    - **Mesmo acréscimo no fim de #55, etapa "Tratamento".**
    - Fato: dir-03 (seção 2 da ficha, § 1º lido).

13. **#64, itens 8 e 9 — "Como pedir" sem fato.** Os textos sobre a Receita Federal, a Caixa e o banco do PIS/Pasep não estão em nenhuma ficha.
    - **Item 8, novo texto:** "Veja os documentos pedidos na [página do INCA](#ref-dir-inca-direitos)."
    - **Item 9, novo texto:** "Veja os documentos pedidos na [página do INCA](#ref-dir-inca-direitos)."
    - **Item 9, rótulo:** "O que você tem direito" → "O que a regra prevê".
    - Fatos: dir-06b a dir-06d. Também é o item 26 do Outubro Rosa.

14. **#37 e #38 — atribuição e repetição.** `pro-ms-noticia-2024` sustenta "buscar atendimento médico o mais rápido possível", não "UBS". Além disso, #37 e #38 dizem a mesma coisa.
    - **Remover #37.**
    - **Novo #38:** "Procure a UBS se notar algum destes sinais. Segundo o [INCA](#ref-pro-inca-populacao), eles pedem avaliação:"
    - Fatos: pro-07; "procure a UBS" vem de br-10.

## REPETIÇÕES (o que manter e o que remover)

15. **UBS e porta de entrada.**
    - Fundir #24 e #25 em um só `p`: "Pela [Portaria nº 6.591/2025](#ref-br-portaria-6591), a atenção primária (a UBS) é a principal porta de entrada do cuidado do câncer no SUS. Em caso de suspeita, a UBS avalia e encaminha para a rede de oncologia (cuidado do câncer) ([Ministério da Saúde](#ref-br-ms-atencao-cancer))."
    - A sigla UBS fica expandida só em #10. Em #37 (se ficar) e em #69, escrever apenas "UBS".
    - Fatos: br-09 e br-10.

16. **Testículo.** Manter #60. Em #62 `jovens`, tirar a 2ª frase do `texto` ("O sinal mais comum…"), porque a dica já diz isso.

17. **Sinais urinários.** Manter #39. Em #62 `idosas`, trocar a dica por: "Sem sintoma, converse sobre seus riscos. Com sinais urinários, procure a UBS." O `ref` continua `pro-inca-populacao`. O post já tem a lista completa em #39.

18. **"Sem sintoma, converse…".** A frase aparece em #31, #49, #53, #62 e #64, e ainda no novo #51.
    - Manter: #49, o novo #51 e #62 `adultas`.
    - Em #53 (toque), trocar o campo "Quando pensar nele" por "Quem indica": "O profissional de saúde, ao investigar sinais ou numa decisão compartilhada."
    - Em #64 item 1, campo "Como pedir": "Com sintoma, procure a UBS do seu bairro." (tirar a 1ª frase).
    - Fatos: pro-15 e pro-17.

19. **Laudo patológico.** A explicação aparece duas vezes, com glosas diferentes. Manter a de #55 ("o laudo do exame de tecido"). Em #64 item 3, tirar "(análise do tecido)".

## FLUXO E TOM (MENOR)

20. **Jargão sem explicação na primeira vez.**
    - #56: "chamados Unacon (Unidade de Assistência de Alta Complexidade em Oncologia) ou Cacon (Centro de Assistência de Alta Complexidade em Oncologia)". As siglas foram conferidas literais hoje (pro-23).
    - #60: "Caroço na glande (a cabeça do pênis), no prepúcio…".
    - #60 e #72: "todas as pessoas elegíveis" → "todas as pessoas que podem receber a vacina".
    - #57, glosas: a de radioterapia está boa. A de terapia hormonal, "(remédios que atuam sobre os hormônios)", passa a ser "(tratamento que age sobre os hormônios)", porque não há fato que restrinja a remédios.

21. **Pequenos acertos.**
    - #6: "[Portaria nº 1.944/2009](#ref-hom-portaria-1944), do Ministério da Saúde… a [Portaria GM/MS nº 3.562/2021](#ref-hom-portaria-3562)" (formato do §8).
    - #12: "segundo o [documento de princípios da política, de 2008](#ref-hom-pnaish-principios)". Assim o leitor não confunde 2008 com a portaria de 2009.
    - #22, KPIs: tirar "(estimativa do INCA)" dos dois `rotulo`, porque "estimados" já diz isso.
    - #22, `nota` da tabela: acrescentar "[Fonte de Salvador](#ref-br-inca-salvador-2026)."
    - #22, células da tabela: usar `number` (90.43 etc.) com `casas: 2`.
    - #26: "Segundo o [Ministério da Saúde (2023)]…".
    - #35: pôr aspas em "Alimento registrado na Anvisa" e "Alimento notificado na Anvisa".
    - #43, rótulo "Origem:" → "Homens negros (dado dos EUA):".
    - #46 e #47: inverter a ordem. Primeiro vem o motivo, depois a orientação às campanhas, e o "Por isso" passa para o motivo.
    - #49, linha 3, `agora`: "A equipe de saúde investiga os sinais e indica os exames."
    - #64 item 4: tirar o campo "Como pedir", porque uma política não se pede.
    - #64 item 5, rótulo: "Quem vale" → "Para quem vale".
    - #1: "Este texto explica o que é o Novembro Azul e mostra números do câncer de próstata no Brasil e no mundo. Também traz os sinais que pedem avaliação, o caminho no SUS, seus direitos e alguns mitos." Assim a abertura bate com o título.

22. **Ordem das seções.** Aplique este item por último. A parte 4 (#21–#35) entrou no meio da parte 1 e empurrou "Sinais" (#36) para depois de mundo e Anvisa. Hoje são 20 `h2`. A nova ordem fica assim:
    1. #21 e #22 (Bahia e Salvador) logo depois de #17, como "No Brasil: a realidade por região".
    2. #18 a #20 (próstata).
    3. Sinais (#36 em diante).
    4. Fatores de risco.
    5. Rastreamento: #44 a #49, depois o novo #51 e o #50 novo; o h2 #28 "No mundo" com #29, e o #30 (item 7) logo depois de #50.
    6. Exames.
    7. "O caminho no SUS": #54, seguido do `p` fundido do item 15, de #26 e #27, e de #55 a #58. Remover o h2 #23.
    8. Pênis e testículo.
    9. Fases.
    10. Direitos.
    11. Mitos.
    12. "Cuidado com promessas de cura" (#32 a #35), antes de "Hábitos".
    13. Saúde mental.
    14. Hábitos.
    15. Referências.
    - Em "No mundo", o painel #29 fica com 2 KPIs e o gráfico (o KPI 3 sai pelo item 6).

## Nota para o dono

**Ficou de fora por falta de fonte aberta ou por decisão das fichas:**
- **Lei federal do Novembro Azul** (dir-01): não foi achada; o PL 6669/2013 ainda tramita. O post não diz "por lei", e assim deve continuar.
- **Lei 14.737/2023 para homens** (dir-07d).
- **Mortes por câncer de pênis** (hom-15, datas incoerentes) e recorte regional.
- **Bahia e Salvador:** mortalidade recente (br-x1). Tendência da mortalidade (br-x2). Estágio no diagnóstico (br-x3); o boletim de 2017 (br-11) é antigo e não entrou.
- **Anvisa:** resolução contra produto "para próstata" (anv-x1). Opcional: anv-03 (Agência Brasil, 2023, suplementos para próstata aumentada) é o dado mais ligado ao tema; se entrar em #33, acrescente `anv-agbr-suplementos-2023` às referências.
- **Consenso internacional** (mun-x1), posição formal da OMS (mun-x3) e expectativa de vida mundial por sexo (mun-x2).
- **Reserva consciente:**
  - UK NSC com BRCA2 (mun-09): é fonte secundária e poderia virar convite ao exame.
  - Cochrane "provavelmente reduz mortes" (mun-11).
  - Vasectomia (mit-05) e ejaculação (mit-10).
  - br-05, br-06 e mun-05.
- **Não entram no material:**
  - Diretriz da American Cancer Society de novembro de 2026 e diretriz de sociedades médicas brasileiras: só apareceram em busca.
  - Nota do INCA de 2025 (ninho, 404).
  - Guia da OMS para a mídia sobre suicídio (não aberto).
- **Prepare o apresentador:** a plateia pode citar as diretrizes novas de entidades médicas. Resposta: "o material segue a orientação do Ministério da Saúde e do INCA; converse com a sua equipe".

**Conferir manualmente antes de publicar:**
- `pro-uspstf-2018`: jamanetwork.com dá **403** no teste de links (LINKS.md) e o DOI só redireciona. Abra num navegador e confira as faixas 55–69 (C) e 70+ (D). O site da USPSTF indica atualização em curso: decida se o post escreve "recomendação de 2018, em atualização" (o site não está em `HOSTS_FONTES`).
- **PDFs** (Nota Técnica 9/2023, fichas GLOBOCAN, boletim de suicídio): abrem com 200, mas leitor de tela e celular podem baixá-los em vez de abrir. Nota Técnica e GLOBOCAN conferidos hoje por pdftotext; o boletim (15.507 e 77,8%) não foi reaberto.
- **pro-22** (vigilância ativa em baixo risco): o verbo da frase não veio literal. Confira na página do INCA para profissionais.
- **dir-06c** (FGTS): confirme que os 30 dias valem para o relatório médico. Confira também a página do INSS (lida só em parte), mesmo sem citar as portarias.
- **br-03** (posição da Bahia entre os estados): ordenação feita por nós a partir da tabela. Confira SP 19.590, MG 10.290 e RJ 9.090.
- **UK NSC:** a data da decisão final (maio de 2026) só apareceu em busca. O post não cita data exata e deve continuar assim.

## Aplicação

Aplicado em `frontend/blog/conteudo/campanhas.json` (post `novembro-azul-2026`) por script node. Build (`build-blog.js --out ../.tmp-blog`) e `node --test scripts/*.test.mjs` passaram (2545 ok, 0 falhas). Blocos: 3 destaque, 1 sumario, 1 referencias. Referências: nenhuma nova; as 49 entradas batem com as citações (nenhuma faltando, nenhuma sobrando).

1. APLICADO. #45 com a frase do INCA e o `ref` pro-inca-populacao.
2. APLICADO. #50 e #51 com os textos novos.
3. APLICADO. #16 com o ano 2026 a 2028.
4. APLICADO. KPI 2, título e nota do gráfico.
5. APLICADO. #11 com "Agência Gov" e o `ref` hom-ibge-vida-2025 mantido.
6. APLICADO. KPI 3 removido do painel; novo p da OPAS inserido depois de #13.
7. APLICADO. Rótulos novos, linhas 1 a 3 ajustadas, #31 removido. Obs.: a linha 3 trocou o "antes" e o "agora", como pede o texto da revisão.
8. APLICADO. Carta 3 de #66 com a nova explicação.
9. APLICADO. #60 com "Exame sem sinais" e o texto novo.
10. APLICADO. #68 com o texto novo.
11. APLICADO. Item "Movimente-se" trocado por "Cuide do peso e mexa-se", efeito `reduz-risco` (válido no renderer).
12. APLICADO. Acréscimo em #64 item 3 e no fim da etapa "Tratamento" de #55.
13. APLICADO. #64 itens 8 e 9 com o texto novo e rótulo "O que a regra prevê". Ref dir-inca-direitos já existia.
14. APLICADO. #37 removido; #38 com o texto novo e pro-inca-populacao.
15. APLICADO. #24 e #25 fundidos; "UBS" sem expansão em #69 (#37 já removido).
16. APLICADO. #62 jovens sem a 2ª frase.
17. APLICADO. #62 idosas com a dica nova (sem link, como no texto da revisão; o `ref` do bloco segue pro-inca-populacao).
18. APLICADO. #53 com "Quem indica"; #64 item 1 com só a 2ª frase.
19. APLICADO. "(análise do tecido)" removido de #64 item 3.
20. APLICADO. Siglas Unacon/Cacon expandidas em #56; glande em #60; "pessoas que podem receber a vacina" em #60 e #72; "tratamento que age sobre os hormônios" em #57.
21. APLICADO, com interpretações: (a) #6: as reticências do texto da revisão foram resolvidas assim: "...pela Portaria nº 1.944, de 2009, do Ministério da Saúde. Em 2021, a Portaria GM/MS nº 3.562/2021 alterou..."; (b) #43: o rótulo foi trocado como pede a revisão, e o restante da frase ficou igual, o que repete "homens negros"; (c) #46 e #47: o motivo vem primeiro; "Por isso, o Ministério orienta..." fica na frase seguinte; (d) #35: aspas tipográficas; (e) #22: células numéricas com `casas: 2`. Demais subitens (rótulos de KPI, nota, #26, #12, #49 linha 3, #64 item 4 e 5, #1) aplicados como escritos.
22. APLICADO, com interpretação. Ordem final (19 h2): Novembro Azul, Por que, Números no Brasil, Realidade por região (#21, #22), Próstata (#18 a #20), Sinais, Fatores, Rastreamento (#44 a #49), No mundo (#28, #29), USPSTF (#50), comparativo (#30), Órgãos de outros países (#51), Exames, SUS (#54, fundido, #26, #27, #55 a #58), Pênis e testículo, Fases, Direitos, Mitos, Promessas (#32 a #35), Saúde mental, Hábitos, Referências. A revisão não diz se "No mundo" fica antes ou depois do #50; optei por manter #28 e #29 antes do #50 para o #30 ficar logo depois do #50, como pede o item.
