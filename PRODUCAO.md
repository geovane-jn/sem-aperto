# Preparação para produção

## Arquitetura

A primeira entrega é web privada, com frontend Expo Web e API Node no mesmo Hugging Face Space. O navegador usa a própria origem para a API. O Space se conecta ao Neon por TLS usando o driver PostgreSQL do Neon via WebSocket na porta 443. O Hugging Face restringe as portas de saída, por isso a conexão TCP PostgreSQL a 5432 fica reservada ao desenvolvimento local e a hospedagens que a permitam.

Os dados financeiros começam em tabelas relacionais. Cada movimento é uma linha em `transactions`, com valor decimal, data, titular e vínculo com a conexão quando importado pelo Open Finance. As referências externas ficam em `transaction_sources`, com unicidade por titular, origem e identificador. Contas a pagar, pagamentos, metas, limites, regras de categoria e conexões bancárias têm tabelas próprias. [Esquema PostgreSQL](server/schema.sql)

As atualizações gravam apenas as linhas alteradas dentro de uma transação. Chaves estrangeiras protegem os vínculos e um índice por titular e data dá suporte a consultas por período. O servidor continua aplicando as regras de acesso individual e do casal. A primeira instalação começa com o banco vazio.

O contêiner serve arquivos compilados do app, usa apenas as dependências npm do servidor em execução e inclui Poppler e Tesseract para leitura de boletos.

[Política de rede dos Spaces](https://huggingface.co/docs/hub/spaces-overview) · [Driver PostgreSQL do Neon](https://neon.com/docs/serverless/serverless-driver)

## Segurança das rotas

| Rotas | Controle |
| --- | --- |
| `GET /api/health`, `GET /api/config` | Informam conectividade e disponibilidade de funções. Os dados do app e as credenciais ficam fora da resposta. |
| `POST /api/login`, `/api/register*`, `/api/password/*` | Limites persistentes de tentativas, cadastro restrito aos e-mails permitidos, links temporários de uso único, senhas com scrypt e encerramento das sessões antigas quando a senha é redefinida. |
| `/api/google/*` | OAuth com estado vinculado ao navegador e PKCE. No app nativo, o ticket de uso único depende de prova gerada pelo app. |
| `GET /api/state`, `POST /api/action`, `GET /api/reminders` | Sem sessão, o estado retorna apenas `view: null`. Alterações e lembretes exigem sessão. Titular e permissões do casal são determinados no servidor. |
| `POST /api/connections` | Operações restritas ao titular. Credenciais Pluggy protegidas com AES-256-GCM e omitidas nas respostas. Apenas os destinos configurados da Pluggy são usados. |
| `POST /api/chat`, `POST /api/bill/read` | Sessão, limite de chamadas, controle de concorrência e prazo para processamento. O assistente recebe um resumo do escopo solicitado. O arquivo de boleto é processado em diretório temporário. |
| `/api/push/*`, `POST /api/jobs/run` | Push vinculado ao titular e aos provedores web aceitos. O agendador exige Secret separado da sessão do usuário. |
| Arquivos web | Caminhos restritos ao diretório compilado. Política de conteúdo, bloqueio de enquadramento e cabeçalhos de segurança. Cookies de sessão HTTPS são Secure, HttpOnly e SameSite. Respostas de API usam `Cache-Control: no-store`. |

A entrada no modo totalmente compartilhado exige concordância do convidado. Se o casal já estiver no modo separado, os detalhes anteriores continuam privados até o outro titular aprovar a mudança. Os totais agregados continuam disponíveis de acordo com o modo do casal.

## Liberação do ambiente

O código já contém o fluxo de cada integração. A configuração externa deve acontecer nos respectivos painéis, com os valores sensíveis em **Settings → Secrets** do Space. Consulte [README](README.md) para preencher as variáveis e cadastrar a URL de retorno do Google.

- **Neon e Hugging Face.** Validar a conexão com o banco criado para produção, a migração inicial e o retorno da rota de saúde na URL final.
- **Google e e-mail.** Validar os dois titulares com contas reais e testar a entrega do link de confirmação e da recuperação pelo remetente configurado.
- **Open Finance.** Confirmar com a Pluggy que a modalidade escolhida permite o uso familiar esperado e validar uma conexão real por titular. O fluxo depende de consentimento no Meu Pluggy e importa transações. A obtenção de boletos por DDA é uma integração distinta.
- **Notificações e atualização automática.** Testar permissões e entrega em aparelhos reais. Para avisos mesmo quando o Space estiver suspenso, configurar agendamento externo e validar a entrega em horário real.
- **Play Store.** Testar autenticação nativa e armazenamento seguro em aparelho, gerar o AAB assinado e preparar política de privacidade, Segurança dos dados e exclusão de conta. A origem da API precisa ser acessível ao Android. Um Space privado pode exigir sessão do Hugging Face antes da autenticação do próprio app.

[Persistência no Hugging Face](https://huggingface.co/docs/hub/spaces-storage) · [Exclusão de conta na Google Play](https://support.google.com/googleplay/android-developer/answer/13327111)

## Validação executada

| Fluxo | Resultado |
| --- | --- |
| Dados financeiros | Instalação limpa no PostgreSQL 17, tabelas tipadas, vínculo bancário por titular, unicidade de referências externas, duas atualizações concorrentes da mesma meta e preservação dos lançamentos ao desconectar o banco. |
| Página inicial e painel | Versão web compilada. Painel exige sessão. Perfis fictícios, atalhos de demonstração e extrato de exemplo foram removidos do pacote. |
| E-mail e senha | Teste de navegador com PostgreSQL 17. Confirmou cadastro, escolha da senha, uso único do link, recuperação, revogação da sessão antiga e saída. O envio foi simulado. |
| Google web e ticket nativo | Teste de API com respostas simuladas do Google. Confirmou vinculação do estado à sessão do navegador e a prova do ticket nativo. A execução em Android físico segue para a fase da Play Store. |
| Privacidade do casal | Teste de API com dois titulares. Confirmou entrada por convite, movimentos pessoais ocultos no modo separado, permissões de edição e aprovação do segundo titular para compartilhamento total. |
| Movimentações e calendário | Testes de navegador e API com inserção, OFX, CSV, classificação, repetição de arquivo, parcelas e consulta por dia. |
| Assistente e simulador | Teste do lançamento por texto com confirmação e dos estados verde, amarelo e vermelho. O modelo de IA foi simulado. O ditado depende do suporte e da permissão do navegador ou teclado do aparelho. |
| Contas, boleto e planejamento | Teste de conta recorrente, lembrete apenas para o responsável, baixa, OCR local de PNG, metas, aportes e limite mensal. Verificação de entrega push com provedor simulado. |
| Open Finance | Teste da integração com respostas simuladas da Pluggy, incluindo conciliação do cartão, repetição de sincronização, isolamento por titular e desconexão. Verificação com conta bancária real pendente. |
| Artefatos e dependências | Build web e exportações Android/iOS concluídos. Runtime npm do servidor isolado, auditado sem avisos reportados pelo npm e testado com as opções de produção. O audit do workspace completo ainda sinaliza dependências da ferramenta de build, incluindo `image-size` no Metro. Esse pacote não integra o runtime do servidor. A imagem Docker foi compilada e executada para verificar arquivos, dependências, porta 7860, OCR e usuário sem privilégios. Na validação Cloud, o certificado do ambiente foi montado temporariamente durante o build. |

A validação local não publica um Space nem usa a base anterior. Os testes externos definitivos devem usar a URL final e as contas autorizadas.
