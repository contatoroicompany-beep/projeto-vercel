import { toCents, type Cents } from "../domain/money.js";
import type { FinanceRepository } from "../ports/finance-repository.js";
import type { SalesRepository } from "../ports/sales-repository.js";
import type { ListingSheetDeps } from "./listing-sheets.js";
import { computeSalesProfit } from "./sales-profit.js";

export interface DreMonth {
    /** "YYYY-MM-01". */
    month: string;
    grossRevenue: Cents;
    fees: Cents;
    freight: Cents;
    taxes: Cents;
    netRevenue: Cents;
    /** Cost of goods sold, over the sales whose cost is known. */
    cogs: Cents;
    contributionMargin: Cents;
    expenses: Cents;
    expensesByCategory: { category: string; amount: Cents }[];
    operatingResult: Cents;
    /** Data gaps that make the month's numbers partial — shown, never hidden. */
    gaps: { salesWithoutCost: number; revenueWithoutCost: Cents; salesWithoutFreight: number };
    /** Cash view from the imported Mercado Pago statement, for reconciliation. */
    mercadoPago: { credits: Cents; debits: Cents; lines: number } | null;
}

const MONTH_MS_GUARD = 32 * 24 * 60 * 60 * 1000;

/** Months (as "YYYY-MM-01"), oldest first, ending at the month of `now`, in São Paulo time. */
export function lastMonths(count: number, now: Date = new Date()): string[] {
    const current = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now).slice(0, 7);
    const [year, month] = current.split("-").map(Number) as [number, number];
    return Array.from({ length: count }, (_, index) => {
        const date = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1));
        return date.toISOString().slice(0, 10);
    });
}

function monthRange(month: string): { from: Date; to: Date } {
    const from = new Date(`${month}T00:00:00-03:00`);
    const [year, mon] = month.split("-").map(Number) as [number, number];
    const next = new Date(Date.UTC(year, mon, 1)).toISOString().slice(0, 10);
    const to = new Date(`${next}T00:00:00-03:00`);
    if (to.getTime() - from.getTime() > MONTH_MS_GUARD) throw new Error("invalid month range");
    return { from, to };
}

/**
 * Monthly DRE from the sales history (accrual, by order date) + expenses typed in by the seller,
 * with the Mercado Pago statement alongside for cash reconciliation. Sales without cost or
 * freight are counted as gaps instead of being estimated.
 */
export async function computeDre(
    deps: ListingSheetDeps & {
        salesRepository: Pick<SalesRepository, "listOrderLines" | "listStats">;
        financeRepository: Pick<FinanceRepository, "listExpenses" | "statementTotals">;
    },
    userId: string,
    months: string[],
): Promise<DreMonth[]> {
    const first = months[0]!;
    const last = months[months.length - 1]!;
    const [expenseRows, statement] = await Promise.all([
        deps.financeRepository.listExpenses(userId, first, last),
        deps.financeRepository.statementTotals(userId, first, last),
    ]);

    const results: DreMonth[] = [];
    for (const month of months) {
        const { summary, sales } = await computeSalesProfit(deps, userId, monthRange(month));
        const withoutCost = sales.filter((sale) => sale.cost === null);
        const monthExpenses = expenseRows.filter((expense) => expense.month === month);
        const byCategory = new Map<string, number>();
        for (const expense of monthExpenses) byCategory.set(expense.category, (byCategory.get(expense.category) ?? 0) + expense.amount);
        const totalExpenses = toCents(monthExpenses.reduce((total, expense) => total + expense.amount, 0));
        const netRevenue = toCents(summary.revenue - summary.fee - summary.freight - summary.tax);
        const contributionMargin = toCents(netRevenue - summary.cost);
        const mp = statement.find((entry) => entry.month === month);
        results.push({
            month,
            grossRevenue: summary.revenue,
            fees: summary.fee,
            freight: summary.freight,
            taxes: summary.tax,
            netRevenue,
            cogs: summary.cost,
            contributionMargin,
            expenses: totalExpenses,
            expensesByCategory: [...byCategory]
                .map(([category, amount]) => ({ category, amount: toCents(amount) }))
                .sort((a, b) => b.amount - a.amount),
            operatingResult: toCents(contributionMargin - totalExpenses),
            gaps: {
                salesWithoutCost: withoutCost.length,
                revenueWithoutCost: toCents(withoutCost.reduce((total, sale) => total + sale.revenue, 0)),
                salesWithoutFreight: sales.filter((sale) => sale.freight === null).length,
            },
            mercadoPago: mp ? { credits: mp.credits, debits: mp.debits, lines: mp.lines } : null,
        });
    }
    return results;
}
