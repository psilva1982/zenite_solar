# Etapa 2: aplicativos web e celular

Data: 2026-12-29 · Situação: aprovado pelo usuário em 2026-12-29

Legenda: **[usuário]** decisão do usuário · **[proposta]** decisão minha, aceita na aprovação · **[verificar]** suposição a provar na implementação.

## Intenção

O Zênite mostra a geração solar da casa do usuário, porque o app da Solarman tem um layout ruim e funções demais. A [etapa 1](2026-12-29-api-foundation-design.md) entregou a API. Esta entrega os dois apps Expo que a consomem, com as telas do [design](https://claude.ai/artifact/S3YfZCRSq7wAJT9ucj9jyD).

## Objetivos

- Um app web e um app Android/iOS com todas as telas do design, em português.
- Regras, acesso a dados, componentes e gráficos escritos uma vez só.
- Os dois apps funcionando no computador e no celular do usuário, com a API do computador dele.
- A troca para a API do VPS depender só de configuração.

## Fora desta etapa

- **Etapa 3, publicação [usuário]:** VPS, domínio, HTTPS, site e API no mesmo domínio, backup do banco, assinatura e entrega do APK, limite de login por cliente atrás de proxy.
- Instalar e testar no iPhone. Exige conta paga da Apple. O código e a configuração já atendem iOS. **[proposta]**
- Tema escuro, outros idiomas, notificações e dados salvos no aparelho.
- Navegar por meses anteriores de alertas e traduzir os nomes deles, enquanto a Solarman não liberar a lista. **[proposta]**

## O que seria um fracasso

- Um número antigo aparecer como se fosse atual, ou uma falha aparecer como "nenhum alerta" ou "0 kWh".
- O token de sessão, a senha ou um segredo parar no pacote do app, em log, no `localStorage` ou no Git.
- As duas plataformas mostrarem números diferentes para o mesmo dado, ou textos que se contradizem.
- A tela ficar tão carregada quanto a do app da Solarman.

## Abordagens

| Abordagem | Prós | Contras |
|---|---|---|
| **A. Blocos compartilhados**: cada app monta as suas telas com cartões, gráficos e hooks comuns | Segue o design, em que web e celular têm telas diferentes; quase nenhuma condição por plataforma | A montagem de cada tela é escrita duas vezes |
| B. Telas compartilhadas que se adaptam | Menos arquivos | Condições por plataforma em quase toda tela; mudar o celular pode quebrar a web |

**Escolha: A [usuário].** Um app único para as três plataformas foi descartado, porque o usuário pediu dois.

## Estrutura

```
apps/web                @zenite/web         telas, menu lateral, sessão por cookie
apps/mobile             @zenite/mobile      telas, abas, token no expo-secure-store
packages/api-client     @zenite/api-client  código do Orval e a instância do axios
packages/core           @zenite/core        repositories, services, hooks, sessão, textos e formatos
packages/ui             @zenite/ui          tema, componentes gluestack, blocos e gráficos
packages/config         @zenite/config      tsconfig e ESLint comuns
```

- O cliente se chama `api-client` porque `@zenite/api` já é a API em Go. **[proposta]**
- As dependências só descem: apps → `ui` e `core`; `core` → `api-client`. `ui` recebe tudo por propriedades e não importa `core` nem `api-client`. O ESLint impede o contrário.
- `android/` e `ios/` são gerados pelo Expo e ficam fora do Git.

### Bibliotecas

| Escolha | Motivo |
|---|---|
| Expo SDK 58 (React Native 0.88, React 19.3) com Expo Router | Versão atual. `npx expo install` define as demais versões |
| gluestack 5 com NativeWind 4 e Tailwind 3.4 | O CLI do gluestack só atende monorepo com web nessa combinação; NativeWind 5 ainda não funciona na web em monorepo, segundo a documentação |
| Orval 8, axios, Zod 4, TanStack Query 5 | **[usuário]** |
| `react-native-svg` para gráficos e fundo em degradê | O design tem só uma curva e barras; uma biblioteca de gráficos seria excesso |
| Outfit por `expo-font` | Fonte do design, embutida no app |

Não há biblioteca de estado: os dados da API ficam no TanStack Query, só em memória, e o resto é estado de tela ou parâmetro da rota.

**Risco principal [verificar]:** gluestack 5 e NativeWind 4 com o SDK 58, em monorepo pnpm. A primeira tarefa do plano prova um botão do `packages/ui` na web e no Android, em desenvolvimento e compilado. Se falhar por causa das dependências isoladas do pnpm, usar `nodeLinker: hoisted`. Se falhar por causa do NativeWind, tentar o UniWind. Se nada funcionar, parar e consultar o usuário.

## Camadas

```
tela (app) → hook (core) → repository (core) → cliente do Orval → API
                  └→ service (core): transforma a resposta no que a tela mostra
```

- **Orval** gera, do `openapi.yaml`, as funções axios, os hooks e os esquemas Zod. O código gerado entra no Git, e o lint falha se estiver desatualizado, como na API.
- **Repository** chama a função gerada e valida a resposta com o esquema Zod gerado, porque o Orval não valida quando usa axios. Converte falhas em um erro próprio (abaixo).
- **Hook** é o hook do Orval com o repository como `queryFn`. Testado com o contrato em 2026-12-29: o hook gerado aceita essa troca, com os tipos corretos.
- **Service** são funções puras: situação da usina, textos, comparações, dados dos gráficos. Recebem o instante atual como parâmetro.

| Erro do repository | Origem | Texto |
|---|---|---|
| `server_unreachable` | Conexão recusada ou perdida, ou mais de 2 minutos | Não consegui falar com o servidor. |
| `outdated_app` | A resposta não segue o contrato | Esta versão do Zênite não combina com a do servidor. Atualize o app. |
| o `code` da API | `solarman_unavailable` | A Solarman não respondeu e ainda não há dados salvos. |
| | `quota_exhausted` | O limite diário de chamadas à Solarman acabou. Tente mais tarde. |
| | `invalid_credentials` | E-mail ou senha incorretos. |
| | `too_many_attempts` | Muitas tentativas. Espere um minuto. |
| | outros | Algo deu errado no servidor. Tente de novo. |

A API pode levar até 2 minutos, porque espera a Solarman em algumas chamadas seguidas. Por isso o app espera o mesmo tempo, para não culpar o servidor. Depois de 10 s sem nada na tela, aparece "Está demorando mais que o normal." **[proposta]**

**Textos.** Os textos ficam em `core`. Quando o design usa uma forma curta no celular e uma longa na web ("que ontem" e "que ontem neste horário"), as duas ficam lado a lado, e cada app usa a sua.

## Sessão

- **Celular:** `client: mobile`. O token fica só no `expo-secure-store` e vai em `Authorization: Bearer`. **[usuário]**
- **Web:** `client: web`. O cookie `HttpOnly` é da API; o app nunca vê o token e envia as chamadas com credenciais. **[usuário]**
- **Ao abrir:** o celular entra se houver token guardado. A web pergunta a `GET /sessions/current`: 200 entra, 401 mostra o login, e servidor fora do ar mostra o aviso com "Tentar de novo", nunca o login.
- **`session_expired` em qualquer chamada:** apaga o token e os dados em memória e abre o login com "Sua sessão terminou. Entre de novo."
- **Sair:** encerra na API e apaga token e dados. Sem servidor, o celular sai assim mesmo. A web avisa que não conseguiu, porque só a API apaga o cookie.
- A senha existe só no formulário e na chamada de login.

## Atualização dos dados

- As telas com dados do momento buscam de novo no intervalo de Ajustes (5, 10 ou 15 minutos), só com o app ou a aba à vista, e ao voltar para ele.
- "Atualizar" na web, puxar para baixo no celular e "Tentar de novo" buscam na hora. A API não repete buscas dentro da validade.
- Trocar de tela não busca de novo o que tem menos de 1 minuto.
- Uma nova tentativa automática, só para leitura com `server_unreachable`. Login, saída e Ajustes nunca se repetem sozinhos.
- As setas do histórico esperam meio segundo sem toque antes de buscar. Cada dia nunca visto gasta ao menos uma chamada da cota, e passar por dezenas deles não pode deixar o Início sem dados.

## Situações

Um só aviso por vez, na ordem da tabela. Ele é calculado em um lugar só, a partir de `/overview`, e aparece igual no topo de Início, Histórico, Inversor e Alertas. A linha de estado fica no topo do Início, no celular, e no menu lateral, na web. **[proposta]**

Com aviso:

- o cartão de potência vira "Última potência lida", com o horário da leitura, e "Hoje" mostra "Até as 12:00";
- em Inversor, os cartões de medição mostram "Última leitura 12:00";
- em Ajustes não há aviso; "Servidor" mostra "Conectado" ou "Fora do ar".

| Situação | Linha de estado | Aviso |
|---|---|---|
| Servidor fora do ar, sem dados em memória | | Só o texto do erro e "Tentar de novo" **[usuário]** |
| Servidor fora do ar, com dados em memória | Servidor fora do ar · leitura de 13:55 | Não consegui falar com o servidor. Estes são os últimos números recebidos. **[proposta]** |
| Servidor respondeu com erro 5xx, com dados em memória | Servidor com erro · leitura de 13:55 | O servidor respondeu com erro. Estes são os últimos números recebidos. **[proposta]** |
| `stale` por `solarman_unavailable` | Solarman sem resposta · leitura de 13:41 | A Solarman não respondeu. Estes são os últimos números recebidos. **[proposta]** |
| `stale` por `quota_exhausted` | Limite diário atingido · leitura de 13:41 | O limite diário de chamadas acabou. Os números voltam a mudar mais tarde. **[proposta]** |
| `no_data` | Sem dados há 2 h 10 min | O coletor não envia dados desde 12:00. Confira o Wi-Fi de casa. |
| `resting` | Em repouso · última leitura 18:42 | Texto do design no cartão: "O inversor desliga à noite e volta a gerar ao amanhecer." |
| `generating` | Online · atualizado há 3 min | |

- `stale` vem antes de `no_data` para não culpar o Wi-Fi quando quem falhou foi a Solarman.
- O aviso de `stale` olha o bloco `power`. Outro dado com `stale`, em qualquer tela, mostra a hora da busca no próprio cartão.
- Se só os dados da tela falham e ainda não há nada em memória, o texto do erro aparece no lugar deles, com "Tentar de novo", e o resto da tela continua.
- Em `resting`, "Hoje" mostra "Dia encerrado" se a última leitura é de hoje, a partir das 17:00. Antes do amanhecer, mostra "Ainda sem geração hoje". **[proposta]**
- Primeira carga: a forma dos cartões, sem números. Valor `null`: "—".
- Período sem dados: "Sem dados neste período", sem barras.

## Telas

As rotas usam nomes em inglês. O design define layout, textos e tamanhos; abaixo está só o que ele não define ou o que muda.

| Tela | Web | Celular |
|---|---|---|
| Entrar | `/sign-in` | `/sign-in` |
| Início / Visão geral | `/` | aba `/` |
| Histórico | `/history?period=&date=` | aba `/history` |
| Inversor | `/inverter`, com os alertas do mês | aba `/inverter` |
| Alertas | dentro de Inversor | `/alerts`, aberta por cima das abas |
| Ajustes | `/settings` | aba `/settings` |

**Histórico.** O design só tem o mês. Os outros derivam dele **[proposta]**:

| Período | Gráfico | Resumo |
|---|---|---|
| Dia | Curva de potência | Pico com horário, dia anterior, economia |
| Mês | Barras por dia | Média por dia, melhor e pior dia, mês anterior (web), economia |
| Ano | Barras por mês | Média por mês, melhor e pior mês, ano anterior (web), economia |
| Total | Barras por ano | Média por ano, melhor e pior ano, economia |

- O melhor item é escuro e o atual é laranja. Se forem o mesmo, fica laranja, e a legenda diz "Hoje, melhor dia".
- Tocar em uma barra, ou em uma linha da tabela, abre aquele período: de Total para o ano, do ano para o mês, do mês para o dia. Assim, no Histórico, qualquer dia desde a instalação fica a quatro toques: Total, ano, mês e dia. As barras são botões com descrição em texto. **[proposta]**
- "Próximo" para no período atual. "Anterior" para no ano da primeira geração, que vem de `period=total`.
- Em Total, se o número passar da soma das barras em 1 kWh ou mais: "O total vem do contador do inversor e inclui energia que não está no histórico da Solarman."
- A tabela da web mostra os 5 itens mais recentes e "Ver todos". A economia de cada linha é a energia vezes a tarifa de Ajustes. Em Dia, não há tabela.
- Na Visão geral da web, o cartão "Geração" abre em Ano.

**Alertas.** O cartão de situação atual existe mesmo com a lista bloqueada. Vale a primeira linha que servir **[proposta]**:

| Condição | Texto |
|---|---|
| `inverterState` ou `collectorState` em `alarm` | Inversor em alarme, ou Coletor em alarme |
| situação `no_data` | Coletor sem enviar dados |
| situação `resting` | Inversor em repouso |
| os dois `online` | Inversor e coletor online |
| outros casos | Estado do inversor desconhecido, ou Estado do coletor desconhecido |

- O Início do celular também lê `/inverter`, para que um alarme apareça no cartão "Alertas" mesmo com a lista bloqueada. Isso não gasta cota, porque `/overview` já usa a mesma leitura.
- Com `available: false`, a lista vira "Histórico de alertas indisponível. A Solarman ainda não liberou a lista para este aplicativo.", e o cartão do Início diz "Indisponível", nunca "Nenhum ativo".
- Níveis: `notice` Informação, `warning` Aviso, `fault` Falha. O nome do alerta aparece como a Solarman envia, em inglês técnico. A tradução fica para quando a lista for liberada.

**Ajustes.** O intervalo salva ao tocar. A tarifa salva ao sair do campo ou com Enter, aceita vírgula e mostra "Salvo" ou o erro. O texto da cota vira "No máximo 494 chamadas por dia, das 548 do plano gratuito da Solarman", com o número da API. **[proposta]**

**Minha usina (web).** O nome do inversor vem de `INVERTER_NAME`, na API; sem ele, "Inversor". O espaço "Foto do telhado" usa a imagem da tela de login até o usuário fornecer uma foto. O repositório é público, então uma foto real da casa ficaria pública. **[proposta]**

**Web em tela estreita.** Abaixo de 1024 px, os cartões empilham e o menu lateral vira a barra de baixo do celular. **[proposta]**

## Aparência

- Cores: fundo `#F1EFEA` com os degradês `#F9CF94` e `#F6E3C4`; cartões `#FFFFFF`; cartão escuro `#171614`; texto `#171614` e `#5F5A53`; destaque `#F08A1C`; barras `#F8D9A8`; área da curva `#FBE3BF`; linhas `#E7E3DC`; online `#1E8E4E`; falha `#B3261E`.
- Outfit 300, 400, 500 e 600. Raios de 16 a 32 px. Os valores viram nomes no tema; os blocos não usam cores soltas.
- Ícone e abertura usam o símbolo do design sobre `#F1EFEA`.
- Área de toque de 44 px ou mais. Os gráficos têm descrição em texto para leitor de tela, como no design. Estado nunca depende só da cor.

**Formatos.** Potência com 2 casas; energia com 1 casa até 100 kWh, sem casas acima e em MWh com 1 casa a partir de 10.000 kWh; reais sem centavos nos cartões e com centavos na tabela; variação inteira com sinal; tensão e temperatura inteiras; corrente e frequência com 1 casa. Horários e datas usam o fuso que vem no próprio instante da API, que é o da usina, e não o do aparelho.

**Eixo da curva.** Das 06h às 18h, estendido se houver leitura fora disso, com marcas a cada 3 horas.

## Ambientes

| | Desenvolvimento | Produção |
|---|---|---|
| API | `http://<IP do computador>:8080` **[usuário]** | `https://<domínio do VPS>` **[usuário]** |
| Web | `http://<IP do computador>:8081` | `https://<domínio do VPS>` |
| Celular | "Zênite Dev", aceita HTTP | "Zênite", recusa endereço sem HTTPS |
| Pacote | `dev.psilva1982.zenite.dev` **[proposta]** | `dev.psilva1982.zenite` **[proposta]** |

- `EXPO_PUBLIC_API_URL` é a única variável dos apps. Ela é obrigatória e validada na abertura. Em desenvolvimento, fica em `.env.development.local`, fora do Git.
- "Zênite Dev" é uma versão de desenvolvimento: só abre com o Expo rodando no computador, que já precisa estar ligado por causa da API. O app independente do computador é o "Zênite", na etapa 3. **[proposta]**
- `APP_VARIANT` escolhe nome e pacote. Os dois apps podem ficar instalados juntos.
- O Metro do celular usa a porta 8082, porque a web usa a 8081.
- A API não muda. No `apps/api/.env` do computador: `API_BIND_ADDRESS=0.0.0.0`, `COOKIE_SECURE=false` e o endereço da web em `CORS_ALLOWED_ORIGINS`.
- Em desenvolvimento, a web precisa ser aberta pelo mesmo IP da API. Por `localhost`, o navegador não envia o cookie.
- **Risco aceito [proposta]:** em desenvolvimento, a senha da Solarman passa sem criptografia pela rede de casa, e a porta da API fica aberta a quem estiver nela. Hoje o `setup.md` diz o contrário e muda junto. Em produção, só HTTPS.

## Testes

- `core`: testes unitários dos services e formatos; repositories com o axios real e um adaptador falso, incluindo resposta fora do contrato, sem servidor e sessão encerrada.
- `ui`: blocos e gráficos com Testing Library, incluindo valores `null` e a descrição para leitor de tela.
- `apps`: Início nas situações da tabela, e as outras telas com o aviso, sem dados e com erro próprio, com respostas válidas pelo contrato. A web roda como web e o celular como Android.
- `turbo lint typecheck test build` passa. `build` exporta a web; o APK é um comando separado, porque demora.
- Conferência visual com o design a 390 e 1440 px, no emulador Android e no navegador.

## Critérios de aceite

1. Com a API do computador, o usuário entra e vê os dados reais da casa na web e no celular Android, com os mesmos números.
2. Fechar e abrir mantém a sessão nos dois. Sair em um não encerra o outro.
3. Todas as linhas da tabela de situações aparecem como descrito, com respostas simuladas.
4. Parar a API com o app aberto mantém os números com o aviso; abrir com a API parada mostra só o aviso.
5. No Histórico, quatro toques (Total, ano, mês, dia) chegam a qualquer dia desde a instalação. O total mostrado é o do app da Solarman.
6. O token não aparece no `localStorage`, no JavaScript da web nem em log.
7. O app "Zênite" compila em modo de produção e recusa um endereço `http://`.
8. Documentação, ADRs e `CLAUDE.md` atualizados.

## Documentação

`docs/apps/` (navegação, estado e sessão, blocos e tema, builds), `environment.md`, `setup.md` e `testing.md`; ADRs para blocos compartilhados, validação no repository e gluestack com NativeWind 4; `out-of-scope.md` sem o que foi entregue.

## A cargo de quem implementa

Divisão dos blocos em arquivos, nomes internos, animações discretas, ordem das telas e como simular as situações nos testes.
