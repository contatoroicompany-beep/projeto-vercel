import { and, asc, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { centsToReaisString, reaisStringToCents, toCents } from "../../../core/domain/money.js";
import type { ListingComponent, ListingSettings } from "../../../core/domain/listing-sheet.js";
import type {
    ListingSettingsPatch,
    ListingSettingsRepository,
    ListingSyncedFields,
} from "../../../core/ports/listing-settings-repository.js";
import { normalizeSku } from "../../../core/ports/product-repository.js";
import { listingComponents, listingSettings } from "../drizzle/schema.js";

type SettingsRow = typeof listingSettings.$inferSelect;

const rate = (value: string | null) => (value === null ? null : Number(value));
const money = (value: string | null) => (value === null ? null : reaisStringToCents(value));

function toSettings(row: SettingsRow): ListingSettings {
    return {
        mlb: row.mlb,
        title: row.title,
        sku: row.sku,
        listingType: row.listingType,
        categoryId: row.categoryId,
        price: money(row.price),
        mlFeeRate: rate(row.mlFeeRate),
        syncedAt: row.syncedAt,
        taxRate: rate(row.taxRate),
        floorMarginPct: rate(row.floorMarginPct),
        targetMarginPct: rate(row.targetMarginPct),
        extraCost: money(row.extraCost) ?? toCents(0),
        freightOverride: money(row.freightOverride),
        updatedAt: row.updatedAt,
    };
}

/** Upserts go in chunks: one statement per few hundred listings keeps parameters well under PG's limit. */
const CHUNK = 200;

export class DrizzleListingSettingsRepository implements ListingSettingsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async list(userId: string): Promise<ListingSettings[]> {
        const rows = await this.db.select().from(listingSettings).where(eq(listingSettings.userId, userId)).orderBy(asc(listingSettings.mlb));
        return rows.map(toSettings);
    }

    async upsertSynced(userId: string, rows: ListingSyncedFields[]): Promise<void> {
        const now = new Date();
        for (let start = 0; start < rows.length; start += CHUNK) {
            const values = rows.slice(start, start + CHUNK).map((row) => ({
                userId,
                mlb: row.mlb,
                mlUserId: row.mlUserId,
                title: row.title,
                sku: row.sku === null ? null : normalizeSku(row.sku),
                listingType: row.listingType,
                categoryId: row.categoryId,
                price: row.price === null ? null : centsToReaisString(row.price),
                mlFeeRate: row.mlFeeRate === null ? null : row.mlFeeRate.toFixed(4),
                syncedAt: now,
            }));
            await this.db
                .insert(listingSettings)
                .values(values)
                .onConflictDoUpdate({
                    target: [listingSettings.userId, listingSettings.mlb],
                    set: {
                        mlUserId: sql`excluded.ml_user_id`,
                        title: sql`excluded.title`,
                        sku: sql`excluded.sku`,
                        listingType: sql`excluded.listing_type`,
                        categoryId: sql`excluded.category_id`,
                        price: sql`excluded.price`,
                        // A failed fee quote must not erase the last good one.
                        mlFeeRate: sql`coalesce(excluded.ml_fee_rate, ${listingSettings.mlFeeRate})`,
                        syncedAt: sql`excluded.synced_at`,
                    },
                });
        }
    }

    async patch(userId: string, mlbs: string[], patch: ListingSettingsPatch): Promise<number> {
        const set: Partial<typeof listingSettings.$inferInsert> = {};
        if (patch.taxRate !== undefined) set.taxRate = patch.taxRate === null ? null : patch.taxRate.toFixed(4);
        if (patch.floorMarginPct !== undefined) set.floorMarginPct = patch.floorMarginPct === null ? null : patch.floorMarginPct.toFixed(4);
        if (patch.targetMarginPct !== undefined) set.targetMarginPct = patch.targetMarginPct === null ? null : patch.targetMarginPct.toFixed(4);
        if (patch.extraCost !== undefined) set.extraCost = centsToReaisString(patch.extraCost);
        if (patch.freightOverride !== undefined) set.freightOverride = patch.freightOverride === null ? null : centsToReaisString(patch.freightOverride);
        const unique = [...new Set(mlbs)];
        if (unique.length === 0 || Object.keys(set).length === 0) return 0;

        for (let start = 0; start < unique.length; start += CHUNK) {
            await this.db
                .insert(listingSettings)
                .values(unique.slice(start, start + CHUNK).map((mlb) => ({ userId, mlb, ...set })))
                .onConflictDoUpdate({
                    target: [listingSettings.userId, listingSettings.mlb],
                    set: { ...set, updatedAt: new Date() },
                });
        }
        return unique.length;
    }

    async listComponents(userId: string): Promise<Map<string, ListingComponent[]>> {
        const rows = await this.db
            .select()
            .from(listingComponents)
            .where(eq(listingComponents.userId, userId))
            .orderBy(asc(listingComponents.mlb), asc(listingComponents.sku));
        const byMlb = new Map<string, ListingComponent[]>();
        for (const row of rows) {
            const list = byMlb.get(row.mlb) ?? [];
            list.push({ sku: row.sku, quantity: row.quantity });
            byMlb.set(row.mlb, list);
        }
        return byMlb;
    }

    async setComponents(userId: string, mlb: string, components: ListingComponent[]): Promise<void> {
        await this.db.transaction(async (tx) => {
            await tx.delete(listingComponents).where(and(eq(listingComponents.userId, userId), eq(listingComponents.mlb, mlb)));
            const merged = new Map<string, number>();
            for (const component of components) {
                const sku = normalizeSku(component.sku);
                merged.set(sku, (merged.get(sku) ?? 0) + component.quantity);
            }
            if (merged.size > 0) {
                await tx.insert(listingComponents).values([...merged].map(([sku, quantity]) => ({ userId, mlb, sku, quantity })));
            }
        });
    }
}
