export type ActionLogBranch = "auto" | "upgrade" | "pending" | "skip" | "exit";

export type ActionLogAction =
    | "enter_auto"
    | "enter_upgrade"
    | "pending_review"
    | "skip_item"
    | "upgrade_failed"
    | "enter_auto_failed"
    | "dry_run_exit"
    | "exit_confirmed"
    | "exit_failed"
    | "copy_applied"
    | "controls_changed";

export interface ActionLogEntry {
    userId: string;
    sweepId: string | null;
    scenarioId: string | null;
    mlb: string;
    branch: ActionLogBranch;
    action: ActionLogAction;
    reason: string;
    request: Record<string, unknown> | null;
    response: Record<string, unknown> | null;
}

export interface ActionLogRecord extends ActionLogEntry {
    id: number;
    createdAt: Date;
}

export interface AuditLogRepository {
    record(entry: ActionLogEntry): Promise<void>;
    listForUser(userId: string, limit: number): Promise<ActionLogRecord[]>;
    /** Houve entrada automática, subida de plano ou saída confirmada neste anúncio nos últimos `days` dias? */
    hasRecentChange(userId: string, mlb: string, days: number): Promise<boolean>;
}
