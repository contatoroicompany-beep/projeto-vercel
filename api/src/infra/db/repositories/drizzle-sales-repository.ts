import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { centsToReaisString, reaisStringToCents, toCents, type Cents } from "../../../core/domain/money.js";
import type {
    ListingSalesStats,
    OrderLineInput,
    SalesRepository,
    SalesSyncState,
    ShipmentToPrice,
    SoldLine,
} from "../../../core/ports/sales-repository.js";
import { mlAccounts, mlCategories, mlOrderLines, salesSyncState } from "../drizzle/schema.js";

/** Days back for which every sale's freight is fetched (per-sale profit, DRE). */

interface StatsRow extends Record<string, unknown> {
    mlb: string;
    sku: string | null;
    category_id: string | null;
    category_name: string | null;
    listing_type: string | null;
    units: string;
    units_30: string;
    revenue: string;
    fees: string;
    freight_total: string | null;
    freight_units: string | null;
    last_sold_at: Date | string;
}

/** numeric → cents, rounding the average to whole cents. */
function avgCents(total: number, units: number): Cents {
    return toCents(Math.round((total / units) * 100));
}

function toStats(row: StatsRow): ListingSalesStats {
    const units = Number(row.units);
    const revenue = Number(row.revenue);
    const freightUnits = Number(row.freight_units ?? 0);
    return {
        mlb: row.mlb,
        sku: row.sku,
        categoryId: row.category_id,
        categoryName: row.category_name,
        listingType: row.listing_type,
        units,
        units30: Number(row.units_30),
        revenue: toCents(Math.round(revenue * 100)),
        averagePrice: avgCents(revenue, units),
        commissionRate: revenue > 0 ? Math.round((Number(row.fees) / revenue) * 10000) / 10000 : 0,
        freightUnit: freightUnits > 0 ? avgCents(Number(row.freight_total), freightUnits) : null,
        lastSoldAt: new Date(row.last_sold_at),
    };
}

export class DrizzleSalesRepository implements SalesRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async getSyncState(userId: string): Promise<SalesSyncState> {
        const [row] = await this.db.select().from(salesSyncState).where(eq(salesSyncState.userId, userId));
        return {
            syncedThrough: row?.syncedThrough ?? null,
            lastRunAt: row?.lastRunAt ?? null,
            lastError: row?.lastError ?? null,
        };
    }

    async saveSyncState(userId: string, state: Partial<SalesSyncState>): Promise<void> {
        const values = { ...state, updatedAt: new Date() };
        await this.db
            .insert(salesSyncState)
            .values({ userId, ...values })
            .onConflictDoUpdate({ target: salesSyncState.userId, set: values });
    }

    async upsertOrderLines(userId: string, lines: OrderLineInput[]): Promise<void> {
        if (lines.length === 0) return;
        await this.db
            .insert(mlOrderLines)
            .values(
                lines.map((line) => ({
                    userId,
                    orderId: line.orderId,
                    mlUserId: line.mlUserId,
                    mlb: line.mlb,
                    sku: line.sku,
                    title: line.title,
                    categoryId: line.categoryId,
                    listingType: line.listingType,
                    quantity: line.quantity,
                    unitPrice: centsToReaisString(line.unitPrice),
                    saleFee: centsToReaisString(line.saleFee),
                    shipmentId: line.shipmentId,
                    orderedAt: line.orderedAt,
                })),
            )
            .onConflictDoUpdate({
                target: [mlOrderLines.userId, mlOrderLines.orderId, mlOrderLines.mlb],
                set: {
                    quantity: sql`excluded.quantity`,
                    mlUserId: sql`coalesce(excluded.ml_user_id, ${mlOrderLines.mlUserId})`,
                    unitPrice: sql`excluded.unit_price`,
                    saleFee: sql`excluded.sale_fee`,
                    sku: sql`excluded.sku`,
                    title: sql`excluded.title`,
                    categoryId: sql`excluded.category_id`,
                },
            });
    }

    async listShipmentsToPrice(userId: string, limit: number): Promise<ShipmentToPrice[]> {
        // Newest first: recent sales feed the margin and the month's DRE, so they come first.
        const result = await this.db.execute<{ shipment_id: string; units: string; ml_user_id: string | null }>(sql`
            select shipment_id, sum(quantity)::text as units, max(ml_user_id) as ml_user_id
            from ml_order_lines
            where user_id = ${userId} and shipment_id is not null
            group by shipment_id
            having bool_or(freight_unit is null)
            order by max(ordered_at) desc
            limit ${limit}
        `);
        return result.rows.map((row) => ({ shipmentId: row.shipment_id, units: Number(row.units), mlUserId: row.ml_user_id }));
    }

    async countShipmentsToPrice(userId: string): Promise<number> {
        const result = await this.db.execute<{ pending: string }>(sql`
            select count(distinct shipment_id)::text as pending
            from ml_order_lines
            where user_id = ${userId} and shipment_id is not null and freight_unit is null
        `);
        return Number(result.rows[0]?.pending ?? 0);
    }

    async setShipmentFreight(userId: string, shipmentId: string, freightUnit: Cents): Promise<void> {
        await this.db
            .update(mlOrderLines)
            .set({ freightUnit: centsToReaisString(freightUnit) })
            .where(and(eq(mlOrderLines.userId, userId), eq(mlOrderLines.shipmentId, shipmentId)));
    }

    async listUncachedCategoryIds(userId: string): Promise<string[]> {
        const result = await this.db.execute<{ category_id: string }>(sql`
            select distinct l.category_id
            from ml_order_lines l
            left join ml_categories c on c.category_id = l.category_id
            where l.user_id = ${userId} and l.category_id is not null and c.category_id is null
        `);
        return result.rows.map((row) => row.category_id);
    }

    async cacheCategory(categoryId: string, pathName: string): Promise<void> {
        await this.db
            .insert(mlCategories)
            .values({ categoryId, pathName })
            .onConflictDoUpdate({ target: mlCategories.categoryId, set: { pathName, fetchedAt: new Date() } });
    }

    async listStats(userId: string, since: Date): Promise<ListingSalesStats[]> {
        const result = await this.db.execute<StatsRow>(this.statsQuery(userId, since, null));
        return result.rows.map(toStats);
    }

    async getStats(userId: string, mlb: string, since: Date): Promise<ListingSalesStats | null> {
        const result = await this.db.execute<StatsRow>(this.statsQuery(userId, since, mlb));
        return result.rows[0] ? toStats(result.rows[0]) : null;
    }

    async listMlbsBySku(userId: string, skus: string[]): Promise<{ sku: string; mlb: string }[]> {
        if (skus.length === 0) return [];
        const upper = skus.map((sku) => sku.trim().toUpperCase());
        const rows = await this.db
            .selectDistinct({ sku: sql<string>`upper(${mlOrderLines.sku})`, mlb: mlOrderLines.mlb })
            .from(mlOrderLines)
            .where(and(eq(mlOrderLines.userId, userId), inArray(sql`upper(${mlOrderLines.sku})`, upper)));
        return rows;
    }

    async listOrderLines(userId: string, from: Date, to: Date): Promise<SoldLine[]> {
        const rows = await this.db
            .select()
            .from(mlOrderLines)
            .where(and(eq(mlOrderLines.userId, userId), gte(mlOrderLines.orderedAt, from), lt(mlOrderLines.orderedAt, to)))
            .orderBy(desc(mlOrderLines.orderedAt));
        return rows.map((row) => ({
            orderId: row.orderId,
            mlUserId: row.mlUserId,
            mlb: row.mlb,
            sku: row.sku,
            title: row.title,
            quantity: row.quantity,
            unitPrice: reaisStringToCents(row.unitPrice),
            saleFee: reaisStringToCents(row.saleFee),
            freightUnit: row.freightUnit === null ? null : reaisStringToCents(row.freightUnit),
            orderedAt: row.orderedAt,
        }));
    }

    async listSoldSkus(userId: string): Promise<{ sku: string; title: string | null }[]> {
        const result = await this.db.execute<{ sku: string; title: string | null }>(sql`
            select upper(trim(sku)) as sku,
                   (array_agg(title order by ordered_at desc) filter (where title is not null))[1] as title
            from ml_order_lines
            where user_id = ${userId} and sku is not null and trim(sku) <> ''
            group by upper(trim(sku))
        `);
        return result.rows;
    }

    async listUsersWithMlAccount(): Promise<string[]> {
        // Distinct: a user with several ML accounts is synced once (syncSales covers all of them).
        const rows = await this.db.selectDistinct({ userId: mlAccounts.userId }).from(mlAccounts);
        return rows.map((row) => row.userId);
    }

    /** Per-listing aggregate; the latest non-null SKU/category win (listings can be edited). */
    private statsQuery(userId: string, since: Date, mlb: string | null) {
        return sql`
            select l.mlb,
                   (array_agg(l.sku order by l.ordered_at desc) filter (where l.sku is not null))[1] as sku,
                   (array_agg(l.category_id order by l.ordered_at desc) filter (where l.category_id is not null))[1] as category_id,
                   max(c.path_name) as category_name,
                   (array_agg(l.listing_type order by l.ordered_at desc) filter (where l.listing_type is not null))[1] as listing_type,
                   sum(l.quantity)::text as units,
                   coalesce(sum(l.quantity) filter (where l.ordered_at >= now() - interval '30 days'), 0)::text as units_30,
                   sum(l.quantity * l.unit_price)::text as revenue,
                   sum(l.quantity * l.sale_fee)::text as fees,
                   sum(l.quantity * l.freight_unit) filter (where l.freight_unit is not null)::text as freight_total,
                   sum(l.quantity) filter (where l.freight_unit is not null)::text as freight_units,
                   max(l.ordered_at) as last_sold_at
            from ml_order_lines l
            left join ml_categories c on c.category_id = l.category_id
            where l.user_id = ${userId}
              and l.ordered_at >= ${since}
              ${mlb === null ? sql`` : sql`and l.mlb = ${mlb}`}
            group by l.mlb
            order by sum(l.quantity * l.unit_price) desc
        `;
    }
}

