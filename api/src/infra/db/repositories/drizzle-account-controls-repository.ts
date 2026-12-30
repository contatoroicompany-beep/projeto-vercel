import { eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DEFAULT_CONTROLS, DEFAULT_DAILY_LIMIT, evaluateAutoGate, type AccountControls, type AutoGate } from "../../../core/domain/auto-gate.js";
import type { AccountControlsRepository } from "../../../core/ports/account-controls-repository.js";
import { accountControls } from "../drizzle/schema.js";

type Row = typeof accountControls.$inferSelect;

const TODAY_SP = sql`(now() AT TIME ZONE 'America/Sao_Paulo')::date`;

function toDomain(row: Row | undefined, todayIso: string): AccountControls {
    if (!row) return DEFAULT_CONTROLS;
    return {
        autoEnabled: row.autoEnabled,
        stopAll: row.stopAll,
        dailyLimit: row.dailyLimit,
        stoppedAt: row.stoppedAt,
        stoppedReason: row.stoppedReason,
        updatedAt: row.updatedAt,
        autoToday: row.autoCountDay === todayIso ? row.autoCount : 0,
    };
}

export class DrizzleAccountControlsRepository implements AccountControlsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    private async todayIso(): Promise<string> {
        const result = await this.db.execute(sql`select ${TODAY_SP}::text as today`);
        return String((result.rows[0] as { today: string }).today);
    }

    async get(userId: string): Promise<AccountControls> {
        const [row] = await this.db.select().from(accountControls).where(eq(accountControls.userId, userId));
        return toDomain(row, await this.todayIso());
    }

    async setAuto(userId: string, input: { autoEnabled: boolean; dailyLimit?: number }): Promise<AccountControls | null> {
        const today = await this.todayIso();
        const [row] = await this.db
            .insert(accountControls)
            .values({ userId, autoEnabled: input.autoEnabled, dailyLimit: input.dailyLimit ?? DEFAULT_DAILY_LIMIT })
            .onConflictDoUpdate({
                target: accountControls.userId,
                // Condicional no próprio UPDATE: uma parada geral que chegue no meio não é sobrescrita.
                setWhere: sql`${accountControls.stopAll} = false`,
                set: {
                    autoEnabled: input.autoEnabled,
                    ...(input.dailyLimit !== undefined ? { dailyLimit: input.dailyLimit } : {}),
                    updatedAt: new Date(),
                },
            })
            .returning();
        return row ? toDomain(row, today) : null;
    }

    async stopAll(userId: string, reason: string | null): Promise<AccountControls> {
        const now = new Date();
        const [row] = await this.db
            .insert(accountControls)
            .values({ userId, stopAll: true, stoppedAt: now, stoppedReason: reason })
            .onConflictDoUpdate({
                target: accountControls.userId,
                set: { stopAll: true, autoEnabled: false, stoppedAt: now, stoppedReason: reason, updatedAt: now },
            })
            .returning();
        return toDomain(row, await this.todayIso());
    }

    async resume(userId: string): Promise<AccountControls> {
        const [row] = await this.db
            .insert(accountControls)
            .values({ userId, stopAll: false })
            .onConflictDoUpdate({
                target: accountControls.userId,
                // Retomar nunca religa o automático: quem liga é uma decisão separada.
                set: { stopAll: false, autoEnabled: false, stoppedAt: null, stoppedReason: null, updatedAt: new Date() },
            })
            .returning();
        return toDomain(row, await this.todayIso());
    }

    async reserveAuto(userId: string): Promise<AutoGate> {
        const reserved = await this.db.execute(sql`
            UPDATE account_controls
            SET auto_count = CASE WHEN auto_count_day = ${TODAY_SP} THEN auto_count + 1 ELSE 1 END,
                auto_count_day = ${TODAY_SP},
                updated_at = now()
            WHERE user_id = ${userId}
              AND auto_enabled = true
              AND stop_all = false
              AND (CASE WHEN auto_count_day = ${TODAY_SP} THEN auto_count ELSE 0 END) < daily_limit
            RETURNING user_id`);
        if (reserved.rows.length > 0) return { allowed: true };
        // Negado: lê o estado para dizer por quê. Se o estado mudou no meio, nega mesmo assim (falha fechada).
        const controls = await this.get(userId);
        const gate = evaluateAutoGate(controls, controls.autoToday);
        return gate.allowed ? { allowed: false, reason: "daily_limit_reached" } : gate;
    }

    async releaseAuto(userId: string): Promise<void> {
        await this.db.execute(sql`
            UPDATE account_controls
            SET auto_count = GREATEST(auto_count - 1, 0), updated_at = now()
            WHERE user_id = ${userId} AND auto_count_day = ${TODAY_SP}`);
    }
}
