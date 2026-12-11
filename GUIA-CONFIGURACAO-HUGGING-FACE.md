# Como configurar o Sem Aperto no Hugging Face

Este guia prepara a primeira publicação web do Sem Aperto para vocês dois. O app roda em um **Space Docker**, guarda os dados em **PostgreSQL no Neon** e começa com as tabelas financeiras vazias.

Se o Hugging Face mostrar **Paid** em Docker, siga o caminho de deploy do mesmo app a partir do GitHub com hospedagem Docker no Render. [Guia GitHub + Render + Neon](GUIA-DEPLOY-GITHUB.md)

## 1. Crie o Space e envie o projeto

1. No Hugging Face, crie um Space e selecione **Docker** como SDK. Escolha a visibilidade conforme quem deve ter acesso. Em um Space privado, confirme que os dois titulares também têm acesso pelo Hugging Face.
2. Extraia o pacote do Sem Aperto e envie seu conteúdo para a raiz do repositório do Space. O repositório deve mostrar `Dockerfile`, `README.md`, `package.json`, `package-lock.json` e as pastas `server/`, `src/` e `assets/`. Mantenha a porta **7860**, já definida no projeto.
3. Copie a **URL direta** do app no Space. Ela termina em `.hf.space`. Use essa URL para abrir o Sem Aperto e configurar os retornos do Google e do e-mail. A página `huggingface.co/spaces/…` é a página do repositório, com uma prévia incorporada.
4. Abra **Settings → Variables and secrets**. Adicione uma entrada por linha da tabela a seguir. Os serviços opcionais podem ser configurados depois que o banco e o primeiro login estiverem funcionando.

[Documentação do Hugging Face Spaces](https://huggingface.co/docs/hub/spaces-overview) · [Docker Spaces](https://huggingface.co/docs/hub/spaces-sdks-docker)

| Nome no Space | Onde cadastrar | Valor |
| --- | --- | --- |
| `PUBLIC_URL` | Variable | Origem HTTPS do app, como `https://sua-conta-sem-aperto.hf.space`. |
| `ALLOWED_EMAILS` | Secret | Os e-mails autorizados, separados por vírgula. O app em produção aceita um ou dois endereços. |
| `RUN_MIGRATIONS` | Variable | `1` na primeira inicialização do banco. |
| `DATABASE_URL` | Secret | String de conexão PostgreSQL do Neon, copiada inteira. |
| `GOOGLE_CLIENT_ID` | Variable | Client ID do aplicativo da Web criado no Google. |
| `GOOGLE_CLIENT_SECRET` | Secret | Client Secret desse aplicativo. |
| `AUTH_FROM_EMAIL` | Variable | Remetente em domínio verificado no Resend, como `Sem Aperto <conta@seudominio.com.br>`. |
| `RESEND_API_KEY` | Secret | Chave do Resend com permissão de envio. |
| `ENABLE_OPEN_FINANCE` | Variable | Comece com `0`. Use `1` quando a integração bancária estiver autorizada e a chave abaixo estiver gravada. |
| `OPEN_FINANCE_KEY` | Secret | Chave de criptografia gerada no passo 5. |

Cadastre segredos exclusivamente no painel **Secrets** do Space. O pacote inclui um `.env.example` com os nomes das configurações para consulta.

## 2. Conecte o Neon

1. Crie um projeto no [Neon Console](https://console.neon.tech) com PostgreSQL **15 ou superior**. Use um banco vazio para esta primeira publicação.
2. No painel do projeto, clique em **Connect**. Selecione a branch, o banco e o usuário do banco. Esse usuário precisa poder criar as tabelas no primeiro boot.
3. Copie a string inteira, incluindo as opções de TLS indicadas pelo Neon. Cole no Secret `DATABASE_URL`. Deixe `DATABASE_DRIVER` sem cadastrar no Space. O app usa o driver Neon por WebSocket na porta **443**.
4. Salve `RUN_MIGRATIONS=1`, aguarde o Space ficar **Running** e abra `https://<seu-space>.hf.space/api/health` em uma sessão com acesso ao Space. O retorno esperado é `{"ok":true}`. Nesse primeiro boot, o app cria as tabelas de movimentações, contas, metas e conexões bancárias. Depois, você pode mudar `RUN_MIGRATIONS` para `0`.

[Como copiar a conexão no Neon](https://neon.com/docs/connect/connect-from-any-app) · [Driver Neon via WebSocket](https://neon.com/docs/serverless/serverless-driver)

## 3. Configure o Google

1. No [Google Cloud Console](https://console.cloud.google.com), selecione um projeto e abra **Google Auth Platform**. Complete os dados da marca e da tela de consentimento. Se o app estiver na fase de testes, adicione os e-mails dos dois titulares aos **Test users** quando essa opção estiver disponível.
2. Em **Clients**, crie um cliente OAuth do tipo **Web application**.
3. Em **Authorized redirect URIs**, adicione a URL exata da sua publicação seguida do caminho abaixo. Troque o domínio do exemplo pelo seu.

   ```text
   https://sua-conta-sem-aperto.hf.space/api/google/callback
   ```

4. Salve o Client ID em `GOOGLE_CLIENT_ID` e o Client Secret em `GOOGLE_CLIENT_SECRET` no Space. Abra o endereço direto do app e teste **Entrar → Continuar com Google** com um e-mail presente em `ALLOWED_EMAILS`.

[Configurar OAuth para aplicação web](https://developers.google.com/identity/protocols/oauth2/web-server)

## 4. Configure o Resend para e-mail e senha

1. Na conta do Resend, abra **Domains** e adicione um domínio ou subdomínio que você controla. Copie os registros DNS indicados pelo painel para o seu provedor de DNS. Solicite a verificação e aguarde o status **Verified**.
2. Escolha o remetente dentro do domínio verificado, por exemplo `Sem Aperto <conta@seudominio.com.br>`. Cadastre-o em `AUTH_FROM_EMAIL`.
3. Em **API Keys**, crie uma chave com permissão de envio e salve-a no Secret `RESEND_API_KEY`.
4. No Sem Aperto, toque em **Criar conta** e envie o link para um endereço autorizado. Abra o e-mail, escolha a senha e faça login. Teste também **Esqueci a senha**.

Para enviar confirmação e recuperação aos dois titulares, use seu domínio verificado. Na versão atual do Sem Aperto, cada titular mantém o método usado para cadastrar a conta. Um pode escolher Google e o outro e-mail e senha.

[Domínios verificados no Resend](https://resend.com/docs/dashboard/domains/introduction) · [Chaves do Resend](https://resend.com/docs/dashboard/api-keys/introduction)

## 5. Configure o Open Finance

O **Meu Pluggy** é apresentado pela Pluggy para acesso pessoal às próprias contas. A empresa indica a **Pluggy API** para produtos que conectam contas dos seus usuários. Confirme com a Pluggy se a modalidade Meu Pluggy cobre o uso privado deste app por dois titulares, cada um acessando suas próprias contas. Até essa confirmação, mantenha `ENABLE_OPEN_FINANCE=0`. Se a Pluggy exigir outra modalidade, valide o fluxo de consentimento e a integração dessa modalidade antes de ativá-la. [Uso pessoal e limites do Meu Pluggy](https://www.pluggy.ai/meu-pluggy)

Se essa modalidade for aprovada para vocês:

1. Em um terminal local, gere uma chave aleatória de 32 bytes e guarde-a no Secret `OPEN_FINANCE_KEY`. Essa chave protege as credenciais armazenadas. Guarde uma cópia segura para recuperar as conexões caso mude de hospedagem.

   ```sh
   openssl rand -base64 32
   ```

2. Cada titular entra no **Meu Pluggy**, adiciona seu banco em **Conectar Minha Conta** e conclui a autorização no próprio banco.
3. No **Dashboard da Pluggy**, cada titular cria sua aplicação e copia o **Client ID** e o **Client Secret** da aba **Aplicação**. No Dashboard, crie a conexão pelo conector **MeuPluggy**, faça login e autorize o acesso. Se o conector estiver oculto, habilite-o nas configurações de conectores da aplicação.
4. Copie o **Item ID** da conexão criada nesse Dashboard. É o identificador da conexão com o conector MeuPluggy, diferente do identificador de uma conta ou de uma transação.
5. Ative `ENABLE_OPEN_FINANCE=1` no Space. No Sem Aperto, cada titular usa sua própria sessão em **Contas e conexões → Conectar Meu Pluggy** e informa o **Client ID**, o **Client Secret** e o **Item ID**. Esses três valores são digitados no Sem Aperto, por conexão.
6. Confirme que as movimentações apareceram no extrato. Toque em **Sincronizar agora** uma segunda vez para verificar se o mesmo lote aparece apenas uma vez.

[Passo a passo oficial do Meu Pluggy](https://www.pluggy.ai/meu-pluggy) · [Dashboard da Pluggy](https://dashboard.pluggy.ai)

## 6. Ajustes opcionais depois do primeiro acesso

- **Avisos no navegador.** Em uma cópia local do projeto, execute `npm ci` e `npx web-push generate-vapid-keys`. No Space, cadastre a chave pública em `VAPID_PUBLIC_KEY`, a privada em **Secret** `VAPID_PRIVATE_KEY` e um contato em `PUSH_CONTACT`, no formato `mailto:voce@seudominio.com.br`. No app, cada pessoa acessa **Configurações → Avisos → Ativar neste aparelho**.
- **Tarefas automáticas.** Em um Space que permanece ativo, cadastre `ENABLE_BACKGROUND_JOBS=1`. Se o Space dormir por inatividade, um agendador externo pode chamar `POST /api/jobs/run` com `SCHEDULE_SECRET` no cabeçalho `Authorization: Bearer`. Use um segredo aleatório de pelo menos 32 caracteres, cadastrado também no Space. O agendador precisa ter acesso à URL como qualquer outro cliente do Space. Confirme a execução antes de depender dos lembretes por push.
- **IA generativa.** Configure `LOCAL_AI_MODEL` e `LOCAL_AI_URL` para um serviço compatível com Chat Completions, ou `OLLAMA_MODEL` e `OLLAMA_URL` para Ollama. Os cálculos do simulador e o assistente local podem ser usados antes dessa configuração.

Para conferir o resultado, abra `/api/config` na URL direta do app. Os indicadores `google`, `email` e `openFinance` mostram quais recursos foram habilitados. Faça um login real, valide o recebimento de um e-mail e confirme a primeira sincronização quando o Open Finance estiver liberado.

[Como funciona a suspensão dos Spaces](https://huggingface.co/docs/hub/spaces-overview)
