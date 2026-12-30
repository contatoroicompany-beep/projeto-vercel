# Auditoria da Fase 0.5 (parada geral e automático desligado)

Rodada 1: 9 agentes, 30/12/2026. Cada achado foi conferido no código antes de aceitar.

## Corrigidos nesta rodada (com teste que falhava antes e passa depois)
| # | Achado | Correção | Teste |
|---|---|---|---|
| 1 | Frete com erro virava R$ 0 e o lucro saía "completo" | Envio sem preço fica sem frete e aparece como faltando | `sync-sales.freight.test.ts` |
| 2 | Relâmpago e oferta do dia entravam no automático | Sempre `pending` (`requires_approval_type`) | `engine/classify.test.ts` |
| 3 | Parada geral não valia para saída em lote e aplicar título | Checam `stopAll` (HTTP 423); `copy_applied` auditado | `stop-all-writes.test.ts` |
| 4 | Fila repetia itens (requeue de todos os "em andamento") | Só itens velhos (5 min); cada tick devolve só os seus | `run-sweep-tick.test.ts` |
| 5 | Limite diário furado por varreduras simultâneas | Reserva atômica de vaga (`reserveAuto`, um UPDATE) | `act-on-product.test.ts` (lógica); atomicidade depende do banco |
| 6 | Entrada sem releitura | Relê as propostas e só marca aplicada se confirmado | `act-on-product.test.ts` |
| 7 | Renovação de token sem trava | Trava por conta (advisory lock) + uma renovação por vez no processo | `http-ml-auth-token-provider.test.ts` |
| 8 | Sem nova tentativa nem limite de tempo | `resilientFetch`: timeout, 429/5xx em leitura, só 429 em escrita | `resilient-fetch.test.ts` |
| 9 | Regras da seção 9.1 ausentes | Teto de 20% de alta, 7 dias sem troca, uma promoção de preço por rodada | `act-on-product.test.ts` |
| M | Parada de um usuário travava o lote inteiro | Item da conta parada vira "held: parada geral"; outras contas seguem | `run-sweep-tick.test.ts` |
| M | Retomar podia religar o automático | `resume` grava automático desligado; ligar é condicional à ausência de parada | (banco) |
| M | Mudança de controles sem histórico | `controls_changed` no `action_log` | (rota) |
| M | Dono do anúncio com falha de rede era guardado para sempre | Só guarda resposta real | `http-ml-auth-token-provider.test.ts` |

## Descartado
- `error.tsx` com `retry`: a documentação do Next desta versão usa `retry`. Alarme falso.

## Abertos (não corrigidos)
- Casos de teste do prompt sem código: empate de volume, ACOS/ROAS de equilíbrio, TACOS, classes de proposta (fases 3 e 4).
- Preço mínimo: R$ 84,94 no código (arredonda para cima) × R$ 84,93 no JSON. Decisão do Carlos.
- Preço mínimo não reconsulta tarifa e frete por faixa; sem tarifa fixa nem embalagem.
- Pedido cancelado depois de importado continua na base; custo e imposto de vendas antigas usam a ficha atual.
- Imposto do Lucro Real: percentual único é aproximação até a contabilidade informar a regra.
- Documentação oficial do Mercado Livre não conferida (domínio bloqueado na rede da sessão): `api-verificada.md`.
- `findOldestRunning` é global; migração `0100` ainda não aplicada no banco; RLS ligado sem política (conferir o papel de conexão).
- Painel sem lucro do dia e sem conta que formou o número (fases 2 e 3).

## Rodada 2 (3 agentes, sobre o commit 7279d45)
Corrigidos e testados:
- Releitura que falha depois do join devolvia a vaga e gravava "falhou": agora vira `join_not_confirmed`, vaga gasta.
- Queda de rede no join não deixava registro: agora grava `join_outcome_unknown` e o erro sobe; os dois contam na regra de 7 dias.
- Parada geral não cortava a saída em lote já em andamento: agora confere a cada anúncio.
- Varredura era concluída com itens ainda "em andamento": só conclui quando não resta nada (`countOpen`).
- Envio sem frete segurava categorias e o "concluído" da sincronização: segue visível como pendente, mas não bloqueia.
- `join_not_confirmed` agora também impede uma 2ª promoção de preço na mesma rodada.

Abertos (rodada 2):
- LIGHTNING e DOD ficam só como sugestão: falta o caminho de aprovação manual que escreve (fases 5 e 6). Ao criar, o ID da relâmpago é o `refId`.
- Renovação de token: timeout ou 5xx depois de consumir o refresh_token pode perder o novo token; falta tratar `invalid_grant` com alerta na tela.
- Releitura logo após o join pode ver atraso do Mercado Livre e gerar falso "não confirmado": avaliar espera curta.
- Teto de 20% usa `item.price`; se o anúncio já estiver em promoção, a base pode estar errada (conferir na documentação).
- Falha de rede ao descobrir o dono do anúncio usa a conta principal (multi-conta).
- A trava do token usa uma conexão do pool durante a chamada ao Mercado Livre (até 15 s): conferir o tamanho do pool.
- Falta teste de integração com Postgres real para `reserveAuto` e a trava do token.
- Itens "held: parada geral" ficam como falhados; uma nova varredura os refaz.
- Medição de resultado com base justa, canibalização por família e aviso de rebate terminando antes da promoção: ainda não existem.
