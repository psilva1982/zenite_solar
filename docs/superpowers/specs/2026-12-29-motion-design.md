# Movimento nos aplicativos web e celular

Data: 2026-12-29 · Situação: aguardando aprovação do usuário

Legenda: **[usuário]** decisão do usuário · **[proposta]** decisão minha, a confirmar na aprovação · **[verificar]** suposição a provar na implementação.

## Intenção

O usuário abre o Zênite todo dia e disse: "o app parece estático, quero transições mais suaves". Hoje quase nada se move: um botão tocado só clareia, e telas, números, barras e avisos trocam de uma vez. Esta entrega dá movimento com mola aos dois apps, com `react-native-reanimated` **[usuário]**, que já está instalado (4.7.1) e sem uso.

O usuário comparou três estilos em um protótipo clicável e escolheu o com mola: as coisas passam um pouco do ponto e voltam. **[usuário]**

## Objetivos

- Todo toque tem resposta imediata, e toda troca de tela, período, número e aviso tem uma transição com mola.
- O movimento mostra para onde a pessoa foi: o conteúdo vem do lado da opção escolhida.
- Web e celular com a mesma mola, escrita uma vez em `packages/ui`.

## Fora desta entrega

- Vibração ao toque, porque exige biblioteca nova. **[proposta]**
- Gestos, como arrastar para trocar de tela ou de mês. **[proposta]**
- Valor ao passar o mouse nos gráficos e fundo escuro à noite, já adiados na etapa anterior.
- As transições de login e da tela Alertas do celular, que são as do sistema e continuam como estão. **[proposta]**

## O que seria um fracasso

- Um número passar por valores que não existem. Números não contam a partir do zero: trocam direto para o valor novo. **[proposta]**
- O valor ou as barras de um período aparecerem parados sob o título de outro.
- Um conteúdo ficar invisível, cortado ou no meio do caminho porque a animação não rodou ou foi interrompida.
- O movimento atrasar um dado ou bloquear um toque.
- O app se mexer sozinho a cada leitura e cansar com a tela aberta.

## Abordagens

| Abordagem | Prós | Contras |
|---|---|---|
| **1. Peças próprias** com valores compartilhados e `withSpring` | Mola de verdade, igual nos dois apps; em toques seguidos continua de onde estava; `withSpring` já respeita "reduzir movimento" | Mais arquivos nossos; na web a conta roda junto com o resto da página |
| 2. Transições no estilo CSS do Reanimated, com curva que imita a mola | Menos código; na web o navegador anima | A curva tem duração fixa e recomeça a cada toque; "reduzir movimento" teria que ser tratado em cada bloco |
| 3. Movimentos prontos (`entering`, `exiting`, `layout` com `springify`) | O menor código | A documentação diz que a mola deles ainda não funciona na web |

**Escolha: 1 [usuário].** Duas exceções:

- **Troca de telas do celular [usuário]:** usa a mola que a navegação do Expo Router já oferece (`transitionSpec` e `sceneStyleInterpolator` das abas, feitos com o `Animated` do React Native), com os mesmos valores da nossa. Usar o Reanimated ali exigiria reescrever a navegação.
- **Movimentos sem fim** (ponto que pulsa e cartão de espera) **[proposta]**: usam a animação CSS do Reanimated, para o navegador não refazer contas o dia inteiro. A peça que os desenha trata "reduzir movimento".

## A mola

Uma tabela só, em `packages/ui`, usada pelas peças e pela navegação do celular. Massa 1 e amortecimento pela metade (relação 0,5), que é o balanço do protótipo escolhido:

| Mola | Rigidez | Amortecimento | Assenta em | Uso |
|---|---|---|---|---|
| rápida | 1100 | 33 | 0,4 s | Toque |
| padrão | 500 | 22,4 | 0,6 s | Marcador, telas, textos, aviso, entrada na web |
| lenta | 360 | 19 | 0,75 s | Cartões ao abrir, barras |

Mudança de cor e opacidade não balança: leva 0,18 s, sem mola.

## O que se move

| Elemento | Onde | Movimento |
|---|---|---|
| Botões, itens dos menus, opções e barras dos gráficos | Dois apps | Encolhem para 0,9 enquanto apertados e voltam com mola. A linha "Alertas" do celular, que é larga, encolhe para 0,97. Linhas de tabela não encolhem |
| Marcador da opção escolhida | Menu de baixo, menu lateral da web, Dia/Mês/Ano/Total, intervalo de atualização | Anda até a nova opção. A cor do texto e do ícone acompanha, e nenhum rótulo fica ilegível no caminho. Na primeira vez, e quando a janela muda de tamanho, aparece já no lugar |
| Telas do celular | Quatro abas | A tela antiga sai inteira para um lado e a nova entra pelo outro, no sentido do menu. O fundo fica parado, como no protótipo: hoje cada tela tem o seu, e o balanço mostraria uma faixa vazia na borda |
| Páginas da web | Quatro páginas do painel | Entrada curta **[usuário]**: a página antiga some na hora; o título e os cartões da nova entram em sequência, de 36 px, com 35 ms entre um e outro. Vêm de baixo quando o destino está abaixo no menu, e de cima quando está acima. O menu lateral e o fundo ficam parados. Vale também para o botão voltar, para links e para a janela estreita |
| Cartões ao abrir | Celular | Quando os primeiros dados chegam, os cartões entram em sequência: sobem 46 px, crescem de 0,88 e aparecem, com até 90 ms entre um e outro. O último começa em no máximo 0,45 s |
| Números grandes | `QuantityText` | Quando o valor muda, o novo entra deslizando 34 px: de baixo em uma leitura nova, e do lado da seta ou da opção em uma troca de período. O antigo some na hora, e só o número que mudou se mexe |
| Título do período | Histórico | Desliza do lado da seta ou da opção |
| Barras | Gráficos de mês, ano e total | Crescem da linha de base em sequência na primeira vez. Depois, cada barra vai da altura antiga para a nova |
| Curva | Gráfico do dia | Desenha-se da esquerda para a direita em cerca de 1 s, sem mola; o ponto da última leitura salta no fim. Repete quando o dia muda, não quando chega uma leitura |
| Barra de proporção | Medidas do inversor | A largura muda com mola |
| Aviso de situação | Início das telas | Abre espaço e empurra o conteúdo ao entrar; fecha o espaço ao sair, sem mola e em 0,26 s |
| Mensagens curtas (`LiveText`) e painel de erro | Dois apps | Aparecem subindo 8 px |
| Ponto de estado | Menu lateral, topo das telas do celular | Pulsa a cada 1,6 s, só na situação "gerando" e com dados atuais. Em repouso, em falha, sem dados ou "Atualizando", fica parado. Os pontos da lista de alertas não pulsam |
| Cartão de espera | Dois apps | Clareia e escurece devagar, em 1,2 s |
| Passar o mouse | Web | A cor muda em 0,18 s em vez de na hora |

As distâncias e escalas são as do protótipo. Quem implementa pode ajustá-las em até 20 % se algo ficar cortado, e registra a mudança.

### Quando a entrada se repete [proposta]

- **Celular:** uma vez por tela a cada abertura do app. Voltar a uma aba já vista só corre a tela, sem refazer cartões e gráficos.
- **Web:** a cada troca de página, porque a página é montada de novo. Trocar de período ou de data no Histórico não é trocar de página.
- **Leitura nova:** nunca repete a entrada. Muda o número que mudou, a barra que mudou e o fim da curva.
- **Cartão que é só espera** (como os do Início do celular antes dos dados): o cartão de espera aparece sem entrada, e o cartão de verdade entra quando os dados chegam.
- **Cartão com moldura já em uso** (como "Geração", que tem setas ou períodos antes dos dados): a moldura entra com a página, e depois só o conteúdo de dentro muda. O que a pessoa já vê e pode tocar nunca some para entrar de novo.

### Troca de período [proposta]

Hoje, ao tocar na seta, o gráfico, o total e o resumo somem por pelo menos meio segundo, mesmo quando o período já foi lido. A espera existe para não gastar chamadas da Solarman, então continua valendo só para o que precisa ser buscado:

- **Período já em memória:** aparece na hora, e as barras vão direto de uma altura para a outra. A busca, se for preciso atualizar, continua saindo meio segundo depois da última seta.
- **Período a buscar:** o título muda na hora, as barras descem até a linha, a curva some e o total vira linha de espera. Quando os dados chegam, as barras sobem, ou a curva se desenha.
- **Tamanho durante a espera:** o gráfico, o cartão do resumo e a tabela da web guardam o tamanho que tinham, sem valores nem rótulos do período anterior. O tamanho muda uma vez só, quando os dados chegam, e só se o período novo tiver outras linhas: um dia, por exemplo, não tem tabela.
- **Falha ao buscar:** o painel de erro entra no lugar, como hoje.

**Na web, escolher um período não pode parecer troca de página.** Hoje os botões de período, as barras e as linhas da tabela criam uma entrada no histórico do navegador, e isso remonta a página do Histórico; só as setas não remontam. Ficam como estão a entrada por período, documentada em `docs/apps/navigation.md`, e a volta ao topo da página. Mesmo assim, o marcador anda, as barras partem da altura antiga e a entrada da página não se repete, também ao usar o voltar do navegador entre dois períodos. Manter a página montada ou entregar o estado visual antigo à nova fica a cargo de quem implementa.

As barras de um período nunca ficam paradas sob o título de outro, e não respondem ao toque enquanto descem. Vale para o Histórico dos dois apps e para o cartão "Geração" da web.

## Regras para todo movimento

- **Dados primeiro:** o texto novo está na tela, e disponível ao leitor de tela, no mesmo instante em que hoje estaria. Só a aparência se move.
- **Toque sempre vale:** dá para tocar em algo que ainda está entrando, e trocar de ideia no meio do caminho. O movimento parte de onde está.
- **O que sai** não recebe toque nem foco e não é lido pelo leitor de tela.
- **"Reduzir movimento" ligado:** nada se desloca, cresce ou pulsa; tudo aparece no lugar final. Mudança de cor pode continuar. O valor é lido ao abrir o app, que é o que o Reanimated oferece.
- **Acessibilidade igual à de hoje:** as peças não criam nós a mais para o leitor de tela, o foco visível acompanha o botão, e a área de toque continua com 44 px ou mais.
- **Uma lista só de valores:** nenhuma tela ou bloco escreve duração, distância ou mola própria.

## Estrutura

```
packages/ui/src/motion    valores da mola e peças: toque, marcador, entrada, troca de texto, abre e fecha, pulso
packages/ui/src/blocks    os blocos atuais passam a usar as peças
packages/ui/src/charts    altura das barras e desenho da curva
packages/core             período em memória aparece na hora; quando o ponto pode pulsar
apps/mobile               mola das abas, fundo parado, ordem de entrada dos cartões
apps/web                  sentido e ordem da entrada da página, marcador do menu lateral
```

- As dependências não mudam: `ui` continua sem importar `core`. O sentido, a ordem e "pode pulsar" chegam por propriedades.
- As telas não conferem a plataforma. Uma diferença entre web e celular fica dentro da peça.
- Nenhuma biblioteca nova.

## A verificar na implementação

- **[verificar]** Animar a altura de 31 barras sem engasgo no celular do usuário (Galaxy S10e, Android 12). Se não der, mover a barra inteira para cima e para baixo dentro da coluna, sem deformar os cantos.
- **[verificar]** Classes do NativeWind em componentes animados, nos dois apps. Se falhar, a peça anima uma `View` por fora e a classe fica na de dentro.
- **[verificar]** Manter o Histórico da web montado ao escolher um período, com uma entrada no navegador para cada um.
- **[verificar]** Tocar em várias abas seguidas durante a transição não deixa tela em branco.
- **[verificar]** Os testes atuais com o Reanimated no Jest, no Android e no navegador simulado.

## Testes

- **Peças e blocos (`packages/ui`):** estado inicial, estado final e interrupção no meio, com relógio simulado; "reduzir movimento" leva direto ao final; o aviso que sai não é lido nem tocado.
- **`core`:** período em memória aparece sem espera e sem chamada a mais; período novo só é buscado meio segundo depois da última seta; o ponto pulsa só em "gerando" com dados atuais.
- **Apps:** as rotas reais, com os testes atuais passando sem enfraquecer nenhum; troca de tela, de período, aviso que entra e sai, e leitura nova que não repete a entrada.
- **À mão:** navegador e emulador, com "reduzir movimento" ligado e desligado. Depois, o celular do usuário.

## Critérios de aceite

1. Os movimentos da tabela acontecem nos dois apps, com a mesma mola.
2. Tocar rápido em abas, períodos e setas nunca deixa tela em branco, marcador fora do lugar ou barra na altura errada.
3. Um período já visto aparece sem espera, e o número de chamadas à API não aumenta.
4. Durante a espera de um período novo não aparece nenhum valor do anterior, e nada na tela muda de tamanho até os dados chegarem.
5. Com o app aberto por três leituras seguidas, só se move o que mudou.
6. Com "reduzir movimento" ligado, nada se desloca nem pulsa, e tudo funciona.
7. No celular do usuário, em modo de produção, no máximo 5 % dos quadros atrasam na troca de aba e de mês. A versão "Zênite" recusa endereço sem HTTPS, e o servidor com HTTPS é da próxima etapa. Por isso a medida usa uma versão feita só para medir, que aceita o endereço da rede de casa, tem outro nome e identificador, não entra no Git e é desinstalada no fim. A instalação no celular depende da permissão do usuário na hora. **[proposta]**
8. Com o painel web parado na Visão geral, o movimento do ponto não mantém o código da página trabalhando.
9. `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build` passam.
10. O usuário confere nos dois apps e aprova a sensação da mola.

## Documentação

- Novo `docs/apps/motion.md`: peças, valores, quando a entrada se repete e regras.
- ADR 0007: peças próprias com a mola do Reanimated, com as duas exceções.
- Atualizar `docs/apps/blocks-and-theme.md`, `docs/apps/state-and-session.md` (período em memória), `docs/development/testing.md`, os índices e `docs/out-of-scope.md` (vibração e gestos).

## A cargo de quem implementa

Nomes e divisão das peças em arquivos, como medir a posição do marcador, como passar o sentido da navegação para a página, a ordem das tarefas e como simular o tempo nos testes.
