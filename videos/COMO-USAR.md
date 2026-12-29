# Como fazer um vídeo (3 passos)

Abra o PowerShell na pasta `videos` (no repositório) ou em `central/producao-video/fabrica`.

**1. Criar o roteiro**
```powershell
python fabrica.py novo meu-video
```
Edite `roteiros/meu-video.json`: cada cena tem `titulo`, `destaques` (chips), `fala` (o que a voz diz), `legenda`. Dicas: escreva siglas como se fala ("agá i vê"), use `{nome}` no lugar de "LAIFT" na fala, máximo ~45 s (~150 palavras). Para mostrar o Atlas use `"visual": "captura"` e coloque o print em `capturas/` (campo `imagem`).

**2. Conferir**
```powershell
python fabrica.py validar meu-video
```
Corrija os ✗. Quando estiver tudo certo e você aprovar, troque `"status": "rascunho"` por `"aprovado"` e apague `depende_de`.

**3. Gerar (na nuvem, ~4 min) e baixar**
```powershell
python fabrica.py gerar meu-video --sim
python fabrica.py baixar
```
O vídeo (`.mp4`, `.srt`, legenda da publicação, ficha, transcrição) cai em `saida/`. **Ouça e confira a transcrição antes de postar.** Nunca poste sem o seu OK.

Outros comandos: `lista` (situação de todos), `nome N` (grafia do nome falado), `testar`.
