# README Showcase Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o README por uma vitrine de portfólio, em tom divertido, com emojis e cinco prints das telas reais com dados de exemplo.

**Architecture:** Um servidor temporário, fora do repositório, responde às rotas `/v1` com os dados de `packages/core/src/testing/fixtures.ts`. Os dois apps, abertos em portas próprias e apontados para ele, são fotografados. O repositório recebe só as imagens e Markdown.

**Tech Stack:** Expo SDK 58, Playwright (MCP), emulador Android, Node 24, Python com Pillow só para conferir.

**Spec:** `docs/superpowers/specs/2026-12-30-readme-showcase-design.md`

## Global Constraints

- Regras do repositório em `CLAUDE.md`. Commits sem `Co-Authored-By`. Nenhum push sem pedido do usuário. O repositório é público.
- README e docs em inglês; README com até 80 linhas; um emoji por título e poucos no texto.
- Nenhuma mudança no código dos apps ou da API. Nada é instalado no projeto.
- Nenhum dado real nas imagens nem no texto, inclusive o endereço da rede da casa.
- Imagens em `docs/images/`, até 500 KB cada.
- Os servidores nas portas 8080, 8081, 8082 e 8085 são do usuário: não usar nem parar.
- O que o texto disser de uma biblioteca é conferido no Context7. O README não cita versões, que já estão no catálogo do pnpm.
- `$S` é uma pasta temporária fora do repositório. `$R` é a raiz do repositório.

## Provado antes do plano (2026-12-30)

- **Dados:** o Node 24 importa `fixtures.ts` direto, sem compilar.
- **Relógio:** `page.clock.setFixedTime` na web, e `adb root` com `adb shell date` no AVD `Pixel_6`, bastam para "atualizado há 3 min". O `Pixel_8` tem Play Store e não aceita `adb root`.
- **Endereço:** o pacote do Expo leva dentro o conteúdo do `.env.development.local`, mesmo com `EXPO_NO_DOTENV=1`, mas os apps usam o `EXPO_PUBLIC_API_URL` do terminal. A prova é para onde vão os pedidos, não o conteúdo do pacote.
- **APK:** o que está em `apps/mobile/android` só tem arm64 e fecha ao abrir no emulador. Compilar só x86_64 leva 1m30s.
- **Tamanho:** a web em escala 1,25 dá 435 KB e 237 KB; em 1,5 a visão geral passa do limite. O celular em 720x1600 dá cerca de 220 KB.
- **Armadilha:** depois do login, `uiautomator dump` trava, porque o ponto de estado pulsa sem parar. Usar coordenadas e `screencap`.

As imagens do ensaio podem ser aproveitadas se passarem na conferência da Task 1. A de Início não passa: a barra diz 13:53 e a tela diz "há 4 min".

## Review Focus

1. Um dado real aparece em um print. → Task 1, Steps 3, 5 e 6
2. README aberto no tema escuro do GitHub: logo e imagens continuam legíveis. → Task 2, Step 5
3. README aberto no celular: nada passa da largura da tela, e os três prints do app continuam reconhecíveis. → Task 2, Step 5
4. Quem usa leitor de tela, ou está sem as imagens: cada uma tem um texto que diz o que ela mostra. → Task 2, Step 1
5. Alguém tenta rodar o projeto sem conta de desenvolvedor na Solarman: o README avisa antes do link. → Task 2, Step 3

## Estrutura de arquivos

```
README.md                   a vitrine
docs/README.md              ganha a linha das imagens
docs/out-of-scope.md        ganha o que a spec adiou
docs/images/README.md       o que é cada imagem, de onde vêm os números, como refazer
docs/images/*.png           web-overview, web-history, mobile-home, mobile-history, mobile-inverter
```

---

### Task 1: As imagens

**Files:**
- Create: `docs/images/{web-overview,web-history,mobile-home,mobile-history,mobile-inverter}.png`, `docs/images/README.md`
- Modify: `docs/README.md` (tabela)
- Fora do repositório: `$S/example-api.ts`

**Interfaces:**
- Produces: os cinco arquivos acima. Web com 1800 px de largura, celular com 720x1600.

- [ ] **Step 1: Servidor de exemplo**

`node $S/example-api.ts $R 18080`, só em `127.0.0.1`. Responde às rotas de sessão e de leitura do contrato, em `/v1`, com as funções `build*` de `fixtures.ts`, e escreve cada pedido no terminal. Três cuidados:
- `GET /alerts` responde `buildAlerts({ available: false, items: [] })`;
- `POST /sessions` devolve `token` só quando o corpo tem `client: "mobile"`;
- CORS com a origem do pedido, `Access-Control-Allow-Credentials: true` e resposta 204 ao `OPTIONS`.

- [ ] **Step 2: Web no ar**

Em `apps/web`: `TMPDIR=$S/tmp-web CI=1 EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:18080 pnpm exec expo start --web --port 8091`. O `TMPDIR` separa o cache do Metro do usuário.

- [ ] **Step 3: Fotografar a web**

No Playwright, um contexto novo por imagem: largura 1440, `deviceScaleFactor: 1.25`, `pt-BR`, `America/Sao_Paulo`, `page.clock.setFixedTime("2026-12-29T13:53:00-03:00")` antes de abrir, barras de rolagem escondidas por CSS e 3 s de espera para o movimento terminar.

| Arquivo | Endereço | Altura |
|---|---|---|
| `web-overview.png` | `/` | 1106 |
| `web-history.png` | `/history?period=month&date=2026-12` | 1053 |

Registrar o host de cada pedido. Esperado: só `localhost:8091` e `localhost:18080`.

- [ ] **Step 4: App no ar**

1. Se `$S/emulator.apk` não existir: copiar o APK atual de `apps/mobile/android/app/build/outputs/apk/debug` para `$S/apk-backup`, compilar em `apps/mobile/android` com `APP_VARIANT=development ./gradlew :app:assembleDebug -PreactNativeArchitectures=x86_64 --max-workers=8`, copiar o resultado para `$S/emulator.apk` e devolver o original. `cmp` confirma a devolução.
2. `emulator -avd Pixel_6 -no-window -no-audio -read-only -no-snapshot -timezone America/Sao_Paulo -port 5580`. Com `-read-only`, o AVD do usuário não muda.
3. Em `apps/mobile`, o mesmo comando do Step 2 com `TMPDIR=$S/tmp-mobile`, `APP_VARIANT=development`, `EXPO_NO_DEV_MENU=1` e `expo start --dev-client --port 8092`.
4. `adb root`, `settings put global auto_time 0`, `wm size 720x1600`, `wm density 280`, `adb reverse` das portas 8092 e 18080, instalar o APK.
5. Abrir `zenite-dev://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8092&disableOnboarding=1&disableFab=1&disableAutoLaunch=1` e entrar com `me@example.com` e qualquer senha.

- [ ] **Step 5: Fotografar o app**

Barra do sistema limpa pelo modo de demonstração (`com.android.systemui.demo`: relógio 1353, bateria cheia, sem notificações). Fechar o app, `adb shell date 122913532026.00`, abrir de novo e fotografar as três telas em menos de um minuto, trocando de aba por toque: Histórico (278,1484), Inversor (439,1484), Início (118,1484), com 4 s de espera em cada.

Esperado: o servidor de exemplo registrou os pedidos do app, e Início diz "atualizado há 3 min".

- [ ] **Step 6: Conferir cada imagem, aberta em tamanho real**

- Valores de exemplo: 3,42 kW, 18,6 kWh, 512 kWh, R$ 486, 14,3 MWh.
- Sem e-mail, número de série, endereço de rede, aviso de erro, botão do Expo, barra de rolagem ou quadrado de foco no sino.
- Nenhum cartão cortado, e o relógio da barra combina com a idade da leitura.
- Até 500 KB cada: `ls -l docs/images`.

- [ ] **Step 7: Documentar**

`docs/images/README.md`: tabela com cada arquivo e a tela que mostra; os números vêm de `packages/core/src/testing/fixtures.ts` e não são da casa; o porquê, que é o repositório ser público; e, em poucas linhas, como refazer (servidor de exemplo, relógio em 2026-12-29 13:53, APK x86_64, conferir para onde vão os pedidos).
`docs/README.md`: linha `| [Images](images/README.md) | Pictures of the apps used in the README, with example data |`.

- [ ] **Step 8: Desligar e gravar**

Parar emulador, os dois Metros, o servidor de exemplo e o processo do Gradle que esta tarefa iniciou. `git status` mostra só `docs/`.

```bash
git add docs/images docs/README.md
git commit -m "docs: add pictures of the apps with example data"
```

---

### Task 2: O README

**Files:**
- Modify: `README.md` (inteiro), `docs/out-of-scope.md`
- Fora do repositório: `$S/check-readme.py`

**Interfaces:**
- Consumes: os cinco arquivos de `docs/images/` da Task 1.

- [ ] **Step 1: Escrever a conferência**

`python3 $S/check-readme.py $R` termina com erro e diz a linha quando:
- `README.md` passa de 80 linhas;
- um link ou `src` relativo aponta para algo que não existe, ou para uma âncora que não existe no arquivo;
- uma imagem está sem `alt`, ou passa de 500 KB;
- uma das oito seções da spec falta ou está fora de ordem;
- uma das cinco imagens não é usada;
- aparece um endereço `192.168.` ou um e-mail.

- [ ] **Step 2: Rodar no README atual**

Esperado: FALHA, com as seções e as cinco imagens em falta.

- [ ] **Step 3: Escrever o README**

Seções e ordem da spec. O que o texto precisa respeitar:

| Seção | Decidido |
|---|---|
| ☀️ Zênite | `packages/ui/assets/logo.svg`. Abertura: "The sun clocks in at 6 a.m. Zênite keeps the timesheet." Depois, uma frase séria: solar generation monitor for one house, with a web panel, an Android app and a Go API. `web-overview.png` na largura toda |
| 👀 Take a look | Os três do celular lado a lado, `width="30%"`, centralizados; `web-history.png` abaixo. Uma linha: example data, interface in Brazilian Portuguese |
| 🤔 Why it exists | Os dados que a Solarman coleta, em telas mais simples que as do app dela, para uma única casa |
| 🧠 The fun parts | Cinco itens, título curto e até duas linhas cada, com link para a fonte |
| 🏗️ How it fits together | Diagrama de `docs/architecture/overview.md` sem os protocolos, porque em casa ainda não há HTTPS. Tabela da stack por aplicação, só nomes |
| 🚀 Run it | Avisa antes do link: needs a Solarman account with API credentials (App ID and App Secret). Link para `docs/development/setup.md`, sem repetir comandos |
| 🚧 Not yet | iOS: the same code should run, never built. Not on the internet yet. Link para `docs/out-of-scope.md` |
| 👋 Made by | <https://github.com/psilva1982> e <https://psilva1982.dev>. Link para `docs/README.md` |

Os cinco itens, com os números e termos exatos:

| Item | Afirmação | Link |
|---|---|---|
| Limite de chamadas | At most 494 planned calls a day at the 5-minute interval, out of about 548 of the free plan. Nobody looking, no calls | `docs/architecture/quota-and-cache.md` |
| Credenciais | Só a API as tem; the apps never call Solarman | ADR 0001 |
| Contrato | One OpenAPI file; oapi-codegen generates the Go server, Orval the client, the Zod schemas and the TanStack Query hooks | ADR 0002 |
| Falha nunca é zero | Every answer is checked against the contract; an unknown value is "—", never 0 | `docs/apps/state-and-session.md` |
| Mola | One spring table for both apps, and it obeys "reduce motion" | `docs/apps/motion.md` |

Consultar no Context7 antes de escrever: o que o Orval gera e o que é o Expo Router.

- [ ] **Step 4: Rodar a conferência**

Esperado: PASSA. Depois, abrir cada documento da coluna Link e confirmar a afirmação.

- [ ] **Step 5: Olhar renderizado**

Converter com `gh api markdown -f mode=gfm -F text=@README.md` (manda o texto ao GitHub, sem publicar), montar uma página local com as imagens e abrir no Playwright em 1012 px e 390 px de largura, em fundo claro e em `#0d1117`.
Esperado: sem rolagem lateral em 390 px, logo reconhecível no escuro, tabelas inteiras, prints do celular na mesma linha.

- [ ] **Step 6: Registrar o que foi adiado**

Em `docs/out-of-scope.md`, uma seção curta "Showcase": a moving picture of the motion in the README, a license, and the description of the repository on GitHub. A demonstração na internet já está em "Next stage: publication".

- [ ] **Step 7: Verificar e gravar**

`git diff --stat develop` mostra só `README.md` e `docs/`. `pnpm lint` e `pnpm typecheck` passam.

```bash
git add README.md docs/out-of-scope.md
git commit -m "docs: turn the README into a showcase"
```
