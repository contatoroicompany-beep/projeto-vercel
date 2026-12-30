/**
 * Publicidade (Mercado Ads): tipos e contas em código puro. Dinheiro em centavos inteiros;
 * dia como "AAAA-MM-DD" (fuso de São Paulo). Nenhuma IA entra nestas contas.
 */

export interface AdsDayRow {
    day: string;
    adKey: string;
    campaign: string | null;
    roasTarget: number | null;
    paused: boolean;
    keyword: string | null;
    page: number | null;
    position: number | null;
    investCents: number;
    revenueCents: number;
    unitsAds: number;
    unitsOrganic: number | null;
    marginCents: number | null;
    note: string | null;
    isPartial: boolean;
}

export interface AdsAdjustment {
    code: string;
    day: string | null;
    target: string | null;
    change: string | null;
    hypothesis: string | null;
    expected: string | null;
    rollback: string | null;
    beforeText: string | null;
    reviewOn: string | null;
    afterText: string | null;
    result: string | null;
    learning: string | null;
    status: string | null;
}

/** ROAS = receita atribuída ÷ investimento. Sem investimento não existe ROAS (nunca zero). */
export function roas(investCents: number, revenueCents: number): number | null {
    return investCents > 0 ? revenueCents / investCents : null;
}

/** ACOS = investimento ÷ receita atribuída. Sem receita atribuída não existe ACOS. */
export function acos(investCents: number, revenueCents: number): number | null {
    return revenueCents > 0 ? investCents / revenueCents : null;
}

/** TACOS = investimento ÷ faturamento TOTAL (Ads + orgânico). Sem faturamento total não existe. */
export function tacos(investCents: number, totalRevenueCents: number | null): number | null {
    return totalRevenueCents !== null && totalRevenueCents > 0 ? investCents / totalRevenueCents : null;
}

/** ROAS de equilíbrio = 1 ÷ margem antes do Ads (margem = lucro por unidade ÷ preço). Só com lucro positivo. */
export function breakevenRoas(marginBeforeAds: number | null): number | null {
    return marginBeforeAds !== null && marginBeforeAds > 0 ? 1 / marginBeforeAds : null;
}

/** ACOS de equilíbrio = a própria margem antes do Ads. */
export function breakevenAcos(marginBeforeAds: number | null): number | null {
    return marginBeforeAds !== null && marginBeforeAds > 0 ? marginBeforeAds : null;
}

/** Lucro de um dia de um anúncio depois do Ads: margem por unidade × unidades − investimento. Sem margem: desconhecido. */
export function profitAfterAds(unitMarginCents: number | null, unitsAds: number, investCents: number): number | null {
    return unitMarginCents === null ? null : unitMarginCents * unitsAds - investCents;
}

export interface WindowStats {
    days: number;
    investCents: number;
    revenueCents: number;
    unitsAds: number;
    roas: number | null;
    acos: number | null;
}

export function windowStats(rows: AdsDayRow[]): WindowStats {
    const investCents = rows.reduce((sum, row) => sum + row.investCents, 0);
    const revenueCents = rows.reduce((sum, row) => sum + row.revenueCents, 0);
    const unitsAds = rows.reduce((sum, row) => sum + row.unitsAds, 0);
    return {
        days: new Set(rows.map((row) => row.day)).size,
        investCents,
        revenueCents,
        unitsAds,
        roas: roas(investCents, revenueCents),
        acos: acos(investCents, revenueCents),
    };
}

/** "AAAA-MM-DD" somado de `delta` dias (aritmética de calendário, sem fuso). */
export function addDays(day: string, delta: number): string {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export type SignalSeverity = "critical" | "warning" | "info" | "good";

export type SignalCode =
    | "below_breakeven"
    | "no_breakeven"
    | "cut_acos_35_3d"
    | "cut_spend_without_sale_7d"
    | "scale_candidate"
    | "learning_lock"
    | "position_dropped"
    | "buying_ranking"
    | "stopped_spending";

export interface AdSignal {
    code: SignalCode;
    severity: SignalSeverity;
    /** Frase pronta, com os números que a sustentam. */
    text: string;
}

export interface AdContext {
    /** Último dia COMPLETO da conta (dias parciais nunca entram nas comparações). */
    lastCompleteDay: string;
    /** ROAS da conta nos últimos 7 dias completos. */
    accountRoas7d: number | null;
    /** ROAS de equilíbrio deste anúncio (null = falta custo/imposto ou vínculo com o anúncio). */
    breakevenRoas: number | null;
    /** Dias desde a última mudança registrada neste anúncio (null = nunca ou desconhecido). */
    daysSinceChange: number | null;
}

const brl = (cents: number) => `R$ ${(cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const x = (value: number) => `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}x`;

/**
 * Sinais de um anúncio, pelas regras do prompt (seção 7) e da rotina diária. Quando o ROAS de
 * equilíbrio existe, ele vale mais que os percentuais fixos (regra 7.3).
 * `history` = linhas do anúncio, em qualquer ordem; só dias completos até `lastCompleteDay` entram.
 */
export function evaluateAd(history: AdsDayRow[], context: AdContext): AdSignal[] {
    const complete = history
        .filter((row) => !row.isPartial && row.day <= context.lastCompleteDay)
        .sort((a, b) => a.day.localeCompare(b.day));
    const signals: AdSignal[] = [];
    const last7 = windowStats(complete.filter((row) => row.day > addDays(context.lastCompleteDay, -7)));
    const spent7 = last7.investCents > 0;

    if (!spent7) {
        const earlier = complete.filter((row) => row.day <= addDays(context.lastCompleteDay, -7) && row.investCents > 0);
        if (earlier.length > 0) {
            signals.push({ code: "stopped_spending", severity: "info", text: "Parou de gastar nos últimos 7 dias. Confira orçamento, estado e preço." });
        }
        return signals;
    }

    // 7.3: ROAS acima do equilíbrio, não o ROAS "bonito".
    if (context.breakevenRoas === null) {
        signals.push({ code: "no_breakeven", severity: "warning", text: "Falta custo ou imposto: o lucro depois do Ads é desconhecido. Valem só as regras gerais." });
    } else if (last7.roas !== null && last7.roas < context.breakevenRoas) {
        signals.push({
            code: "below_breakeven",
            severity: "critical",
            text: `ROAS de ${x(last7.roas)} nos últimos 7 dias, abaixo do equilíbrio de ${x(context.breakevenRoas)}: cada venda anunciada dá prejuízo.`,
        });
    }

    // Cortar: ACOS acima de 35% por 3 dias seguidos (dias com gasto e venda).
    const lastThree = complete.slice(-3);
    if (lastThree.length === 3 && lastThree.every((row) => row.investCents > 0 && (acos(row.investCents, row.revenueCents) ?? 0) > 0.35)) {
        signals.push({ code: "cut_acos_35_3d", severity: "critical", text: "ACOS acima de 35% por 3 dias seguidos." });
    }
    // Cortar: mais de R$ 100 gastos sem nenhuma venda em 7 dias.
    if (last7.investCents > 10_000 && last7.unitsAds === 0) {
        signals.push({ code: "cut_spend_without_sale_7d", severity: "critical", text: `${brl(last7.investCents)} gastos em 7 dias sem nenhuma venda atribuída.` });
    }

    // Escalar: ROAS ≥ 1,3× a média da conta, com volume, e só se acima do equilíbrio (quando conhecido).
    const aboveBreakeven = context.breakevenRoas === null ? true : (last7.roas ?? 0) > context.breakevenRoas;
    if (context.accountRoas7d !== null && last7.roas !== null && last7.unitsAds >= 5 && last7.roas >= 1.3 * context.accountRoas7d && aboveBreakeven) {
        signals.push({
            code: "scale_candidate",
            severity: "good",
            text: `ROAS de ${x(last7.roas)}, ${x(last7.roas / context.accountRoas7d)} a média da conta, com ${last7.unitsAds} vendas. Candidato a crescer de 20% a 30%.`,
        });
    }

    // Posição: caiu mais de 5 lugares em 7 dias, ou está subindo com ROAS baixo (comprando ranking).
    const positioned = complete.filter((row) => row.position !== null);
    const lastPos = positioned.at(-1);
    const refPos = positioned.filter((row) => row.day <= addDays(lastPos?.day ?? context.lastCompleteDay, -6)).at(-1);
    if (lastPos && refPos && lastPos.position !== null && refPos.position !== null) {
        const moved = lastPos.position - refPos.position; // positivo = piorou
        if (moved > 5) {
            signals.push({ code: "position_dropped", severity: "warning", text: `Posição caiu ${moved} lugares em 7 dias (de ${refPos.position}º para ${lastPos.position}º).` });
        } else if (moved < 0 && last7.roas !== null && context.accountRoas7d !== null && last7.roas < context.accountRoas7d) {
            signals.push({ code: "buying_ranking", severity: "info", text: `ROAS baixo, mas a posição subiu ${-moved} lugares: está comprando ranking. Manter dentro do teto aprovado.` });
        }
    }

    // Aprendizado: não mexer de novo antes de 7 dias, salvo prejuízo claro.
    if (context.daysSinceChange !== null && context.daysSinceChange < 7) {
        const hasLoss = signals.some((signal) => signal.severity === "critical");
        signals.push({
            code: "learning_lock",
            severity: hasLoss ? "warning" : "info",
            text: hasLoss
                ? `Mudou há ${context.daysSinceChange} dia(s), mas há prejuízo claro: a espera de 7 dias pode ser quebrada com aprovação.`
                : `Mudou há ${context.daysSinceChange} dia(s): aguardar 7 dias antes de mexer de novo.`,
        });
    }
    return signals;
}
