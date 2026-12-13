# Bulário: registro das buscas de evidência (padrão PRISMA-S)

Data das buscas: 2026-12-12. Saída: `frontend/modulos/bulario/dados/guia/evidencias.json`.

**Isto é uma revisão rápida estruturada feita por IA. Não é uma revisão sistemática: não houve registro, dupla revisão humana nem avaliação formal de todos os estudos.**

## Método comum
- Base: PubMed pela NCBI E-utilities (esearch, esummary, efetch), ordenação por relevância.
- Europe PMC: busca paralela só para contagem de controle (não triada).
- Filtros: publicação de 12/12/2021 a 12/12/2026; `systematic review[pt]` ou `meta-analysis[pt]`; sem filtro de idioma.
- Limite da busca principal: periódicos selecionados (Cochrane, gerais de alto impacto e da área). Isso deixa de fora estudos de outras revistas.
- Triagem: todos os títulos da busca principal e das suplementares. Resumo lido nos incluídos.
- Seleção: 3 a 6 por condição, priorizando relevância para o guia, Cochrane e periódicos de alto nível. A escolha é um julgamento, não um critério reprodutível.
- Texto completo (XML aberto do Europe PMC/PMC): 4 estudos (PMID 35230437, 36593092, 40467090, 36049498). Só neles foram aplicados itens do AMSTAR 2, sem nota global. Suplementos não foram lidos.
- Para PMID 42207501, 35171215, 41203232 e 39565634, o XML aberto não trouxe o corpo do texto; ficaram como "resumo". Cochrane e demais: só o resumo.
- Não usados: Embase, CENTRAL direto, LILACS, literatura cinzenta, busca de citações.

## Fluxo
| Condição | Encontrados | Duplicatas | Triados | Excluídos: escopo | população | protocolo | não priorizado | Incluídos |
|---|---|---|---|---|---|---|---|---|
| Hipertensão | 89 | 0 | 89 | 28 | 18 | 0 | 37 | 6 |
| Dor crônica | 62 | 2 | 60 | 22 | 9 | 0 | 23 | 6 |
| Dislipidemia | 46 | 0 | 46 | 5 | 16 | 1 | 19 | 5 |
| Depressão | 48 | 0 | 48 | 16 | 8 | 0 | 19 | 5 |
| Diabetes tipo 2 | 57 | 0 | 57 | 12 | 9 | 0 | 30 | 6 |
| Doença coronariana | 28 | 0 | 28 | 3 | 6 | 1 | 12 | 6 |
| Asma | 43 | 0 | 43 | 16 | 5 | 0 | 16 | 6 |

## Hipertensão

Busca principal (89 registros)
```
("Hypertension"[Majr] OR hypertension[ti] OR "blood pressure"[ti]) AND ("Antihypertensive Agents"[Mesh] OR "Antihypertensive Agents"[Pharmacological Action] OR antihypertensive*[tiab] OR "blood pressure lowering"[tiab] OR "blood pressure-lowering"[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Hypertension"[ta] OR "J Hypertens"[ta] OR "Circulation"[ta] OR "J Am Coll Cardiol"[ta] OR "Eur Heart J"[ta])
```
Sem o limite de periódicos: 592 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 141 registros
```
TITLE:hypertension AND (TITLE_ABS:antihypertensive OR TITLE_ABS:"blood pressure lowering") AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Incluídos: PMID 40885583 (Lancet 2025; resumo); PMID 42207501 (JAMA 2026; resumo); PMID 40902616 (Lancet 2025; resumo); PMID 35000192 (Cochrane Database Syst Rev 2022; resumo); PMID 41925078 (Cochrane Database Syst Rev 2026; resumo); PMID 41065416 (Cochrane Database Syst Rev 2025; resumo).

## Dor crônica

Busca principal (47 registros)
```
("Chronic Pain"[Mesh] OR "chronic pain"[ti] OR "low back pain"[ti] OR osteoarthritis[ti] OR neuropathic[ti] OR fibromyalgia[ti]) AND ("Analgesics"[Mesh] OR "Analgesics"[Pharmacological Action] OR analgesic*[tiab] OR opioid*[tiab] OR "anti-inflammatory"[tiab] OR antidepressant*[tiab] OR gabapentin*[tiab] OR pregabalin[tiab] OR paracetamol[tiab] OR pharmacological[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Pain"[ta] OR "Ann Rheum Dis"[ta] OR "Lancet Neurol"[ta] OR "Br J Anaesth"[ta] OR "Lancet Rheumatol"[ta])
```
Sem o limite de periódicos: 556 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 278 registros
```
(TITLE:"chronic pain" OR TITLE:"low back pain" OR TITLE:osteoarthritis OR TITLE:neuropathic OR TITLE:fibromyalgia) AND (TITLE_ABS:analgesic OR TITLE_ABS:opioid OR TITLE_ABS:antidepressant OR TITLE_ABS:pharmacological) AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Busca suplementar S1: 2 registros, 2 triados
```
(paracetamol[ti] OR acetaminophen[ti] OR dipyrone[ti] OR metamizole[ti] OR "anti-inflammatory drugs"[ti] OR NSAID*[ti]) AND (osteoarthritis[tiab] OR "low back pain"[tiab] OR "chronic pain"[tiab]) AND (Cochrane Database Syst Rev[ta] OR BMJ[ta] OR Lancet[ta] OR JAMA[ta] OR Ann Intern Med[ta] OR Osteoarthritis Cartilage[ta] OR Ann Rheum Dis[ta] OR Drugs[ta]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp])
```

Busca suplementar S2: 13 registros, 13 triados
```
(paracetamol[ti] OR acetaminophen[ti] OR dipyrone[ti] OR "anti-inflammatory"[ti] OR NSAIDs[ti]) AND (osteoarthritis[ti] OR "low back pain"[ti]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp])
```

Incluídos: PMID 37160297 (Cochrane Database Syst Rev 2023; resumo); PMID 40252663 (Lancet Neurol 2025; resumo); PMID 40058767 (Cochrane Database Syst Rev 2025; resumo); PMID 35817616 (Br J Anaesth 2022; resumo); PMID 36593092 (Br J Sports Med 2023; texto completo); PMID 41548880 (Cochrane Database Syst Rev 2026; resumo).

## Dislipidemia

Busca principal (22 registros)
```
("Dyslipidemias"[Majr] OR dyslipid*[ti] OR hypercholesterol*[ti] OR hypertriglycerid*[ti] OR cholesterol[ti] OR statin*[ti] OR triglyceride*[ti]) AND ("Hypolipidemic Agents"[Mesh] OR "Hypolipidemic Agents"[Pharmacological Action] OR statin*[tiab] OR fibrate*[tiab] OR ezetimibe[tiab] OR PCSK9[tiab] OR "lipid-lowering"[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Circulation"[ta] OR "J Am Coll Cardiol"[ta] OR "Eur Heart J"[ta] OR "JAMA Cardiol"[ta] OR "Lancet Diabetes Endocrinol"[ta])
```
Sem o limite de periódicos: 567 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 227 registros
```
(TITLE:dyslipidemia OR TITLE:cholesterol OR TITLE:statin OR TITLE:hypertriglyceridemia) AND (TITLE_ABS:statin OR TITLE_ABS:"lipid-lowering") AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Busca suplementar S1: 24 registros, 24 triados
```
(fibrate*[ti] OR fenofibrate[ti] OR bezafibrate[ti] OR gemfibrozil[ti] OR pemafibrate[ti] OR hypertriglyceridemia[ti]) AND (cardiovascular[tiab] OR pancreatitis[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp])
```

Incluídos: PMID 35508321 (BMJ 2022; resumo); PMID 35997724 (JAMA 2022; resumo); PMID 36049498 (Lancet 2022; texto completo); PMID 41655587 (Lancet 2026; resumo); PMID 37855457 (Eur J Prev Cardiol 2024; resumo).

## Depressão

Busca principal (48 registros)
```
("Depressive Disorder"[Majr] OR depression[ti] OR depressive[ti]) AND ("Antidepressive Agents"[Mesh] OR "Antidepressive Agents"[Pharmacological Action] OR antidepressant*[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Lancet Psychiatry"[ta] OR "JAMA Psychiatry"[ta] OR "World Psychiatry"[ta] OR "Am J Psychiatry"[ta] OR "Mol Psychiatry"[ta])
```
Sem o limite de periódicos: 748 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 415 registros
```
(TITLE:depression OR TITLE:depressive) AND TITLE_ABS:antidepressant AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Incluídos: PMID 43008763 (Lancet Psychiatry 2026; resumo); PMID 41386898 (Lancet Psychiatry 2026; resumo); PMID 35171215 (JAMA Psychiatry 2022; resumo); PMID 36689750 (Ann Intern Med 2023; resumo); PMID 42090141 (JAMA Psychiatry 2026; resumo).

## Diabetes tipo 2

Busca principal (57 registros)
```
("Diabetes Mellitus, Type 2"[Majr] OR "type 2 diabetes"[ti]) AND ("Hypoglycemic Agents"[Mesh] OR "Hypoglycemic Agents"[Pharmacological Action] OR metformin[tiab] OR SGLT2[tiab] OR "GLP-1"[tiab] OR sulfonylurea*[tiab] OR insulin*[ti] OR "glucose-lowering"[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Lancet Diabetes Endocrinol"[ta] OR "Diabetes Care"[ta] OR "Diabetologia"[ta])
```
Sem o limite de periódicos: 1498 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 717 registros
```
TITLE:"type 2 diabetes" AND (TITLE_ABS:metformin OR TITLE_ABS:SGLT2 OR TITLE_ABS:"GLP-1" OR TITLE_ABS:insulin OR TITLE_ABS:"glucose-lowering") AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Incluídos: PMID 40813122 (BMJ 2025; resumo); PMID 38639549 (Ann Intern Med 2024; resumo); PMID 39608381 (Lancet Diabetes Endocrinol 2025; resumo); PMID 38768620 (Lancet Diabetes Endocrinol 2024; resumo); PMID 41203232 (JAMA 2026; resumo); PMID 41436667 (Diabetologia 2026; resumo).

## Doença coronariana

Busca principal (27 registros)
```
("Coronary Disease"[Majr] OR "coronary artery disease"[ti] OR "coronary heart disease"[ti] OR "coronary syndrome*"[ti] OR angina[ti] OR "secondary prevention"[ti] OR "myocardial infarction"[ti]) AND (aspirin[tiab] OR antiplatelet[tiab] OR clopidogrel[tiab] OR statin*[tiab] OR "lipid-lowering"[tiab] OR "beta-blocker*"[tiab] OR colchicine[tiab] OR antianginal[tiab] OR rivaroxaban[tiab] OR "Platelet Aggregation Inhibitors"[Mesh] OR "Adrenergic beta-Antagonists"[Mesh]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Circulation"[ta] OR "J Am Coll Cardiol"[ta] OR "Eur Heart J"[ta] OR "JAMA Cardiol"[ta] OR "Heart"[ta])
```
Sem o limite de periódicos: 384 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 307 registros
```
(TITLE:"coronary" OR TITLE:"myocardial infarction") AND (TITLE_ABS:aspirin OR TITLE_ABS:antiplatelet OR TITLE_ABS:statin OR TITLE_ABS:"beta-blocker" OR TITLE_ABS:colchicine) AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Cruzamento: 1 estudo (PMID 39565634) veio da busca principal de dislipidemia.

Incluídos: PMID 41211954 (N Engl J Med 2026; resumo); PMID 40897190 (Lancet 2025; resumo); PMID 40902613 (Lancet 2025; resumo); PMID 40467090 (BMJ 2025; texto completo); PMID 41224205 (Cochrane Database Syst Rev 2025; resumo); PMID 39565634 (JAMA Cardiol 2025; resumo).

## Asma

Busca principal (43 registros)
```
("Asthma"[Majr] OR asthma*[ti]) AND ("Anti-Asthmatic Agents"[Mesh] OR "Anti-Asthmatic Agents"[Pharmacological Action] OR corticosteroid*[tiab] OR formoterol[tiab] OR "beta-agonist*"[tiab] OR biologic*[tiab] OR tiotropium[tiab] OR montelukast[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2021/12/12"[dp] : "2026/12/12"[dp]) AND ("Cochrane Database Syst Rev"[ta] OR "Lancet"[ta] OR "BMJ"[ta] OR "JAMA"[ta] OR "JAMA Intern Med"[ta] OR "JAMA Netw Open"[ta] OR "Ann Intern Med"[ta] OR "N Engl J Med"[ta] OR "PLoS Med"[ta] OR "Lancet Respir Med"[ta] OR "Eur Respir J"[ta] OR "Thorax"[ta] OR "Am J Respir Crit Care Med"[ta] OR "J Allergy Clin Immunol Pract"[ta])
```
Sem o limite de periódicos: 281 registros (só contagem). String: a principal sem o último bloco `[ta]`.

Europe PMC (só contagem): 78 registros
```
TITLE:asthma AND (TITLE_ABS:corticosteroid OR TITLE_ABS:formoterol OR TITLE_ABS:biologic) AND (PUB_TYPE:"systematic review" OR PUB_TYPE:"meta-analysis") AND (FIRST_PDATE:[2021-12-12 TO 2026-12-12])
```

Incluídos: PMID 39465893 (JAMA 2025; resumo); PMID 35230437 (JAMA Netw Open 2022; texto completo); PMID 37602534 (Cochrane Database Syst Rev 2023; resumo); PMID 35838542 (Cochrane Database Syst Rev 2022; resumo); PMID 37945034 (Eur Respir J 2023; resumo); PMID 36161875 (Cochrane Database Syst Rev 2022; resumo).

## Divergências com os protocolos
Marcadas com ⚠ no campo `limites`:
- Hipertensão, PMID 40902616: Diverge: o protocolo usa meta abaixo de 140/90 (130/80 se tolerado e menos de 65 anos). Maioria dos participantes asiáticos (82,6%). Análise pós-hoc.
- Hipertensão, PMID 41925078: Diverge em parte: o protocolo indica iniciar remédio no grau 1 (um no baixo risco, dois no risco moderado ou alto).
- Dor crônica, PMID 37160297: Diverge: o protocolo cita tricíclicos como adjuvantes e a duloxetina não foi incorporada ao SUS. Há pouca evidência de longo prazo.
- Dor crônica, PMID 40058767: Diverge em parte: o protocolo diz que antidepressivos não superaram o placebo na dor lombar sem componente neuropático.
- Dislipidemia, PMID 35508321: Diverge: o protocolo não preconiza ezetimiba, evolocumabe nem alirocumabe.
- Depressão, PMID 43008763: Diverge em parte: o protocolo põe a fluoxetina como exemplo de primeira linha. 54% dos estudos da análise principal tinham alto risco de viés. Há errata publicada (não lida).
- Depressão, PMID 41386898: Diverge: o protocolo cita retirada em cerca de 4 semanas. Inclui também transtornos de ansiedade; maioria de pessoas brancas.
- Diabetes tipo 2, PMID 40813122: Diverge em parte: o protocolo limita a dapagliflozina a grupos de alto risco e não inclui agonistas de GLP-1 nas etapas.
- Doença coronariana, PMID 41211954: Os protocolos citam pós-infarto como indicação de betabloqueador (ver hipertensão) sem separar pela fração de ejeção. Não avalia o uso para angina.
- Doença coronariana, PMID 40902613: Diverge: o protocolo põe o AAS como primeira escolha e o clopidogrel como alternativa.
- Doença coronariana, PMID 40467090: Diverge do AAS como padrão. Sangramento variou muito entre estudos; sem dados de prasugrel; muitos autores com vínculos com a indústria. Pode repetir ensaios do estudo anterior (não conferido).
- Asma, PMID 39465893: Diverge em parte: o regime alternativo do protocolo usa salbutamol ou fenoterol sozinhos no alívio, com manutenção.
- Asma, PMID 37945034: Diverge em parte: na etapa 3 (6 a 11 anos) o protocolo aceita LABA com dose baixa. Dados individuais só de 29 dos ensaios.

Divergência não significa que o protocolo esteja errado. Pede revisão humana (farmacêutica/clínica) antes de publicar.

## Condições acrescentadas em 13/12/2026

| Condição | Encontrados | Triados | Incluídos | Estratégia |
|---|---|---|---|---|
| dpoc | 428 | 24 | 6 | `pulmonary rehabilitation[ti] AND COPD AND Cochrane Database Syst Rev[ta] AND 2015:2026[dp] / (COPD OR "obstructive pulmonary disease"[ti]) AND (LABA OR LAMA OR "triple therapy"[ti]) AND (meta-analysis[pt] OR "systematic review"[pt]) AND Cochrane Database Syst Rev[ta] AND 2018:2026[dp] / COPD[ti] AND smoking cessation[ti] AND Cochrane Database Syst Rev[ta] / COPD[ti] AND (exacerbation[ti]) AND (corticosteroids[ti] OR antibiotics[ti]) AND Cochrane Database Syst Rev[ta] AND 2014:2026[dp] / COPD[ti] AND (oxygen[ti] OR vaccine*[ti] OR self-management[ti]) AND Cochrane Database Syst Rev[ta] AND 2017:2026[dp] / smoking cessation for people with chronic obstructive pulmonary disease[ti]` |
| insuficiencia-cardiaca | 341 | 31 | 6 | `heart failure[ti] AND Cochrane Database Syst Rev[ta] AND (exercise OR "cardiac rehabilitation")[ti] AND 2019:2026[dp] / "SGLT2 inhibitors in patients with heart failure"[ti] AND meta-analysis[ti] / DAPA-HF OR "Dapagliflozin in Patients with Heart Failure and Reduced Ejection Fraction"[ti] / mineralocorticoid receptor antagonists[ti] AND heart failure[ti] AND meta-analysis[ti] AND 2024:2026[dp] / beta-blockers[ti] AND heart failure[ti] AND Kotecha D[au] AND meta-analysis / (digoxin OR digitalis)[ti] AND heart failure[ti] AND meta-analysis[ti] AND 2024:2026[dp] / comparative effectiveness[ti] AND heart failure[ti] AND Tromp J[au] AND 2022[dp] / Tromp[au] AND "reduced ejection fraction"[ti] AND network meta-analysis` |
| doenca-renal-cronica | 48 | 48 | 6 | `("Renal Insufficiency, Chronic"[Majr] OR "chronic kidney disease"[ti]) AND (progression[tiab] OR "kidney failure"[tiab]) AND (systematic review[pt] OR meta-analysis[pt]) AND ("2019/01/01"[dp] : "2026/12/13"[dp]) AND (SGLT2[ti] OR "sodium-glucose"[ti] OR "renin-angiotensin"[ti] OR angiotensin[ti] OR mineralocorticoid[ti] OR finerenone[ti] OR "low protein"[ti] OR GLP-1[ti] OR "glucagon-like"[ti])` |
| osteoporose | 105 | 105 | 6 | `("Osteoporosis"[Majr] OR osteoporosis[ti]) AND fractur*[tiab] AND (systematic review[pt] OR meta-analysis[pt]) AND ("2019/01/01"[dp] : "2026/12/13"[dp]) AND (bisphosphonate*[ti] OR alendronate[ti] OR zoledron*[ti] OR denosumab[ti] OR romosozumab[ti] OR anabolic[ti] OR exercise[ti] OR "vitamin D"[ti] OR calcium[ti] OR pharmacological[ti])` |
| artrite-reumatoide | 295 | 100 | 6 | `"rheumatoid arthritis"[Title] AND (systematic[sb] OR meta-analysis[pt]) AND (methotrexate[ti] OR biologic*[ti] OR exercise[ti] OR glucocorticoid*[ti] OR tapering[ti] OR down-titration[ti] OR DMARDs[ti] OR "disease-modifying"[ti]) AND 2016:2026[dp]` |
| obesidade | 245 | 100 | 6 | `(obesity[ti] OR overweight[ti] OR "weight loss"[ti]) AND (systematic[sb] OR meta-analysis[pt]) AND adults AND (diet[ti] OR behavioural[ti] OR behavioral[ti] OR semaglutide[ti] OR tirzepatide[ti] OR pharmacotherapy[ti] OR bariatric[ti]) AND 2014:2026[dp]` |
| tabagismo | 53 | 53 | 6 | `"Cochrane Database Syst Rev"[jour] AND "smoking cessation"[ti] AND 2019:2026[dp]` |
| epilepsia | 70 | 70 | 6 | `"Cochrane Database Syst Rev"[jour] AND (epilepsy[ti] OR seizures[ti] OR antiepileptic[ti] OR antiseizure[ti]) AND 2019:2026[dp]` |
