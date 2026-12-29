import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { AiUsage, AiUsageRepository } from "../../../core/ports/ai-usage-repository.js";
import { aiUsage } from "../drizzle/schema.js";

export class DrizzleAiUsageRepository implements AiUsageRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async get(userId: string, month: string): Promise<AiUsage> {
        const [row] = await this.db.select().from(aiUsage).where(and(eq(aiUsage.userId, userId), eq(aiUsage.month, month)));
        return { calls: row?.calls ?? 0, inputTokens: row?.inputTokens ?? 0, outputTokens: row?.outputTokens ?? 0 };
    }

    async add(userId: string, month: string, usage: { inputTokens: number; outputTokens: number }): Promise<void> {
        await this.db
            .insert(aiUsage)
            .values({ userId, month, calls: 1, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens })
            .onConflictDoUpdate({
                target: [aiUsage.userId, aiUsage.month],
                set: {
                    calls: sql`${aiUsage.calls} + 1`,
                    inputTokens: sql`${aiUsage.inputTokens} + ${usage.inputTokens}`,
                    outputTokens: sql`${aiUsage.outputTokens} + ${usage.outputTokens}`,
                    updatedAt: new Date(),
                },
            });
    }
}
