export interface Scenario {
    id: string;
    userId: string;
    name: string;
    active: boolean;
    mlbFilter: string[];
}

export interface ScenarioDetails extends Scenario {
    createdAt: Date;
    updatedAt: Date;
}

export interface ScenarioInput {
    name: string;
    active: boolean;
    mlbFilter: string[];
}

export interface ScenarioRepository {
    listActiveScenarios(userId?: string): Promise<Scenario[]>;
    listItemsForScenario(scenarioId: string): Promise<string[]>;
    /** Every scenario of the user, active or paused — the sweep only reads active ones. */
    listScenarios(userId: string): Promise<ScenarioDetails[]>;
    getScenario(userId: string, scenarioId: string): Promise<ScenarioDetails | null>;
    createScenario(userId: string, input: ScenarioInput): Promise<ScenarioDetails>;
    /** Returns null when the scenario doesn't exist or belongs to another user. */
    updateScenario(userId: string, scenarioId: string, input: Partial<ScenarioInput>): Promise<ScenarioDetails | null>;
    /** Returns false when nothing was deleted (unknown id or another user's scenario). */
    deleteScenario(userId: string, scenarioId: string): Promise<boolean>;
}
