# PK Trainer Club — como hospedar fora do Muse (Render + Neon, tudo grátis)

O código já está pronto pra subir. Nada do que o visitante vê muda: é o
mesmo site, com as mesmas actions — só passa a rodar num servidor próprio,
com o banco compartilhado de verdade (login valendo em qualquer aparelho,
treinadores online de verdade e o quadro de Trocas no ar).

## O que foi preparado no código

| Arquivo | O que é |
|---|---|
| `render.yaml` | Configuração do Render: plano gratuito, comandos de build e de início, e a lista de variáveis de ambiente. |
| `deploy/server.ts` | Servidor standalone: serve o site, responde as actions em `/actions`, ouve na porta da variável `PORT` (o Render define sozinho) e, com `DATABASE_URL`, roda as migrações na primeira subida. Sem `DATABASE_URL`, usa o SQLite local (`app.db`) — só pra desenvolvimento/teste. |
| `deploy/migrations.pg.sql` | As tabelas do site traduzidas pra PostgreSQL (as mesmas das migrações atuais). Roda sozinho na primeira subida; o banco novo começa **zerado**. |
| `vendor/space-sdk.tgz` | Cópia do SDK do Muse dentro do projeto. Fora do Muse o caminho original dele não existe, então o build do Render usa esta cópia (o `render.yaml` já faz a troca sozinho). |
| `.gitignore` | Garante que `node_modules`, os builds e o `app.db` local (dados de teste) **não** sobem pro GitHub. |

As fotos de perfil, no modo Postgres, ficam guardadas no próprio banco
(tabela `deploy_blobs`), porque o plano gratuito do Render não tem disco
persistente — assim nenhuma foto some quando o site reinicia.

## Contas que precisam ser criadas (todas grátis)

1. **GitHub** — onde o código fica guardado; é de lá que o Render puxa.
2. **Neon** — o banco de dados PostgreSQL (grátis, sem expiração).
3. **Render** — onde o site fica no ar (grátis; dorme após ~15 min sem
   uso e demora ~1 min pra acordar).

A moderação automática das fotos de perfil por IA **não** roda no
servidor standalone: as fotos dos treinadores não são enviadas pra
nenhum serviço externo. O cadastro não é travado por isso, e a
moderação de texto (palavras proibidas) continua ativa.

> Não use o Postgres do próprio Render: o gratuito expira em 30 dias e
> apaga os dados. É pra isso que serve o Neon.

## Passo a passo

### 1. GitHub — criar a conta e o repositório

1. Criar a conta em github.com.
2. Criar um repositório novo (pode ser privado), ex.: `pk-trainer-club`.
3. Subir o código desta pasta (a pasta do projeto, a que tem o
   `render.yaml` na raiz). No terminal, dentro dela:

```bash
git init
git add .
git commit -m "PK Trainer Club pronto pro Render + Neon"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/pk-trainer-club.git
git push -u origin main
```

(Se o Git pedir login, hoje o GitHub usa um token pessoal no lugar da
senha — ele mostra o caminho na hora.)

### 2. Neon — criar o banco e pegar o endereço

1. Criar a conta em neon.tech (dá pra entrar com a conta do GitHub).
2. Criar um projeto (o nome pode ser `pk-trainer-club`); o banco padrão
   que ele cria serve.
3. No painel do projeto, abrir **Connection string**, escolher a opção
   **pooled connection** e copiar o endereço inteiro — ele termina com
   `sslmode=require`. É esse endereço que vira a variável `DATABASE_URL`
   no Render. Não precisa criar tabela nenhuma: o servidor cria tudo
   sozinho na primeira subida.

### 3. Render — criar o serviço e configurar as variáveis

1. Criar a conta em render.com (dá pra entrar com a conta do GitHub).
2. **New + → Blueprint** → conectar o repositório do passo 1. O Render lê
   o `render.yaml` e já preenche nome, plano gratuito, build e início.
3. Na tela de variáveis, preencher:
   - `DATABASE_URL` = o endereço copiado do Neon (passo 2).
4. **Create / Apply** e esperar o primeiro deploy (build + subida).

Variáveis de ambiente — a lista exata:

| Variável | Onde | Obrigatória? | Valor |
|---|---|---|---|
| `DATABASE_URL` | Render | **Sim** | Connection string "pooled" do Neon, com `sslmode=require` |
| `NODE_ENV` | Render | Não | Já vem `production` no `render.yaml` |
| `PORT` | Render | — | **Não criar**: o Render define sozinho e o servidor já lê dela |
| `SQLITE_PATH` | Só local | Não | Caminho do SQLite de teste; padrão é o `app.db` do projeto |

Se preferir criar o serviço na mão (**New + → Web Service**), os comandos
são os do `render.yaml`:

- Build: `npm install -g bun && bun add ./vendor/space-sdk.tgz && bun run build`
- Start: `bun deploy/server.ts`

### 4. Primeira subida — conferir

1. Abrir o endereço que o Render gerar (algo como
   `https://pk-trainer-club.onrender.com`). A primeira abertura pode
   demorar ~1 min (o plano gratuito acorda o site).
2. As tabelas são criadas automaticamente no Neon nessa primeira subida
   — o banco começa **zerado**, sem as contas de teste daqui.
3. Criar a conta de novo no site novo (a do Neo, com o mesmo nome de
   usuário) e testar: login, Pokédex, vitrine, uma oferta no quadro de
   Trocas e a aba Cartas TCG Pocket.
4. O link do Muse continua no ar até o site novo estar testado — nada
   é desligado antes da hora.

### 5. Atualizações depois do lançamento

O fluxo não muda: você pede a atualização aqui no chat, a Eve prepara o
código, e a publicação lá fora é um `git push`:

```bash
git add .
git commit -m "descrição da atualização"
git push
```

O Render percebe o push, reconstrói e publica sozinho (auto-deploy). As
contas, os perfis e as trocas ficam no Neon e **não** são apagados por
uma atualização do site.

## Testar no seu computador antes de subir (opcional)

```bash
bun install
bun run build

# Com o banco local de teste (o mesmo app.db de sempre):
bun deploy/server.ts

# Com o banco do Neon (usa as tabelas de lá; cria se não existirem):
DATABASE_URL="postgresql://...sslmode=require" bun deploy/server.ts
```

Depois abrir `http://localhost:3000`. A checagem de saúde do servidor é
`http://localhost:3000/healthz` (responde `{"ok":true}`).

## Conferência pro GitHub (repositório público) — feita em 2026-12-06

O projeto foi auditado arquivo por arquivo pra poder virar um repositório
**público** sem vazar nada:

- **Nenhum segredo no código.** Varredura completa em `client/src`,
  `server/src`, `deploy/`, `render.yaml` e configs: não existe nenhuma
  chave, senha ou endereço de banco escrito em arquivo. O único segredo
  do sistema, o endereço do banco (`DATABASE_URL`), é lido de variável
  de ambiente na hora de rodar e cadastrado no painel do Render —
  nunca em arquivo. Também não existe nenhum arquivo `.env` no projeto.
  E o servidor standalone **não** envia as fotos de perfil dos
  treinadores pra nenhum serviço externo de IA: a análise de imagem
  fica desligada fora do Muse de propósito (o cadastro não é travado;
  a moderação de texto continua ativa).
- **`.gitignore` reforçado e testado.** Uma simulação com o próprio Git
  (`git add --dry-run` sobre a árvore do projeto) confirmou a lista final:
  **142 arquivos** sobem, e nenhum deles é banco, segredo, build ou dado
  de usuário.

### O que SOBE pro GitHub (142 arquivos)

- Código do site: `client/` (fontes, imagens e dados embutidos — sem as
  pastas `dist*` compiladas) e `server/src/` (actions e schema).
- Deploy: `render.yaml`, `DEPLOY.md`, `deploy/server.ts`,
  `deploy/migrations.pg.sql` e `vendor/space-sdk.tgz` (o SDK vendorizado
  que o build do Render usa).
- Migrações do banco local: `drizzle/` (11 arquivos `.sql` + o journal).
- Configuração: `package.json`, `bun.lock`, `bunfig.toml`,
  `tsconfig.base.json`, `.gitignore` e os metadados do Muse
  (`space.json`, `AGENTS.md`, `DATA-PLAN.md` — sem nenhum segredo neles).

### O que NÃO sobe (bloqueado pelo `.gitignore`)

- `app.db` e seus arquivos-irmãos (`-wal`, `-shm`, `-journal`) — o banco
  local de desenvolvimento/teste, com as contas de teste.
- `blobs/` — arquivos enviados pelos usuários neste ambiente (fotos de
  perfil).
- Qualquer `.env` / `.env.*` — segredos e configuração local.
- `node_modules/`, `.bun-cache/` e os builds (`.space-build*/`,
  `client/dist*/`, `server/dist/`, `deploy-data/`, caches `*.tsbuildinfo*`)
  — o Render instala e compila tudo de novo.
- Arquivos internos do ambiente Muse: `audits/`, `.harness/`, `icon.webp`
  e `.xmds-icon`.

Nenhuma conta foi criada e nenhum push foi feito: quem cria o repositório
e sobe o código é o dono, seguindo o passo a passo acima.
