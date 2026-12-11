# Sem Aperto

App privado de organização financeira para duas pessoas, com modo individual e modo casal. Interface visual, dinâmica, em português do Brasil, feita em React Native com Expo. Cadastro e login por e-mail e senha, com alternativa pelo Google. A primeira versão é web e o acesso às finanças exige uma conta autorizada. O objetivo de operação é custo mensal zero, sujeito aos limites dos serviços usados.

## Experiência e privacidade

- Página inicial com a identidade do Sem Aperto, entrada, cadastro e demonstração. Tema noturno com preto e neon como padrão, tema claro e opção de seguir o sistema. A escolha fica guardada por perfil no aparelho. Transições laterais, gráficos e barras respeitam a preferência de movimento reduzido.
- Após o cadastro, escolher organização individual ou em casal. O modo individual abre o painel diretamente. O modo casal pergunta como o par organiza os gastos e oferece um convite para a segunda conta.
- O painel **Meu financeiro** mantém ganhos, gastos e metas individuais. **Nosso financeiro** soma as rendas e acompanha entradas, saídas, compromissos e metas em conjunto.
- No perfil totalmente compartilhado, os dois podem ver os lançamentos detalhados. No perfil com responsabilidades separadas, somente o titular vê os detalhes pessoais. Os dois veem as contas da casa, seus responsáveis e totais compartilhados. A mudança para compartilhar detalhes antigos depende da confirmação dos dois titulares. O assistente segue as mesmas permissões.
- A responsabilidade pelo pagamento é opcional e separada da propriedade do lançamento. Na visão do casal, os dois veem a conta e quem paga. O lembrete de conta atribuída é exclusivo do responsável, três dias antes do vencimento enquanto estiver pendente.

## Entradas e automação

- Entrada manual por formulário, texto, ditado e importação de extratos OFX/CSV. Registros manuais também cobrem gastos em dinheiro, renda extra e informações indisponíveis no banco. Um boleto pode entrar por texto, PDF ou foto quando houver leitura do documento. DDA é uma integração distinta e comercial.
- Open Finance pelo Meu Pluggy. Cada titular usa autorização e credenciais próprias. A gratuidade individual e a atualização a cada 24 horas constam na documentação. A permissão comercial ou contratual para agregar dois titulares num único app familiar segue a confirmar com a Pluggy. Confirmar o fluxo em ambiente isolado antes de habilitar contas reais.
- A importação identifica estabelecimentos quando a descrição permite, classifica gastos, oferece ajustes, evita duplicidades de importação e pode sugerir conciliação. Correções devem orientar classificações futuras do mesmo titular.
- A agenda acompanha contas recorrentes, confirma vencimento e responsável, gera as próximas ocorrências e concilia pagamentos identificados com segurança.

## Planejamento

- Controle de categorias como delivery, com limite mensal e alertas quando ultrapassado. No modo separado, o limite compartilhado considera despesas da casa e cada pessoa pode ter seu próprio limite. Esse é o padrão inicial do projeto.
- Parcelas com valor, parcela atual, saldo futuro e data de término, quando os dados estiverem disponíveis. Informações faltantes podem ser preenchidas manualmente.
- Metas com valor, prazo, economia atual, progresso, aporte necessário e simulações. O assistente deve usar os valores observados para explicar ajustes possíveis, como reduzir delivery ou redirecionar uma parcela encerrada.
- **Posso comprar?** simula valor total e parcelas no orçamento pessoal ou do casal. A projeção considera histórico de entradas e saídas, contas agendadas, parcelas existentes e aportes das metas visíveis naquele orçamento. Um mês com pagamento e saldo negativo ativa **Estoura o orçamento**. A cor fica neutra quando faltam dados. A análise generativa local explica o cenário quando configurada, com sugestão calculada disponível no simulador.
