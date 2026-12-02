# IA própria: menos Groq, sem assinatura nova

Estudo de 02/12/2026, feito a pedido da Diretoria: "futuramente teremos uma redução no uso das chaves da Groq… qual a chance de deixar um modelo minificado para rodar no sistema pelas ferramentas que temos disponíveis agora?". Nada foi ligado; a IA segue funcionando como está. **Decisões e andamento** estão no fim do documento.

## Como é hoje

| Uso | Provedor | Modelo |
|---|---|---|
| Guia do membro, chat, tutor, preceptor do Lab, avaliação e geração de casos, triagem da seleção, curadoria | **Groq** (pool de chaves `GROQ_API_KEYS`) | `gpt-oss-20b` (rápido) e `gpt-oss-120b` (inteligente), por recurso em `worker/src/ai/config.js` |
| Reserva do Groq | NVIDIA NIM | cliente pronto, **não ligado** (flag `nvidia_fallback`, segredo `NVIDIA_API_KEY`) |
| Lia do visitante (sem conta) | **Workers AI** (binding `AI` da Cloudflare) | `LIA_VISITOR_MODEL` |
| Busca da Biblioteca (embeddings, rerank) e resumo sugerido | **Workers AI** | `EMBEDDING_MODEL`, `LIBRARY_AI_MODEL` (`@cf/google/gemma-4-26b-a4b-it`) |

O orquestrador (`worker/src/ai/orchestrator.js`, flag `use_orchestrator`) já faz cache semântico, orçamento diário de tokens do Groq, reserva e resposta aproximada do cache quando tudo falha. Falta só **um provedor a mais** nessa fila.

## As opções, da mais viável à menos

### 1. Workers AI como provedor da Guia: viável já, chance alta

- **O que é:** os mesmos modelos abertos (Llama, Gemma, Qwen, gpt-oss) rodando na Cloudflare, que **já é a nossa infraestrutura** e já está ligada no Worker (binding `[ai]`).
- **Custo e dependências:** não traz chave nem assinatura nova.
- **Tem cota grátis diária e o excedente sai na conta da Cloudflare que já pagamos.** Conferir os números e o catálogo de modelos na documentação do Workers AI antes de ligar.
- **O que falta:** um `providers/workersai.js` no mesmo formato de `providers/nvidia.js` e ligá-lo no orquestrador como reserva do Groq, antes da NVIDIA. Rodar os mesmos testes do orquestrador.
- **Qualidade:** para a Guia, que responde curto (600 tokens) e com a base de conhecimento (RAG), um modelo de 8 a 27B dá conta. Para avaliação e geração de casos (`tier: 'smart'`, JSON validado), testar antes com o conjunto de avaliação (abaixo).
- **Esforço:** 1 a 2 dias com testes.

### 2. Responder sem modelo o que dá para responder sem modelo: viável já

- **Ideia:** grande parte das perguntas à Guia é repetida: como entrar, onde fica, prazo, certificado.
- **O que já existe:** o cache semântico e a árvore de respostas da Guia (`worker/src/assistant/tree.js`, `kb.js`).
- **Ajuste proposto:**
  - Ligar `use_orchestrator` (cache) para todos.
  - Ampliar a árvore com as perguntas mais frequentes das métricas (`ai_metrics_daily`).
- **Efeito esperado:** corta chamadas ao Groq sem perder qualidade.

### 3. Servidor próprio com modelo pequeno (llama.cpp): possível, chance média

- **Como seria:**
  - Uma máquina virtual (por exemplo, o plano gratuito de ARM de um provedor de nuvem) roda o `llama.cpp` com um modelo quantizado de 3 a 8B, em Q4, de 2 a 5 GB.
  - O modelo é exposto ao Worker por um túnel da Cloudflare.
  - O Worker chama esse servidor como mais um provedor.
- **A favor:** zero API de terceiros para o texto.
- **Contra:**
  - Em CPU, responde de 5 a 15 tokens por segundo e atende **poucas pessoas ao mesmo tempo**.
  - Exige manter a máquina no ar (atualização, segurança, monitoramento).
  - Os modelos pequenos erram mais em português técnico.
- **Serve como:** reserva ou para tarefas sem pressa (triagem, resumos noturnos). Não serve como motor principal do chat.

### 4. Modelo minificado dentro do sistema (no Worker ou no navegador): não recomendado

- **No Worker: inviável.** O limite de memória e de tamanho do código de um Worker não comporta os pesos de nenhum modelo de linguagem útil.
- **No navegador (WebGPU, com WebLLM ou transformers.js): possível, mas ruim para nós.**
  - Cada pessoa baixaria de 300 MB a 1 GB.
  - É lento ou impossível em celular simples.
  - A qualidade em português é baixa num modelo de até 1,5B.
  - A moderação e o registro das respostas saem do nosso controle.
- **Serviria no máximo** para recursos pequenos e opcionais, como sugerir palavras ou classificar uma pergunta.

## Recomendação

1. **Agora:**
   - Provedor Workers AI no orquestrador, como reserva do Groq.
   - Ligar o cache (`use_orchestrator`) para todos.
   - Com isso, a redução das chaves do Groq não derruba a Guia, e não há assinatura nova.
2. **Em seguida:** inverter a ordem para Workers AI primeiro e Groq como reserva, se o conjunto de avaliação mostrar qualidade igual.
3. **Depois, se a Diretoria quiser zero dependência de API:** piloto de servidor próprio (opção 3) como reserva da reserva.

## Ajuste da inteligência da Guia

Antes de trocar de modelo, montar um **conjunto de avaliação fixo**: 50 a 100 perguntas reais, anonimizadas, com a resposta esperada e as fontes. Rodar cada configuração contra ele e medir:
- acerto;
- uso de fonte;
- recusa correta (casos clínicos fora do escopo);
- tamanho da resposta;
- tempo.

Os textos de sistema ficam em `worker/src/ai/prompts.js` e as personas em `worker/agents/`. Com o conjunto pronto, os ajustes de prompt e de modelo passam a ser medidos, não no olho.

## Decisões da Diretoria (02/12/2026) e andamento

| Decisão | Andamento |
|---|---|
| **Workers AI como reserva** do Groq | **Feito.** Arquivo `worker/src/ai/providers/workersai.js`, ligado no orquestrador antes da NVIDIA. Modelo `@cf/google/gemma-4-26b-a4b-it`, o mesmo da Lia do visitante. Detalhes abaixo. |
| **Recursos:** Guia, tutor e preceptor, casos clínicos, triagem | **Todos.** A reserva vale para qualquer recurso que passa pelo orquestrador. Nos recursos de JSON, o modelo recebe a instrução de responder só o objeto, e o objeto é recortado da resposta. |
| **Cache ligado para todos** | `use_orchestrator` **já estava ligada para 100%** em produção (conferido no banco em 02/12). As respostas prontas da Guia foram ampliadas; detalhes abaixo. |
| **Conjunto de avaliação:** eu monto, a Diretoria revisa | **Rascunho pronto:** 54 perguntas em `docs/ia/avaliacao-guia.json`, versão legível em `docs/ia/avaliacao-guia.md`. As 42 que não dependem de IA viram teste automático. |

**Detalhes da reserva no Workers AI:**
- Teto próprio de **4.000 neurons por dia** (escopo `reserva` do livro-caixa), ajustável sem deploy por `WORKERS_AI_FALLBACK_NEURON_CAP`.
- Só entra com o total do dia **abaixo de 9.500**, para não tirar a prévia do visitante nem os embeddings da Biblioteca.
- Flag `workersai_fallback` (`sql/060`), ligada ao nascer: desligar a flag é o rollback.

**Respostas prontas novas:** Microscópio e Lâminas, Bulário, Saúde e Mapa, Cursos e certificados, Mentoria, Meu desempenho e Quiz do dia, além da resposta de Aprender com os 9 módulos.

**Uso real até aqui** (`ai_metrics_daily`): 38 chamadas desde outubro. Ainda não há volume para tirar as perguntas mais frequentes; refazer essa conta quando houver uso.

**Para ativar em produção:**
1. Mesclar o pedido.
2. Aplicar a `sql/060` (as migrações de produção são manuais, ver `docs/AMBIENTES.md`).

Sem a 060, a flag não existe e a reserva fica desligada, sem quebrar nada.
