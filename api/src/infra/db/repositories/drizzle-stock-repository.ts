import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { normalizeSku } from "../../../core/ports/product-repository.js";
import type {
    KitComponent,
    StockMovement,
    StockMovementKind,
    StockRepository,
} from "../../../core/ports/stock-repository.js";
import { productComponents, products, stockMovements } from "../drizzle/schema.js";

type MovementRow = typeof stockMovements.$inferSelect;

function toMovement(row: MovementRow): StockMovement {
    return {
        id: row.id,
        sku: row.sku,
        quantity: row.quantity,
        kind: row.kind as StockMovementKind,
        reference: row.reference,
        note: row.note,
        balanceAfter: row.balanceAfter,
        createdAt: row.createdAt,
    };
}

export class DrizzleStockRepository implements StockRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async applyMovement(
        userId: string,
        movement: { sku: string; delta: number; kind: StockMovementKind; reference?: string | null; note?: string | null },
    ): Promise<StockMovement> {
        const sku = normalizeSku(movement.sku);
        return this.db.transaction(async (tx) => {
            // Single upsert-and-increment: concurrent pickings of the same SKU can't lose updates.
            const [product] = await tx
                .insert(products)
                .values({ userId, sku, stockQty: movement.delta })
                .onConflictDoUpdate({
                    target: [products.userId, products.sku],
                    set: { stockQty: sql`${products.stockQty} + ${movement.delta}`, updatedAt: new Date() },
                })
                .returning({ stockQty: products.stockQty });
            const [row] = await tx
                .insert(stockMovements)
                .values({
                    userId,
                    sku,
                    quantity: movement.delta,
                    kind: movement.kind,
                    reference: movement.reference ?? null,
                    note: movement.note ?? null,
                    balanceAfter: product!.stockQty,
                })
                .returning();
            return toMovement(row!);
        });
    }

    async listMovements(userId: string, options: { sku?: string; limit: number }): Promise<StockMovement[]> {
        const condition = options.sku
            ? and(eq(stockMovements.userId, userId), eq(stockMovements.sku, normalizeSku(options.sku)))
            : eq(stockMovements.userId, userId);
        const rows = await this.db
            .select()
            .from(stockMovements)
            .where(condition)
            .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
            .limit(options.limit);
        return rows.map(toMovement);
    }

    async listComponents(userId: string): Promise<KitComponent[]> {
        const rows = await this.db.select().from(productComponents).where(eq(productComponents.userId, userId));
        return rows.map((row) => ({ kitSku: row.kitSku, componentSku: row.componentSku, quantity: row.quantity }));
    }

    async setComponents(userId: string, kitSku: string, components: { componentSku: string; quantity: number }[]): Promise<void> {
        const kit = normalizeSku(kitSku);
        await this.db.transaction(async (tx) => {
            await tx.delete(productComponents).where(and(eq(productComponents.userId, userId), eq(productComponents.kitSku, kit)));
            if (components.length > 0) {
                await tx.insert(productComponents).values(
                    components.map((component) => ({
                        userId,
                        kitSku: kit,
                        componentSku: normalizeSku(component.componentSku),
                        quantity: component.quantity,
                    })),
                );
            }
        });
    }

    async setManyComponents(userId: string, parts: KitComponent[]): Promise<void> {
        const kits = [...new Set(parts.map((part) => normalizeSku(part.kitSku)))];
        if (kits.length === 0) return;
        await this.db.transaction(async (tx) => {
            await tx.delete(productComponents).where(and(eq(productComponents.userId, userId), inArray(productComponents.kitSku, kits)));
            await tx.insert(productComponents).values(
                parts.map((part) => ({
                    userId,
                    kitSku: normalizeSku(part.kitSku),
                    componentSku: normalizeSku(part.componentSku),
                    quantity: part.quantity,
                })),
            );
        });
    }
}
