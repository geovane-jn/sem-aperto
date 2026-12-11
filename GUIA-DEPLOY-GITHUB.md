# Publicar o Sem Aperto pelo GitHub

O GitHub guarda o código, o **Northflank** ou o **Render** roda o aplicativo e a API no mesmo contêiner Docker, e o **Neon** guarda os dados no PostgreSQL.

## Deploy no Northflank

1. Crie um banco vazio no Neon conforme a [etapa do banco](#2-crie-um-banco-vazio-no-neon) e copie a URL de conexão com TLS.
2. Em **Billing → Plans**, confira se a conta está no **Sandbox Free**. Crie um projeto no **Northflank Cloud** e conecte a integração do GitHub ao repositório privado do Sem Aperto.
3. Crie um **Combined service** na branch `main`, com o método de build **Dockerfile**. Use o arquivo `Dockerfile` e o contexto de build na raiz do repositório. Mantenha uma instância dentro da configuração incluída no Sandbox.
4. Em **Configure → Networking**, confirme que a porta `7860` usa o protocolo **HTTP** e está marcada como **Public**. O Northflank gera uma URL HTTPS para essa porta. Copie a origem para usar em `PUBLIC_URL`.
5. Nas variáveis de execução do serviço, configure `PORT=7860`, `RUN_MIGRATIONS=1`, `PUBLIC_URL` com a origem HTTPS e `ALLOWED_EMAILS` com os e-mails dos titulares separados por vírgula. Guarde `DATABASE_URL` como segredo. Configure também um método de login usando a tabela de integrações abaixo e registre o callback do Google, se usado, com a origem do Northflank no lugar de `.onrender.com`.
6. Confirme que `https://<seu-endereco>/api/health` retorna `200` com `{"ok":true}`. Configure esse caminho como verificação HTTP na porta `7860`. Para rodar os avisos e as sincronizações em segundo plano, use `ENABLE_BACKGROUND_JOBS=1`.

Com CI e CD ativados no serviço, novos commits na `main` disparam o build e o deploy. Confira as validações em **Actions** no GitHub e o resultado do deploy no Northflank. [Guia de deploy no Northflank](https://northflank.com/docs/v1/application/getting-started/build-and-deploy-your-code) · [Planos do Northflank](https://northflank.com/pricing)

## Deploy no Render

No Render, o endereço da página inicial é público para quem o conhece. O acesso aos dados financeiros exige login e fica limitado aos e-mails que você autorizar. No plano gratuito, o servidor pode suspender após **15 minutos sem tráfego** e levar cerca de **um minuto** para responder ao próximo acesso. Avisos e sincronizações em segundo plano dependem de o servidor estar rodando. O plano também tem limites mensais de uso.

[Render Free](https://render.com/docs/free) · [Deploy com Docker no Render](https://render.com/docs/docker)

## 1. Envie o projeto para um repositório do GitHub

1. Crie um repositório **privado** no GitHub. Se vai usar os comandos abaixo, crie-o vazio e escolha `main` como branch.
2. Extraia o pacote do Sem Aperto. Envie o **conteúdo da pasta extraída**, incluindo `Dockerfile`, `render.yaml`, `.github/workflows/validate.yml`, `package.json` e as pastas `server/`, `src/`, `public/` e `assets/`. `Dockerfile` e `render.yaml` devem aparecer na raiz do repositório.
3. Se estiver usando o Git pelo terminal, abra a pasta extraída e use os comandos abaixo. Substitua o endereço pelo do seu próprio repositório.

   ```sh
   git init -b main
   git add .
   git commit -m "Preparar publicação do Sem Aperto"
   git remote add origin https://github.com/SEU-USUARIO/SEU-REPOSITORIO.git
   git push -u origin main
   ```

4. No GitHub, abra **Actions → Validar Sem Aperto**. O workflow confere o código e compila a versão web. O deploy automático do Render aguarda os checks do commit na `main`.

Guarde as credenciais no painel **Environment** do Render. O repositório inclui apenas o arquivo de referência `.env.example`.

[Integrar o Render com os checks do GitHub](https://render.com/docs/deploys#integrating-with-ci)

## 2. Crie um banco vazio no Neon

1. Crie um projeto no [Neon Console](https://console.neon.tech), com PostgreSQL 15 ou mais recente.
2. Clique em **Connect**, selecione a branch, o banco e o usuário e copie a string inteira de conexão com TLS. Esse usuário precisa poder criar as tabelas no primeiro boot.
3. Guarde a string para o passo seguinte. O Blueprint já configura a inicialização das tabelas com `RUN_MIGRATIONS=1`. A versão atual usa tabelas relacionais e começa com o banco vazio.

[Conectar um app ao Neon](https://neon.com/docs/connect/connect-from-any-app)

## 3. Crie o serviço no Render a partir do GitHub

1. Abra o [Render Dashboard](https://dashboard.render.com/), escolha **New → Blueprint** e conecte o repositório do GitHub. Se o repositório privado não aparecer, conceda ao Render acesso a ele pela integração do GitHub.
2. Selecione a branch `main`. O Render lê `render.yaml`, encontra o `Dockerfile` e prepara um **Web Service** no plano **Free**.
3. Quando o Render pedir os valores, preencha `DATABASE_URL` com a conexão do Neon e `ALLOWED_EMAILS` com os e-mails dos titulares separados por vírgula. O app aceita um ou dois e-mails.
4. Aplique o Blueprint. Quando o serviço estiver **Live**, abra a URL `.onrender.com` mostrada no painel. Acrescente `/api/health` para verificar o banco. O retorno esperado é `{"ok":true}`.
5. Para atualizações, envie mudanças para a `main`. O GitHub Actions valida o commit e o Render inicia o deploy depois que os checks passam. Confira o resultado nas abas **Actions** do GitHub e **Events** do Render.

O app usa automaticamente a URL HTTPS informada pelo Render. Se você configurar um domínio próprio, defina `PUBLIC_URL` com a nova origem HTTPS e use esse mesmo endereço nas configurações de login.

[Blueprints do Render](https://render.com/docs/infrastructure-as-code) · [Variáveis de ambiente do Render](https://render.com/docs/environment-variables)

## 4. Habilite as integrações em Environment

No serviço criado, abra **Environment** e adicione as variáveis da opção que você quer ativar. As instruções de criação de credenciais nos provedores estão no [guia de configuração das integrações](GUIA-CONFIGURACAO-HUGGING-FACE.md). Ao seguir essas etapas, use o painel **Environment** do Render e a sua URL `.onrender.com`.

| Função | Configuração no Render |
| --- | --- |
| Google | No Google Cloud, crie um cliente OAuth **Web application** e registre a URL de retorno exata `https://<seu-servico>.onrender.com/api/google/callback`. Cadastre `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no Render. |
| E-mail e senha | Verifique o domínio de envio no Resend. Cadastre `AUTH_FROM_EMAIL` e `RESEND_API_KEY` para ativar confirmação de cadastro e recuperação de senha. |
| Meu Pluggy | Confirme com a Pluggy a modalidade para o uso pelos dois titulares. Cadastre `OPEN_FINANCE_KEY` e use `ENABLE_OPEN_FINANCE=1` quando for habilitar. Cada titular informa as próprias credenciais em **Contas e conexões → Conectar Meu Pluggy**. |
| Avisos no navegador | Cadastre `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `PUSH_CONTACT` se quiser habilitar Web Push. Permita as notificações no navegador de cada titular. |

Para começar, basta escolher um método de login e testar com os e-mails autorizados. A importação de extratos e os lançamentos manuais já podem ser usados enquanto o Open Finance estiver desativado.
