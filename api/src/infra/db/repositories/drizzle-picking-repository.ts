import { and, desc, eq, gte, inArray, TransactionRollbackError } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PickingRecord, PickingRepository } from "../../../core/ports/picking-repository.js";
import { pickingRecords } from "../drizzle/schema.js";

export class DrizzlePickingRepository implements PickingRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async listPickedShipments(userId: string, shipmentIds: string[]): Promise<Set<string>> {
        if (shipmentIds.length === 0) return new Set();
        const rows = await this.db
            .selectDistinct({ shipmentId: pickingRecords.shipmentId })
            .from(pickingRecords)
            .where(and(eq(pickingRecords.userId, userId), inArray(pickingRecords.shipmentId, shipmentIds)));
        return new Set(rows.flatMap((row) => (row.shipmentId ? [row.shipmentId] : [])));
    }

    async recordShipment(
        userId: string,
        record: { shipmentId: string; orderIds: string[]; pickedBy: string | null },
    ): Promise<boolean> {
        return this.db.transaction(async (tx) => {
            const inserted = await tx
                .insert(pickingRecords)
                .values(record.orderIds.map((orderId) => ({ userId, orderId, shipmentId: record.shipmentId, pickedBy: record.pickedBy })))
                .onConflictDoNothing({ target: [pickingRecords.userId, pickingRecords.orderId] })
                .returning({ id: pickingRecords.id });
            if (inserted.length !== record.orderIds.length) {
                // Some order was already picked (concurrent or repeated confirmation): undo this attempt.
                tx.rollback();
            }
            return true;
        }).catch((error: unknown) => {
            if (error instanceof TransactionRollbackError) return false;
            throw error;
        });
    }

    async markLabelPrinted(userId: string, shipmentId: string): Promise<void> {
        await this.db
            .update(pickingRecords)
            .set({ labelPrintedAt: new Date() })
            .where(and(eq(pickingRecords.userId, userId), eq(pickingRecords.shipmentId, shipmentId)));
    }

    async deleteShipment(userId: string, shipmentId: string): Promise<boolean> {
        const deleted = await this.db
            .delete(pickingRecords)
            .where(and(eq(pickingRecords.userId, userId), eq(pickingRecords.shipmentId, shipmentId)))
            .returning({ id: pickingRecords.id });
        return deleted.length > 0;
    }

    async listPickedSince(userId: string, since: Date): Promise<{ pickedAt: Date; labelPrintedAt: Date | null }[]> {
        const rows = await this.db
            .select({ pickedAt: pickingRecords.createdAt, labelPrintedAt: pickingRecords.labelPrintedAt })
            .from(pickingRecords)
            .where(and(eq(pickingRecords.userId, userId), gte(pickingRecords.createdAt, since)));
        return rows;
    }

    async listRecent(userId: string, limit: number): Promise<PickingRecord[]> {
        const rows = await this.db
            .select()
            .from(pickingRecords)
            .where(eq(pickingRecords.userId, userId))
            .orderBy(desc(pickingRecords.createdAt))
            .limit(limit);
        return rows.map((row) => ({
            orderId: row.orderId,
            shipmentId: row.shipmentId,
            pickedBy: row.pickedBy,
            labelPrintedAt: row.labelPrintedAt,
            createdAt: row.createdAt,
        }));
    }
}
