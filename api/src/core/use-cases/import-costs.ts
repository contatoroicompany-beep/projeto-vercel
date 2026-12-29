import { toCents, type Cents } from "../domain/money.js";
import type { PricingSettingsRepository, ProductCostRecord } from "../ports/pricing-settings-repository.js";
import type { ListingSalesStats, SalesRepository } from "../ports/sales-repository.js";
import { historyStart } from "./sync-sales.js";

export interface CostImportRow {
    /** "MLB123…" or a SKU. */
    key: string;
    cost: Cents;
}

export interface CostImportEntry {
    key: string;
    mlb: string;
    cost: Cents;
    category: string;
    shippingCost: Cents;
    shippingTaxCredit: Cents;
    /** Where category/freight came from, so the preview can say it. */
    filledFromSales: boolean;
    action: "create" | "update";
}

export interface CostImportPlan {
    entries: CostImportEntry[];
    /** Keys that matched no listing (unknown MLB format or a SKU never sold in the window). */
    unmatched: string[];
    applied: boolean;
}

export const UNCATEGORIZED = "Sem categoria";
const MLB_PATTERN = /^MLB\d+$/;

/** "mlb-123 456" → "MLB123456" when it is an MLB; SKUs are only trimmed and upper-cased. */
function normalizeKey(raw: string): string {
    const key = raw.trim().toUpperCase();
    const compact = key.replace(/[\s-]/g, "");
    return MLB_PATTERN.test(compact) ? compact : key;
}

/**
 * Turns "SKU or MLB + cost" rows into complete cost records: a SKU expands to every listing
 * sold under it, and category/freight come from the listing's sales history (falling back to
 * what's already saved). With `dryRun` nothing is written — the painel shows it as a preview.
 */
export async function importCosts(
    deps: {
        salesRepository: Pick<SalesRepository, "listMlbsBySku" | "listStats">;
        pricingSettingsRepository: Pick<PricingSettingsRepository, "listProductCosts" | "upsertProductCost">;
    },
    userId: string,
    rows: CostImportRow[],
    options: { dryRun: boolean },
): Promise<CostImportPlan> {
    const normalized = rows.map((row) => ({ ...row, key: normalizeKey(row.key) }));
    const skuRows = normalized.filter((row) => !MLB_PATTERN.test(row.key));
    const bySku = await deps.salesRepository.listMlbsBySku(userId, skuRows.map((row) => row.key));
    const [stats, existing] = await Promise.all([
        deps.salesRepository.listStats(userId, historyStart()),
        deps.pricingSettingsRepository.listProductCosts(userId),
    ]);
    const statsByMlb = new Map<string, ListingSalesStats>(stats.map((entry) => [entry.mlb, entry]));
    const existingByMlb = new Map<string, ProductCostRecord>(existing.map((entry) => [entry.mlb, entry]));

    const entries = new Map<string, CostImportEntry>();
    const unmatched: string[] = [];
    for (const row of normalized) {
        const mlbs = MLB_PATTERN.test(row.key)
            ? [row.key]
            : bySku.filter((match) => match.sku === row.key).map((match) => match.mlb);
        if (mlbs.length === 0) {
            unmatched.push(row.key);
            continue;
        }
        for (const mlb of mlbs) {
            const sales = statsByMlb.get(mlb);
            const saved = existingByMlb.get(mlb);
            const category = sales?.categoryName ?? saved?.category ?? UNCATEGORIZED;
            const shippingCost = sales?.freightUnit ?? saved?.shippingCost ?? toCents(0);
            // Later rows win, so a sheet can override a SKU-wide cost for one specific MLB.
            entries.set(mlb, {
                key: row.key,
                mlb,
                cost: row.cost,
                category,
                shippingCost,
                shippingTaxCredit: saved?.shippingTaxCredit ?? toCents(0),
                filledFromSales: Boolean(sales && (sales.categoryName || sales.freightUnit !== null)),
                action: saved ? "update" : "create",
            });
        }
    }

    const plan = [...entries.values()];
    if (!options.dryRun) {
        for (const entry of plan) {
            await deps.pricingSettingsRepository.upsertProductCost(userId, entry.mlb, {
                category: entry.category,
                finalCost: entry.cost,
                shippingCost: entry.shippingCost,
                shippingTaxCredit: entry.shippingTaxCredit,
            });
        }
    }
    return { entries: plan, unmatched, applied: !options.dryRun };
}
