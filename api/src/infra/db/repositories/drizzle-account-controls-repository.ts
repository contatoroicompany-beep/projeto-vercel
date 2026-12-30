import { and, eq, gte, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DEFAULT_CONTROLS, DEFAULT_DAILY_LIMIT, type AccountControls } from "../../../core/domain/auto-gate.js";
import type { AccountControlsRepository } from "../../../core/ports/account-controls-repository.js";
import { accountControls, actionLog } from "../drizzle/schema.js";

type Row = typeof accountControls.$inferSelect;

function toDomain(row: Row | undefined): AccountControls {
    if (!row) return DEFAULT_CONTROLS;
    return {
        autoEnabled: row.autoEnabled,
        stopAll: row.stopAll,
        dailyLimit: row.dailyLimit,
        stoppedAt: row.stoppedAt,
        stoppedReason: row.stoppedReason,
        updatedAt: row.updatedAt,
    };
}

export class DrizzleAccountControlsRepository implements AccountControlsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async get(userId: string): Promise<AccountControls> {
        const [row] = await this.db.select().from(accountControls).where(eq(accountControls.userId, userId));
        return toDomain(row);
    }

    async setAuto(userId: string, input: { autoEnabled: boolean; dailyLimit?: number }): Promise<AccountControls> {
        const values = {
            userId,
            autoEnabled: input.autoEnabled,
            dailyLimit: input.dailyLimit ?? DEFAULT_DAILY_LIMIT,
        };
        const [row] = await this.db
            .insert(accountControls)
            .values(values)
            .onConflictDoUpdate({
                target: accountControls.userId,
                set: {
                    autoEnabled: input.autoEnabled,
                    ...(input.dailyLimit !== undefined ? { dailyLimit: input.dailyLimit } : {}),
                    updatedAt: new Date(),
                },
            })
            .returning();
        return toDomain(row);
    }

    async stopAll(userId: string, reason: string | null): Promise<AccountControls> {
        const now = new Date();
        const [row] = await this.db
            .insert(accountControls)
            .values({ userId, stopAll: true, stoppedAt: now, stoppedReason: reason })
            .onConflictDoUpdate({
                target: accountControls.userId,
                // Parar também desliga o automático: voltar exige ligar de novo, de propósito.
                set: { stopAll: true, autoEnabled: false, stoppedAt: now, stoppedReason: reason, updatedAt: now },
            })
            .returning();
        return toDomain(row);
    }

    async resume(userId: string): Promise<AccountControls> {
        const [row] = await this.db
            .insert(accountControls)
            .values({ userId, stopAll: false })
            .onConflictDoUpdate({
                target: accountControls.userId,
                set: { stopAll: false, stoppedAt: null, stoppedReason: null, updatedAt: new Date() },
            })
            .returning();
        return toDomain(row);
    }

    async countAutoToday(userId: string): Promise<number> {
        const startOfDay = sql`date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo'`;
        const [row] = await this.db
            .select({ total: sql<number>`count(*)::int` })
            .from(actionLog)
            .where(and(eq(actionLog.userId, userId), eq(actionLog.action, "enter_auto"), gte(actionLog.createdAt, startOfDay as unknown as Date)));
        return row?.total ?? 0;
    }
}
