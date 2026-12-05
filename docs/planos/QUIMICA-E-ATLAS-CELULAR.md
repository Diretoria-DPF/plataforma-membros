# Plano: reações químicas detalhadas no Laboratório e o caminho para o Atlas celular

**Proposta de 01/12/2026, para decisão do dono.** Nada aqui foi construído ainda. As decisões abertas estão na seção 7.

## 1. O pedido, em uma frase
Mostrar cada reação como um **processo que acontece**: a estrutura de cada molécula, os **grupos funcionais** separados e
nomeados, o **nome IUPAC** de cada estrutura em português e cada etapa da transformação. Depois, levar esse mesmo
nível de detalhe ao **Atlas**: do corpo aos tecidos, às células, às organelas e às interações entre elas.

## 2. O que já existe (conferido no código em 01/12)
| Peça | Onde | O que faz hoje | O que falta |
|---|---|---|---|
| Bancada | `laboratorio/js/lab-quimica.js`, `lab-motor-*.js` | Balanço de equações, quantidades em mmol, pH, temperatura, tempo de reação | Não mostra **o que muda na molécula** |
| Banco de sínteses | `laboratorio/data/sinteses-database.js` | **110 sínteses** (34 ativas, 76 marcadas como indisponíveis) com equação, reagentes, condições, rendimento, perigos | Nenhuma tem SMILES por espécie, **etapas** ou mecanismo |
| Card 2D | `script.js` (`desenharEstruturaSmiles`) | Desenha a estrutura com o SmilesDrawer ou mostra a imagem do PubChem/CACTUS | Não destaca átomos nem grupos |
| Visualizador 3D | 3Dmol (vendorizado) | Conformação 3D da espécie selecionada | Mostra só uma molécula por vez, sem "antes → depois" |
| Estúdio | `laboratorio/studio/` (OpenChemLib + RDKit) | Descritores, SMARTS, alertas estruturais, bioisosterismo (já "analisa grupos funcionais" para gerar análogos) | Os grupos não aparecem **nomeados e destacados** para o aluno |
| Nome IUPAC | `lab-apis.js` | Busca no PubChem (ou pelo proxy da Worker) e mostra em inglês | Não existe em português; depende de rede |
| Atlas 3D | `anatomia-3d/` | Órgãos e estruturas (Z-Anatomy, HRA), fichas por estrutura | Para no nível do órgão |
| Lâminas e célula | `laminas/` | 8 lâminas e 13 organelas desenhadas em 2D | Sem ligação com o Atlas nem com processos |

## 3. Etapa Q — reações como processo (Laboratório)
**Q1. Grupos funcionais nomeados e destacados.** Uma tabela própria de cerca de 40 grupos (álcool, fenol, ácido
carboxílico, éster, amida, amina primária/secundária/terciária, cetona, aldeído, éter, haleto, nitro, sulfonamida,
anel aromático…), cada um com um padrão SMARTS e o nome em português. O RDKit, que já está no Estúdio, encontra os
átomos de cada grupo (`get_substruct_match`) e desenha a molécula com os grupos destacados em cores
(`get_svg_with_highlights`). Referência do método: algoritmo de Ertl, que tem implementação aberta no RDKit
([IFG/EFGs](https://pmc.ncbi.nlm.nih.gov/articles/PMC6549326)). Entrega: um painel "Grupos funcionais" no card da
espécie, com legenda de cores e uma frase curta por grupo.

**Q2. Nome IUPAC em português.** Não há ferramenta aberta confiável que gere nome IUPAC a partir da estrutura
([STOUT](https://pmc.ncbi.nlm.nih.gov/articles/PMC8077691) é um modelo estatístico que pode errar; Openclatura e
NISPO ainda precisam ter a licença conferida). Proposta:
- os nomes das espécies do banco são **escritos e revisados uma vez**, em português, segundo as recomendações da IUPAC
  na tradução da Sociedade Portuguesa de Química e a nomenclatura usual no Brasil, e ficam guardados nos dados;
- cada nome é conferido automaticamente pelo [OPSIN](https://github.com/dan2097/opsin) (licença MIT), que converte
  nome → estrutura: se a estrutura do nome não bater com o SMILES guardado, o teste falha. O OPSIN entende os nomes em
  inglês, então cada espécie guarda os dois (o inglês só para a conferência);
- molécula fora do banco: mostra o nome do PubChem com o aviso "nome em inglês".

**Q3. Etapas da reação ("o processo em mudança").** Cada síntese ganha um campo `etapas`, com, por etapa:
estruturas antes e depois (SMILES), ligações quebradas e formadas, o grupo funcional que muda (ex.: "fenol → éster"),
as condições e uma explicação curta. Na tela: uma faixa de etapas com "anterior / próxima / reproduzir", as estruturas
lado a lado com os átomos que mudam destacados, e o 3D da espécie da etapa. A ideia de mapear os átomos entre reagentes
e produtos é a mesma do [Rhea](https://rhea-db.org/help/license-disclaimer) (CC BY 4.0), que pode servir de fonte
para as reações bioquímicas.
**Piloto:** 5 sínteses ativas, entre elas o ácido acetilsalicílico (acetilação do ácido salicílico) e o paracetamol,
mais uma esterificação, uma neutralização e uma saponificação.

**Q4. Painel do processo ("tudo acontecendo").** Uma linha do tempo única da bancada: quantidade de cada espécie,
temperatura, pH e a etapa em curso, com os grupos funcionais aparecendo e sumindo conforme a reação avança. Usa o
estado que o motor já calcula (`sys.especies`, `sys.temp`, relógio), sem mudar a física.

**Revisão:** todo conteúdo químico novo entra como rascunho interno até a revisão do farmacêutico ou docente, como os
demais conteúdos.

## 4. Etapa C — Atlas celular (depois da Q)
**C1. Mapa em níveis.** *(Feito em 02/12/2026: aba "Mapa do corpo" no módulo Lâminas e célula, com 8 sistemas, 14 órgãos, 16 tecidos e 26 tipos celulares, ligados às fotos das lâminas, à árvore das células do sangue, à célula interativa e às áreas do Microscópio; dados em `frontend/modulos/laminas/mapa-dados.js`, conferidos com Junqueira. Ligar ao Atlas 3D e às tabelas ASCT+B fica para uma próxima etapa.)* Corpo → sistema → órgão → tecido → tipo celular → organela → moléculas e processos. A espinha
dorsal pode vir das tabelas **ASCT+B** do Human Reference Atlas (HuBMAP), que ligam cada órgão às suas estruturas e
tipos celulares. Os objetos 3D do HRA são CC BY 4.0 segundo a
[biblioteca CCF](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html); o Atlas já usa
modelos do HRA. Ontologias de apoio: Uberon (anatomia), Cell Ontology (tipos celulares) e Gene Ontology
(componentes celulares); as licenças de cada uma serão conferidas antes do uso.

**C2. Célula por dentro.** As 13 organelas já desenhadas no módulo Lâminas viram a base de uma célula interativa
ligada ao Atlas: tocar num tecido abre os tipos celulares; tocar num tipo celular abre a célula com as organelas daquele
tipo (ex.: o eritrócito sem núcleo, o hepatócito rico em retículo e mitocôndrias). Modelos 3D próprios, desenhados aqui,
como nas lâminas, para não depender de licenças de terceiros.

**C3. Tecidos.** As lâminas 2D ganham ligação com o órgão no Atlas. Imagens reais só de fontes abertas: o
[Human Protein Atlas](https://www.proteinatlas.org/about/licence) é CC BY 4.0 (exige crédito; conferido no texto da página em
01/12/2026, que corrige a leitura anterior de CC BY-SA), e há atlas brasileiros abertos, como o
[Atlas digital de Biologia celular e tecidual da UFRGS](https://www.professor.ufrgs.br/tatianamontanari/files/livroatlasbiocel.pdf)
e a [Histologia Interativa da UNIFAL](https://www.unifal-mg.edu.br/comunicacao/print/8433), cujas licenças serão conferidas antes de qualquer uso.

**C4. Interações e processos.** Ligar organelas e tipos celulares aos processos (respiração celular, síntese proteica,
hematopoese, coagulação…) com fontes abertas: Rhea (reações, CC BY 4.0), UniProt (proteínas, CC BY 4.0, conforme a
tabela de licenças do HPA) e Reactome (vias; as fontes divergem entre CC BY 3.0, CC BY 4.0 e CC0, a confirmar).

**C5. Sangue (hematologia) como primeiro sistema completo**, por ter células bem definidas e um acervo forte no seu
Drive: da medula às células maduras, com morfologia, função e valores de referência.

## 5. Uso do acervo do Google Drive
O acervo está organizado por área. Os títulos encontrados incluem:
- **Fisiologia e bioquímica:** Guyton & Hall, Silverthorn, Margarida Aires, Costanzo, Lehninger;
- **Biologia celular:** Alberts, *Biologia Molecular da Célula*;
- **Histologia:** Junqueira, Gartner;
- **Anatomia:** Netter (para colorir), Moore (embriologia), livros de anatomia humana;
- **Hematologia:** Zago, Hoffbrand & Moss, Verrastro, *Hematologia Laboratorial* (Silva e cols.);
- **Química orgânica:** Solomons;
- **Microbiologia:** Tortora.

**Como usar:** os livros servem como **referência de conferência e de citação** (autor, edição, capítulo e página) de cada
ficha e de cada etapa de reação. O texto da plataforma é sempre escrito aqui, em linguagem própria, sem copiar
trechos, tabelas nem figuras dos livros, que têm direitos autorais. Alguns arquivos do acervo parecem cópias não
oficiais (ex.: um nome de arquivo com "www.meulivro.mobi"); para citar, vale a edição oficial.

**Leitura:** os PDFs são grandes (até 500 MB); a leitura será por capítulo, no momento de escrever cada lote de
conteúdo, e não de uma vez.

## 6. Idioma
Todo texto novo nasce em português. Para a troca de idioma futura, os textos ficam separados do código (um objeto de
textos por módulo, com a chave `pt`), sem traduzir nada agora. Nomes IUPAC guardam também a forma em inglês, que já é
a internacional.

## 7. Decisões do dono
1. **Ordem:** começar pela Etapa Q (Laboratório) e só depois a C (Atlas celular)?
2. **Piloto da Q3:** quais 5 sínteses? Sugestão: ácido acetilsalicílico, paracetamol, uma esterificação, uma
   neutralização e uma saponificação.
3. **Nomes em português:** quem revisa (farmacêutico ou docente de química)?
4. **Imagens do Human Protein Atlas** (CC BY 4.0, corrigido em 01/12; antes registrado como CC BY-SA): aceitar com crédito,
   ou usar só desenhos próprios?
5. **Primeiro sistema do Atlas celular:** sangue (sugestão) ou outro?

## 8. Fontes consultadas (01/12/2026)
- [Human Protein Atlas — licença](https://www.proteinatlas.org/about/licence) e [seção subcelular](https://www.proteinatlas.org/cell)
- [HuBMAP CCF 3D Reference Object Library](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html) e [artigo do HRA (Nature Methods, 2025)](https://pubmed.ncbi.nlm.nih.gov/40082611/)
- [Allen Cell Explorer](https://www.allencell.org/about-us.html) (licença dos modelos não confirmada)
- [Rhea — licença](https://rhea-db.org/help/license-disclaimer); [Reactome — licença](https://reactome.org/pages/about/license-agreement/)
- [Grupos funcionais (Ertl) no RDKit](https://pmc.ncbi.nlm.nih.gov/articles/PMC6549326); [OPSIN](https://github.com/dan2097/opsin); [STOUT](https://pmc.ncbi.nlm.nih.gov/articles/PMC8077691)
- [Atlas de Biologia celular e tecidual (UFRGS)](https://www.professor.ufrgs.br/tatianamontanari/files/livroatlasbiocel.pdf); [Histologia Interativa (UNIFAL)](https://www.unifal-mg.edu.br/comunicacao/print/8433)
