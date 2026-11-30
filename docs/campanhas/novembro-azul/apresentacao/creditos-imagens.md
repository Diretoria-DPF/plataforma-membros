# Imagens da apresentação

- Ícones, laço, mapa em blocos, esquema da próstata e ilustrações: **desenhos próprios** (formas nativas do PowerPoint, em `desenhos.py` e `slides_*.py`).
- Gráficos: nativos e editáveis, com os números do post `novembro-azul-2026`.
- Fotos: ver `fotos/creditos.md`.

## Quadros de foto (troca por arquivo)

Salve o arquivo em `fotos/` com o nome abaixo (`.jpg`, `.jpeg` ou `.png`) e gere de novo. O recorte é central.
Sem arquivo, entra a ilustração própria. Use só foto aprovada pelo dono e registre o crédito em `fotos/creditos.md`.

| nome | slide do arquivo | item do plano | situação |
|---|---|---|---|
| foto-05-prostata | 3 | 5 | ilustração própria |
| foto-13-cuidado | 13 | 13 | ilustração própria |
| foto-16-habitos | 17 | 16 | foto aprovada |

## Como gerar e conferir

```
python gerar_apresentacao.py      # grava o .pptx
python validar_apresentacao.py    # contagem, notas, fontes, área e palavras
python previa.py                  # PNGs e PDF aproximados em previa/
```
