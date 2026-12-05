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
