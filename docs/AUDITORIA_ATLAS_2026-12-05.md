# Auditoria do Atlas: contagens e números exibidos (05/12/2026)

Referências de conferência:
- Gray's Anatomy, 42ª ed.;
- Moore, Clinically Oriented Anatomy, 8ª ed.;
- Terminologia Anatomica, 2ª ed. (FIPAT 2019);
- Guyton & Hall, 14ª ed.;
- Junqueira, 13ª ed.;
- artigos citados em cada item.

Testes automáticos:
- `frontend/scripts/atlas-ossos.test.mjs` (esqueleto);
- `atlas-receptoma`, `atlas-celular` e `atlas-ponte` (dados novos).

## 1. Esqueleto: 206 ossos

O script `tools/atlas-content/auditoria-ossos.mjs` confere o 3D (`generated/structures.json`) osso por osso contra o cânone do adulto.

| Grupo | Esperado | No 3D |
|---|---|---|
| Crânio (8 neurocrânio + 14 viscerocrânio) | 22 | 22 ✔ |
| Ossículos da audição | 6 | 6 ✔ |
| Hioide | 1 | 1 ✔ |
| Coluna (7 C, 12 T, 5 L, sacro, cóccix) | 26 | 26 ✔ |
| Tórax (24 costelas + esterno) | 25 | 25 ✔ (o esterno vem em 3 peças: manúbrio, corpo, xifoide) |
| Membros superiores | 64 | 64 ✔ |
| Membros inferiores | 62 | 62 ✔ |
| **Total** | **206** (axial 80, apendicular 126) | **206** ✔ |

Os textos das fichas "80 ossos formando o eixo central" e "126 ossos dos membros" batem com a contagem.

No sistema esquelético, além dos 206, estão:
- sesamoides do pé;
- cartilagens costais, nasais e da laringe (aritenoide, corniculada e cricoide);
- 28 dentes;
- seios e células aéreas do etmoide, frontal e esfenoide.

A cartilagem tireoide e a epiglote estão no sistema respiratório.

**Lacuna:** a dentição tem 28 dentes; faltam os 4 terceiros molares (adulto: 32). A busca de modelos está na linha de modelos 3D.

## 2. Números nas fichas

| Ficha | Afirmação | Veredito |
|---|---|---|
| Esôfago | tubo de 25 cm | ✔ Gray's: cerca de 25 cm |
| Intestino delgado | absorção em ~30 m² | ✔ Helander & Fändriks, Scand J Gastroenterol 2014;49:681 (mucosa total ~32 m², a maior parte no delgado) |
| Pulmões | área alveolar ~100 m² | ⚠ as fontes variam de ~70 m² (Guyton) a ~130 m² (Weibel, morfometria). Sugestão: "cerca de 70 a 130 m², conforme o método de medida" |
| Rins | 180 L/dia de plasma filtrado | ✔ TFG ~125 mL/min ≈ 180 L/dia (Guyton) |
| Músculos esqueléticos | mais de 600 músculos | ✔ Gray's; o número exato depende de como se contam as partes |
| Esqueleto axial e apendicular | 80 e 126 ossos | ✔ seção 1 |

As 215 fichas ainda não foram revisadas: 143 foram geradas automaticamente e 72 vieram da versão antiga. A conferência texto a texto segue por onda, com o agente `atlas-revisor-editorial`. Ele produz a lista de correções, e a aprovação final é do conselho.

## 3. Dados novos (receptoma, atlas celular, estruturas, ponte)

**Fontes.** Cada valor tem fonte e licença lidas na própria fonte:
- UniProt e HPA: CC BY 4.0;
- PDB: CC0;
- Cell Ontology: CC BY 4.0;
- Uberon: CC BY 3.0;
- ChEMBL: CC BY-SA, em arquivo separado.

**Ligações a ontologias.** Os ids de Cell Ontology e Uberon só entram por nome exato ou por mapa conferido no rótulo do `cl.obo`. Dois erros de ligação automática foram achados e corrigidos.

**Espécie.** Termos de outras espécies (camundongo, nematoides) ficam fora do atlas celular.

**Ligantes.** O filtro tira aditivos de cristalização (tampões, detergentes e lipídios de membrana), para que eles não apareçam como "substâncias que agem no receptor".

**Casos de conferência:**
- AAS → COX-1 e COX-2 (inibidor); a COX-1 aparece nas plaquetas ✔.
- Paracetamol → COX-1, COX-2, FAAH e TRPV1 (mecanismos do ChEMBL) ✔.
- Bromocriptina → receptor D2 (agonista) → lactotrofos e tireotrofos da hipófise ✔.

**Limite.** O HPA mede cerca de 150 tipos celulares. Muitas células do atlas celular ainda não têm receptores ligados. O CELLxGENE e as tabelas ASCT+B ampliam isso quando os domínios forem liberados.

## 4. O que fica no CI

- A contagem de 206 ossos quebra o teste se uma nova exportação do 3D perder ou duplicar um osso.
- Todo item na tela tem nome em PT (teste do atlas celular e da ponte).
- Todo `sid` do mapa tecido → 3D existe no `structures.json`.
- O ChEMBL nunca entra no arquivo aberto da ponte.

## 5. Revisão geral depois da troca das peças NC e dos órgãos novos

**O 3D agora.** São 3.182 estruturas:
- Z-Anatomy (CC BY-SA 4.0): 2.455;
- HRA (CC BY 4.0): 429;
- encéfalo do Allen Institute no HRA (CC BY 4.0): 282;
- modelos esquemáticos da LAIFT: 12 (16 registros, porque os terceiros molares aparecem no esquelético e no digestório).

Por sistema:

| Sistema | Estruturas |
|---|---:|
| Articular | 413 |
| Cardiovascular | 703 |
| Digestório | 125 |
| Respiratório | 66 |
| Endócrino | 10 |
| Esquelético | 280 |
| Linfático | 170 |
| Muscular | 683 |
| Nervoso | 499 |
| Reprodutor | 67 |
| Urinário | 159 |
| Tegumentar | 7 |

Todas têm nome em PT. Os 206 ossos continuam 206/206.

**Saíram, por licença** (`tools/atlas-pipeline/exclusoes-licenca.json`; um teste impede a volta):
- rim e pelve renal (CC BY-NC 4.0);
- cóclea e vestíbulo (CC BY-NC-SA 4.0);
- 174 partes do cérebro e da medula sem licença informada.

**Substitutos:**
- Rim, pelve renal e ureter: HRA, masculino e feminino.
- Encéfalo: Allen.
- Medula espinal: HRA, em 30 segmentos.
- Quiz, compostos, trilhas, fichas, cenários e processos foram trocados para os equivalentes. A tabela fica em `tools/atlas-content/cerebro-allen.json`; os sulcos vão para o giro vizinho.
- As fichas da medula que tratam de tratos e núcleos ficam com o sid antigo e aparecem na lista "sem 3D".
- Cóclea e vestíbulo não têm alternativa aberta; as fichas continuam na lista "sem 3D".

**Entraram:**
- 654 vasos (aorta, carótidas, cavas, artérias e veias dos membros e das vísceras). No Z-Anatomy são curvas com espessura, e o exportador só levava malhas.
- Esôfago (também curva).
- Medula espinal (HRA).
- Modelos esquemáticos, marcados na ficha: terceiros molares, paratireoides, testículos e epidídimos.

**Defeitos achados e corrigidos na revisão:**
1. **Encéfalo do Allen na altura da pelve.** O app só alinhava os sids `za:vh-*`. O modelo também vinha espelhado: em 141 de 141 pares, o "esquerdo" ficava à direita do corpo.
   - Correção: deslocamento próprio, medido pelo mesencéfalo e pelo bulbo do Z-Anatomy. O lado é trocado no pipeline.
   - Conferido no navegador: o tálamo do Allen ficou a 0,5 cm do tálamo antigo.
2. **Órgãos femininos do HRA cerca de 9 cm para trás e 4 cm abaixo.**
   - Correção: deslocamento medido com coração, fígado, rim e pâncreas (`js/engine/hra-offsets.js`).
3. **Um único arquivo do HRA por sistema, e só quando alguém selecionava uma estrutura dele.** Com o rim e o cérebro retirados, o corpo padrão ficaria sem esses órgãos.
   - Correção: os órgãos do HRA que substituem peças ou preenchem lacunas carregam junto com o sistema, um arquivo por órgão.
   - Órgãos de um sexo só não aparecem no corpo do outro sexo.
4. **`structures.boot.json` parado em 2.427 estruturas.** Nenhum órgão do HRA chegava à busca nem às fichas.
   - Correção: o arquivo agora é gerado sempre a partir de `structures.json` (em `names-pt.mjs`).
5. **Exportação seguia com sistemas faltando.** Uma exceção no Blender saía com código 0, e o robô commitou sem os sistemas endócrino, linfático e reprodutor.
   - Correção: `--python-exit-code 1`.
6. **Pontos de ancoragem errados.** Os processos de ciclo menstrual e espermatogênese usavam pontos aproximados na bexiga e na sínfise púbica.
   - Correção: agora apontam para útero, ovário e testículo.

**Para a revisão humana:**
- Nomes do lote 23: 429 vasos e segmentos medulares, traduzidos automaticamente e marcados como tradução assistida.
- Escolha dos equivalentes no Allen para sulcos sem par (`cerebro-allen.json`).
- Medidas dos modelos esquemáticos.

**Limites:**
- O tronco encefálico e o cerebelo aparecem nas duas fontes: Z-Anatomy, com licença aberta, e Allen. Eles ficam sobrepostos.
- O `body.glb` (modelo de reserva) segue sem origem documentada.

**Verificação:**
- 2.937 testes unitários;
- testes do pipeline;
- `atlas:validate`;
- todos os e2e do Atlas;
- e2e novo `atlas-orgaos` (posições e lado dos órgãos novos);
- capturas em `docs/atlas-orgaos/capturas` e `docs/atlas-ponte/capturas`.
