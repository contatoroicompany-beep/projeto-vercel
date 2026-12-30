import type { AccountControls } from "../domain/auto-gate.js";

export interface AccountControlsRepository {
    /** Sem linha salva = padrão seguro (automático desligado). */
    get(userId: string): Promise<AccountControls>;
    setAuto(userId: string, input: { autoEnabled: boolean; dailyLimit?: number }): Promise<AccountControls>;
    stopAll(userId: string, reason: string | null): Promise<AccountControls>;
    resume(userId: string): Promise<AccountControls>;
    /** Entradas automáticas registradas hoje (fuso de São Paulo). */
    countAutoToday(userId: string): Promise<number>;
}
