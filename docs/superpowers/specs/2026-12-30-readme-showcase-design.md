# README como vitrine

Data: 2026-12-30 · Situação: aprovado pelo usuário em 2026-12-30

Legenda: **[usuário]** decisão do usuário · **[proposta]** decisão minha, aceita na aprovação · **[verificar]** suposição a provar na implementação.

## Intenção

O Zênite fará parte do portfólio do usuário, e quem chega ao README é qualquer pessoa que visite o GitHub dele. **[usuário]** O README atual tem 11 linhas e serve de índice para quem já conhece o projeto. O novo apresenta o projeto a quem nunca ouviu falar dele, em tom divertido, com emojis e com prints da web e do app. **[usuário]**

O sistema só roda na casa do usuário e não há demonstração para abrir, então os prints fazem esse papel.

## Objetivos

- Quem passa os olhos entende em segundos o que é e como se parece.
- Quem avalia código encontra as decisões interessantes, cada uma com link para o documento que a explica.
- O texto só afirma o que o repositório sustenta.

## Fora desta entrega

- Demonstração na internet, vídeo ou GIF. **[proposta]**
- Arquivo de licença e descrição do repositório no GitHub, hoje ausentes. **[proposta]**
- Qualquer mudança no código dos apps ou da API. **[proposta]**

## O que seria um fracasso

- Um dado real aparecer em um print: e-mail, número de série, endereço da rede ou geração da casa.
- Prometer o que não existe, como iOS pronto, demonstração ou lista de alertas funcionando.
- A piada atrapalhar a informação, ou o README repetir instruções que já estão em `docs/`.

## Abordagens

| Abordagem | Prós | Contras |
|---|---|---|
| **A. Vitrine**: telas primeiro, engenharia logo depois | Serve ao visitante apressado e ao técnico | Cada decisão ganha só uma ou duas linhas |
| B. Estudo de caso, em ordem cronológica | Mostra melhor o raciocínio | Longo, perde quem só passa os olhos |
| C. Técnico primeiro, prints no fim | Agrada a quem avalia código | Esconde a parte mais atraente |

**Escolha: A [usuário].**

## O README

Em inglês, como manda o `CLAUDE.md`, com até 80 linhas. Um emoji por título e poucos no texto. **[proposta]** A ordem:

| Seção | Conteúdo |
|---|---|
| ☀️ Zênite | Logo, frase de abertura, uma frase séria dizendo o que é, print da visão geral na web |
| 👀 Take a look | Três prints do app lado a lado e o histórico na web. Uma linha avisa que os números são de exemplo e que a interface é em português |
| 🤔 Why it exists | Os dados que a Solarman coleta, em telas mais simples que as do app dela, para uma única casa |
| 🧠 The fun parts | As cinco decisões abaixo |
| 🏗️ How it fits together | O diagrama curto de `docs/architecture/overview.md` e a stack em uma tabela |
| 🚀 Run it | Link para `docs/development/setup.md`, avisando que exige credenciais da Solarman |
| 🚧 Not yet | iOS nunca compilado, publicação na internet, link para `docs/out-of-scope.md` |
| 👋 Made by | <https://github.com/psilva1982> e <https://psilva1982.dev> **[usuário]** |

### The fun parts

| Decisão | Fonte |
|---|---|
| No máximo 494 chamadas por dia no intervalo de 5 minutos, de cerca de 548 do plano gratuito, e nenhuma quando ninguém está olhando | `docs/architecture/quota-and-cache.md` |
| As credenciais da Solarman ficam só na API | ADR 0001 |
| Um contrato OpenAPI gera o servidor em Go e o cliente dos dois apps | ADR 0002 |
| Os apps conferem cada resposta, e uma falha nunca vira zero: valor desconhecido é "—" | ADR 0005 e `docs/apps/state-and-session.md` |
| Uma só mola move os dois apps, e respeita "reduzir movimento" | ADR 0007 e `docs/apps/motion.md` |

O que o texto disser sobre as bibliotecas é conferido no Context7, nas versões do projeto. **[usuário]**

## Os prints

São as telas reais dos dois apps, com os dados de exemplo de `packages/core/src/testing/fixtures.ts`: `me@example.com`, série `0000000000`. **[proposta]**

| Arquivo | Tela |
|---|---|
| `web-overview.png` | Visão geral, em 1440 px de largura |
| `web-history.png` | Histórico do mês |
| `mobile-home.png` | Início |
| `mobile-history.png` | Histórico |
| `mobile-inverter.png` | Inversor |

- **Lugar:** `docs/images/`, com um `README.md` que diz o que é cada um e de onde vêm os números. `docs/README.md` ganha a linha correspondente. **[proposta]**
- **Captura:** um servidor temporário local, fora do repositório, responde às rotas `/v1` com os dados de exemplo. A web é aberta no Playwright e o app no emulador Android, os dois apontados para esse servidor por variável de ambiente, sem tocar nos arquivos `.env`. **[proposta]**
- **Relógio:** os dados de exemplo são de 2026-12-29 às 13:50. O servidor os desloca, ou o relógio do navegador e do emulador é ajustado, para as telas não aparecerem como desatualizadas. **[verificar]**
- **Alertas:** respondem `available: false`, como na instalação de hoje, para o print não mostrar uma lista que a Solarman ainda não liberou. **[proposta]**
- **O que está rodando fica como está:** a API na porta 8080 e os servidores de desenvolvimento nas 8081 e 8082 não são parados nem usados. **[proposta]**
- **Tamanho:** até 500 KB por imagem. **[proposta]**

## Como saber que ficou pronto

- Cada print foi aberto e olhado, sem dado real nem marca de ferramenta de desenvolvimento.
- Todos os links e imagens do README apontam para algo que existe.
- Cada afirmação bate com o documento citado como fonte.
- O README foi visto renderizado, em largura de computador e de celular.

## A critério de quem constrói

As palavras e as piadas, o alinhamento das imagens e o modo de escrever o servidor temporário.
