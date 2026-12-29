export type SweepRunStatus = "running" | "completed";

export interface SweepTotals {
    auto: number;
    pending: number;
    skip: number;
    failed: number;
}

export interface RunningSweep {
    id: string;
    userId: string;
}

export interface SweepQueueCounts {
    pending: number;
    running: number;
    done: number;
    failed: number;
}

/** Read model for the painel: one sweep run plus how far its queue has progressed. */
export interface SweepRunSummary {
    id: string;
    status: SweepRunStatus;
    totals: SweepTotals;
    queue: SweepQueueCounts;
    startedAt: Date;
    finishedAt: Date | null;
}

export interface SweepRunRepository {
    create(userId: string): Promise<{ id: string }>;
    findOldestRunning(): Promise<RunningSweep | null>;
    incrementTotals(sweepId: string, delta: SweepTotals): Promise<void>;
    markCompleted(sweepId: string): Promise<void>;
    /** Most recent runs of one user, newest first. */
    listRecentForUser(userId: string, limit: number): Promise<SweepRunSummary[]>;
}
