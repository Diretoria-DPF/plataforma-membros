# Base de conhecimento (consulta da máquina)

Material de consulta para o sistema interno: agentes, testes e conferência de conteúdo. **Não vai para o site**: o
deploy publica só `frontend/dist`.

## Química: `quimica.kb.json.gz`

JSON minificado e compactado (gzip nível 9), ~78 KB (cerca de 420 KB descompactado). Coleções:

| Coleção | O que tem | De onde vem |
|---|---|---|
| `elementos` | os 118 elementos: símbolo, nomes, massa, eletronegatividade, 1ª energia de ionização, configuração, fusão, ebulição, densidade, grupo, período, bloco, categoria, ano da descoberta | Wikidata (CC0), retrato em `brutos/`; grupo, período, bloco e categoria calculados pelo número atômico |
| `grupos` | 43 grupos funcionais: SMARTS, caráter ácido/básico, faixa de pKa, ligação de hidrogênio, interações com o alvo, metabolismo, reatividade, papel nos fármacos, alertas, exemplos | motor do Laboratório + `curado/grupos-funcionais-propriedades.json` |
| `eventos` | 20 regras do que acontece ao misturar classes de substâncias (produtos, sinais, energia, segurança), ligadas às reações do banco | `curado/eventos-mistura.json` |
| `reacoes` | as 39 reações passo a passo (SMILES, coeficientes, condições, etapas) | `frontend/modulos/laboratorio/reacoes/reacoes-dados.js` |
| `bancada`, `sinteses`, `processos`, `ensaios`, `trilha` | espécies e rotas da bancada, 110 sínteses, 12 processos de farmacotécnica (formulações), ensaios de controle de qualidade, trilha | `frontend/modulos/laboratorio/data/` |
| `patentes` | buscas de patente por reação (SureChEMBL) | `curado/patentes.json` |
| `fontes` | obras, bases e os critérios de veracidade | `curado/fontes.json` |
| `indice` | termo (sem acento, minúsculo) -> `[tipo, id]` | gerado |

## Critérios de veracidade (em ordem)

1. Livro do acervo (Google Drive) citado com capítulo e página: fonte principal.
2. Base aberta de referência (Wikidata, ChEBI, PubChem) confere números e identidades.
3. Patente que descreve o processo: evidência de que ele funciona.
4. Divergência entre fontes: fica o valor mais próximo da fonte primária e a divergência é marcada (`div` nos elementos).
5. `conferir: true` = ainda falta ler no exemplar ou passar pela revisão do farmacêutico.

Os textos são próprios da LAIFT; os livros são citados, não copiados.

## Comandos

```bash
NODE_USE_ENV_PROXY=1 node tools/conhecimento/baixar-elementos.mjs     # atualiza o retrato do Wikidata (rede)
NODE_USE_ENV_PROXY=1 node tools/conhecimento/verificar-patentes.mjs   # busca patentes no SureChEMBL (rede)
node tools/conhecimento/gerar-kb-quimica.mjs                          # gera a base (sem rede)
node tools/conhecimento/consultar.mjs ferro                           # consulta por termo
node tools/conhecimento/consultar.mjs --mistura sódio água            # o que acontece ao misturar
node tools/conhecimento/consultar.mjs --resumo                        # contagens
```

Mudou um banco do Laboratório ou um arquivo de `curado/`? Gere a base de novo; o teste
`frontend/scripts/kb-quimica.test.mjs` falha se ela estiver desatualizada.

## Pendências conhecidas (01/12/2026)

- PubChem recusa este ambiente (503); os elementos vieram do Wikidata. Conferir os campos marcados em `div`
  (Be, B, Co, Ni, Ag) e os pontos de fusão e ebulição ausentes (C, P e superpesados) numa fonte primária (CRC, NIST).
- Patentes: a busca do SureChEMBL estava fora do ar (tempo esgotado no servidor deles) em 01/12; rodar de novo.
- Solomons do acervo é digitalizado sem texto: as faixas de pKa citam o livro para conferência no exemplar.
- Química medicinal (Barreiro e Fraga, 3ª ed.): citada por capítulo e página do sumário; o texto extraído do PDF cobre
  só o capítulo 1.
