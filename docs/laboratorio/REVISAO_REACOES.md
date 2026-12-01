# Controle de revisão do banco de reações do Laboratório

Fora do site de propósito (regra F-005: os arquivos publicados do Laboratório não trazem estado editorial). Decisão do dono de 01/12/2026: a revisão é feita pelo farmacêutico, confirmando cada reação nas fontes de referência (livros, artigos, teses, patentes); a informação mais próxima da fonte prevalece. As estruturas e os nomes já foram conferidos automaticamente (RDKit e PubChem: `docs/laboratorio/VERIFICACAO_REACOES.md`).

**Conferência automática (01/12/2026):** 73 espécies idênticas à referência (ChEBI/PubChem), 2 com a mesma conectividade
(diferença de estereoquímica ou protonação: a imina e o ADP) e 2 sem confirmação automática, que precisam de conferência
manual: o íon tetra-aminocobre(II) (reação `complexo-tetra-amin-cobre`; o InChI não representa bem ligações de coordenação)
e o 3-hidroxibutanal (reação `aldol-etanal`; ausente do ChEBI, PubChem indisponível na consulta).

| Reação | Classe | Estado | Conferido por | Data | Observação |
|---|---|---|---|---|---|
| `neutralizacao-hcl-naoh` — Neutralização de ácido forte por base forte | acido_base | aguardando o farmacêutico | — | — | — |
| `bicarbonato-hcl` — Bicarbonato com ácido (efervescência) | acido_base | aguardando o farmacêutico | — | — | — |
| `cloridrato-lidocaina` — Formação de sal de fármaco (cloridrato) | acido_base | aguardando o farmacêutico | — | — | — |
| `precipitacao-agcl` — Precipitação do cloreto de prata | precipitacao | aguardando o farmacêutico | — | — | — |
| `zinco-sulfato-cobre` — Deslocamento: zinco reduz o cobre | oxirreducao | aguardando o farmacêutico | — | — | — |
| `permanganato-ferro` — Titulação permanganométrica do ferro(II) | oxirreducao | aguardando o farmacêutico | — | — | — |
| `combustao-metano` — Combustão completa do metano | combustao | aguardando o farmacêutico | — | — | — |
| `decomposicao-peroxido` — Decomposição da água oxigenada | decomposicao | aguardando o farmacêutico | — | — | — |
| `complexo-tetra-amin-cobre` — Formação do complexo tetra-aminocobre(II) | complexacao | aguardando o farmacêutico | — | — | — |
| `esterificacao-fischer` — Esterificação de Fischer | acila | aguardando o farmacêutico | — | — | — |
| `sintese-aas` — Síntese do ácido acetilsalicílico (acetilação do fenol) | acila | aguardando o farmacêutico | — | — | — |
| `sintese-paracetamol` — Síntese do paracetamol (acetilação da amina) | acila | aguardando o farmacêutico | — | — | — |
| `amida-cloreto-acila` — Formação de amida a partir de cloreto de acila | acila | aguardando o farmacêutico | — | — | — |
| `saponificacao-acetato-etila` — Hidrólise básica de éster (saponificação) | hidrolise | aguardando o farmacêutico | — | — | — |
| `hidrolise-aas` — Hidrólise do ácido acetilsalicílico (degradação) | hidrolise | aguardando o farmacêutico | — | — | — |
| `hidrolise-amida` — Hidrólise ácida de amida | hidrolise | aguardando o farmacêutico | — | — | — |
| `sn2-bromometano` — SN2: bromometano e hidróxido | substituicao | aguardando o farmacêutico | — | — | — |
| `sn1-terc-butila` — SN1: brometo de terc-butila e água | substituicao | aguardando o farmacêutico | — | — | — |
| `e2-bromopropano` — Eliminação E2: 2-bromopropano a propeno | eliminacao | aguardando o farmacêutico | — | — | — |
| `desidratacao-etanol` — Desidratação do etanol a eteno | eliminacao | aguardando o farmacêutico | — | — | — |
| `markovnikov-hbr` — Adição de HBr ao propeno (regra de Markovnikov) | adicao | aguardando o farmacêutico | — | — | — |
| `hidrogenacao-eteno` — Hidrogenação catalítica do eteno | adicao | aguardando o farmacêutico | — | — | — |
| `hidratacao-eteno` — Hidratação do eteno | adicao | aguardando o farmacêutico | — | — | — |
| `bromacao-eteno` — Adição de bromo ao eteno | adicao | aguardando o farmacêutico | — | — | — |
| `desidrogenacao-etanol` — Oxidação do etanol a etanal (desidrogenação) | redox_organica | aguardando o farmacêutico | — | — | — |
| `oxidacao-etanal` — Oxidação do etanal a ácido acético | redox_organica | aguardando o farmacêutico | — | — | — |
| `reducao-propanona` — Redução da propanona a propan-2-ol | redox_organica | aguardando o farmacêutico | — | — | — |
| `nitracao-benzeno` — Nitração do benzeno | aromatica | aguardando o farmacêutico | — | — | — |
| `bromacao-benzeno` — Bromação do benzeno | aromatica | aguardando o farmacêutico | — | — | — |
| `friedel-crafts-acilacao` — Acilação de Friedel-Crafts | aromatica | aguardando o farmacêutico | — | — | — |
| `formacao-imina` — Formação de imina (base de Schiff) | carbonila | aguardando o farmacêutico | — | — | — |
| `aldol-etanal` — Adição aldólica do etanal | carbonila | aguardando o farmacêutico | — | — | — |
| `diels-alder` — Reação de Diels-Alder | pericíclica | aguardando o farmacêutico | — | — | — |
| `ciclizacao-glicose` — Ciclização da glicose (formação do hemiacetal) | bioquimica | aguardando o farmacêutico | — | — | — |
| `ligacao-peptidica` — Formação da ligação peptídica (glicina + alanina) | bioquimica | aguardando o farmacêutico | — | — | — |
| `hidrolise-atp` — Hidrólise do ATP | bioquimica | aguardando o farmacêutico | — | — | — |
| `fermentacao-alcoolica` — Fermentação alcoólica (equação global) | bioquimica | aguardando o farmacêutico | — | — | — |
| `respiracao-celular` — Respiração celular (equação global) | bioquimica | aguardando o farmacêutico | — | — | — |
| `saponificacao-triglicerideo` — Saponificação de triglicerídeo (sabão) | bioquimica | aguardando o farmacêutico | — | — | — |
| `sodio-agua` — Sódio metálico com água | oxirreducao | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `sintese-nacl` — Sódio com cloro: formação do cloreto de sódio | oxirreducao | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `calcinacao-calcario` — Calcinação do calcário (decomposição térmica) | decomposicao | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `cal-agua` — Cal virgem com água (óxido básico forma base) | acido_base | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `chuva-acida-so3` — Trióxido de enxofre com água (óxido ácido forma ácido) | acido_base | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `precipitacao-baso4` — Precipitação do sulfato de bário | precipitacao | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `salicilato-metila` — Síntese do salicilato de metila (esterificação) | acila | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `sintese-benzocaina` — Síntese da benzocaína (esterificação do PABA) | acila | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `williamson-eter` — Síntese de éter de Williamson | substituicao | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `reducao-nitrobenzeno` — Redução do nitrobenzeno a anilina | redox_organica | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `hidrolise-nitrila` — Hidrólise ácida de nitrila | hidrolise | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `sulfonacao-benzeno` — Sulfonação do benzeno | aromatica | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `transesterificacao-biodiesel` — Transesterificação de triglicerídeo (biodiesel) | acila | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `combustao-etanol` — Combustão completa do etanol | combustao | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `fermentacao-acetica` — Fermentação acética (vinagre) | bioquimica | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `fotossintese` — Fotossíntese (balanço global) | bioquimica | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
| `inversao-sacarose` — Hidrólise da sacarose (açúcar invertido) | hidrolise | aguardando o farmacêutico | — | — | incluída em 01/12/2026 |
