# Extrator de dados e bot de pesquisa

Plano e decisões: `docs/PLANO_EXTRATOR.md`. Esta pasta é a etapa **X1 (núcleo)**.

## O que faz
Pedido de coleta → busca (API/download quando existe; Scrapling para páginas; navegador só quando a página exige
JavaScript) → extração (texto, links, tabelas, PDF) → IA estrutura em JSON (nome padronizado, etiquetas, campos com o trecho
de onde saíram, resumo em PT marcado como texto de IA) → base compacta em `coletas/<coleção>/<fonte>/<AAAA-MM>/lote-NN.jsonl.gz`.

## Aplicativo (tela no navegador, recomendado)
Instale uma vez, de dentro do clone do repositório:
- **Windows:** `powershell -ExecutionPolicy Bypass -File tools\extrator\instalar.ps1` → atalho "Extrator LAIFT" na Área de Trabalho.
- **macOS / Linux:** `bash tools/extrator/instalar.sh` → comando `laift-extrator` (no macOS também "Extrator LAIFT.command" na Mesa).

O aplicativo abre no navegador desta máquina e segue 4 etapas:
1. **Chaves:** um cartão por serviço, com o link de cadastro e o botão "Testar conexão". A chave fica no cofre do sistema e
   a tela mostra só os 4 últimos caracteres.
2. **Pedido:** coleção, endereços e limite.
3. **Rodar:** nesta máquina, com progresso ao vivo, ou na nuvem (GitHub Actions, precisa do token do GitHub da etapa 1).
4. **Coletas:** o que está guardado.

"Atualizar agora" aparece no topo quando há versão nova no repositório (`git pull --ff-only`). A tela só escuta em
127.0.0.1 e cada sessão tem um token próprio.

## Rodar na sua máquina (linha de comando)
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

## Cópia na nuvem: Cloudflare R2 e Google Drive (X2)
- `python -m extrator sincronizar` envia só o que mudou (hash de cada lote; o gzip é determinístico) e grava o
  `_manifesto.json` no destino. `restaurar` baixa o que falta localmente, conferindo o hash: o Actions começa vazio e a
  coleta seguinte não chama a IA de novo para conteúdo que não mudou. `limpar --meses 12` apaga lotes antigos aqui e
  nos destinos. Uma pasta local vazia **nunca** apaga nada na nuvem.
- **R2:** no painel da Cloudflare, crie um balde (ex.: `laift-coletas`, privado) e um token da API do R2 com "leitura e
  gravação de objetos" só nesse balde. Segredos: `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` (a conta vem de
  `CLOUDFLARE_ACCOUNT_ID`).
- **Google Drive:** no Google Cloud, ative a API do Drive e crie um ID do cliente OAuth do tipo "App para computador".
  Na sua máquina: `GOOGLE_DRIVE_CLIENT_ID=… GOOGLE_DRIVE_CLIENT_SECRET=… python -m extrator drive-autorizar` e aceite no
  navegador. Segredos: `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REFRESH_TOKEN`. O escopo é
  `drive.file` (o extrator só enxerga o que ele criou); as coletas ficam na pasta "LAIFT coletas".
- No Actions, `extrator.yml` restaura antes da coleta e sincroniza depois (mesmo com falha); no primeiro agendamento do
  mês, limpa lotes com mais de 12 meses.

## Painel admin (X3)
- A Diretoria cadastra chaves de IA e pede coletas no painel de IA da plataforma (cartão "Extrator de dados"). As
  chaves ficam cifradas no banco; o painel só mostra os 4 últimos caracteres e o uso.
- `python -m extrator painel` (no Actions a cada 3 h) lê a fila e as chaves do painel com `EXTRATOR_TOKEN`, junta as
  chaves às do ambiente no rodízio, roda os pedidos e devolve o status, o uso por chave e os modelos gratuitos.
  `--contar` só diz quantos pedidos esperam (sem dependências: o Actions não instala nada com a fila vazia).
- Segredos: `EXTRATOR_CHAVES_SEGREDO` e `EXTRATOR_TOKEN` no Worker (`wrangler secret put`), `EXTRATOR_TOKEN` também no
  GitHub. Use valores longos e aleatórios (`openssl rand -hex 32`); não cole em chat nem em arquivo.

## Guia e Tutor (X4)
- `python -m extrator promover` grava os pacotes por módulo (`coletas/pacotes/<módulo>.jsonl.gz`) e, com `EXTRATOR_TOKEN`,
  manda os trechos para a base da Guia. Só item de licença aberta; resumo da IA só depois de aprovado.
- O módulo de cada coleção vem de `modulos` em `colecoes/*.json` (ids da plataforma: `lab`, `farmaco`, `toxico`,
  `clinica`, `bulario`…). Dentro de um módulo, a Guia busca também os trechos das coletas daquele módulo.

## Agente navegador (X5)
- No pedido, `"agente": true` (ou "Seguir os links" no painel e no n8n): depois de ler cada página, a IA escolhe os
  links mais úteis para a coleção e o extrator segue até `"profundidade"` (padrão 2) e `"limite"` páginas.
- Só links do mesmo domínio das páginas iniciais (ou dos `dominios` da coleção); a IA só escolhe entre os links
  oferecidos; cada página passa pelo mesmo buscador (robots.txt, vazão por site, cache). Nada de login, busca ou
  arquivo grande.

## n8n (X5)
- `tools/extrator/n8n/`: `docker-compose.yml` (n8n self-hosted, só em localhost) e dois fluxos para importar:
  **Pedido de coleta** (formulário → fila da plataforma → opcionalmente dispara o extrator na hora → acompanha a cada
  15 min → aviso no fim) e **Agenda semanal** (toda segunda, uma coleta por coleção).
- `cp env.exemplo .env`, preencha e `docker compose up -d`; abra http://localhost:5678 e importe os `.json`.
- O n8n usa o token próprio `EXTRATOR_N8N_TOKEN` (secret do Worker com o mesmo valor): só pede coleta e consulta o
  status; nunca vê chave de IA. O aviso no fim é um nó vazio: ligue nele o e-mail ou o Telegram que preferir.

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
