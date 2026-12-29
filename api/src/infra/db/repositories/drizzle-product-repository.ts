import { and, asc, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { centsToReaisString, reaisStringToCents, type Cents } from "../../../core/domain/money.js";
import {
    normalizeSku,
    type Product,
    type ProductInput,
    type ProductRepository,
} from "../../../core/ports/product-repository.js";
import { products } from "../drizzle/schema.js";

type ProductRow = typeof products.$inferSelect;

export function toProduct(row: ProductRow): Product {
    return {
        sku: row.sku,
        name: row.name,
        gtin: row.gtin,
        cost: row.cost === null ? null : reaisStringToCents(row.cost),
        taxRate: row.taxRate === null ? null : Number(row.taxRate),
        stockQty: row.stockQty,
        minStock: row.minStock,
        location: row.location,
        updatedAt: row.updatedAt,
    };
}

function toColumns(input: ProductInput) {
    const values: Partial<typeof products.$inferInsert> = {};
    if (input.name !== undefined) values.name = input.name;
    if (input.gtin !== undefined) values.gtin = input.gtin;
    if (input.cost !== undefined) values.cost = input.cost === null ? null : centsToReaisString(input.cost);
    if (input.taxRate !== undefined) values.taxRate = input.taxRate === null ? null : input.taxRate.toFixed(4);
    if (input.minStock !== undefined) values.minStock = input.minStock;
    if (input.location !== undefined) values.location = input.location;
    return values;
}

export class DrizzleProductRepository implements ProductRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async list(userId: string): Promise<Product[]> {
        const rows = await this.db.select().from(products).where(eq(products.userId, userId)).orderBy(asc(products.sku));
        return rows.map(toProduct);
    }

    async get(userId: string, sku: string): Promise<Product | null> {
        const [row] = await this.db
            .select()
            .from(products)
            .where(and(eq(products.userId, userId), eq(products.sku, normalizeSku(sku))));
        return row ? toProduct(row) : null;
    }

    async upsert(userId: string, sku: string, input: ProductInput): Promise<Product> {
        const values = toColumns(input);
        const [row] = await this.db
            .insert(products)
            .values({ userId, sku: normalizeSku(sku), ...values })
            .onConflictDoUpdate({
                target: [products.userId, products.sku],
                set: { ...values, updatedAt: new Date() },
            })
            .returning();
        return toProduct(row!);
    }

    async delete(userId: string, sku: string): Promise<boolean> {
        const deleted = await this.db
            .delete(products)
            .where(and(eq(products.userId, userId), eq(products.sku, normalizeSku(sku))))
            .returning({ id: products.id });
        return deleted.length > 0;
    }

    async insertMissing(userId: string, entries: { sku: string; name: string | null }[]): Promise<number> {
        if (entries.length === 0) return 0;
        const unique = new Map(entries.map((entry) => [normalizeSku(entry.sku), entry.name]));
        const inserted = await this.db
            .insert(products)
            .values([...unique].map(([sku, name]) => ({ userId, sku, name })))
            .onConflictDoUpdate({
                target: [products.userId, products.sku],
                // Existing SKUs keep everything; only fill a missing name.
                set: { name: sql`coalesce(${products.name}, excluded.name)` },
                setWhere: sql`${products.name} is null`,
            })
            // xmax = 0 only for rows this statement inserted (not for conflict updates).
            .returning({ inserted: sql<boolean>`(xmax = 0)` });
        return inserted.filter((row) => row.inserted).length;
    }

    async setCosts(userId: string, entries: { sku: string; cost: Cents | null }[]): Promise<void> {
        if (entries.length === 0) return;
        const values = sql.join(
            entries.map((entry) => sql`(${normalizeSku(entry.sku)}, ${entry.cost === null ? null : centsToReaisString(entry.cost)}::numeric)`),
            sql`, `,
        );
        await this.db.execute(sql`
            update products p set cost = v.cost, updated_at = now()
            from (values ${values}) as v(sku, cost)
            where p.user_id = ${userId} and p.sku = v.sku
        `);
    }
}
