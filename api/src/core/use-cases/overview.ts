import { toCents, type Cents } from "../domain/money.js";
import type { ProductRepository } from "../ports/product-repository.js";
import { computeSalesProfit } from "./sales-profit.js";
import type { ListingSheetDeps } from "./listing-sheets.js";
import type { SalesRepository } from "../ports/sales-repository.js";
import type { StockRepository } from "../ports/stock-repository.js";
import type { PickingRepository } from "../ports/picking-repository.js";
import type { OperationSettingsRepository } from "../ports/operation-settings-repository.js";
import { computeCapacity, DEFAULT_STATIONS, measurePickingRate, type CapacityReport } from "../domain/capacity.js";
import { normalizeSku } from "../ports/product-repository.js";
import { expandToPhysical } from "./consume-stock.js";

export interface OverviewListing {
    mlb: string;
    title: string | null;
    sku: string | null;
    units: number;
    orders: number;
    revenue: Cents;
    /** Sum over the sales whose profit is known. */
    profit: Cents;
    /** Profit over the revenue of those same sales; null when none is known. */
    marginPct: number | null;
    /** Sales left out of the profit because cost, freight or tax is missing. */
    incomplete: number;
    lossMaking: number;
}

export interface OverviewDay {
    /** "YYYY-MM-DD" in São Paulo time. */
    day: string;
    revenue: Cents;
    profit: Cents;
    units: number;
    orders: number;
}

export interface Overview {
    from: Date;
    to: Date;
    totals: {
        orders: number;
        units: number;
        revenue: Cents;
        profit: Cents;
        marginPct: number | null;
        fee: Cents;
        freight: Cents;
        tax: Cents;
        cost: Cents;
        incomplete: number;
        lossMaking: number;
    };
    listings: OverviewListing[];
    days: OverviewDay[];
    stock: {
        sku: string;
        name: string | null;
        qty: number;
        minStock: number | null;
        location: string | null;
        /** Physical units sold per day in the period (kits counted as their units). */
        unitsPerDay: number;
        /** How many days the stock lasts at that pace; null when it didn't sell. */
        coverageDays: number | null;
    }[];
    capacity: CapacityReport;
}

/** Real picking pace is measured over this many days of scans. */
const PICKING_RATE_DAYS = 14;

const SAO_PAULO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/**
 * Everything the 3D overview draws, from the same per-sale profit the Vendas page shows: one
 * building per listing (revenue, profit, margin), the daily series, and the physical stock.
 */
export async function computeOverview(
    deps: ListingSheetDeps & {
        salesRepository: Pick<SalesRepository, "listOrderLines" | "listStats">;
        productRepository: Pick<ProductRepository, "list">;
        stockRepository: Pick<StockRepository, "listComponents">;
        pickingRepository: Pick<PickingRepository, "listPickedSince">;
        operationSettingsRepository: Pick<OperationSettingsRepository, "get">;
    },
    userId: string,
    range: { from: Date; to: Date },
): Promise<Overview> {
    const [{ summary, sales }, catalog, kitParts, settings, picked] = await Promise.all([
        computeSalesProfit(deps, userId, range),
        deps.productRepository.list(userId),
        deps.stockRepository.listComponents(userId),
        deps.operationSettingsRepository.get(userId),
        deps.pickingRepository.listPickedSince(userId, new Date(range.to.getTime() - PICKING_RATE_DAYS * 86_400_000)),
    ]);
    const periodDays = Math.max(1, Math.round((range.to.getTime() - range.from.getTime()) / 86_400_000));
    const ordersByDay = new Map<string, Set<string>>();

    const byMlb = new Map<string, OverviewListing & { knownRevenue: number; orderIds: Set<string> }>();
    const byDay = new Map<string, OverviewDay>();
    for (const sale of sales) {
        const listing = byMlb.get(sale.mlb) ?? {
            mlb: sale.mlb,
            title: sale.title,
            sku: sale.sku,
            units: 0,
            orders: 0,
            revenue: toCents(0),
            profit: toCents(0),
            marginPct: null,
            incomplete: 0,
            lossMaking: 0,
            knownRevenue: 0,
            orderIds: new Set<string>(),
        };
        listing.units += sale.quantity;
        listing.orderIds.add(sale.orderId);
        listing.revenue = toCents(listing.revenue + sale.revenue);
        if (sale.profit === null) listing.incomplete++;
        else {
            listing.profit = toCents(listing.profit + sale.profit);
            listing.knownRevenue += sale.revenue;
            if (sale.profit < 0) listing.lossMaking++;
        }
        listing.title ??= sale.title;
        listing.sku ??= sale.sku;
        byMlb.set(sale.mlb, listing);

        const day = SAO_PAULO_DAY.format(sale.orderedAt);
        const entry = byDay.get(day) ?? { day, revenue: toCents(0), profit: toCents(0), units: 0, orders: 0 };
        ordersByDay.set(day, (ordersByDay.get(day) ?? new Set<string>()).add(sale.orderId));
        entry.orders = ordersByDay.get(day)!.size;
        entry.revenue = toCents(entry.revenue + sale.revenue);
        entry.profit = toCents(entry.profit + (sale.profit ?? 0));
        entry.units += sale.quantity;
        byDay.set(day, entry);
    }

    const listings = [...byMlb.values()]
        .map(({ knownRevenue, orderIds, ...listing }) => ({
            ...listing,
            orders: orderIds.size,
            marginPct: knownRevenue > 0 ? Math.round((listing.profit / knownRevenue) * 10000) / 10000 : null,
        }))
        .sort((a, b) => b.revenue - a.revenue);

    // Stock coverage: kits sold become the units they consume, the same expansion the picking uses.
    const sold = expandToPhysical(
        sales.filter((sale) => sale.sku).map((sale) => ({ sku: sale.sku!, quantity: sale.quantity })),
        kitParts,
    );
    const soldPerDay = new Map(sold.map((item) => [normalizeSku(item.sku), item.quantity / periodDays]));

    const days = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
    const peak = days.reduce<OverviewDay | null>((best, day) => (best === null || day.orders > best.orders ? day : best), null);
    const capacity = computeCapacity(
        settings?.stations ?? DEFAULT_STATIONS,
        {
            avgOrdersPerDay: Math.round((summary.orders / periodDays) * 10) / 10,
            peakOrdersPerDay: peak?.orders ?? 0,
            peakDay: peak?.day ?? null,
        },
        { measuredPickingRate: measurePickingRate(picked.map((row) => row.pickedAt)), estimated: settings === null },
    );

    return {
        from: range.from,
        to: range.to,
        totals: {
            orders: summary.orders,
            units: summary.units,
            revenue: summary.revenue,
            profit: summary.profit,
            marginPct: summary.marginPct,
            fee: summary.fee,
            freight: summary.freight,
            tax: summary.tax,
            cost: summary.cost,
            incomplete: summary.incomplete,
            lossMaking: summary.lossMaking,
        },
        listings,
        days,
        stock: catalog
            .filter((product) => product.stockQty !== 0 || product.minStock !== null)
            .map((product) => {
                const unitsPerDay = soldPerDay.get(product.sku) ?? 0;
                return {
                    sku: product.sku,
                    name: product.name,
                    qty: product.stockQty,
                    minStock: product.minStock,
                    location: product.location,
                    unitsPerDay: Math.round(unitsPerDay * 100) / 100,
                    coverageDays: unitsPerDay > 0 ? Math.round((Math.max(0, product.stockQty) / unitsPerDay) * 10) / 10 : null,
                };
            }),
        capacity,
    };
}
