import { desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type {
    ActionLogEntry,
    ActionLogRecord,
    AuditLogRepository,
} from "../../../core/ports/audit-log-repository.js";
import { actionLog } from "../drizzle/schema.js";

export class DrizzleAuditLogRepository implements AuditLogRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async record(entry: ActionLogEntry): Promise<void> {
        await this.db.insert(actionLog).values({
            userId: entry.userId,
            sweepId: entry.sweepId,
            scenarioId: entry.scenarioId,
            mlb: entry.mlb,
            branch: entry.branch,
            action: entry.action,
            reason: entry.reason,
            request: entry.request,
            response: entry.response,
        });
    }

    async listForUser(userId: string, limit: number): Promise<ActionLogRecord[]> {
        const rows = await this.db
            .select()
            .from(actionLog)
            .where(eq(actionLog.userId, userId))
            .orderBy(desc(actionLog.createdAt), desc(actionLog.id))
            .limit(limit);

        return rows.map((row) => ({
            id: row.id,
            userId: row.userId,
            sweepId: row.sweepId,
            scenarioId: row.scenarioId,
            mlb: row.mlb,
            branch: row.branch,
            action: row.action,
            reason: row.reason,
            request: row.request as Record<string, unknown> | null,
            response: row.response as Record<string, unknown> | null,
            createdAt: row.createdAt,
        }));
    }
}
