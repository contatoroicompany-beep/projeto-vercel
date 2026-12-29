import type { Cents } from "../domain/money.js";

export interface OrderLineInput {
    orderId: string;
    /** The ML account (seller id) the sale came through. */
    mlUserId: string | null;
    mlb: string;
    sku: string | null;
    title: string | null;
    categoryId: string | null;
    listingType: string | null;
    quantity: number;
    unitPrice: Cents;
    saleFee: Cents;
    shipmentId: string | null;
    orderedAt: Date;
}

export interface SalesSyncState {
    syncedThrough: Date | null;
    lastRunAt: Date | null;
    lastError: string | null;
}

/** Aggregated sales of one listing over the history window. */
export interface ListingSalesStats {
    mlb: string;
    sku: string | null;
    categoryId: string | null;
    /** Category path when cached, otherwise null. */
    categoryName: string | null;
    /** Type of the most recent sale: gold_special = Clássico, gold_pro = Premium. */
    listingType: string | null;
    units: number;
    units30: number;
    revenue: Cents;
    /** Units-weighted average sale price — the "média histórica" used as price floor. */
    averagePrice: Cents;
    /** Selling fee as a fraction of revenue (0.107 = 10.7%). */
    commissionRate: number;
    /** Average freight per unit over the sampled shipments; null when none was fetched yet. */
    freightUnit: Cents | null;
    lastSoldAt: Date;
}

export interface ShipmentToPrice {
    shipmentId: string;
    /** Total units of this user's lines in the shipment, to split the cost per unit. */
    units: number;
    /** The ML account that sold it — whose token reads its cost. */
    mlUserId: string | null;
}

/** One sold line as imported, for per-sale profit. Money per unit. */
export interface SoldLine {
    orderId: string;
    /** The ML account (seller id) the sale came through. */
    mlUserId: string | null;
    mlb: string;
    sku: string | null;
    title: string | null;
    quantity: number;
    unitPrice: Cents;
    saleFee: Cents;
    /** null = freight not fetched yet. */
    freightUnit: Cents | null;
    orderedAt: Date;
}

export interface SalesRepository {
    getSyncState(userId: string): Promise<SalesSyncState>;
    saveSyncState(userId: string, state: Partial<SalesSyncState>): Promise<void>;
    /** Idempotent: re-importing the same (order, listing) updates it instead of duplicating. */
    upsertOrderLines(userId: string, lines: OrderLineInput[]): Promise<void>;
    /** Shipments of any sale still missing freight, newest first — every sale needs its own. */
    listShipmentsToPrice(userId: string, limit: number): Promise<ShipmentToPrice[]>;
    /** How many shipments still miss freight: the backlog the progress bar shows. */
    countShipmentsToPrice(userId: string): Promise<number>;
    setShipmentFreight(userId: string, shipmentId: string, freightUnit: Cents): Promise<void>;
    listUncachedCategoryIds(userId: string): Promise<string[]>;
    cacheCategory(categoryId: string, pathName: string): Promise<void>;
    listStats(userId: string, since: Date): Promise<ListingSalesStats[]>;
    getStats(userId: string, mlb: string, since: Date): Promise<ListingSalesStats | null>;
    /** Listings sold under a SKU (case-insensitive), for importing costs by SKU. */
    listMlbsBySku(userId: string, skus: string[]): Promise<{ sku: string; mlb: string }[]>;
    /** Sold lines created within [from, to), newest first. */
    listOrderLines(userId: string, from: Date, to: Date): Promise<SoldLine[]>;
    /** Distinct SKUs ever sold, with the most recent listing title seen for each. */
    listSoldSkus(userId: string): Promise<{ sku: string; title: string | null }[]>;
    /** Every user with a connected ML account — the scheduled job keeps their history fresh. */
    listUsersWithMlAccount(): Promise<string[]>;
}
