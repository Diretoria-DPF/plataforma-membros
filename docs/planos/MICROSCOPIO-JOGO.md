# Microscópio: jogo de identificação ao microscópio (plano)

Pedido do dono (02/12/2026): um simulador interativo, estilo jogo, para identificar o que aparece numa imagem de
microscopia (células, larvas, ovos, tecidos, bactérias, vírus, cristais), tocando e marcando o que corresponde, com
uma personagem principal com inventário de artefatos que ajudam na operação, simulando a realidade.

## 1. Decisões do dono (3 rodadas de perguntas, 02/12/2026)

| Tema | Decisão |
|---|---|
| Mecânica | Todas, misturadas e variadas: **campo do microscópio** (tocar cada estrutura e marcar o tipo), **uma estrutura por vez** (alternativas), **contagem com o contador** (diferencial de 100 leucócitos e fórmula leucocitária) e **caso clínico** (achado que fecha o diagnóstico). |
| Imagens | **Fotos reais e desenhos**: desenhos científicos próprios nas fases de treino (campos gerados sem fim) e fotos reais com licença aberta nas fases de desafio, com cada estrutura marcada por posição. |
| Personagem | **A Guia da plataforma**, como **mentora e protagonista**: é a analista que o jogador controla e comenta as escolhas (dica na hora, explicação no erro). |
| Inventário inicial | **Ajuste de aumento** (objetivas 10x, 40x, 100x com óleo), **contador manual**, **régua micrométrica** e as **tecnologias de visualização**, antigas e modernas. O **atlas de bolso** é desbloqueado. |
| Tecnologias (artefatos) | **Microscopia de luz** (campo claro com Giemsa/Wright, HE, Gram, lugol; campo escuro; contraste de fase), **fluorescência e imuno** (imunofluorescência, imuno-histoquímica), **microscopia eletrônica** (transmissão e varredura) e **automação e digital** (contador hematológico, citometria de fluxo, morfologia digital com apoio de IA: o que a máquina sinaliza e o que o analista confirma). |
| Áreas | **Todas, em etapas registradas**, nesta ordem: 1 hematologia, 2 parasitologia (ovos, larvas, cistos, trofozoítos; hemoparasitos), 3 urinálise (cristais, cilindros, células), 4 microbiologia e virologia (Gram, fungos e leveduras; vírus pelo efeito citopático e microscopia eletrônica). |
| Progressão | **Níveis e desbloqueios** (XP por acerto), **desempenho na conta** (como o quiz das lâminas) e **conquistas**. Sem ranking. |
| Lugar | **Microscópio vira o módulo principal**; o módulo **Lâminas vira submódulo** dele. Mesma lógica do Laboratório: o processo macro (a escolha da amostra e da técnica) e depois o visualizador. |
| Processo antes da lâmina | **Direto ao microscópio**: a lâmina já vem pronta; o foco é identificar. |
| Estilo | **Ilustrado moderno**: bancada e artefatos ilustrados, limpos e leves no celular; a imagem do microscópio sempre fiel (foto real ou desenho científico). |
| Ritmo | **Rodadas curtas** (3 a 5 min), **modo sem tempo** (estudo livre), **desafio cronometrado** (mais XP) e **missões semanais** (um caso clínico novo por semana). |

## 2. Como funciona

- **Tela do jogo:** o campo circular do microscópio no centro; a Guia ao lado, com o balão de fala; o inventário
  numa barra (objetivas, régua, contador, técnica de visualização); o placar (XP, nível, tempo quando houver).
- **Tocar e marcar:** tocar numa estrutura abre a roda de opções do que pode ser; acerto dá XP e a Guia explica o que
  diferencia; erro mostra a pista certa (ex.: "núcleo em 3 a 5 lóbulos e grânulos finos: neutrófilo").
- **Aumento realista:** em 10x as células são pontos (dá para escolher a área boa do esfregaço); em 40x reconhece-se o
  tipo geral; em 100x com óleo veem-se grânulos e cromatina. Algumas identificações só valem no aumento adequado.
- **Régua:** mede o diâmetro em µm (desenhos em escala real; nas fotos, a escala vem da objetiva). Decisiva para ovos
  e larvas.
- **Contador:** uma tecla por tipo celular; ao chegar a 100, a fórmula leucocitária sai pronta e é comparada com os
  valores de referência da fonte citada.
- **Técnicas de visualização:** cada técnica mostra a mesma amostra de outro jeito quando há imagem para isso (ex.:
  a foto do esfregaço em campo claro e a imuno-histoquímica do HPA na mesma ficha); na automação, a máquina sugere e o
  jogador confirma ou corrige.

## 3. Fontes e fidelidade

- **Fotos:** só licença aberta conferida na API do Wikimedia Commons por arquivo (CC0, domínio público, CC BY,
  CC BY-SA), com autor, licença e link na tela e na página /licencas (`tools/atlas-content/baixar-fotos-commons.mjs`).
  Base inicial: a coleção didática da Berkshire Community College Bioscience (CC0): campos de esfregaço em vários
  aumentos, epitélios, músculos e neurônio.
- **Marcação das fotos:** cada estrutura numa foto tem posição, raio e tipo, conferidos visualmente; foto sem marcação
  confiável não entra.
- **Desenhos:** forma, tamanho e cor seguem as descrições das obras de referência (Hoffbrand; Zago; para parasitologia
  e urinálise, as obras do acervo a definir na etapa), com os valores em µm citados.
- **Textos:** próprios, com a fonte; tudo marcado para a revisão do farmacêutico, como os demais conteúdos.

## 4. Etapas

| Etapa | Entrega | Situação |
|---|---|---|
| M0 | Módulo Microscópio (casca, navegação), Lâminas como submódulo, motor do jogo (rodadas, XP, níveis, desbloqueios, conquistas, desempenho na conta), a Guia mentora. | Publicada (#269) |
| M1 Hematologia | Desenhos científicos dos leucócitos, hemácia e plaquetas; campo gerado; uma célula por vez; campo com fotos marcadas; contador e fórmula leucocitária; objetivas e régua; 3 casos clínicos. | Publicada (#269); o campo com fotos reais (mosaico de 8 leucócitos do acervo PBC) entra em 02/12 |
| M2 Parasitologia | Ovos e larvas (com régua), cistos e trofozoítos, hemoparasitos; lugol e campo claro. | Feita em 02/12: 12 estruturas desenhadas em escala (ovos, larva, cistos, trofozoítos, Plasmodium, Trypanosoma), rodada de uma estrutura por vez e 3 casos clínicos; fotos reais ficam para a fase de desafio |
| M3 Urinálise | Cristais, cilindros e células do sedimento; contraste de fase e luz polarizada. | Feita em 02/12: 12 estruturas (células, cilindros, cristais, levedura, Trichomonas) e 3 casos clínicos |
| M4 Microbiologia e virologia | Gram (cocos, bacilos, arranjos), fungos e leveduras; vírus por efeito citopático e microscopia eletrônica. | Feita em 02/12: 12 estruturas (Gram, BAAR, leveduras, hifas, Cryptococcus, efeito citopático, coronavírus na ME) e 3 casos clínicos |
| Contínuo | Missões semanais (um caso por semana), novas fotos marcadas, automação e digital por área. | Missão semanal e automação na contagem prontas; o resto acompanha cada área |

Cada etapa passa pelo portão visual (capturas aprovadas pelo dono) e pelo portão de testes antes de publicar.
