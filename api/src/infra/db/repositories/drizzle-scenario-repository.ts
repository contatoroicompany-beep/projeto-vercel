import { and, asc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type {
    Scenario,
    ScenarioDetails,
    ScenarioInput,
    ScenarioRepository,
} from "../../../core/ports/scenario-repository.js";
import { scenarios } from "../drizzle/schema.js";

type ScenarioRow = typeof scenarios.$inferSelect;

function toDetails(row: ScenarioRow): ScenarioDetails {
    return {
        id: row.id,
        userId: row.userId,
        name: row.name,
        active: row.active,
        mlbFilter: row.mlbFilter,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}

export class DrizzleScenarioRepository implements ScenarioRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async listActiveScenarios(userId?: string): Promise<Scenario[]> {
        const condition =
            userId !== undefined
                ? and(eq(scenarios.active, true), eq(scenarios.userId, userId))
                : eq(scenarios.active, true);

        const rows = await this.db.select().from(scenarios).where(condition);

        return rows.map((row) => ({
            id: row.id,
            userId: row.userId,
            name: row.name,
            active: row.active,
            mlbFilter: row.mlbFilter,
        }));
    }

    async listItemsForScenario(scenarioId: string): Promise<string[]> {
        const [row] = await this.db
            .select({ mlbFilter: scenarios.mlbFilter })
            .from(scenarios)
            .where(eq(scenarios.id, scenarioId));

        return row?.mlbFilter ?? [];
    }

    async listScenarios(userId: string): Promise<ScenarioDetails[]> {
        const rows = await this.db
            .select()
            .from(scenarios)
            .where(eq(scenarios.userId, userId))
            .orderBy(asc(scenarios.createdAt));

        return rows.map(toDetails);
    }

    async getScenario(userId: string, scenarioId: string): Promise<ScenarioDetails | null> {
        const [row] = await this.db
            .select()
            .from(scenarios)
            .where(and(eq(scenarios.id, scenarioId), eq(scenarios.userId, userId)));

        return row ? toDetails(row) : null;
    }

    async createScenario(userId: string, input: ScenarioInput): Promise<ScenarioDetails> {
        const [row] = await this.db
            .insert(scenarios)
            .values({ userId, name: input.name, active: input.active, mlbFilter: input.mlbFilter })
            .returning();

        return toDetails(row!);
    }

    async updateScenario(
        userId: string,
        scenarioId: string,
        input: Partial<ScenarioInput>,
    ): Promise<ScenarioDetails | null> {
        const [row] = await this.db
            .update(scenarios)
            .set({ ...input, updatedAt: new Date() })
            .where(and(eq(scenarios.id, scenarioId), eq(scenarios.userId, userId)))
            .returning();

        return row ? toDetails(row) : null;
    }

    async deleteScenario(userId: string, scenarioId: string): Promise<boolean> {
        // sweep_queue rows cascade; action_log keeps its history with scenario_id set to null.
        const deleted = await this.db
            .delete(scenarios)
            .where(and(eq(scenarios.id, scenarioId), eq(scenarios.userId, userId)))
            .returning({ id: scenarios.id });

        return deleted.length > 0;
    }
}
