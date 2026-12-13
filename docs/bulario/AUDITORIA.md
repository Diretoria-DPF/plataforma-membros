# Auditoria do conteúdo do bulário (13/12/2026)

Revisão feita por IA, sem revisão farmacêutica. Escopo: `dados/protocolos/`, `dados/guia/` e o texto das fichas em `bulario-dados.js`.
Caminhos abaixo são relativos a `frontend/modulos/bulario/`.

Corrigido nesta rodada: 48 ajustes de texto (explicação de jargão, 1 erro de concordância, 1 referência solta) e 48 nomes de item sem "dois-pontos" (47 remédios e 1 exame). Nenhuma dose, número, id ou formato mudou. JSON válido; 10 de 10 testes passaram.

## Achados

| # | Achado | Arquivo | Gravidade | Situação |
|---|---|---|---|---|
| 1 | Ficha da glimepirida repete o texto da glibenclamida e afirma que "glibenclamida consta como potencialmente inapropriada em idosos" | bulario-dados.js (glimepirida, cuidados) | alta | pendente |
| 2 | Ficha losartana + hidroclorotiazida é igual à da losartana: não fala do diurético nem dos seus cuidados | bulario-dados.js (losartana-hctz) | alta | pendente |
| 3 | Fichas de insulina mandam "coma algo doce" sem a ressalva "se estiver consciente" (a da glibenclamida tem) e sem citar desmaio ou convulsão por açúcar baixo | bulario-dados.js (insulina-nph, insulina-regular) | alta | pendente |
| 4 | Nível 1 cita nitrato "usado sentado" sem dizer que dor que não passa é urgência (o alerta só está na etapa de doses) | guia/comecar.json (doenca-coronariana) | alta | pendente |
| 5 | "Nas crises leves a moderadas, o broncodilatador pode ser repetido" pode virar autotratamento; falta dizer quando ir ao serviço se não melhorar | guia/comecar.json (asma) | alta | pendente |
| 6 | "O sal não precisa ser cortado ao extremo" e "limitar líquidos vale só para alguns casos" podem ser lidos como liberação; contrasta com "reduzir o sal" em hipertensão e doença renal | guia/comecar.json (insuficiencia-cardiaca) | média | pendente |
| 7 | Cigarro eletrônico aparece como mais eficaz que adesivo, sem avisar a situação de venda no Brasil nem que o protocolo não o indica | guia/evidencias.json (tabagismo) | média | pendente |
| 8 | "Todo paciente deve receber corticoide inalatório" contradiz a etapa de crianças de 5 anos ou menos (diário só com sintomas frequentes ou crise grave) | protocolos/asma.json; guia/comecar.json | média | pendente |
| 9 | Meta de estatina de alta intensidade convive com sinvastatina 20 - 40 mg (documento de 2016, já marcado para conferir) | protocolos/doenca-coronariana.json | média | pendente |
| 10 | Nível 1 diz pressão abaixo de 140/90; comparação (SBC, ESC, AHA) e estudo de 2025 apoiam metas menores. Falta uma frase explicando a diferença | guia/comecar.json; protocolos/internacional.json; guia/evidencias.json | média | pendente |
| 11 | Estudo de 2026 (hipertensão leve: remédio pode não reduzir mortes) não dialoga com o nível 1 e o protocolo | guia/evidencias.json (hipertensao) | baixa | pendente |
| 12 | Ezetimiba "não preconizada" em dislipidemia, mas indicada em doença coronariana e apoiada por estudo; sem explicação ao leitor | protocolos/dislipidemia.json; doenca-coronariana.json | baixa | pendente |
| 13 | DPOC: entrada com ano 2026 descreve o "GOLD 2027" | protocolos/internacional.json (dpoc, base) | média | pendente |
| 14 | "Maior prevalência entre as 7 condições": o guia tem 15 | guia/hierarquia.json (hipertensao, motivo) | baixa | pendente (é número) |
| 15 | O segundo estudo do betabloqueador começava com "Nesse grupo" e parecia contradizer o primeiro | guia/evidencias.json (doenca-coronariana) | média | corrigido |
| 16 | Jargão sem explicação no nível 1 (síndrome coronariana aguda, psicótico, saturação, alérgenos, antiagregante, AVC e outros) | guia/comecar.json | média | corrigido |
| 17 | Jargão sem explicação nas etapas (IECA, BRA, LABA, LAMA, ICS, FEVE, MART, depuração de creatinina, pulsoterapia e outros) | protocolos/*.json | média | corrigido em parte; restam siglas em textos de dose e alguns termos técnicos |
| 18 | Concordância: "se protege as juntas e o movimento" | guia/comecar.json (artrite-reumatoide) | baixa | corrigido |
| 19 | Nomes com "Nome: via ou apresentação" (ex.: "Hidroxicloroquina: sulfato") | protocolos (artrite, epilepsia, tabagismo) | baixa | corrigido |
| 20 | "Quando procurar ajuda" vazio em 6 condições: dor crônica, dislipidemia, doença renal, osteoporose, artrite, obesidade (a tela esconde o bloco) | guia/comecar.json | média | pendente (exige fonte) |
| 21 | "Palavras para entender": "Dor nociplástica" não define o termo; "Adjuvantes" e "nociplástica" nem aparecem no texto do nível 1 | guia/comecar.json (dor-cronica) | baixa | pendente |
| 22 | Sinvastatina, varfarina e ibuprofeno sem aviso de gravidez nas fichas | bulario-dados.js | média | pendente (exige conferir bula) |
| 23 | Textos iguais entre fichas: HCTZ e clortalidona; insulinas NPH e regular (sem diferença de horário no texto simples) | bulario-dados.js | baixa | pendente |
| 24 | Fichas sem fonte por afirmação: todas apontam só para a busca geral da Anvisa; `revisado_por` vazio | bulario-dados.js | média | pendente |
| 25 | Nível 1 não tem campo de fonte; frases como sinais de alerta da DPOC e fumaça de lenha não são rastreáveis pelo JSON do protocolo | guia/comecar.json | média | pendente |
| 26 | `referencias.json` (reserva) duplica `referencias-avaliadas.json` sem as correções (ex.: Goodman sem editora e ano) | protocolos/referencias.json | baixa | pendente |

Nenhum erro claro de português foi achado nas fichas; `bulario-dados.js` não foi editado.

As divergências que os próprios protocolos já registram em `lacunas` (captopril, naproxeno, gabapentina, citalopram e escitalopram, hidrocortisona, clonazepam, lamotrigina) continuam pendentes de revisão farmacêutica e não foram repetidas acima.

## Links

349 endereços testados (PubMed e PMC pela API do NCBI, DOI pelo registro do doi.org, demais por acesso direto). **Nenhum 404, PMID inexistente ou DOI não registrado.** Os títulos guardados batem com os do PubMed/PMC (só há traduções).

Não confirmados por acesso automático (podem estar no ar; abrir no navegador):

| Endereço | Resposta | Gravidade | Situação |
|---|---|---|---|
| web.archive.org, cópia da Linha de Cuidado da Depressão (fonte principal do protocolo) | 429 | média | pendente |
| link.springer.com/content/pdf/10.1007/s10309-024-00663-y.pdf | abre página, não o PDF | baixa | pendente |
| academic.oup.com (eurheartj/ehag100) | 403 | baixa | recusa robô |
| consultas.anvisa.gov.br | 403 | baixa | recusa robô |
| hdl.handle.net/10183/79515, /6803, /132106 | 500 | baixa | pendente |
| hdl.handle.net/10183/37459, /14672; bdtd.uerj.br/handle/1/8598; dspace.unisa.br/handle/123456789/3020 | tempo esgotado | baixa | pendente |
| hdl.handle.net/1884/93541 | certificado não verificado | baixa | pendente |
| repositorio.ufba.br/ri/handle/ri/20196 e /29111 | 468 | baixa | recusa robô |

## Correções aplicadas depois da auditoria

- Glimepirida: retirado o texto da glibenclamida.
- Losartana + hidroclorotiazida: incluídos os cuidados do diurético.
- Insulinas: açúcar só se a pessoa estiver acordada; desmaio, ligar 192.
- Doença coronariana e asma: quando ligar 192.
- "Quando procurar ajuda" agora aparece em todas as condições.
- Cigarro eletrônico: aviso de que a venda é proibida no Brasil.

Os itens acima valem como resolvidos, mesmo que a tabela os marque como pendentes. Falta revisão farmacêutica.
