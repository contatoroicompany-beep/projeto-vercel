export interface AiUsage {
    calls: number;
    inputTokens: number;
    outputTokens: number;
}

export interface AiUsageRepository {
    /** Usage in the month ("YYYY-MM-01"); zeros when nothing was used yet. */
    get(userId: string, month: string): Promise<AiUsage>;
    /** Adds one call and its tokens to the month, atomically. */
    add(userId: string, month: string, usage: { inputTokens: number; outputTokens: number }): Promise<void>;
}
