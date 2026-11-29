# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Um único usuário: o comissário de ligas de fantasy football no Sleeper, usando localmente (sem deploy) durante a temporada, principalmente em dias de jogo, para saber quem de fato participa da liga e quem só está "de corpo presente".

## Product Purpose
Acompanhar a participação real dos managers em várias ligas do Sleeper e dar ao comissário evidências para agir. Sucesso: o comissário identifica rápido quem está ausente, sem acusar injustamente quem não errou.

## Positioning
Detecta participação real a partir de sinais objetivos (lineup parado, zero transações, jogador em bye ou OUT/NA escalado, slot titular vazio) e manda os casos ambíguos para uma fila de revisão humana, em vez de acusar automaticamente. O Sleeper não oferece isso.

## Operating Context
- Dados vêm da API do Sleeper, sincronizados sob demanda; um poller captura o status de lesão dos jogadores a cada 2 horas (o Sleeper não expõe histórico).
- SQLite local (`data/commish.sqlite`), só a temporada atual, sem autenticação.
- Telas: visão geral multi-liga, painel por liga, managers, fila de revisões, configurações.

## Capabilities and Constraints
- Cinco sinais por manager (ver `lib/flags.ts`), com níveis de alerta e limiares fixos.
- Alerta de OUT/NA só vale com status capturado antes do dia do jogo; o resto é ambíguo e vai para revisão do comissário, que dá o veredito.
- Toda a UI visível é em português (pt-BR).
- Há alternância de tema claro/escuro.

## Brand Commitments
Nome: Commish Assistant. Existe um `design-system/` no repositório (conteúdo ainda não documentado em DESIGN.md).

## Evidence on Hand
Dados reais das ligas do próprio comissário via Sleeper. Não há depoimentos, clientes ou métricas externas; não inventar.

## Product Principles
1. O comissário decide; a ferramenta traz evidência, não sentença.
2. Na dúvida, mostrar como ambíguo e pedir revisão, nunca acusar.
3. Útil de relance em dia de jogo: o que exige ação vem primeiro.
4. Português do Brasil, vocabulário de fantasy football do comissário.

## Accessibility & Inclusion
Nenhum requisito específico estabelecido.
