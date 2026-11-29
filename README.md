# Commish Assistant

Ferramenta local para comissários de ligas do [Sleeper](https://sleeper.com) acompanharem quem está de fato participando — e quem só está "de corpo presente".

Ela detecta participação real a partir de sinais objetivos e manda os casos ambíguos para uma **fila de revisão humana**. O comissário decide; a ferramenta traz evidência, não sentença.

## Funcionalidades

- **Visão geral multi-liga**: quem precisa de ação, em primeiro lugar.
- **Painel por liga** e **perfil do manager** com evidências semana a semana.
- **Fila de revisões** com veredito do comissário, desfazer/reverter e navegação por teclado.
- **Mensagem de cobrança** pronta para enviar ao manager.
- Tema claro/escuro. Interface em português (pt-BR).

## Critério de participação

Por manager, combinamos cinco sinais (ver [lib/flags.ts](lib/flags.ts)):

| Sinal | Observação |
| --- | --- |
| Lineup sem alterações por várias semanas | desde a semana 1 |
| Zero transações (waivers/adds/drops/trades) no mesmo período | desde a semana 1 |
| Jogador em bye week como titular | desde a semana 1 |
| Posição titular vazia | desde a semana 1 |
| Jogador OUT/NA (inativo) como titular | só a partir de quando o app começa a rodar |

Os limiares (semanas até virar "suspeito" ou "não participando") são fixos em `lib/flags.ts`.

### Por que o alerta de OUT/NA é cauteloso

O Sleeper não expõe histórico de status de lesão, só o valor atual. Um poller captura esse status a cada 2 horas ([lib/poller.ts](lib/poller.ts)); o intervalo é conservador porque o endpoint usado devolve a base inteira de jogadores.

Para não acusar quem não errou, o alerta só dispara se o status inativo foi capturado **antes do dia do jogo** do time do jogador (calendário da NFL via endpoint não documentado do Sleeper, ver [lib/schedule.ts](lib/schedule.ts)). Se aparece no dia do jogo ou depois, é tratado como ambíguo e vai para revisão.

## Como rodar

Requisitos: Node.js recente com suporte a `node:sqlite` (testado com Node 26).

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000), vá em **Configurações**, informe seu username do Sleeper e clique em **Sincronizar agora**.

Deixe o servidor rodando nos dias de jogo para o poller capturar os status de lesão.

Outros comandos: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, `npm test`.

## Dados e escopo

- SQLite local em `data/commish.sqlite` (`node:sqlite`, sem dependência nativa), ignorado pelo git.
- Só a temporada atual, sem histórico de temporadas passadas.
- Uso local: sem deploy e sem autenticação. Não exponha o servidor na internet.

## Atualizando os bye weeks

[lib/byeWeeks.ts](lib/byeWeeks.ts) tem os bye weeks da temporada 2026. Ao virar a temporada, atualize `BYE_WEEK_SEASON` e a tabela de bye weeks com o calendário oficial da NFL.

## Stack

Next.js 16, React 19, Tailwind CSS 4, TypeScript, SQLite.

> Este projeto não é afiliado ao Sleeper.

## Licença

[MIT](LICENSE)
