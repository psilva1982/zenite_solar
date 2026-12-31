# Avisos de produção no Android: design

**Data:** 2026-12-30
**Status:** aprovado em 2026-12-30

**[usuário]** marca o que quem é dono do projeto decidiu. **[proposta]** marca o que foi completado aqui e pode ser corrigido. **[durante o trabalho]** marca o que mudou na construção, depois da aprovação.

## Intenção

O "Zênite" no Android recebe dois avisos, sem ninguém abrir o app **[usuário]**:

- **Todo dia, às 20h:** a produção do dia e quanto ela ficou acima ou abaixo da média dos últimos 30 dias.
- **No dia 1 de cada mês, às 7h:** o total do mês que fechou, comparado com o mesmo mês dos anos anteriores.

Quem é dono não disse por que quer os avisos. Este desenho supõe que é para saber como a usina foi sem ter de lembrar de abrir o app, e perceber cedo quando algo está errado. **[proposta]** O Zênite é de uma única residência e existe para ser mais simples que o app da Solarman: os avisos seguem a mesma linha.

## Objetivos

1. Um aviso por dia e um por mês, na hora certa, com o mesmo número que o app mostra.
2. Um número incompleto nunca aparece como se fosse o final.
3. Quando não há número, um aviso diz por quê. Silêncio não pode significar "algo quebrou".
4. Um reinício da API ou uma falha passageira da Solarman ou do Expo não faz perder o aviso.

## Fora do escopo

- iOS e web **[usuário]**. O código não impede o iOS, mas não o registra.
- Avisos de alertas do inversor, metas, economia em reais ou resumo do ano.
- Escolher horários, ou ligar e desligar avisos dentro do app. O Android já desliga cada tipo.
- Um painel com o que foi enviado. A tabela e o log bastam.
- Exigir um token de acesso no Expo para enviar (*enhanced push security*). Fica anotado em `docs/out-of-scope.md`.

## O que faria isto falhar

- Avisos repetidos, de madrugada ou com "Hoje" chegando no dia seguinte.
- Uma queda de 50% todo inverno, que ensina a ignorar o aviso.
- Gastar a cota da Solarman com tentativas a cada minuto.
- Os avisos pararem depois de 60 dias sem ninguém saber.
- Uma chave do Firebase, um token de celular ou o ID de alguém no repositório ou no log. **O repositório é público.**

## O que já existe

- A API só busca dados quando um app pede. Não há nenhuma tarefa agendada.
- `EnergyReader` já lê a energia por dia, mês e ano, guarda no Postgres e nunca busca de novo o que está fechado. `Refresher` junta buscas iguais e espera 1, 2, 5 e 15 minutos depois de cada falha, separadamente para cada tipo de dado.
- A Solarman às vezes responde com sucesso e sem o período pedido. O `EnergyReader` então mantém o valor antigo, ou nenhum, como se a leitura fosse boa, e só pergunta de novo depois de outra medição. À noite não há outra.
- A cota diária da API zera à meia-noite UTC, que são 21h em São Paulo.
- `Freshness.Stale` diz que a Solarman falhou ou que a cota acabou. `domain.DeriveStatus` diz se o coletor parou de enviar dados.
- A sessão de cada aparelho vence junto com o token da Solarman daquele login, em cerca de 60 dias, sem renovação automática.
- O app Android é gerado neste computador com `expo prebuild` e instalado pelo cabo. "Zênite" e "Zênite Dev" têm identificadores diferentes. Não há projeto no Expo nem no Firebase.
- `parseSelection`, em `packages/core`, já valida um período vindo de fora. A tela de Histórico do celular ainda não recebe um.
- A usina opera desde 06/01/2023. Em 2026, junho deu 123,5 kWh e janeiro, 391,5.

## Caminhos considerados

| Caminho | Prós | Contras |
|---|---|---|
| **Verificação a cada minuto, com registro no Postgres (escolhido) [usuário]** | Reinício, novas tentativas e repetição se resolvem com a mesma tabela. Nenhum serviço ou biblioteca nova | A regra do que está pendente é código nosso e precisa de bons testes |
| `robfig/cron` dentro da API | O mais curto | Se a API estiver fora às 20h, o aviso se perde. Novas tentativas à parte |
| asynq com Redis | Fila, novas tentativas e painel prontos | Mais um serviço no VPS. O agendador dele usa o mesmo cron e perde o horário do mesmo jeito |

Também decidido **[usuário]**: envio pelo Expo Push Notifications e `expo-notifications` no app.

## Os números

### Aviso do dia

- **Produção:** a mesma do dia no Histórico.
- **Média:** os 30 dias anteriores, sem contar hoje. Os 30 dias podem cair em três meses, como em 1º de março.

### Resumo do mês

- **Total:** o mesmo que o Histórico mostra para aquele mês, que é a soma dos dias.
- **Média:** o mesmo mês dos anos anteriores **[usuário]**, de todos os que existirem. O mês em que a usina começou a operar fica de fora, porque é parcial. Janeiro de 2027 se compara com 2024, 2025 e 2026.

### Nos dois

- A porcentagem é arredondada para inteiro, com `domain.ChangeRatio`.
- As quantidades seguem a regra de `formatEnergy`, para o aviso e a tela mostrarem o mesmo: uma casa decimal abaixo de 100 kWh, nenhuma acima. **[proposta]**
- **Zero não é um dia normal.** Não se sabe se a Solarman responde vazio ou 0 para um dia com o coletor desligado, e nem o pior dia de chuva de dezembro deu 0 (foram 0,5 kWh). Por isso, dias e meses sem dados ou com 0 ficam fora das médias. O 0 de hoje, com o coletor enviando dados, é verdadeiro e aparece: é sinal de defeito. **[proposta]**
- **Leitura própria:** a rotina pede à Solarman os dias do mês do aviso, em uma chamada, sem se contentar com o que está guardado, e guarda a resposta. No aviso do dia, uma resposta sem o dia de hoje vale como falha e entra nas novas tentativas. No resumo do mês, vale o mesmo para qualquer dia que ainda pode chegar. Os outros dias que faltam só ficam fora da média do aviso do dia: esperar por eles atrasaria os avisos de três dias depois de cada queda do Wi-Fi. As telas do app continuam como hoje. **[proposta]** Só mudou para elas, no Histórico, a regra que dá por encerrado um período que a Solarman deixou de fora: além dos 3 dias de antes, a busca que confirma precisa vir pelo menos 6 horas depois de outra, também feita depois do fim do período. **[durante o trabalho]** Dentro desses 3 dias, a rotina não guarda o que a resposta deixou de fora: com a hora daquela leitura, o app mostraria o número antigo como se fosse novo até a próxima medição, que à noite só vem de manhã. **[durante o trabalho]**
- **A comparação também espera.** Se o número está pronto mas a média não pôde ser lida por inteiro, a rotina tenta até o limite do aviso. Depois, ele sai só com o número. Nunca sai uma média com parte dos anos ou dos dias que existem. **[proposta]**
- Sem nada para comparar, o aviso sai logo, só com o número.

## Os textos

A API escreve os textos, em português, porque o Android mostra o aviso com o app fechado. A primeira linha é o título.

| Situação | Aviso |
|---|---|
| Dia | **Hoje: 9,4 kWh** — 12% acima da média dos últimos 30 dias (8,4 kWh) |
| Dia, 0% | **Hoje: 8,4 kWh** — Igual à média dos últimos 30 dias |
| Dia, coletor parou hoje | **Hoje, até 12:10: 4,1 kWh** — O coletor parou de enviar dados. Confira o Wi-Fi de casa. |
| Dia, coletor parado desde antes | **Sem a produção de hoje** — O coletor não envia dados desde 29/12 às 12:10. Confira o Wi-Fi de casa. |
| Dia, sem resposta | **Sem a produção de hoje** — Não consegui ler os dados da Solarman. Veja mais tarde no app. |
| Mês | **Janeiro: 372 kWh** — 6% acima da média dos janeiros de 2024 a 2026 (351 kWh) |
| Mês, só um ano para comparar | **Janeiro: 372 kWh** — 6% acima de janeiro de 2026 (351 kWh) |
| Mês, coletor parou antes do fim | **Janeiro, até 31/01 às 12:10: 350 kWh** — O coletor parou de enviar dados. Confira o Wi-Fi de casa. |
| Mês, coletor parado o mês todo | **Sem o resumo de janeiro** — O coletor não envia dados desde 29/12 às 12:10. Confira o Wi-Fi de casa. |
| Mês, faltam dias | **Janeiro: 350 kWh** — 2 dias sem dados ou sem produção, por isso não há comparação. |
| Mês, sem resposta | **Sem o resumo de janeiro** — Não consegui ler os dados da Solarman. Veja mais tarde no app. |
| Sessão terminada | **Entre de novo no Zênite** — Seu acesso venceu e os avisos estão parados. |

"Sem resposta" vale para a Solarman fora do ar, para a cota esgotada e para uma resposta sem o total.

**Quando o número está completo:**

- O dia está completo se `DeriveStatus` não for `no_data`.
- O mês está completo se todos os dias têm produção e a última medição é posterior ao fim da janela de sol do último dia do mês (`Plant.SolarWindow`). `DeriveStatus` não serve aqui: às 7h ele pode dar `no_data` só porque o inversor ainda não acordou. Se o coletor parou e também faltam dias, vale o texto do coletor.

## Quando cada aviso sai

A cada minuto, dentro da API, uma rotina procura o que já deveria ter saído e ainda não saiu. As horas são as do fuso da usina.

| | Dia | Mês |
|---|---|---|
| Pode sair | das 20h à meia-noite | das 7h à meia-noite do dia 1 |
| Sem resposta da Solarman, tenta até | 21h30 | 12h |
| Depois desse limite | se só falta a comparação, envia sem ela. Senão, o aviso de falha | igual |
| Validade para um celular desligado | até a meia-noite | 3 dias |

O limite do dia é 21h30, e não 21h, porque a cota esgotada volta às 21h e a tentativa seguinte pode cair às 21h08. **[proposta]**

1. Fora do horário, não faz nada. Sem nenhum celular com sessão válida, não chama a Solarman nem envia números. O "Entre de novo" não depende disso e sai mesmo assim.
2. Se o aviso daquele dia ou mês já está registrado, não faz nada.
3. Lê os números: os dias do mês do aviso com a leitura própria, e o resto com os leitores que já existem. Se a Solarman falhou e o limite não chegou, termina sem registrar. Um valor guardado mais cedo nunca substitui a leitura que falhou. Um aviso incompleto é tentado de novo a cada 5 minutos, o do dia, ou a cada 15, o do mês, e as esperas do `Refresher` limitam as falhas a umas 9 tentativas até as 21h30. O do mês espera 15 porque uma resposta sem algum dia não é uma falha para o `Refresher`, e 60 tentativas em uma manhã poderiam passar da cota. **[durante o trabalho]** Um aviso pronto que o Expo não aceitou fica guardado na memória, sem nova leitura.
4. Envia ao Expo e só então registra.

- **A API volta depois das 20h:** envia ao voltar. Se só voltar no outro dia, o aviso de ontem é descartado.
- **O Expo não responde, ou recusa o pedido:** nada é registrado, e a rotina tenta de novo depois de 1, 2, 5 e então a cada 15 minutos, até a meia-noite. Cada aviso tem as suas esperas, e um envio aceito as zera. O Expo pode ter aceitado a mensagem e falhado só na resposta: tentar a cada minuto poderia repetir o aviso até a meia-noite. **[durante o trabalho]**
- **O Expo aceita o pedido, mas a resposta sobre um celular não faz sentido:** conta como enviado, e o problema vai para o log. **[durante o trabalho]**
- **A API cai entre enviar e registrar:** envia de novo. Cada aviso leva uma `tag` com o tipo e o período, para o segundo substituir o primeiro na tela do Android. Com o app aberto isso não acontece, porque o Expo não entrega a `tag` ao app, e os dois ficam na tela. **[durante o trabalho]**
- **Prioridade alta:** o padrão do Android é a normal, que pode atrasar com o celular parado.
- **Conferência da entrega:** uns 15 minutos depois, a rotina pede ao Expo o resultado (*receipt*), que ele guarda por 24 horas. `DeviceNotRegistered`, no envio ou aqui, apaga aquele celular. Qualquer outro erro vai para o log, sem o token.
- **Uma falha ou um `panic` na rotina** nunca derruba a API. Ao parar, a API espera o envio em andamento, dentro do limite que já existe.

Com mais de um celular, o aviso é um só: conta como enviado quando o Expo aceita o pedido. Quem se registra depois recebe a partir do próximo.

## Celulares e sessões

- **Rota nova:** `PUT /v1/sessions/current/push-device`, com o token do Expo. Pode ser repetida. Responde 204.
- O registro pertence à sessão do aparelho. Entrar de novo no mesmo aparelho atualiza o registro, sem duplicar.
- **Sair do app** apaga o registro. Se o servidor não responder, o app também cancela o próprio token no aparelho, para os avisos pararem mesmo assim. Cancelar o token também precisa de rede: sem ela, os avisos continuam até o app ser aberto uma vez com rede. Uma rede que volta com o login na tela só conta na abertura seguinte. **[durante o trabalho]**
- **A sessão terminou sem a pessoa sair** (60 dias, ou senha trocada na Solarman): o registro continua, mas aquele celular não recebe mais números. Às 20h ele recebe "Entre de novo no Zênite", e então o registro é apagado. Por isso o aviso sai uma única vez, e um celular perdido para de receber dados depois da troca de senha. **[proposta]**
- Se a Solarman recusar o token durante a rotina, ela encerra todas as sessões, como `httpapi` já faz em um pedido comum.
- Entrar só pelo painel web não reativa os avisos do celular: a sessão dele continua vencida, e o app já pede o login ao abrir.
- Quem entra de novo antes da meia-noite ainda recebe o aviso do dia.

O token do celular fica só no banco. Não aparece em log, resposta ou documento.

## No app Android

- **Permissão:** pedida depois do login, ou na primeira abertura depois de atualizar, se já houver sessão. Recusada, o app funciona igual e não insiste. No Android 13 e mais novos, um app que nunca perguntou recebe a mesma resposta de um que já foi recusado (`denied`). Por isso o app guarda que a pessoa já respondeu e pergunta uma única vez. Fechar a pergunta sem responder conta como resposta. Quem quiser os avisos depois liga nas configurações do celular, fecha o app e abre de novo. **[durante o trabalho]**
- **Registro:** a cada abertura com sessão, porque o token pode mudar. Uma falha é silenciosa e se resolve na próxima abertura.
- **Tipos no Android** (*channels*), criados antes de pedir a permissão: "Produção do dia", "Resumo do mês" e "Acesso ao Zênite". O terceiro existe para que desligar o aviso do dia não esconda o pedido de login. **[proposta]** Importância padrão: toca, mas não salta na tela.
- **Com o app aberto,** o aviso aparece igual.
- **Tocar** abre o Histórico no dia ou no mês do aviso, com o app fechado, em segundo plano ou já aberto em outra tela ou período. O período passa por `parseSelection`. O aviso de falha também abre esse período. "Entre de novo" abre o login. Sem sessão, qualquer aviso abre o login, e depois dele o app segue para o Início, como hoje.
- **Ícone:** uma imagem nova de 96×96, branca com fundo transparente, feita a partir do símbolo do app. A cor é a da marca.
- O código de avisos fica em `apps/mobile`, com uma versão Android e outra que não faz nada para as demais plataformas. A chamada da rota passa por um repositório de `packages/core`.

## Na API

- Camadas de hoje: a regra do que está pendente e os números em `usecase` e `domain`, o cliente do Expo em um adaptador próprio, com HTTP direto e sem biblioteca, e o registro em `postgres`.
- Uma migração nova, só com tabelas novas: celulares registrados e avisos enviados. A versão anterior continua funcionando com ela.
- Os leitores passam a ser compartilhados entre as rotas e a rotina, para usarem o mesmo `Refresher`.
- Nenhuma variável de ambiente nova, e `deploy/compose.yaml` não muda. A API já alcança a internet pela rede do Traefik.

**Cota da Solarman:** em um dia normal, o aviso custa cerca de 2 chamadas. O primeiro resumo do mês busca também os anos ainda não guardados, uma chamada por ano. Com a Solarman fora do ar das 20h às 21h30, são no máximo 36: 9 tentativas, com o estado da usina e os dias, e cada pedido repetido uma vez pelo cliente. Uma noite de respostas sem o dia de hoje não tem as esperas de uma falha e custa 21: 19 tentativas com um pedido cada uma, a partir do primeiro dia ainda aberto, e o estado da usina duas vezes. Chega a 40 quando cada tentativa precisa de dois pedidos: no dia 31, se o dia 1 ainda está aberto, porque a Solarman aceita 30 dias por pedido, e nos primeiros dias do mês, se falta um dos últimos dias do mês anterior. **[durante o trabalho]** Mesmo somadas às 494 de um app aberto o dia todo, as duas ficam abaixo do limite de 540.

## Expo e Firebase

- O `projectId` do Expo é público e fica em `app.config.ts`.
- Um projeto no Firebase, com os dois identificadores: `dev.psilva1982.zenite` e `dev.psilva1982.zenite.dev`.
- `google-services.json` não entra no Git. A documentação do Expo permite, mas o repositório é público e só este computador gera o app. O build sem ele falha com uma mensagem que diz o que fazer, e lint, tipos e testes continuam passando sem ele. **[proposta]**
- A chave da conta de serviço (FCM V1) é secreta: vai para o Expo e nunca para o repositório. Os dois arquivos entram no `.gitignore`.
- O "Zênite Dev" se registra na API de casa, e o "Zênite", na do servidor. Com os dois no mesmo celular e as duas APIs ligadas, chegam avisos dos dois.

## Documentação

- ADR 0010: a rotina com registro no Postgres, e por que não cron nem Redis. ADR 0011: Expo Push e textos escritos pela API.
- Um documento novo em `docs/api/` para os avisos: horários, regras, falhas e como ver o que foi enviado.
- Um documento novo em `docs/apps/` para preparar Expo e Firebase.
- Mudam: `api-layers.md`, `quota-and-cache.md`, `overview.md`, `database.md`, `authentication.md`, `builds.md`, `environment.md`, `testing.md`, `navigation.md`, `operations.md`, os índices e o `README.md`.
- `out-of-scope.md`: sai "Push notifications" de "Not planned". Entram avisos no iOS e o token de acesso do Expo.

## Como saber que funcionou

- **Testes automáticos na API,** com relógio falso: cada linha da tabela de textos, API que volta às 20h05 e no dia seguinte, limite das 21h30, cota que volta às 21h, resposta da Solarman sem o dia de hoje, comparação que falha sozinha, Expo fora do ar, sem aviso repetido, sessão vencida, virada de mês e de ano, 1º de março, e a cota (`TestDailyBudget`).
- **Testes automáticos no app:** permissão aceita e recusada, registro, saída sem servidor e o toque em cada estado do app.
- **No emulador com Google Play ou no celular:** receber um aviso com o app fechado e tocar nele.
- **No celular, com o servidor de produção:** o aviso das 20h chega com o mesmo número do Histórico. O resumo do mês só se confirma no primeiro dia 1, e fica escrito como não conferido até lá.

## Passos que só quem é dono faz

1. Criar a conta e o projeto no Expo, e informar o `projectId`.
2. Criar o projeto no Firebase, baixar o `google-services.json` e gerar a chave da conta de serviço.
3. Enviar essa chave ao Expo.
4. Juntar a `develop` à `main`, para a API nova chegar ao servidor.
5. Instalar o app de novo pelo cabo e aceitar a permissão.

## Fica com quem constrói

Os nomes das tabelas, colunas, tipos e arquivos, a divisão dos pacotes, o formato da `tag` e dos dados do aviso, os tempos de espera das chamadas ao Expo, a forma de escrever números e plurais em português no Go e o desenho exato do ícone.
