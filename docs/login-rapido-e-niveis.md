# Login rápido (Google e Apple) e níveis de acesso

Ramo `feat/login-rapido-niveis-acesso`. Nada está no ar: as duas flags nascem **desligadas**
(`social_login_enabled` e `access_tiers_enabled`) e só o admin liga, depois da publicação.

## O que muda para quem usa

- **Tela de entrada:** dois botões acima do e-mail e senha: "Continuar com o Google" e "Continuar com a Apple".
  Quem toca vai à página do Google ou da Apple e volta já dentro da plataforma.
- **Primeira vez com Google/Apple:** um passo curto (nome, nome de usuário, telefone e aceite dos Termos e da
  Privacidade). A pessoa entra como **visitante**, igual ao cadastro por e-mail; virar membro continua sendo decisão
  da administração.
- **Quem já tem cadastro confirmado** com o mesmo e-mail: a conta Google/Apple é ligada ao cadastro que já existe.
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

## O que só você pode fazer

Nenhuma chave vai no chat nem em arquivo do repositório. Tudo entra como segredo do Worker.

### 1. Google (gratuito)

1. Abra o Google Cloud Console com a conta da LAIFT e crie (ou escolha) um projeto.
2. Em **APIs e serviços > Tela de consentimento OAuth**: tipo **Externo**, nome "LAIFT", e-mail de suporte,
   domínio `laift.com.br`, links dos Termos (`https://laift.com.br/termos`) e da Privacidade
   (`https://laift.com.br/privacidade`). Escopos: só `openid`, `email` e `profile`. Publique a tela
   ("Em produção").
3. Em **Credenciais > Criar credenciais > ID do cliente OAuth > Aplicativo da Web**, em
   **URIs de redirecionamento autorizados**, coloque:
   - `https://api.laift.com.br/v1/oauth/callback`
   - `https://staging-api.laift.com.br/v1/oauth/callback` (homologação)
4. Copie só o **ID do cliente** (termina em `.apps.googleusercontent.com`). A chave secreta do cliente **não** é
   usada; não precisa copiar.

### 2. Apple (pago: a decisão e a compra são suas)

O "Iniciar sessão com a Apple" exige o **Apple Developer Program**, que é pago por ano. Sem ele, o botão da Apple
simplesmente não aparece; o do Google funciona sozinho.

1. Em **Certificates, Identifiers & Profiles > Identifiers**: crie um **App ID** com "Sign in with Apple" ligado.
2. Crie um **Services ID** (por exemplo `br.com.laift.web`) e, em "Sign in with Apple > Configure":
   - Domínios: `laift.com.br` e `api.laift.com.br`
   - Return URLs: `https://api.laift.com.br/v1/oauth/callback` (e a de homologação, se for testar lá)
3. O **Services ID** é o identificador que o Worker usa. Nenhuma chave `.p8` é necessária.
4. Quem esconde o e-mail recebe um endereço `@privaterelay.appleid.com`. Para os e-mails da plataforma chegarem a
   essas pessoas, registre o domínio de envio em **Sign in with Apple for Email Communication**
   (`laift.com.br` e o remetente `nao-responda@laift.com.br`).

### 3. Onde colar (segredos do Worker)

Na pasta `worker`, com o Wrangler logado na conta Cloudflare da LAIFT:

```
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put APPLE_SERVICE_ID
```

Cada comando pede o valor no terminal; ele fica guardado na Cloudflare, fora do código. Para homologação, os mesmos
comandos com `--env staging`. O endereço de volta (`OAUTH_CALLBACK_URL`) já está em `worker/wrangler.toml`.

### 4. Logotipos oficiais

Os botões seguem as cores pedidas pelo Google e pela Apple, mas os logotipos precisam vir dos kits oficiais
(diretrizes de marca do Google Identity e recursos de design do "Sign in with Apple"). Salve:

- `frontend/icons/login/google.svg` (o "G" colorido)
- `frontend/icons/login/apple-branco.svg` (a maçã branca, para o botão preto)

Sem os arquivos, os botões aparecem só com o texto.

### 5. Publicar (depois do seu sim)

1. Revisar e juntar o ramo ao `main`.
2. Aplicar a migração `sql/063_login_rapido_e_niveis.sql` no Neon (é aditiva; reversão em `sql/down/`).
3. Subir a versão do cache do site (v68 → v69 em `frontend/sw.js`, `index.html` e `scripts/marca-dpf.test.mjs`),
   como nos ramos `chore/cache-*`.
4. No painel de administração, em **Flags**: ligar `social_login_enabled` e, quando os cargos estiverem dados,
   `access_tiers_enabled`.

## Como foi testado

- `worker`: `npm test` (tudo) e `npm run validate:sql` (migrações aplicadas duas vezes e revertidas).
  - `test/oidc.test.js`: só passa token assinado pela chave publicada do provedor, com emissor, público, validade e
    nonce certos (alg none, HS256, chave trocada, payload adulterado, expirado e nonce de outra tentativa: recusados).
  - `test/socialAuthFlow.test.js`: o caminho inteiro pelo roteador do Worker, com Postgres real em memória: ida,
    volta por `POST /v1/oauth/callback`, troca do ticket, cadastro curto, ligação com cadastro existente, conta
    banida, verificação em duas etapas, uso único do state, do nonce e do ticket, e o ticket preso ao navegador que
    começou (um ticket roubado não serve em outro navegador).
  - `test/accessTiers.test.js`: o nível de cada pessoa, a regra do banco igual à do Worker para todas as combinações,
    e cada nível vendo só quem está abaixo.
- `frontend`: `node --test scripts/*.test.mjs`. O botão não muda a CSP do site nem carrega script de terceiros; o
  pacote só baixa com a flag ligada.
