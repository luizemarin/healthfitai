# HealthFitAI

Plataforma que conecta o **personal trainer** aos seus **alunos**: avaliações, treinos, nutrição, fotos e evolução em um só lugar.

O projeto tem três partes, todas neste repositório:

| Parte            | Pasta         | Para que serve                                       | Tecnologias                    |
| ---------------- | ------------- | ---------------------------------------------------- | ------------------------------ |
| **API**          | `apps/api`    | Regras de negócio; atende o painel e o app           | Node.js, TypeScript, Express   |
| **Painel web**   | `apps/web`    | Onde o **profissional** cadastra e acompanha alunos  | React, TypeScript, Vite        |
| **App (mobile)** | `apps/mobile` | Onde o **aluno** treina, responde e registra medidas | React Native, Expo, TypeScript |

## Antes de começar

Instale:

- **[Node.js](https://nodejs.org) 22.12 ou mais novo** (já vem com o npm). Confira com `node -v`.
- **[Git](https://git-scm.com)**.
- **[Docker Desktop](https://www.docker.com/products/docker-desktop/)**, para o banco de dados.

Só se for usar:

- **App mobile:** o Expo Go no celular (compatível com o SDK 58), um emulador Android ou o simulador de iPhone (só no Mac, com Xcode).

## Rodando o projeto

Rode todos os comandos na **pasta raiz** do projeto (a que contém este arquivo).

### 1. Baixe o projeto e instale as dependências

```bash
git clone https://github.com/luizemarin/healthfitai.git
cd healthfitai
npm install
```

O `npm install` na raiz já instala tudo: API, painel e app.

### 2. Configure a API

Crie o arquivo de configuração a partir do exemplo:

```bash
cp apps/api/.env.example apps/api/.env
```

Gere uma chave secreta:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Abra `apps/api/.env` e cole o resultado em `JWT_SECRET`:

```bash
JWT_SECRET=cole-aqui-a-chave-gerada
```

O resto já vem preenchido para o ambiente local. O painel web não precisa de nenhuma.

### 3. Suba o banco de dados

Com o Docker aberto:

```bash
npm run db:up        # sobe o PostgreSQL
npm run db:migrate   # cria ou atualiza as tabelas
npm run db:seed      # insere os dados padrão (modelos, poses e tipos de medida)
```

Nas próximas vezes, só o `npm run db:up` basta. Repita os outros dois quando houver migration ou seed novo.

### 4. Suba a API

```bash
npm run dev:api
```

Quando aparecer `API no ar em http://0.0.0.0:3333`, está pronta. **Deixe esse terminal aberto.**

### 5. Suba o painel web

Em **outro terminal**:

```bash
npm run dev:web
```

Abra **<http://localhost:5173>**. Deve aparecer a tela de login.

### 6. Crie seu usuário

O painel ainda não tem tela de cadastro, então a conta é criada pelo Swagger:

1. Abra <http://localhost:3333/docs>.
2. Em **Autenticação**, abra `POST /auth/cadastro` e clique em **Try it out**.
3. Troque o conteúdo por este e clique em **Execute**:

   ```json
   {
     "nome": "Carla Mendes",
     "email": "carla@email.com",
     "senha": "senha1234"
   }
   ```

4. Se a resposta for `201`, entre no painel com esse e-mail e essa senha.

Guarde o `profissionalId` da resposta: é o valor do campo `x-profissional-id` no Swagger. Os dados ficam no banco e continuam lá quando a API reinicia.

### 7. Abra o app do aluno (opcional)

O jeito mais rápido de ver as telas é pular o login:

1. No painel, cadastre um aluno e abra a ficha dele. Copie o id que aparece no endereço: `http://localhost:5173/alunos/<id>`.
2. Crie o arquivo de configuração do app:

   ```bash
   cp apps/mobile/.env.example apps/mobile/.env
   ```

3. Em `apps/mobile/.env`, preencha:

   ```bash
   EXPO_PUBLIC_ALUNO_ID=cole-aqui-o-id-do-aluno
   EXPO_PUBLIC_PROFISSIONAL_ID=cole-aqui-o-profissionalId-do-passo-6
   EXPO_PUBLIC_SKIP_LOGIN=true
   ```

4. Com a API rodando, suba o app em **outro terminal**:

   ```bash
   npm run dev:mobile
   ```

5. Aperte `a` para o emulador Android, `i` para o simulador de iPhone ou leia o QR code com o celular. O celular precisa estar **na mesma rede Wi-Fi** do computador.

Para testar o login de verdade, com convite e criação de senha, siga o [README do app](apps/mobile/README.md#ativação-pelo-link-de-convite-mb-aut-01).

## Endereços

| O quê                             | Endereço                             |
| --------------------------------- | ------------------------------------ |
| Painel web                        | <http://localhost:5173>              |
| API                               | <http://localhost:3333>              |
| Swagger (documentação da API)     | <http://localhost:3333/docs>         |
| Contrato OpenAPI (JSON)           | <http://localhost:3333/openapi.json> |
| Exemplos de telas de estado (dev) | <http://localhost:5173/_dev/estados> |

Abrir <http://localhost:3333> direto mostra um erro 404. É normal: a API não tem página inicial.

## Documentação técnica

### Swagger

Com a API rodando, abra **<http://localhost:3333/docs>**. Ali estão todas as rotas, e dá para testá-las com o botão **Try it out**.

Muitas rotas pedem o campo `x-profissional-id`: use o `profissionalId` que vem na resposta do cadastro (`POST /auth/cadastro`) ou do login (`POST /auth/login`). Assim você vê os mesmos dados do painel.

No Postman, dá para enviar o `accessToken` do login em `Authorization: Bearer ...`. Com ele, a API descobre o profissional sozinha.

Para usar no Postman ou no Insomnia, importe o arquivo [`apps/api/openapi.json`](apps/api/openapi.json). Para isso, a API nem precisa estar rodando.

### Outros documentos

| Documento                                             | O que tem                                              |
| ----------------------------------------------------- | ------------------------------------------------------ |
| [README do painel web](apps/web/README.md)            | Telas, rotas, sessão, design system e padrões de erro  |
| [README do app](apps/mobile/README.md)                | Telas, navegação, login, convite e estilização         |
| [`schema.prisma`](apps/api/prisma/schema.prisma)      | Tabelas do banco e suas relações                       |
| [`routes.ts`](apps/api/src/routes.ts)                 | Camadas da API e padrões de resposta (nos comentários) |
| [`.env.example` da API](apps/api/.env.example)        | Todas as variáveis da API, explicadas                  |
| [`.env.example` do painel web](apps/web/.env.example) | Todas as variáveis do painel, explicadas               |
| [`.env.example` do app](apps/mobile/.env.example)     | Todas as variáveis do app, explicadas                  |

## Banco de dados

A API grava tudo no PostgreSQL, com o Prisma. Para subir o banco, veja o [passo 3](#3-suba-o-banco-de-dados).

Para conectar com um programa como o DBeaver: servidor `localhost`, porta `5432`, banco `healthfitai`, usuário `user`, senha `user`.

| Comando               | O que faz                               |
| --------------------- | --------------------------------------- |
| `npm run db:down`     | Para o banco e mantém os dados          |
| `npm run db:logs`     | Mostra os logs do banco                 |
| `npm run db:rollback` | Desfaz a última migration               |
| `npm run db:reset`    | Para o banco e **apaga todos os dados** |

## Privacidade (LGPD)

No Swagger, as rotas ficam em **Privacidade (LGPD)**. Elas pedem o `accessToken` do login, no botão **Authorize**.

| O quê                  | Como funciona                                                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Termo de consentimento | Um para dados de saúde e outro para fotos. Só o próprio aluno, maior de idade, aceita ou retira o aceite.                         |
| Mudar o texto do termo | Edite [`privacidade.termos.ts`](apps/api/src/modules/privacidade/privacidade.termos.ts) e **aumente a versão**.                   |
| Exportação             | Devolve todos os dados do aluno em JSON.                                                                                          |
| Exclusão               | Apaga os dados e as fotos e anonimiza o cadastro. **Não tem volta.** Ficam só os aceites e os pedidos, como prova.                |
| Criptografia           | Em produção, a API só sobe com banco e storage criptografados e recusa acesso por http. O Neon e o R2 criptografam o que guardam. |

Criou uma tabela com dados do aluno? Inclua-a na exportação e na exclusão, em `privacidade.prisma-repository.ts`.

## Comandos úteis

| Comando             | O que faz                                               |
| ------------------- | ------------------------------------------------------- |
| `npm run lint`      | Procura problemas de padrão no código                   |
| `npm run typecheck` | Confere os tipos do TypeScript                          |
| `npm run format`    | Formata os arquivos                                     |
| `npm run build`     | Gera a versão final da API e do painel                  |
| `npm run api:types` | Atualiza o `openapi.json` e os tipos do painel e do app |

Mudou uma rota da API? Rode `npm run api:types`.

## Problemas comuns

| O que aconteceu                                   | Como resolver                                                                                                                            |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET: Obrigatória` ao subir a API          | Faça o [passo 2](#2-configure-a-api). A chave precisa ter pelo menos 32 caracteres.                                                      |
| `Não foi possível conectar ao banco`              | Abra o Docker e rode `npm run db:up`.                                                                                                    |
| `Faltam tabelas ou colunas no banco`              | Rode `npm run db:migrate`.                                                                                                               |
| Não aparecem anamneses padrão nem tipos de medida | Rode `npm run db:seed`.                                                                                                                  |
| `Profissional não encontrado` (401)               | O `x-profissional-id` não existe no banco. Use o `profissionalId` do cadastro ou do login.                                               |
| `EADDRINUSE` na porta 3333                        | Outro programa usa a porta. Feche-o (pode ser outra API aberta).                                                                         |
| O painel abre, mas não carrega os dados           | Confira se o terminal da API continua aberto e sem erros.                                                                                |
| Fotos dão erro 503                                | O envio de fotos precisa de um storage (Cloudflare R2). Preencha as variáveis `STORAGE_*` em `apps/api/.env`. O resto funciona sem isso. |
| `HTTPS_OBRIGATORIO` (403) em produção             | Acesse por `https://` e confira se `PROXIES_CONFIAVEIS` tem o número certo de proxies.                                                   |
| `EMAIL_NAO_CONFIGURADO` (503)                     | Preencha `API_KEY_SEND_EMAIL` em `apps/api/.env` com a chave do Resend.                                                                  |
| O e-mail não chega                                | Veja a coluna `ultimo_erro` da tabela `notificacoes`. Sem domínio verificado, o Resend só entrega no e-mail da própria conta.            |
| O celular não conecta na API                      | Use a mesma rede Wi-Fi do computador e veja se o firewall libera a porta 3333.                                                           |
| "Não encontramos seu cadastro neste aparelho"     | Preencha `EXPO_PUBLIC_ALUNO_ID` ([passo 7](#7-abra-o-app-do-aluno-opcional)) e suba o app de novo.                                       |
| O app não percebeu uma mudança no `.env`          | Pare o app e rode `npm run dev:mobile -- -c` para limpar o cache.                                                                        |
| A porta 5432 já está em uso                       | Suba com `POSTGRES_PORT=5433 npm run db:up` (Mac/Linux) e troque a porta também em `DATABASE_URL`, no `apps/api/.env`.                   |

## Licença

[MIT](LICENSE)
