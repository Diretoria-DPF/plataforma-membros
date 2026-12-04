# Extrator de dados e bot de pesquisa

Plano e decisões: `docs/PLANO_EXTRATOR.md`. Esta pasta é a etapa **X1 (núcleo)**.

## O que faz
Pedido de coleta → busca (API/download quando existe; Scrapling para páginas; navegador só quando a página exige
JavaScript) → extração (texto, links, tabelas, PDF) → IA estrutura em JSON (nome padronizado, etiquetas, campos com o trecho
de onde saíram, resumo em PT marcado como texto de IA) → base compacta em `coletas/<coleção>/<fonte>/<AAAA-MM>/lote-NN.jsonl.gz`.

## Rodar na sua máquina
```bash
cd tools/extrator
python -m venv .venv && . .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
playwright install chromium                       # só se for usar "render": true
cp env.exemplo .env                                 # e preencha as chaves (o arquivo .env não vai para o Git)
set -a; . ./.env; set +a
python -m extrator modelos                        # chaves ativas e modelos gratuitos de cada provedor
python -m extrator coletar pedidos/teste-x1.json  # executa um pedido
python -m extrator status                         # coleções guardadas
```
Os dados ficam em `coletas/` (na raiz do repositório, fora do Git). Mude com `EXTRATOR_DADOS=/outra/pasta`.

## No GitHub Actions
`.github/workflows/extrator.yml`: sob demanda (coleção + URLs), semanal (pedidos com `"agenda": "semanal"`) e quando um
pedido muda numa branch. Resultado no artefato da execução e no cache (retomada). Segredos: `GROQ_API_KEYS`,
`OPENROUTER_API_KEYS`, `GEMINI_API_KEYS`, `CLOUDFLARE_AI_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` (várias chaves por variável).

## Chaves e modelos
- `provedores.json` lista os provedores (formato compatível com OpenAI). **Outro provedor** entra com uma entrada nova
  (`base`, `env`, `preferidos`); a chave vai na variável indicada em `env`, nunca no arquivo.
- **Rodízio igual:** cada chamada usa a próxima chave ativa de todos os provedores; 429 pausa a chave pelo `Retry-After`;
  limite diário esgota o modelo naquela chave e passa ao próximo modelo preferido; 401/403 tira a chave da execução.
- `python -m extrator modelos` mostra os modelos gratuitos de cada provedor (OpenRouter: preço zero ou `:free`).

## Pedido de coleta (`pedidos/*.json`)
```json
{"colecao": "normas", "fonte": "gov-br", "urls": ["https://..."], "limite": 50, "render": false,
 "agenda": "semanal", "extras": [{"colecao": "literatura", "fonte": "pmc", "urls": ["https://..."]}]}
```
Coleções em `colecoes/*.json`: campos (com `obrigatorio`), `chave_natural` (InChIKey, DOI, número da norma…), fontes com
licença, seletores CSS opcionais (adaptativos: o Scrapling reencontra o elemento se o site mudar o leiaute).

## Regras
- Coleta para uso interno; **só vai para a parte pública da plataforma o que tiver licença aberta** (campo `uso`).
- Adaptativo dentro das regras: respeita `robots.txt`, `Retry-After` e os cabeçalhos de limite; cache e retomada; prefere API.
  Não resolve CAPTCHA, não contorna login/paywall, não troca de proxy nem de impressão digital para fugir de bloqueio.
- A IA não inventa número: todo número escrito precisa estar no conteúdo (validado; reprova e refaz uma vez).

## Testes
`python -m unittest discover -s tests -t . -v` (sem rede; no CI em `extrator-testes.yml`).
