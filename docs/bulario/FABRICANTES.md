# Fabricantes e fotos de embalagem (levantamento de 13/12/2026)

Os links estão em `frontend/modulos/bulario/dados/embalagens.json`. Nenhuma imagem foi baixada ou copiada.

## Atenção antes de publicar

- **As fotos não foram conferidas visualmente.** Cada página foi aberta como texto e confirmada quanto a medicamento, apresentação e presença de imagem do produto (exceções: a página do Tylenol no fabricante não abriu, e a do Advil é uma lista da linha). Vale abrir os links e olhar antes de publicar.
- **Imagem genérica não serve para reconhecer a caixa.** Germed, Medley, Geolab e Aché (amostras conferidas) usam no próprio site um desenho padrão de caixa, igual para vários produtos. O mesmo vale para Drogaria São Paulo/Pacheco, Panvel e, nas amostras de tarjados, Pague Menos. Essas páginas ficaram de fora.
- **Drogal** concentra a maior parte dos links de farmácia. Algumas páginas avisam que a imagem é meramente ilustrativa. Se a Drogal mudar os endereços, muitos links quebram juntos.
- A lista de produtos da Drogal (e um teste na Drogaria São Paulo/Pacheco) veio da consulta ao catálogo público da loja. Essa consulta foi depois bloqueada pela proteção do assistente como acesso não autorizado e não foi repetida. Cada link registrado foi aberto como página comum.
- Sites que recusaram acesso automático: EMS (captcha), Eurofarma (403), Neo Química (403 no mapa do site), Merck (403), Tylenol (403 na página do produto, registrada com `conferida: false`).
- Advil: a página é da linha toda e não informa a dosagem.
- Daonil: a Sanofi publicou aviso de descontinuação do comprimido de 5 mg (visto em resultado de busca, não conferido na página).
- Puran T4: o fabricante exibido na farmácia é a Cellera; a Sanofi publicou comunicado sobre novo modelo comercial.
- Medley: há anúncio de acordo de venda para o Grupo EMS. Confirmar quem responde pela marca antes de pedir autorização.
- Fabricante `null`: a página mostrava um nome que pode ser só o distribuidor, ou não foi confirmado.

## Contato para pedir autorização de uso de imagem

Só páginas publicadas pelas próprias empresas. Os endereços vieram de resultados de busca; apenas a da Medley foi aberta. O texto do pedido está em `PEDIDO-DE-AUTORIZACAO.md`.

| Fabricante | Marcas e genéricos encontrados | Página de imprensa ou contato |
|---|---|---|
| EMS / Germed | genéricos, Somalgin, Propranolol Ayerst | https://germedpharma.com.br/contato (Germed) |
| Medley | genéricos | https://www.medley.com.br/conheca-a-medley/imprensa |
| Sanofi | Clorana, Lasix, Daonil, Amaryl, Plavix | https://www.sanofi.com.br/pt/fale-conosco |
| Opella | Novalgina | https://www.opella.com/our-countries/pt-br |
| Organon | Cozaar, Hyzaar, Renitec | https://www.organon.com/brazil/midia/ |
| Pfizer | Aldactone | https://www.pfizer.com.br/noticias/sala-de-imprensa/contato-imprensa |
| Neo Química (Hypera) | genéricos | https://www.neoquimica.com.br/contato |
| Libbs | Cardilol | https://www.libbs.com.br/contatos/ |
| União Química | Slow-K, genéricos | https://www.uniaoquimica.com.br/sala-de-imprensa/ |
| Teuto | genéricos | https://www.teuto.com.br/atendimento-a-imprensa/ |
| Blau | Metrexato | https://www.blau.com/blau/sala-de-imprensa/ |

Sem página de imprensa ou contato levantada: Viatris, Merck, Eli Lilly, Novo Nordisk (há contatos em notícias, sem página própria identificada), Novartis (só a de Portugal), GSK, Haleon, Kenvue, Farmoquímica, Biolab, Sandoz, Eurofarma, Prati-Donaduzzi, Supera, Cellera, Adium.

## Sobre os links em embalagens.json

Conferência visual dos 80 links coletados (13/12/2026): 6 mostravam a caixa, 3 outra foto real e 71 um desenho genérico ou o aviso "Sem imagem por determinação RDC 96/2008". Os 71 foram retirados; ficaram 9, de medicamentos vendidos sem receita.

- Para remédios com receita, sites de farmácia em geral não mostram a caixa. Caminhos: foto tirada pela liga ou arquivo autorizado pelo fabricante.
- Antes de exibir fotos de remédios com receita, pedir ao farmacêutico que confirme as regras da Anvisa sobre divulgação de imagem.
- Os endereços iniciais vieram em parte de consulta por script ao catálogo de farmácias, depois bloqueada pela proteção da ferramenta. Não repetir esse método.
