import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Station } from "../../../core/domain/capacity.js";
import type { OperationSettings, OperationSettingsRepository } from "../../../core/ports/operation-settings-repository.js";
import { operationSettings } from "../drizzle/schema.js";

export class DrizzleOperationSettingsRepository implements OperationSettingsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async get(userId: string): Promise<OperationSettings | null> {
        const [row] = await this.db.select().from(operationSettings).where(eq(operationSettings.userId, userId));
        return row ? { stations: row.stations as Station[], pickupCutoff: row.pickupCutoff, updatedAt: row.updatedAt } : null;
    }

    async save(userId: string, settings: { stations: Station[]; pickupCutoff: string | null }): Promise<OperationSettings> {
        const [row] = await this.db
            .insert(operationSettings)
            .values({ userId, stations: settings.stations, pickupCutoff: settings.pickupCutoff })
            .onConflictDoUpdate({
                target: operationSettings.userId,
                set: { stations: settings.stations, pickupCutoff: settings.pickupCutoff, updatedAt: new Date() },
            })
            .returning();
        return { stations: row!.stations as Station[], pickupCutoff: row!.pickupCutoff, updatedAt: row!.updatedAt };
    }
}
