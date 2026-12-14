# Bulário v2: decisões do dono (11/12/2026)

Módulo: evoluir `frontend/modulos/bulario/` (hoje 18 fichas, rascunho). Conteúdo EDUCATIVO: aviso fixo de que não substitui orientação de profissional de saúde; nunca dose personalizada.

## Rodada 1: escopo e fonte
- Repositório: **plataforma-membros** (módulo existente), em branch `feat/bulario-v2`, sem mexer no que outras frentes alteram.
- Fonte legal: **dados abertos da ANVISA + link** para a bula oficial no Bulário Eletrônico, sempre com fonte e data da informação.
- Universo: **200 medicamentos essenciais, ordenados por maior utilização, todas as áreas**, com a ordem de consulta alterável pelo usuário.
- Busca: nome comercial/genérico, princípio ativo, classe farmacológica, condição/sintoma de estudo.

## Rodada 2: imagens e bula
- Caixas em **SVG**; mostrar tipos e variações de caixa (comprimido, xarope, injetável etc.); registrar marca, ilustração e apresentação.
- Fotos enviadas/curadas ficam **só no repositório** (sem R2 por ora).
- Partes da bula: resumo em linguagem simples + ícones, glossário clicável, comparar dois medicamentos.
- Lista de proximidade: similares, genéricos e referência.

## Rodada 3: didática, proximidade, divulgação
- Proximidade **por princípio ativo + tipo ANVISA** (selo Referência/Genérico/Similar).
- Didática: trilha "Comece aqui", modo estudo vs. consulta, ordenação personalizável.
- Divulgação: cards Instagram (Canva), post no blog, link compartilhável por ficha, e-mail Brevo (**só rascunho; envio só com OK do dono**).

## ⚠ Ponto em aberto: fotos de caixas de lojas/farmácias
O dono pediu usar fotos de lojas e farmácias por estarem "disponíveis na rede". Estar online não dá licença: fotos de e-commerce têm direitos autorais e termos de uso, e as embalagens têm marca registrada. **Não serão baixadas nem hospedadas.** Primeira entrega usa SVG próprio (formato/cor/variações observados) + link "ver embalagem real" para a fonte. Fotos reais só com licença livre (Wikimedia Commons, com autor) ou autorização do fabricante. Decisão a confirmar com o dono.

## Segurança
- Sem segredos no repositório; nada em produção sem aprovação do dono em captura; builds/testes pesados na nuvem (GitHub Actions).

## Levantamento internacional (12/12/2026)
- **OMS é a base geral**; o usuário poderá trocar para o tratamento de cada país ou região.
- Levantar **todos os países**, até **25 fontes por país** (notícias, artigos, diretrizes, teses), integrado ao mapa. Sem completar com fonte irrelevante quando faltar.
- **Doses aparecem** conforme bulas e protocolos, com fonte; nunca como recomendação pessoal.
- Repetições e contradições entre fontes devem ficar registradas e sinalizadas.
- Patentes não valem como prova de eficácia.

## Rodada de 13/12/2026
- O dono pediu resolver as pendências, ampliar fontes, incluir mais condições e abrir o PR.
- Entraram 8 condições (15 no total), a comparação de substâncias com dados abertos da Anvisa e o mapa com saúde por país.
- Arquivo da Anvisa baixado em 13/12/2026 (46 MB) e guardado fora do repositório; só o resumo entra no código.

### Pendências abertas
- Revisão farmacêutica de doses e textos (nada foi revisado por profissional).
- "200 medicamentos por utilização": o arquivo da Anvisa não traz consumo; falta uma fonte de uso.
- Trilha "Comece aqui" com progresso, favoritos, link por ficha e materiais de divulgação.
- Notícias por país: o serviço limita os pedidos; repetir em outro dia.
- Extrator: confirmar a NVIDIA numa coleta de verdade; a cota gratuita da Cloudflare é diária.

## Publicação (13/12/2026)
- PR 305 aprovado pelo dono e publicado. A tela de entrada se chama "Fichas de medicamentos".
- Links de fotos: só os 9 que mostram foto real (ver FABRICANTES.md).
- Trilha "Comece aqui" feita sem gravar progresso, só no local (branch feat/bulario-trilha), aguardando aprovação.

### Depende do dono
- Revisão por farmacêutico (textos, doses, regra da Anvisa para foto de remédio com receita).
- Fotos das caixas brasileiras: liga fotografa, ou enviar o pedido de autorização aos laboratórios.
- Fonte de consumo para os "200 mais usados".
- Favoritos e progresso: exigem guardar dados no aparelho; decidir se vale.
- Link compartilhável por ficha: exige mexer na navegação da plataforma.
- Materiais de divulgação (Instagram, blog, e-mail): envio só com OK.

## Fichas enriquecidas e foto com receita (13/12/2026)
- Cada ficha mostra o que os protocolos do Ministério da Saúde dizem (gerado por tools/bulario/montar-indicacoes.mjs).
- Fotos: a pesquisa (PESQUISA-ANVISA-E-CONSUMO.md) não achou proibição nem autorização expressa para uso educativo. Fica o aviso; para ocultar as de remédio com receita, trocar `modoFotosComReceita` para `ocultar` em dados/venda.json. Recomendado: consultar Anvisa ou advogado.
- "200 mais usados": não há lista oficial de uso. Proposta: anexo do Anuário CMED 2025 (embalagens comercializadas). Falta autorização do dono para baixar.

## Panorama na população (13/12/2026)
- Números do recorte em conhecimento/saude-populacao (PNS 2019, SIM 2023/Censo 2022, OMS), convertidos por tools/bulario/montar-panorama.mjs.
- Aparece no nível 1 de Tratamentos (Brasil, UF e mundo) e resumido (Brasil) em cada condição da ficha. Sem número: "sem dado", sem estimativa.
- Mortalidade mundial (OMS GHE 2023, taxa calculada pela LAIFT) sai com aviso de que não se compara direto com o SIM.

## Adulto de referência (13/12/2026)
- Nota nas fichas e no nível 3 de Tratamentos: ICRP 89 como convenção; medianas da POF 2008-2009; IMC (OMS 2016) e idade mediana. A dose não vem da média da população.
- Altura média (NCD-RisC) e idade mediana mundial (ONU) só como link até confirmar a licença.
- IMC médio (OMS, CC BY 4.0) com atribuição e sem sugerir endosso.

