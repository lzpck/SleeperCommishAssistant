# Commish Assistant

Ferramenta local para comissários de ligas do Sleeper acompanharem quem está de fato participando — e quem só está "de corpo presente".

## Como rodar

```bash
npm install
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000), vá em **Configurações**, informe seu username do Sleeper e clique em **Sincronizar agora**.

Deixe o servidor rodando durante os dias de jogo: um poller interno captura o status de lesão dos jogadores a cada 2 horas (ver `lib/poller.ts`), o que alimenta o alerta de "escalou jogador inativo". O intervalo é de propósito conservador — o endpoint da Sleeper usado retorna a base inteira de jogadores, então polling agressivo arrisca throttling.

## Critério de participação

Por manager, combinamos cinco sinais (ver `lib/flags.ts`):

- Lineup sem alterações por várias semanas seguidas
- Zero transações (waivers/adds/drops/trades) no mesmo período
- Escalou jogador em bye week como titular
- Escalou jogador com status OUT ou NA (inativo) como titular
- Deixou uma posição titular vazia no lineup

Bye week, lineup histórico e transações são avaliados desde a semana 1 da temporada (dado que a API do Sleeper já entrega retroativamente). Posição vazia também vale desde a semana 1, já que o dado já está salvo no histórico de lineups.

O alerta de jogador inativo (OUT/NA) só vale a partir do momento em que a aplicação começa a rodar, pois o Sleeper não expõe histórico de status de lesão — só o valor atual, capturado sozinho pelo poller a cada 30 minutos. Para não acusar um manager de um erro que não foi dele, o alerta só dispara se o status inativo já tiver sido capturado **antes do dia do jogo** do time do jogador (comparado contra o calendário da NFL, buscado num endpoint não-documentado da Sleeper — ver `lib/schedule.ts`). Se o status só aparece no mesmo dia do jogo ou depois, é tratado como ambíguo (pode ter sido uma lesão em campo) e não conta como erro.

Os limiares (quantas semanas de omissão viram "suspeito" ou "não participando") estão fixos em `lib/flags.ts`.

## Dados

- SQLite local em `data/commish.sqlite` (`node:sqlite`, sem dependência nativa) — ignorado pelo git.
- Escopo: só a temporada atual, sem histórico de temporadas passadas.
- Uso local apenas — sem deploy, sem autenticação.

## Atualizando o calendário de bye weeks

`lib/byeWeeks.ts` tem os bye weeks fixos da temporada 2026. Ao virar a temporada, atualize `BYE_WEEK_SEASON` e a tabela `BYE_WEEKS_2026` com o novo calendário oficial da NFL.
