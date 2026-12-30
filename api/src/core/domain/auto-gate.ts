/**
 * Controle de escrita automática por conta. O padrão é DESLIGADO: sem linha no banco, nada
 * entra em promoção sozinho. A parada geral vale sobre tudo, inclusive o que está na fila.
 */
export interface AccountControls {
    autoEnabled: boolean;
    stopAll: boolean;
    /** Máximo de entradas automáticas por dia (fuso de São Paulo). */
    dailyLimit: number;
    stoppedAt: Date | null;
    stoppedReason: string | null;
    updatedAt: Date | null;
    /** Vagas já reservadas hoje (só vale se `autoCountDay` for hoje). */
    autoToday: number;
}

export const DEFAULT_DAILY_LIMIT = 20;

export const DEFAULT_CONTROLS: AccountControls = {
    autoEnabled: false,
    stopAll: false,
    dailyLimit: DEFAULT_DAILY_LIMIT,
    stoppedAt: null,
    stoppedReason: null,
    updatedAt: null,
    autoToday: 0,
};

export type AutoGateReason = "stopped" | "auto_disabled" | "daily_limit_reached";

export type AutoGate = { allowed: true } | { allowed: false; reason: AutoGateReason };

/** Decide se uma entrada automática pode seguir. `doneToday` = entradas automáticas já feitas hoje. */
export function evaluateAutoGate(controls: AccountControls, doneToday: number): AutoGate {
    if (controls.stopAll) return { allowed: false, reason: "stopped" };
    if (!controls.autoEnabled) return { allowed: false, reason: "auto_disabled" };
    if (doneToday >= controls.dailyLimit) return { allowed: false, reason: "daily_limit_reached" };
    return { allowed: true };
}
