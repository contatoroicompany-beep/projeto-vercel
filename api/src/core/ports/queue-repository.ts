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
    /** Devolve à fila só os itens "em andamento" parados há mais de `olderThanMs` (execução que caiu). */
    requeueStale(sweepId: string, olderThanMs: number): Promise<number>;
    /** Devolve à fila exatamente estes itens (os que este tick pegou e não chegou a processar). */
    release(ids: number[]): Promise<void>;
    /** Itens ainda por fazer (pendentes ou em andamento) desta varredura. */
    countOpen(sweepId: string): Promise<number>;
}
