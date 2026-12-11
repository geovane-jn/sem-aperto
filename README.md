---
title: Sem Aperto
emoji: 💳
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# Sem Aperto

Aplicativo privado de organização financeira para uso individual ou em casal. A versão web é servida pelo mesmo processo da API, com PostgreSQL no Neon. O projeto Expo também gera bundles para Android e iOS.

O [guia de deploy pelo GitHub](GUIA-DEPLOY-GITHUB.md) cobre Northflank e Render com Neon. Para usar um Space Docker, veja o [guia do Hugging Face](GUIA-CONFIGURACAO-HUGGING-FACE.md).

## Publicação web

1. Crie um banco vazio no Neon com PostgreSQL 15 ou mais recente. Copie a URL de conexão com TLS. O servidor usa o driver do Neon sobre WebSocket na porta 443, compatível com a política de saída dos Spaces. Para um PostgreSQL local, use `DATABASE_DRIVER=tcp`.
2. Crie um Hugging Face Space com SDK **Docker** e envie os arquivos do projeto. O Space usa a porta 7860 e serve diretamente a origem `https://<seu-space>.hf.space`. Para restringir o acesso pelo próprio Hugging Face, use um Space privado e conceda acesso aos titulares. Acesse a URL direta do app para que cookies, OAuth e notificações usem a mesma origem.
3. Preencha as variáveis e os Secrets abaixo nas configurações do Space. Use apenas os e-mails dos titulares em `ALLOWED_EMAILS`. A aplicação mantém um único espaço de casal.
4. No primeiro boot, habilite `RUN_MIGRATIONS=1` para criar as tabelas de [schema.sql](server/schema.sql). Depois, o Space pode iniciar com essa opção desativada. A rota `/api/health` deve retornar `200` quando o banco estiver acessível.
5. Confirme os fluxos com os dois titulares antes de conectar contas bancárias. Cada movimentação, conta a pagar e meta é registrada diretamente nas tabelas da nova instalação.

A conexão do Neon fica no servidor. O frontend recebe apenas as informações de conectividade e os dados que a sessão pode consultar. [Hugging Face Spaces](https://huggingface.co/docs/hub/spaces-overview) · [Docker Spaces](https://huggingface.co/docs/hub/spaces-sdks-docker) · [Neon Serverless Driver](https://neon.com/docs/serverless/serverless-driver)

## Configuração

| Função | Variáveis e Secrets |
| --- | --- |
| PostgreSQL e sessão web | `DATABASE_URL` como Secret. `PUBLIC_URL` com a origem HTTPS direta, sem caminho. `ALLOWED_EMAILS` com um ou dois e-mails separados por vírgula. |
| Google | Crie um cliente OAuth do tipo **Aplicativo da Web** e publique ou configure o público permitido na tela de consentimento. Adicione `https://<seu-space>.hf.space/api/google/callback` às URIs autorizadas. Configure `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`. |
| E-mail e senha | Verifique o domínio remetente no Resend e configure `AUTH_FROM_EMAIL` e `RESEND_API_KEY`. O titular recebe um link de confirmação e escolhe a senha. A recuperação usa um link equivalente e encerra as sessões antigas. |
| Open Finance | Confirme as condições de uso do Meu Pluggy para os dois titulares. Gere e preserve `OPEN_FINANCE_KEY`, uma chave aleatória de 32 bytes em Base64. Ative `ENABLE_OPEN_FINANCE=1`. Cada titular autoriza o banco e informa seu próprio Client ID, Client Secret e Item ID na área **Contas e conexões**. |
| Avisos no navegador | Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `PUSH_CONTACT`. Os avisos internos de vencimento e de limite continuam disponíveis no app. |
| Sincronizações e avisos em segundo plano | Configure `ENABLE_BACKGROUND_JOBS=1` se o ambiente ficar sempre ativo. Em um Space que pode suspender por inatividade, configure um agendador externo para chamar periodicamente `POST /api/jobs/run` com o Secret `SCHEDULE_SECRET` como Bearer. Use pelo menos 32 caracteres aleatórios. |
| IA generativa opcional | Configure `LOCAL_AI_MODEL` e `LOCAL_AI_URL` para um serviço compatível com Chat Completions, ou `OLLAMA_MODEL` e `OLLAMA_URL`. Na ausência do modelo, continuam disponíveis os cálculos do simulador e as sugestões locais do assistente. |

Use o exemplo de configuração como referência. Guarde a chave bancária e a chave VAPID privada fora do repositório e das camadas Docker. O contêiner usa disco temporário para OCR e armazena os dados persistentes no PostgreSQL. [Configuração de Secrets e armazenamento de Spaces](https://huggingface.co/docs/hub/spaces-sdks-docker)

## Desenvolvimento

Requer Node.js 24 e PostgreSQL 15 ou mais recente.

```sh
npm ci
npm run check
npm run build
npm run serve
```

Use `.env` local com a URL do banco e `RUN_MIGRATIONS=1`. A aplicação também pode ser executada em Docker. O OCR usa Poppler e Tesseract, já incluídos na imagem. A rota de importação bancária lê transações consentidas no Meu Pluggy. A leitura de boletos usa arquivo ou linha digitável. A consulta automática de DDA não faz parte desta integração.

## Depois da web

O Android reutiliza as telas e a API. Defina `EXPO_PUBLIC_API_URL` com a origem HTTPS acessível ao celular e use um build de desenvolvimento para validar autenticação, armazenamento seguro, abertura do Google e retorno pelo esquema `semaperto://auth`. Nenhum segredo deve usar o prefixo `EXPO_PUBLIC_`.

Antes de publicar na Play Store, valide em aparelho físico, prepare o AAB assinado, a política de privacidade, a seção Segurança dos dados e o fluxo de exclusão de conta dentro e fora do app. Se precisar de notificações Android nativas, faz-se também a integração específica dessa plataforma. [Requisitos de exclusão de conta da Google Play](https://support.google.com/googleplay/android-developer/answer/13327111)
