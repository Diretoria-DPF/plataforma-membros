# Conferência de doses 2A (segunda leitura): DPOC, insuficiência cardíaca, doença renal crônica, osteoporose

Data: 13/12/2026. Feita por IA, sem revisão farmacêutica humana. Não é revisão sistemática.

**45 entradas: 44 conferem, 1 completada, 0 não verificáveis.**

"Confere" quer dizer igual à fonte citada. Não quer dizer que a fonte está certa ou atual.

## ⚠ Atenção do dono

1. **Hidrocortisona na DPOC**: o PCDT escreve 200 mg a cada 6 horas (800 mg/dia). O JSON copia certo. Pela equivalência usual (20 mg de hidrocortisona para 5 mg de prednisona), isso é cerca de cinco vezes os 40 mg/dia de prednisona. A equivalência foi vista só em resumo de busca ([PMC6293474, tabela 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC6293474/table/T2)), não no texto. Campo marcado `conferir: true`, com aviso em lacunas. Levar a um farmacêutico antes de publicar.
2. **Espironolactona na doença renal**: o PCDT indica nos estágios 1 a 4 e, na lista de contraindicações, cita diminuição significativa da função renal. Registrado em lacunas.
3. **Digoxina**: a dose confere com o Quadro 5. A seção 6.2.9 do PCDT escreve a unidade errada (pg/mL). Segue `conferir: true`.

## Fontes abertas

PDFs oficiais baixados do site da Conitec em 13/12/2026. Lido o texto extraído, só nas partes de tratamento e doses. Não foram lidas figuras. Não foi procurada versão mais nova nem errata.

| Condição | Documento | Onde está a dose |
|---|---|---|
| DPOC | Portaria Conjunta nº 29, de 27/11/2025 | Quadro 6 |
| Insuficiência cardíaca | Portaria Conjunta nº 10, de 13/09/2024 | Quadro 5, seções 6.2.x |
| Doença renal crônica | Portaria Conjunta nº 11, de 16/09/2024 | Item 6.2.6 e Quadro 4 |
| Osteoporose | Portaria Conjunta nº 22, de 22/10/2025 | Itens 7.2.1 e 7.2.8 |

## DPOC (15 conferem)

| Medicamento | Resultado | Observação |
|---|---|---|
| Salbutamol aerossol | Confere | 200 a 400 mcg |
| Fenoterol aerossol | Confere | 100 a 200 mcg |
| Ipratrópio aerossol | Confere | 40 mcg, 3 a 4 vezes; máximo 240 mcg |
| Formoterol | Confere | 12 a 24 mcg, 2 vezes; máximo 48 mcg |
| Umeclidínio + vilanterol (grupo B) | Confere | 62,5 + 25 mcg |
| Umeclidínio + vilanterol (grupo E) | Confere | 62,5 + 25 mcg |
| Tiotrópio + olodaterol | Confere | 5 + 5 mcg |
| Beclometasona + formoterol + glicopirrônio | Confere | 2 inalações, 2 vezes |
| Fluticasona + umeclidínio + vilanterol | Confere | 1 vez ao dia |
| Budesonida (tripla aberta) | Confere | 400 a 800 mcg |
| Beclometasona (tripla aberta) | Confere | 400 mcg, 2 vezes |
| Prednisona ou prednisolona | Confere | 40 mg por 5 dias |
| Hidrocortisona IV | Confere | Ver atenção 1. `conferir` passou a verdadeiro |
| Salbutamol nebulização | Confere | 2,5 mg |
| Ipratrópio nebulização | Confere | 0,25 a 0,5 mg |

## Insuficiência cardíaca (13 conferem)

| Medicamento | Resultado | Observação |
|---|---|---|
| Enalapril | Confere | 2,5 mg; alvo 10 a 20 mg, 2 vezes |
| Captopril | Confere | 6,25 mg; alvo 50 mg, 3 vezes |
| Losartana | Confere | 25 mg; alvo 150 mg/dia |
| Carvedilol | Confere | 3,125 mg; alvo 25 mg, 2 vezes |
| Succinato de metoprolol | Confere | 12,5 a 25 mg; alvo 200 mg |
| Espironolactona | Confere | 12,5 a 25 mg; alvo 25 a 50 mg |
| Dapagliflozina | Confere | 10 mg |
| Furosemida | Confere | 20 a 40 mg; usual 40 a 240 mg |
| Hidroclorotiazida | Confere | 25 mg; usual 12,5 a 100 mg. Linha da tabela legível: `conferir` passou a falso |
| Sacubitril valsartana | Confere | 50 ou 100 mg; alvo 200 mg, 2 vezes |
| Hidralazina | Confere | 12,5 a 25 mg; alvo 50 a 100 mg, 3 vezes |
| Mononitrato de isossorbida | Confere | 10 a 20 mg; alvo 40 mg, 3 vezes. `conferir` passou a falso |
| Digoxina | Confere | Ver atenção 3 |

## Doença renal crônica (5 conferem)

| Medicamento | Resultado | Observação |
|---|---|---|
| Captopril | Confere | Item 6.2.6 |
| Enalapril | Confere | Quadro 4, três faixas |
| Losartana | Confere | 50 a 100 mg |
| Espironolactona | Confere | 25 a 50 mg. Ver atenção 2 |
| Dapagliflozina | Confere | 10 mg |

## Osteoporose (11 conferem, 1 completada)

| Medicamento | Resultado | Observação |
|---|---|---|
| Carbonato de cálcio | Confere | A fonte se contradiz no limite de 1.400 mg; segue `conferir: true` |
| Fosfato de cálcio tribásico + colecalciferol | Confere | 600 a 1.200 mg |
| Colecalciferol | **Completada** | Doses maiores: também a partir dos 60 anos, até o nível passar de 30 ng/mL |
| Alendronato | Confere | 10 mg/dia ou 70 mg/semana |
| Risedronato | Confere | 35 mg/semana |
| Ácido zoledrônico | Confere | 5 mg/ano |
| Pamidronato | Confere | 60 mg a cada 3 meses |
| Raloxifeno | Confere | 60 mg/dia |
| Estrogênios conjugados | Confere | A fonte não dá número: dose individualizada |
| Calcitonina | Confere | 400 UI/dia |
| Calcitriol | Confere | 0,25 mcg, 2 vezes |
| Romosozumabe | Confere | 210 mg/mês por 12 meses |

## Fora das tabelas de remédio

Conferidos no texto: critérios de oxigênio domiciliar e prazo do corticoide (DPOC); sal, líquidos e intervalo de 36 horas (insuficiência cardíaca); dieta e controle em 2 a 4 semanas (doença renal); meta de cálcio e tempo de tratamento (osteoporose). Sem divergência nova. Exames, especialidades e critérios diagnósticos não foram conferidos um a um.
