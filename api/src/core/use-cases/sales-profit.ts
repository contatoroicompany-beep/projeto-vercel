import { toCents, type Cents } from "../domain/money.js";
import type { SalesRepository } from "../ports/sales-repository.js";
import { loadListingSheets, type ListingSheetDeps } from "./listing-sheets.js";

export interface SaleProfit {
    orderId: string;
    /** The ML account (seller id) the sale came through. */
    mlUserId: string | null;
    mlb: string;
    sku: string | null;
    title: string | null;
    quantity: number;
    orderedAt: Date;
    /** All money values are line totals (unit × quantity), in cents. */
    revenue: Cents;
    fee: Cents;
    freight: Cents | null;
    tax: Cents | null;
    cost: Cents | null;
    /** null when cost or freight is unknown — never a guessed number. */
    profit: Cents | null;
    marginPct: number | null;
    /** What's missing to compute the profit, if anything. */
    missing: ("cost" | "freight" | "tax")[];
}

export interface SalesProfitSummary {
    orders: number;
    units: number;
    revenue: Cents;
    fee: Cents;
    freight: Cents;
    tax: Cents;
    cost: Cents;
    /** Sum over the sales whose profit is known. */
    profit: Cents;
    marginPct: number | null;
    /** Sales left out of the profit total because something was missing. */
    incomplete: number;
    lossMaking: number;
}

export interface SalesProfitReport {
    summary: SalesProfitSummary;
    sales: SaleProfit[];
}

function cents(value: number): Cents {
    return toCents(Math.round(value));
}

/**
 * Profit of every sale in [from, to): revenue − ML fee − freight − tax − product cost.
 * Fee and freight are the sale's own; cost (composition + extra) and tax come from the
 * listing's sheet — the same numbers the promotion engine uses. Missing inputs leave the
 * profit null and are listed, so the report never presents an invented number.
 */
export async function computeSalesProfit(
    deps: ListingSheetDeps & { salesRepository: Pick<SalesRepository, "listOrderLines" | "listStats"> },
    userId: string,
    range: { from: Date; to: Date },
): Promise<SalesProfitReport> {
    const [lines, sheets] = await Promise.all([
        deps.salesRepository.listOrderLines(userId, range.from, range.to),
        // Sheets of every listing sold in the range, not only the recent ones.
        loadListingSheets(deps, userId, { since: range.from }),
    ]);

    const sales: SaleProfit[] = lines.map((line) => {
        const sheet = sheets.get(line.mlb);
        const unitCost = sheet?.cost ?? null;
        const taxRate = sheet?.taxRate ?? null;

        const revenue = cents(line.unitPrice * line.quantity);
        const fee = cents(line.saleFee * line.quantity);
        const freight = line.freightUnit === null ? null : cents(line.freightUnit * line.quantity);
        const tax = taxRate === null ? null : cents(revenue * taxRate);
        const cost = unitCost === null ? null : cents(unitCost * line.quantity);

        const missing: SaleProfit["missing"] = [];
        if (cost === null) missing.push("cost");
        if (freight === null) missing.push("freight");
        if (tax === null) missing.push("tax");
        const profit = missing.length === 0 ? cents(revenue - fee - freight! - tax! - cost!) : null;

        return {
            orderId: line.orderId,
            mlUserId: line.mlUserId,
            mlb: line.mlb,
            sku: line.sku,
            title: line.title,
            quantity: line.quantity,
            orderedAt: line.orderedAt,
            revenue,
            fee,
            freight,
            tax,
            cost,
            profit,
            marginPct: profit !== null && revenue > 0 ? Math.round((profit / revenue) * 10000) / 10000 : null,
            missing,
        };
    });

    const complete = sales.filter((sale) => sale.profit !== null);
    const sum = (values: (number | null)[]) => cents(values.reduce<number>((total, value) => total + (value ?? 0), 0));
    const profit = sum(complete.map((sale) => sale.profit));
    const completeRevenue = sum(complete.map((sale) => sale.revenue));
    return {
        summary: {
            orders: new Set(sales.map((sale) => sale.orderId)).size,
            units: sales.reduce((total, sale) => total + sale.quantity, 0),
            revenue: sum(sales.map((sale) => sale.revenue)),
            fee: sum(sales.map((sale) => sale.fee)),
            freight: sum(sales.map((sale) => sale.freight)),
            tax: sum(sales.map((sale) => sale.tax)),
            cost: sum(sales.map((sale) => sale.cost)),
            profit,
            marginPct: completeRevenue > 0 ? Math.round((profit / completeRevenue) * 10000) / 10000 : null,
            incomplete: sales.length - complete.length,
            lossMaking: complete.filter((sale) => sale.profit! < 0).length,
        },
        sales,
    };
}
