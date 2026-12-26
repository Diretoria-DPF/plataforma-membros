# Login rápido (Google) e níveis de acesso

Ramo `feat/login-rapido-niveis-acesso`. Nada está no ar: as duas flags nascem **desligadas**
(`social_login_enabled` e `access_tiers_enabled`) e só o admin liga, depois da publicação.

**Decisão de 26/12/2026:** agora só o que é rápido e grátis. Fica o **Google**. A **Apple** está desligada
(`APPLE_LOGIN_ENABLED = "false"` em `worker/wrangler.toml`), porque exige um programa pago; o código e os testes
dela continuam prontos para quando houver orçamento.

## O que muda para quem usa

- **Tela de entrada:** o botão "Continuar com o Google" acima do e-mail e senha. Quem toca escolhe a conta Google
  e volta já dentro da plataforma.
- **Primeira vez com o Google:** um passo curto (nome, nome de usuário, telefone e aceite dos Termos e da
  Privacidade). A pessoa entra como **visitante**, igual ao cadastro por e-mail; virar membro continua sendo decisão
  da administração.
- **Quem já tem cadastro confirmado** com o mesmo e-mail: a conta Google é ligada ao cadastro que já existe.
- **Cadastro próprio por e-mail e senha:** continua igual.
- **Quem tem verificação em duas etapas** continua precisando do código, também no login rápido.

## Níveis de acesso (organograma)

| Nível | Quem | Como ganha | O que vê de outras pessoas |
|---|---|---|---|
| 0 Visitante | quem acabou de se cadastrar | cadastro | ninguém |
| 1 Membro | membro da liga | admin promove | ninguém (só o próprio perfil) |
| 2 Diretoria | professores e mentores da diretoria | admin concede o cargo **Diretoria: professor ou mentor** | quem está nos níveis 0 e 1 |
| 3 Gestão e supervisão | gestores e supervisores | admin concede **Gestor** ou **Gestão: supervisor** | níveis 0 a 2 |
| 4 Administração | admin | papel admin | todos |

- Ninguém vê quem está no **mesmo nível ou acima**. A regra mora no banco (`laift_can_view_profile`) e é conferida de
  novo no Worker.
- Só o admin concede cargos (com senha de novo e registro na auditoria). O cargo da liga no organograma
  (presidente, coordenador, diretor) continua só visual e **não** sobe o nível de ninguém.
- Os cargos de diretoria e gestão pedem verificação em duas etapas ativa para funcionar.
- A lista da equipe mostra nome, usuário, foto, cargos e diretoria. E-mail e telefone nunca saem por ali.
- O cargo **Mentor** de antes continua igual (mentoria entre membros, nível 1). Para um professor também dar
  mentoria, o admin soma os dois cargos.

## O que só você pode fazer: criar o ID do Google (grátis, uns 10 minutos)

O ID do cliente não é senha, mas mesmo assim ele vai como segredo do servidor. Nada disso vai no chat nem em
arquivo do repositório.

1. Entre em https://console.cloud.google.com com a conta Google da LAIFT.
2. No topo, crie um projeto chamado **LAIFT Plataforma** (ou escolha um que já exista).
3. No menu, abra **Google Auth Platform** (em algumas contas aparece como **APIs e serviços > Tela de consentimento
   OAuth**) e toque em **Começar**:
   - Nome do app: **LAIFT**
   - E-mail de suporte: o e-mail da liga
   - Público-alvo: **Externo**
   - Contato do desenvolvedor: o seu e-mail
4. Em **Público-alvo**, deixe o app **Em teste** e, em **Usuários de teste**, adicione os e-mails de quem vai
   testar primeiro (até 100 pessoas). Em teste, só essas pessoas conseguem entrar com o Google.
5. Em **Branding**, preencha o domínio `laift.com.br`, os Termos (`https://laift.com.br/termos`) e a Privacidade
   (`https://laift.com.br/privacidade`). Use só os acessos básicos: `openid`, `email` e `profile`.
6. Em **Clientes**, toque em **Criar cliente**:
   - Tipo: **Aplicativo da Web**
   - Nome: **LAIFT Web**
   - **URIs de redirecionamento autorizados** (copie exatamente):
     - `https://api.laift.com.br/v1/oauth/callback`
     - `https://staging-api.laift.com.br/v1/oauth/callback`
   - Toque em **Criar**.
7. Aparece o **ID do cliente** (termina em `.apps.googleusercontent.com`). Copie só ele. A **chave secreta do
   cliente** não é usada aqui; não precisa copiar nem guardar.
8. Coloque o ID como segredo do servidor. Na pasta `worker` do projeto, com o Wrangler logado na conta Cloudflare
   da LAIFT:

   ```
   npx wrangler secret put GOOGLE_CLIENT_ID
   ```

   O comando pede o valor no terminal: cole o ID ali e confirme. Para homologação, repita com `--env staging`.
9. Quando quiser abrir para todos os membros: em **Público-alvo**, toque em **Publicar app** ("Em produção"). Com só
   os acessos básicos, o Google não cobra nada e normalmente não pede verificação.

### Logotipo oficial

Baixe o "G" oficial nas diretrizes de marca do Google Identity e salve em `frontend/icons/login/google.svg`. Sem o
arquivo, o botão aparece só com o texto.

### Publicar (depois do seu sim)

1. Revisar e juntar o ramo ao `main`.
2. Aplicar a migração `sql/063_login_rapido_e_niveis.sql` no Neon (é aditiva; reversão em `sql/down/`).
3. Subir a versão do cache do site (v68 → v69 em `frontend/sw.js`, `index.html` e `scripts/marca-dpf.test.mjs`),
   como nos ramos `chore/cache-*`.
4. No painel de administração, em **Flags**: ligar `social_login_enabled` e, quando os cargos estiverem dados,
   `access_tiers_enabled`.

## Para depois: Apple

Fica pronto no código, desligado. Quando houver orçamento para o **Apple Developer Program** (pago por ano):

1. Em **Certificates, Identifiers & Profiles**: um **App ID** com "Sign in with Apple" e um **Services ID**
   (por exemplo `br.com.laift.web`), com domínios `laift.com.br` e `api.laift.com.br` e Return URL
   `https://api.laift.com.br/v1/oauth/callback`. Nenhuma chave `.p8` é necessária.
2. Registrar `laift.com.br` e `nao-responda@laift.com.br` em **Sign in with Apple for Email Communication**, para
   os e-mails chegarem a quem esconde o e-mail.
3. `npx wrangler secret put APPLE_SERVICE_ID`, trocar `APPLE_LOGIN_ENABLED` para `"true"` em `worker/wrangler.toml`
   e salvar o logotipo em `frontend/icons/login/apple-branco.svg`.

## Como foi testado

- `worker`: `npm test` (tudo) e `npm run validate:sql` (migrações aplicadas duas vezes e revertidas).
  - `test/oidc.test.js`: só passa token assinado pela chave publicada do provedor, com emissor, público, validade e
    nonce certos (alg none, HS256, chave trocada, payload adulterado, expirado e nonce de outra tentativa: recusados).
  - `test/socialAuthFlow.test.js`: o caminho inteiro pelo roteador do Worker, com Postgres real em memória: ida,
    volta por `POST /v1/oauth/callback`, troca do ticket, cadastro curto, ligação com cadastro existente, conta
    banida, verificação em duas etapas, uso único do state, do nonce e do ticket, e o ticket preso ao navegador que
    começou (um ticket roubado não serve em outro navegador). A Apple desligada não aparece, não começa e não
    entra, mesmo com o Services ID configurado.
  - `test/accessTiers.test.js`: o nível de cada pessoa, a regra do banco igual à do Worker para todas as combinações,
    e cada nível vendo só quem está abaixo.
- `frontend`: `node --test scripts/*.test.mjs`. O botão não muda a CSP do site nem carrega script de terceiros; o
  pacote só baixa com a flag ligada.
