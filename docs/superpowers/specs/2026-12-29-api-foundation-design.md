# Etapa 1: monorepo e API

Data: 2026-12-29 · Situação: aprovado pelo usuário em 2026-12-29

Legenda: **[usuário]** decisão do usuário · **[proposta]** decisão minha, aceita na aprovação · **[verificar]** suposição a confirmar com dados reais.

## Intenção

O Zênite mostra a geração solar da casa do usuário. Ele existe porque o app da Solarman tem um layout ruim e funções demais. É de uso pessoal: uma conta, uma usina, dois clientes (web e celular).

Esta etapa entrega o monorepo e a API que os dois apps vão consumir. A etapa 2 entrega os apps Expo com as telas do [design](https://claude.ai/artifact/S3YfZCRSq7wAJT9ucj9jyD).

## Objetivos

- Turborepo pronto para receber os dois apps Expo.
- API em Go que entra na Solarman, guarda as credenciais e entrega os dados que as telas mostram.
- Contrato OpenAPI que o Orval possa consumir na etapa 2.
- Uso da cota da Solarman previsível e com limite diário.

## Fora desta etapa

- Apps Expo, gluestack, cliente gerado pelo Orval e telas (etapa 2).
- Hospedagem, domínio e HTTPS. A imagem Docker roda em casa ou em hospedagem; o usuário decide depois.
- Notificações push, várias usinas, várias contas, escrita na Solarman.

## O que seria um fracasso

- App ID, App Secret ou token da Solarman chegarem a um cliente, a um log ou ao Git.
- A cota acabar com o uso normal.
- Um número antigo aparecer como se fosse atual.

## Restrições

- A Solarman responde 405 ao preflight de CORS nos dois endereços (testado em 2026-12-29). O navegador não consegue chamá-la, por isso a API existe.
- Limite documentado: 300 requisições por 10 segundos. O design cita 548 chamadas por dia no plano gratuito; a documentação não confirma esse número, e `POST /account/v1.0/balance` só devolve o saldo restante. Por isso o limite diário é configurável.
- O token vale 60 dias e novos logins não invalidam o anterior. Trocar a senha invalida.

## Abordagens

| Abordagem | Prós | Contras |
|---|---|---|
| **1. Contrato primeiro**: `openapi.yaml` gera o servidor chi (`oapi-codegen`) e, na etapa 2, o cliente (Orval) | Handler fora do contrato não compila; o contrato pode ser revisado antes do código | YAML mantido à mão |
| 2. Código primeiro: Huma sobre o chi gera o contrato | Validação incluída; sem YAML | Um framework a mais; handlers no formato do Huma |
| 3. Handlers com anotações em comentários | Pouca mudança no código | O contrato pode divergir do código sem aviso |

**Escolha: 1 [usuário].**

Decisões do usuário: credenciais no servidor, Go com chi, use cases, PostgreSQL, sqlc e sql-migrate. Sem Dexie e sem AsyncStorage: os dados ficam só no PostgreSQL. O token de sessão fica no `expo-secure-store` no celular e em um cookie `HttpOnly` na web.

Consequência para a etapa 2, aceita pelo usuário: a tela "sem servidor" mostra o aviso e o botão "Tentar de novo", sem os últimos números.

## Estrutura

```
package.json  pnpm-workspace.yaml  turbo.json  compose.yaml  .env.example
apps/api/
  package.json            scripts que chamam os comandos Go
  go.mod  Dockerfile
  cmd/api                 subcomandos serve, migrate e probe; injeção de dependências
  internal/config         leitura e validação das variáveis de ambiente
  internal/domain         entidades, regras de cálculo, erros
  internal/usecase        um caso de uso por operação; define as interfaces que usa
  internal/adapter/httpapi    handlers, middlewares, código do oapi-codegen
  internal/adapter/solarman   gateway HTTP
  internal/adapter/postgres   repositories, queries, migrations, código do sqlc
packages/api-contract/
  openapi.yaml            fonte única do contrato
docs/
```

- pnpm como gerenciador de pacotes, por já estar instalado. **[proposta]**
- O Turborepo enxerga a API pelos scripts do `package.json`. O suporte nativo a Go ainda é experimental. **[proposta]**
- `packages/api-contract` é separado porque a API e o cliente da etapa 2 dependem dele. **[proposta]**
- `oapi-codegen`, `sqlc` e similares ficam fixados como `tool` no `go.mod`, sem instalação global. **[proposta]**
- O código gerado entra no Git, e o lint falha se ele estiver desatualizado. **[proposta]**

As dependências apontam para dentro: `adapter` → `usecase` → `domain`.

## Contrato HTTP

Prefixo `/v1`, JSON em camelCase. Potência em kW, energia em kWh, instantes em RFC 3339 com o fuso da usina. Dados ausentes são `null`, nunca zero.

| Método e rota | Resposta |
|---|---|
| `POST /sessions` | Recebe `email`, `password` e `client` (`web` ou `mobile`). Devolve `expiresAt` e, só para `mobile`, `token`. Para `web`, cria o cookie |
| `GET /sessions/current` | `email`, `expiresAt` |
| `DELETE /sessions/current` | 204 |
| `GET /overview` | Dados de Início e Visão geral (abaixo) |
| `GET /generation?period=day\|month\|year\|total&date=` | Série, total, média, melhor e pior item, total do período anterior, economia |
| `GET /inverter` | Entradas DC1 e DC2 (V, A, kW), saída CA (V, A, kW, Hz), temperatura, estado do inversor e do coletor, número de série |
| `GET /alerts?month=YYYY-MM` | `available` e os alertas do mês: nome, nível, início, fim. Um alerta ainda ativo de um mês anterior aparece no mês atual |
| `GET /settings`, `PUT /settings` | `tariffPerKwh`, `refreshIntervalMinutes` (5, 10 ou 15), `estimatedDailyCalls` |
| `GET /healthz` | Fora do prefixo e sem sessão. Verifica o banco |

Formato de `date`: `YYYY-MM-DD` para `day`, `YYYY-MM` para `month`, `YYYY` para `year`; ausente em `total`. Sem `date`, vale o período atual. `day` devolve a curva de potência; os demais, energia por dia, mês ou ano.

`GET /overview` devolve:

- `status`: `generating`, `resting` ou `no_data`;
- `currentPower`, pico do dia com horário e curva de hoje;
- energia de hoje e variação sobre ontem no mesmo horário;
- energia do mês e variação sobre o mês anterior até o mesmo dia;
- economia do mês, tarifa usada e total desde a instalação, com `freshness` próprio;
- usina: nome, capacidade em kWp, nome do inversor.

Cada bloco da resposta (potência, curva, energia, inversor, alertas) traz o próprio `freshness`, porque as validades são diferentes:

- `measuredAt`: medição no coletor. `null` quando o endpoint não informa.
- `fetchedAt`: busca na Solarman. `null` quando nunca houve busca, o que só ocorre com `stale: true`.
- `stale`: a validade passou e a API não conseguiu buscar de novo. Uma medição antiga por falha do coletor não é `stale`; ela aparece em `status: no_data`.
- `staleReason`: `solarman_unavailable` ou `quota_exhausted`.

Erros seguem a RFC 9457 (`application/problem+json`) com um `code` estável. Os textos em pt-BR ficam nos apps.

| `code` | HTTP | Quando |
|---|---|---|
| `invalid_credentials` | 401 | Senha errada ou e-mail não autorizado (mesma resposta) |
| `session_expired` | 401 | Sessão vencida ou token recusado pela Solarman |
| `invalid_request` | 400 | Fora do contrato, ou período inválido ou futuro |
| `not_found` | 404 | Rota ou método inexistente |
| `origin_not_allowed` | 403 | Alteração vinda de origem desconhecida |
| `too_many_attempts` | 429 | Mais de 5 logins por minuto por IP |
| `solarman_unavailable` | 502 | Solarman fora do ar e nada salvo |
| `internal_error` | 500 | Falha inesperada; os detalhes ficam só no log |
| `quota_exhausted` | 503 | Limite diário atingido ou código 2101010, e nada salvo |

## Regras

**Login**
1. Compara o e-mail com `ALLOWED_EMAIL` antes de chamar a Solarman, para não gastar cota. **[proposta]**
2. Envia a senha em SHA-256, como a Solarman exige. A senha não é salva nem registrada.
3. Guarda o token da Solarman, substituindo o anterior, e cria uma sessão própria.
4. No primeiro login, salva a usina e os equipamentos. Se houver mais de uma usina, usa a primeira, ou `SOLARMAN_STATION_ID` se definido. **[proposta]**

**Sessão [proposta]**
- Token opaco de 256 bits. O banco guarda só o hash.
- Celular: cabeçalho `Authorization: Bearer`, com o token no `expo-secure-store` **[usuário]**.
- Web: cookie `HttpOnly` **[usuário]**, com `Secure`, `SameSite=Strict`, `Path=/` e a validade da sessão. O JavaScript da página nunca vê o token, nem na resposta do login.
- Contra CSRF, a API recusa `POST`, `PUT` e `DELETE` vindos de navegador cujo `Origin` não esteja em `CORS_ALLOWED_ORIGINS`. O CORS usa origens explícitas e permite credenciais.
- O cookie exige que o app web e a API fiquem no mesmo site, por exemplo `zenite.exemplo.com` e `api.exemplo.com`, ou `localhost` em portas diferentes.
- Vence junto com o token da Solarman obtido naquele login. Sem renovação automática: ao vencer, o usuário entra de novo, como o design descreve.
- Sair encerra só aquele aparelho e, na web, apaga o cookie.

**Estado da usina [proposta]**

O dia solar vai do nascer ao pôr do sol, calculados pelas coordenadas da usina. Sem coordenadas, vale das 06:00 às 18:00. A margem de 60 minutos em cada ponta cobre o inversor ligando e desligando.

- `no_data`: a última medição tem mais de 30 minutos e o coletor parou durante o dia solar, descontadas as margens. Vale também à noite: um coletor que caiu às 14:00 continua `no_data` às 22:00.
- `resting`: a última medição tem mais de 30 minutos, mas chegou até o fim do dia solar; ou a medição é recente e a potência é zero.
- `generating`: medição recente e potência acima de zero.

**Cálculos**
- Economia = kWh × tarifa atual.
- A variação sobre "ontem neste horário" integra as duas curvas, a de hoje e a de ontem, até o horário da última amostra de hoje, pelo método dos trapézios. O kWh exibido continua sendo o da Solarman, então pode haver pequena diferença entre os dois. **[proposta]**
- O pior dia considera só dias fechados; hoje, ainda pela metade, não conta.
- O mês aberto é a soma dos dias; o ano aberto, dos meses. Nenhum deles gera consulta própria.
- O total desde a instalação é o contador do inversor (`Et_ge0`), o mesmo valor que o app da Solarman mostra. Ele inclui energia que não está no histórico, então pode passar da soma dos anos: em 29/12/2026, 12.310,6 contra 12.148,4 kWh. Sem contador, ou se ele for menor que a soma dos anos (inversor trocado), vale a soma. A leitura é a mesma da tela do inversor e já está no máximo diário de chamadas. A média por ano continua sendo a das barras. **[usuário]**

## Cota e cache

A API busca sob demanda; não há tarefa em segundo plano. **[proposta]** Se ninguém abre o app, nada é gasto. Requisições simultâneas para o mesmo dado viram uma só chamada.

| Dado | Endpoint Solarman | Validade de dia (05:00–19:00) | Máximo por dia |
|---|---|---|---|
| Potência, última medição, rede | `/station/v1.0/list` | intervalo escolhido | 168 (5 min) |
| Inversor | `/device/v1.0/currentData` | intervalo escolhido | 168 (5 min) |
| Curva de hoje | `/station/v1.0/history`, tipo 1 | 15 min | 56 |
| Energia dos dias abertos | `/station/v1.0/history`, tipo 2 | 15 min | 56 |
| Alertas | `/station/v1.0/alertV2` | 30 min | 28 |

- Das 19:00 às 05:00, a API consulta a primeira linha a cada 60 minutos: 10 chamadas.
- As outras linhas só são buscadas se a validade passou **e** existe medição mais nova que a última busca. De dia, os alertas dispensam a segunda condição, porque o aviso de coletor offline surge justamente sem medição nova. Assim, abrir o app às 20:00 traz o dia completo, e novas aberturas não gastam nada. Isso soma até 8 chamadas à noite.
- O estado do coletor vem do `networkStatus` da primeira linha, sem chamada extra. `NORMAL` confirmado com dados reais; `ALL_OFFLINE` segue a documentação. **[verificar]**
- Um dia fica fechado depois de uma busca feita quando a última medição da usina já é posterior ao fim dele. Dia, mês e ano fechados não são buscados de novo. Uma resposta sem o período não apaga o que está salvo; a lacuna só fecha 3 dias depois do período, confirmada por uma segunda busca 6 horas depois.
- O botão "Atualizar" consulta a API, que segue as mesmas regras.

Máximo por dia com o app sempre aberto: 494 chamadas com intervalo de 5 minutos, 326 com 10 e 270 com 15. `estimatedDailyCalls` devolve esses valores. A tela de Ajustes fala em "cerca de 160"; o texto deve usar o valor da API na etapa 2.

Login, novas tentativas e períodos antigos ficam fora dessa conta. Por isso há duas proteções **[proposta]**:

- **Limite diário:** a API conta as chamadas por dia e para em `SOLARMAN_DAILY_CALL_LIMIT`, padrão 540. O login conta, mas nunca é bloqueado.
- **Espera após falha:** 1, 2, 5 e depois 15 minutos por tipo de dado, sem chamar a Solarman nesse intervalo.

Nos dois casos, se houver dado salvo, a API responde 200 com `stale: true` e o motivo.

## Banco

PostgreSQL com `pgx/v5`. O sqlc lê o esquema direto das migrations. O sql-migrate roda embutido no binário, pelo subcomando `migrate`, antes de `serve`.

| Tabela | Conteúdo |
|---|---|
| `solarman_account` | Linha única: e-mail, token, vencimento |
| `sessions` | Hash do token, criação, vencimento |
| `settings` | Linha única: tarifa `numeric(8,4)`, padrão 0,95; intervalo, padrão 5 |
| `plant` | Linha única: id na Solarman, nome, capacidade, fuso, coordenadas, início de operação |
| `devices` | Id, número de série, tipo |
| `generation` | Granularidade, início do período, kWh, fechado, busca |
| `power_curves` | Dia, última medição, fechado, busca |
| `power_samples` | Dia, instante e potência |
| `snapshots` | Última resposta por tipo e período em `jsonb`, já no formato do domínio. Alertas são guardados por mês |
| `solarman_calls` | Dia e número de chamadas |

O token da Solarman fica em texto puro. O banco não é exposto fora da rede do Compose, e a chave de criptografia ficaria ao lado dele. **[proposta]**

## Gateway da Solarman

Endereço padrão: `https://globalapi.solarmanpv.com`. Tempo limite de 10 segundos e uma nova tentativa só em falha de rede ou 5xx. O cabeçalho é `Authorization: bearer <token>`.

Armadilhas da documentação:

- A lista de alertas V2 (`alertV2`, código S13) vem desativada; a Solarman precisa liberar para o App ID. A V1 vem ativa, mas documenta só o último disparo, sem início, fim nem situação. A API usa a V2 e devolve `available: false` enquanto ela estiver bloqueada (código 2101009), tentando de novo a cada 6 horas. **[usuário]**
- Erros chegam com HTTP 200 e `success: false`. O gateway decide pelo campo `code`.
- A consulta diária aceita no máximo 30 dias. Meses de 31 dias exigem duas chamadas.
- O estado do equipamento muda conforme o endpoint. Em `/station/v1.0/device`: 0 offline, 1 online, 2 alarme. Em `/device/v1.0/currentData`: 1 online, 2 alarme, 3 offline.
- O tipo do coletor aparece como `COLLECTOR` e como `C0LLECTOR`, com zero. Aceitar os dois.
- Instantes são segundos Unix com casas decimais, embora documentados como texto.
- `generationPower` está em W. Confirmado: a área da curva de um dia bate com a energia informada para ele.
- A resposta do token traz `access_token` e `expires_in` em segundos, como texto. Confirmado.
- As chaves de `dataList` dependem do inversor. Nesta usina, confirmadas: `DV1`/`DC1`/`DP1`, `DV2`/`DC2`/`DP2`, `AV1`/`AC1`/`APo_t1`, `A_Fo1` (frequência), `T_AC_RDT1` (temperatura) e `Et_ge0` (energia desde a instalação). O valor -100 °C indica sensor ausente.
- Os níveis de alerta e o período máximo da V2 só podem ser confirmados depois que a Solarman a liberar. **[verificar]**

Os itens a verificar pedem as credenciais, que o usuário já tem. Por isso o `probe` é a primeira parte do gateway a ser construída. Esse subcomando faz login, chama cada endpoint uma vez e grava as respostas sem token, e-mail, número de série, endereço nem coordenadas. O usuário roda o `probe` na própria máquina; as respostas viram dados de teste e definem o mapeamento. Chave desconhecida vira `null`, sem erro.

## Configuração

| Variável | Obrigatória | Padrão |
|---|---|---|
| `DATABASE_URL` | sim | |
| `SOLARMAN_APP_ID`, `SOLARMAN_APP_SECRET` | sim | |
| `ALLOWED_EMAIL` | sim | |
| `SOLARMAN_BASE_URL` | não | `https://globalapi.solarmanpv.com` |
| `SOLARMAN_STATION_ID` | não | primeira usina |
| `SOLARMAN_DAILY_CALL_LIMIT` | não | `540` |
| `INVERTER_NAME` | não | `null`; a Solarman não informa o modelo |
| `CORS_ALLOWED_ORIGINS` | não | `http://localhost:8081` |
| `COOKIE_SECURE` | não | `true`; `false` só para testes sem HTTPS |
| `HTTP_ADDR` | não | `:8080` |
| `LOG_LEVEL` | não | `info` |

A API não inicia se faltar uma obrigatória. Os logs usam `slog` em JSON e nunca incluem senha, token ou App Secret.

## Testes

- Domínio e use cases: unitários, com relógio e interfaces falsos. Cobrir mês de 31 dias, virada do dia no fuso da usina, dia ainda aberto, app reaberto à noite, coletor que cai à tarde, amanhecer, limite diário, espera após falha e o máximo diário de chamadas.
- Gateway: servidor HTTP falso com as respostas gravadas.
- Repositories: PostgreSQL real em contêiner.
- HTTP: respostas validadas contra o `openapi.yaml`; sessão por cookie e por cabeçalho; `Origin` desconhecido recusado; login web sem token no corpo.

## Critérios de aceite

1. `docker compose up` sobe banco, migrations e API.
2. `pnpm turbo lint test build` passa a partir de um clone limpo.
3. Com as credenciais do usuário, login e todas as rotas devolvem os dados reais da usina.
4. Com a Solarman inacessível, as rotas já consultadas respondem com `stale: true`.
5. `docs/` tem índice, arquitetura, variáveis, banco, instruções de execução, `out-of-scope.md` e ADRs para: API no servidor, contrato primeiro, PostgreSQL com sqlc e sql-migrate.

## A cargo de quem constrói

Nomes internos, divisão de arquivos, configuração do linter, versões exatas das bibliotecas (conferidas no Context7), índices do banco e formato dos scripts.
