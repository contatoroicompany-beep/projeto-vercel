export type QueueItemStatus = "pending" | "running" | "done" | "failed";

export interface QueueItem {
    id: number;
    userId: string;
    sweepId: string;
    scenarioId: string;
    mlb: string;
    status: QueueItemStatus;
    attempts: number;
    lastError: string | null;
    claimedAt: Date | null;
}

export interface EnqueueItem {
    userId: string;
    sweepId: string;
    scenarioId: string;
    mlb: string;
}

export interface QueueRepository {
    enqueue(items: EnqueueItem[]): Promise<void>;
    claimBatch(sweepId: string, limit: number): Promise<QueueItem[]>;
    markDone(id: number): Promise<void>;
    markFailed(id: number, error: string): Promise<void>;
    requeueRemaining(sweepId: string): Promise<number>;
}
