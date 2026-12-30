# Deploy da API e da web no VPS: design

**Data:** 2026-12-30
**Status:** aprovado em 2026-12-30

## Intenção

Publicar a API e o painel web do Zênite no VPS de quem é dono do projeto, atrás do Traefik que já roda lá. A publicação acontece sozinha quando a `develop` é juntada à `main`, e só nesse caso. Toda a documentação do deploy faz parte da entrega.

O Zênite continua sendo de uma única residência. Qualquer pessoa pode abrir o endereço, mas só vê a tela de login. O que muda ao ir para a internet é a exposição: o pedido inclui bloquear bots e força bruta no login.

| Parte | Endereço |
|---|---|
| Web | `https://solar.rstec.dev.br` |
| API | `https://solar-api.rstec.dev.br` |

O nome pedido no início era `solar_api`. Ele mudou porque o Let's Encrypt não emite certificado para nomes com `_`.

## Objetivos

1. Um merge da `develop` na `main` testa, publica e confere, sem nenhum passo manual.
2. Se a versão nova não ficar saudável, o VPS volta sozinho para a anterior.
3. Erros repetidos de senha bloqueiam quem errou, sem bloquear quem é dono.
4. Quem nunca viu o servidor consegue prepará-lo, publicar, voltar atrás e investigar uma falha só com `docs/deployment/`.

## Fora do escopo

- Backup do banco. Ele guarda pouco que não volte: as leituras vêm de novo da Solarman, e só a tarifa e o intervalo seriam refeitos à mão. Continua em `docs/out-of-scope.md`.
- R2, ambiente de homologação e publicação sem segundos de pausa.
- Assinatura e entrega do app Android. A documentação só mostra o endereço da API para gerar o app.
- Mudanças no repositório `traefik-router`.

## O que faria isto falhar

- Um segredo, o IP do VPS ou um dado da casa no repositório, em uma imagem ou no log do Actions. **Os três são públicos.**
- Uma publicação por outro caminho que não o merge da `develop` na `main`.
- Quem é dono ficar sem conseguir entrar por causa de um ataque de terceiros.
- Derrubar os outros sites que o mesmo VPS e o mesmo Traefik atendem.
- Um documento que mande fazer algo que não foi conferido, sem dizer isso.

## O que já existe

- `apps/api/Dockerfile` gera uma imagem distroless, sem shell. Os comandos são `serve`, `migrate` e `probe`. `/healthz` responde 200 quando o banco responde.
- `apps/api/compose.yaml` serve ao desenvolvimento e continua assim.
- `apps/web` gera arquivos estáticos em `dist`, com um único `index.html`. Nada os serve hoje. `EXPO_PUBLIC_API_URL` fica gravada no build, e a produção exige HTTPS.
- O login aceita só `ALLOWED_EMAIL` e permite 5 tentativas por minuto por endereço de conexão (`limitLogins`, em `session_middleware.go`). Atrás de um proxy, esse endereço é o do proxy.
- Não há `.github/`. A `develop` é a branch padrão, e a `main` ainda está no commit inicial, sem proteção.
- O Traefik é o v3.6, com a rede `traefik_public`, o entrypoint `websecure` e o resolver `letsencrypt` (desafio HTTP). Ele só expõe containers com `traefik.enable=true`.
- O domínio passa pelo Cloudflare. Em 2026-12-30, os dois endereços já chegavam ao Traefik, que respondia 404 por não haver nada publicado.

## Caminhos considerados

| Caminho | Prós | Contras |
|---|---|---|
| **A. Imagens prontas + SSH (escolhido)** | O VPS só baixa e roda. Voltar atrás leva segundos | Um passo único para tornar as imagens públicas |
| B. SSH + build no VPS | Dispensa o registro | Compilar disputa memória com os outros sites. Voltar atrás exige compilar |
| C. Imagens enviadas pelo SSH | Nada fica público | Cada deploy manda tudo de novo. Guardar versões fica por nossa conta |

Um runner próprio do GitHub no VPS foi descartado: em repositório público, um pull request de estranhos poderia rodar código no servidor.

## Publicação

```
push na main ─> confere a origem ─> lint, tipos, testes ─> monta e envia as imagens
             ─> SSH ─> baixa ─> migra ─> sobe ─> saudável? ── não ─> volta a anterior, falha
                                                    └─ sim ─> confere os endereços públicos
```

- **Gatilho:** push na `main`. O primeiro passo pergunta à API do GitHub se o commit veio de um pull request já juntado, com origem na `develop` deste repositório. Se não veio, o workflow termina sem publicar e diz por quê. Não há disparo manual.
- **Conferências:** `pnpm lint`, `pnpm typecheck`, `pnpm test` e o build da web. As mesmas rodam no pull request para a `main`, sem publicar nada, para a falha aparecer antes do merge.
- **Imagens:** `ghcr.io/psilva1982/zenite-api` e `ghcr.io/psilva1982/zenite-web`, com o SHA do commit como única tag, para `linux/amd64`. Só este job tem permissão de escrita em pacotes.
- **Uma por vez:** um deploy nunca é cancelado no meio. O seguinte espera.
- **Segredos do GitHub:** ficam no ambiente `production`, limitado à branch `main`: endereço e porta do VPS, chave SSH e chave do host. O host é sempre conferido. O usuário é sempre `deploy` e não é segredo: o GitHub apagaria essa palavra de todas as mensagens.
- **Actions de terceiros** são fixadas pelo SHA do commit.
- **Endereços públicos:** depois do deploy, o runner confere se a API responde e se a web entrega a versão nova. Uma falha aqui deixa o workflow vermelho, mas não volta a versão: a causa costuma ser DNS, Cloudflare ou Traefik, e a versão anterior falharia igual.

## No VPS

Tudo fica em `/opt/zenite`: `compose.yaml`, `deploy.sh`, `.env` e a versão atual. Os dois primeiros são cópias de `deploy/`, no repositório.

- **Serviços:** `zenite-db`, `zenite-migrate`, `zenite-api` e `zenite-web`. O prefixo é necessário: na rede do Traefik, o nome do serviço vira endereço, e um `api` ou `db` se misturaria com o de outro site. Só `zenite-api` e `zenite-web` entram na `traefik_public`. O banco fica em uma rede interna. Nenhum serviço publica portas.
- **`.env`:** os segredos da API, a senha do banco e o segredo da borda. É criado à mão, com permissão 600, e nunca sai do servidor. `deploy/.env.example` lista as variáveis.
- **Saúde:** `api` e `web` têm healthcheck. A imagem da API não tem shell, então a API ganha o comando `healthcheck`, que consulta o próprio `/healthz`.
- **`deploy.sh`:** baixa as imagens, roda as migrações, sobe e espera ficar saudável. Se algo falhar, volta à versão anterior sem rodar migrações. No primeiro deploy não há anterior: ele para e falha. Guarda as 3 últimas versões e apaga só imagens do Zênite.
- **Voltar atrás à mão:** `deploy.sh rollback [sha]`, sem migrações. Uma imagem antiga recusa rodar `migrate` em um banco mais novo.
- **O log do Actions é público:** o script escreve a saída do Docker em um arquivo do servidor e mostra só as próprias frases.
- **A chave SSH só publica:** um usuário `deploy`, com comando forçado e `restrict`, aceita apenas `deploy <sha> <impressão digital>`. A chave não volta versões, não abre terminal, não encaminha portas e não envia arquivos.
- **Arquivos do servidor desatualizados:** a impressão digital é a soma de `compose.yaml` e `deploy.sh`. Se a do servidor for diferente, o deploy recusa antes de mexer em algo e diz para copiar os arquivos. É um passo manual de propósito: quem roubasse a chave não conseguiria trocar o que roda.
- **Migrações** precisam funcionar com a versão anterior do código, porque voltar atrás não as desfaz. A regra entra em `docs/api/database.md`.

## A web

Um nginx sem root serve o `dist`:

- endereço que não é arquivo, como `/history`, recebe o `index.html`;
- arquivo que falta em `_expo/` ou `assets/` recebe 404, nunca o `index.html`;
- arquivos com hash no nome ficam em cache por um ano. O `index.html` é sempre conferido;
- um arquivo pequeno informa a versão publicada;
- respostas com `X-Robots-Tag: noindex`, HSTS, `nosniff` e proibição de abrir dentro de outro site.

## Proteções

**1. Só entra o que passou pelo Cloudflare deste domínio.** Uma regra do Cloudflare (Transform Rule, disponível no plano gratuito) acrescenta a cada pedido um cabeçalho com um segredo. O router do Traefik exige esse valor, por labels no `compose.yaml`. Sem ele, a resposta é 404.

A proposta aprovada falava em aceitar só os IPs do Cloudflare. A documentação deles avisa que esses IPs são comuns a todos os clientes, e que outro cliente poderia mandar um `CF-Connecting-IP` inventado. O segredo cumpre a mesma intenção, fecha esse caso e dispensa manter uma lista. O desafio do Let's Encrypt não passa por esse router e continua funcionando.

**2. A API vê o endereço real.** A variável opcional `CLIENT_IP_HEADER` diz de qual cabeçalho ler o endereço de quem acessa. Em produção, `CF-Connecting-IP`. Vazia, que é o padrão, vale o endereço da conexão, como hoje. Se o cabeçalho faltar ou não for um IP, também vale o da conexão.

**3. Bloqueio por senha errada.** Continua o limite de 5 tentativas por minuto. Além dele, 10 respostas `invalid_credentials` em uma hora bloqueiam o endereço por uma hora.

- Um login certo zera a conta. Falha da Solarman ou pedido inválido não conta.
- Durante o bloqueio, a senha não chega à Solarman, nem se estiver certa.
- A resposta é 429 com o código novo `login_blocked` e `Retry-After`. Os apps mostram "Muitas senhas erradas. Tente de novo em uma hora."
- Só o login é bloqueado. Quem já entrou continua usando.
- A conta fica na memória, tem tamanho limitado e zera quando a API reinicia.
- Não há trava geral, somando todos os endereços: com ela, um ataque deixaria quem é dono de fora. O custo é que um ataque vindo de muitos endereços só encontra o limite de cada um.
- O log registra o bloqueio, sem o e-mail nem a senha.
- **Logins deixam de contar no limite diário** (`SOLARMAN_DAILY_CALL_LIMIT`). Hoje contam, e quem soubesse o e-mail poderia errar senhas até as leituras do painel pararem. As chamadas continuam existindo na Solarman, que conta por ano.
- Não se sabe se a Solarman trava a conta depois de muitas senhas erradas. O login dela já é público, então o Zênite não cria esse risco.

## Cloudflare

O domínio usa o modo de TLS "Full": em 2026-12-30, o Traefik respondeu por HTTPS com o certificado provisório dele, o que os modos "Flexible" e "Full (strict)" não permitiriam. Nada muda nesse modo, porque ele vale para os outros sites do domínio. O modo antibot (Bot Fight Mode) precisa ficar desligado: ele pode barrar o app do celular e a conferência do deploy. Se a conferência encontrar um desafio do Cloudflare, ela diz isso.

## Suposições

Confirmadas por quem é dono em 2026-12-30. A primeira só fica provada no primeiro deploy.

- O SSH do VPS aceita conexão de qualquer endereço. Os runners do GitHub não têm IP fixo.
- O VPS é `x86_64`.
- O Bot Fight Mode está desligado.

## Documentação

Em inglês, até 80 linhas por arquivo, com um índice em `docs/deployment/README.md`:

| Tema | Conteúdo |
|---|---|
| Servidor | Preparar o VPS uma única vez: usuário, chave, pasta, `.env` |
| Cloudflare | DNS, modo de TLS, regra do cabeçalho |
| GitHub | Ambiente, segredos, regra da `main`, imagens públicas |
| Publicação | O que acontece no merge, como acompanhar, o primeiro deploy |
| Operação | Voltar atrás, logs, trocar segredos, atualizar os arquivos do servidor |
| Problemas | Do sintoma (404, 502, 521, 526, 1016, login bloqueado) à causa |

Também mudam: `environment.md`, `authentication.md`, `database.md`, `overview.md`, `builds.md`, `docs/README.md`, `out-of-scope.md`, o `README.md` (que ainda diz que o Zênite só vive em casa) e um ADR para a forma de publicar e outro para a confiança no endereço de quem acessa.

A documentação avisa que a API de casa e a do VPS somam chamadas na mesma conta da Solarman, porque cada uma só conta as suas.

## Como saber que funcionou

- **Testes automáticos:** bloqueio, contagem e cabeçalho na API. Texto novo nos apps. `deploy.sh` com um Docker falso: caminho feliz, versão que não sobe, primeiro deploy, comando recusado e arquivos desatualizados.
- **Ensaio no computador, antes do merge:** as duas imagens atrás de um Traefik v3.6 com a configuração do `traefik-router`, sem o Let's Encrypt. Conferir login, `/history`, 404 sem o segredo e a volta de versão.
- **No primeiro deploy real:** os dois endereços respondem pelo Cloudflare, o login funciona, e um pedido direto ao IP do VPS recebe 404.

O que só o deploy real prova (certificado, regra do Cloudflare e SSH de verdade) fica escrito como não conferido até acontecer.

## Passos que só quem é dono faz

1. Preparar o VPS e preencher o `.env`.
2. Criar a regra do cabeçalho no Cloudflare.
3. Criar o ambiente e os segredos no GitHub, e proteger a `main`.
4. Juntar a `develop` à `main`. O primeiro deploy para ao baixar as imagens, que nascem privadas: torná-las públicas e rodar de novo.

## Fica com quem constrói

A divisão dos jobs, os nomes dos segredos e do cabeçalho, o formato da impressão digital e do arquivo de versão, os tempos de espera, os limites de memória dos containers, a estrutura interna do bloqueio e a ferramenta de teste do `deploy.sh`.
