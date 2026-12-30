# Auditoria da aba Publicidade (histórico, importação e regras)

Rodada 1: 3 agentes (cálculos/Ads/dados, segurança/QA, experiência/advogado do diabo), 30/12/2026. Os achados graves foram conferidos no código antes de aceitar.

## Corrigidos (com teste)
| Achado | Correção | Teste |
|---|---|---|
| Prejuízo ANTES do Ads aparecia como "falta custo" e ainda podia sugerir crescer | Sinal crítico `loss_before_ads`; nunca escala; plano manda pausar e corrigir preço, frete ou custo | `ads.test.ts`, `overview.test.ts` |
| Corte fixo de ACOS 35% ignorava o equilíbrio do anúncio | Limite = ACOS de equilíbrio quando há custo (35% sem custo); 3 dias CORRIDOS; volume mínimo R$ 60; gasto sem venda conta como acima | `ads.test.ts` |
| Desfazer importação apagava a mudança de outra importação | Só a importação mais recente ainda ativa pode ser desfeita (HTTP 409 caso contrário) | (SQL: depende do banco) |
| Data impossível (31/02, mês 13) derrubava a gravação e deixava importação órfã | Data real validada no leitor, na API e nas consultas; gravação da importação numa única transação | `ads.test.ts`, `ads-import.test.ts`, `import.test.ts`, `parse-planilha.test.ts` |
| TACOS de 7 dias somava o faturamento de dias sem Ads | Total só dos dias que têm Ads; dia sem pedidos importados deixa o TACOS vazio | `overview.test.ts` |
| Comparativo mensal comparava períodos diferentes | Mês anterior só até o mesmo dia do mês | `overview.test.ts` |
| Plano sem "de → para" nem R$ em jogo, sem ordem por dinheiro | `change`, `impactPerDayCents`, ordem por gravidade e depois por R$/dia | `overview.test.ts` |
| Arquivo grande: mensagem errada e recusa geral por uma célula | Limite de 12.000 linhas com mensagem clara; texto, números e erros de fórmula viram linha ignorada e avisada | `parse-planilha.test.ts` |
| Célula de erro do Excel virava R$ 0 | Vira linha ignorada | `parse-planilha.test.ts` |
| Ano digitado errado (1999) entrava como período válido | Fora de 2023–2035 vira linha ignorada e avisada | `parse-planilha.test.ts` |
| Meta de ROAS com várias casas gerava "mudança" falsa na reimportação | Arredonda em 2 casas | `parse-planilha.test.ts` |
| Faltavam telas de carregando e de erro; falha ao buscar parecia "sem linhas" | `loading.tsx`, `error.tsx` e aviso de falha no histórico e nos ajustes | (painel) |

## Abertos
- Zip bomb: o `.xlsx` é descompactado em memória no servidor do painel (limite só de 3,5 MB compactado). Risco só para usuário logado.
- Pedidos cancelados depois de importados continuam no faturamento total (limitação já registrada da sincronização de vendas).
- `daysSinceChange` casa o texto do ajuste com o nome do anúncio (aproximação).
- Dia parcial no meio do histórico deixa uma janela de 7 dias com 6 dias, sem aviso.
- RLS ligado sem política nas tabelas novas: confirmar que a conexão da API ignora RLS.
- Desfazer e revisão de gasto dependem de SQL ainda não rodado contra Postgres real.
- Posição de busca: só 324 de 1.014 linhas têm página/posição; o lançamento diário passa a ser feito no sistema.
- Decisão do Carlos: trocar o TACOS pelo "lucro depois do Ads por dia" como métrica-norte (sugestão do advogado do diabo). O TACOS continua como está.
- Projeção do mês e teto de Ads ainda não existem; Black Friday e Natal fora da base também não.
