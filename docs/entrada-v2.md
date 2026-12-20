# Entrada v2

Tela de abertura para quem ainda não entrou, atrás da flag `entrada_v2_enabled` (desligada por padrão). Com a flag desligada, a tela de login e cadastro de sempre fica idêntica.

## O que é

- Bancada ilustrada (opção B, escolhida pelo dono em 2026-12-20): frase, o que é a LAIFT em uma linha, "Entrar", "Criar conta", "Conheça a LAIFT" e quatro objetos (Questões, Casos, Laboratório, Moléculas) sempre lado a lado.
- Tocar em um objeto abre uma atividade curta logo abaixo, sem conta e sem rede (`entrada-atividades.js`). Arrastar reorganiza; "Organizar" mostra setas para quem não arrasta. A ordem fica só no aparelho (`laift-bancada-entrada`).
- `bancada.js` é reutilizável: `LaiftBancada.criar(doc, { itens, chave, rotulo, aoEscolher })`. As artes são `icons/bancada-*.svg`.
- As folhas decorativas passam por cima do verde: o fundo do herói fica em `::before` com `z-index: -2`, abaixo de `.leaf-field` (-1).
- Folha com as abas Entrar e Criar conta (folha de baixo no celular, janela centralizada a partir de 768 px).
- Rodapé: Blog, Biblioteca, Processo seletivo, Termos, Privacidade, Créditos e licenças e "Parar folhas".

## Como funciona por dentro

- `frontend/entrada-v2.js` e `frontend/entrada-v2.css` formam o pacote sob demanda `entradaV2` (`lazy-bundles.js`). Não estão no `index.html` nem no precache do service worker; o orçamento do shell não muda.
- `app.js` (`mountEntradaV2`) baixa o pacote só quando o `<html>` tem `data-flag-entrada-v2-enabled` (aplicado por `ux-v2.js` a partir de `apiGetFeatureFlags`) e não há sessão. Depois do login, ou com a flag desligada, `LaiftEntradaV2.reset()` devolve cada elemento ao lugar original.
- A folha NÃO tem formulários próprios. Ela recebe os mesmos elementos do `index.html`: `#form-login`, `#form-login-mfa`, `#msg-login`, `#login-inscricao-aviso`, `#form-register` e `#msg-register`. Por isso validações, MFA, "Esqueci minha senha", caixas de termos, `app.js`, `mfa.js`, `entrada.js` e `resend-confirmation.js` seguem iguais.
- "Esqueci minha senha" fecha a folha e abre a tela de redefinição de sempre; voltar leva à Entrada v2.
- Pedidos de cadastro feitos pelo app (`#cadastro`, botão "Criar conta" do aviso do processo seletivo) abrem a aba Criar conta. `#entrar` e `#inscricao` abrem a aba Entrar (`window.APP_PUBLIC_HASH`).
- Mensagens de `#msg-login` com a folha fechada (por exemplo, e-mail confirmado) aparecem em uma faixa no topo da página.

## Acessibilidade

Dialog modal com foco preso e Esc, devolvendo o foco a quem abriu; abas com `role=tablist` e setas, Home e End; alvos de toque de pelo menos 44 px; cores dos tokens (claro e escuro) e texto branco só sobre fundos escuros com contraste AA; `prefers-reduced-motion` desliga as transições.

## Pendência de outro agente

`entrada_v2_enabled` precisa estar em `PUBLIC_FLAGS` (`worker/src/services/featureFlagService.js`) e na migração `sql/049_ui_v2_flags.sql` para chegar ao navegador. Esta entrega não cria a migração nem altera `PUBLIC_FLAGS`.

## Testes

`frontend/scripts/entrada-v2.test.mjs` (lógica pura e contratos de arquivo) e `frontend/scripts/e2e/entrada-v2.e2e.js` (flag simulada por `apiGetFeatureFlags`; 375x812 e 1280x800).
