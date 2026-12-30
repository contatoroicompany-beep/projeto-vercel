import type { AccountControls, AutoGate } from "../domain/auto-gate.js";

export interface AccountControlsRepository {
    /** Sem linha salva = padrão seguro (automático desligado). `autoToday` já vem zerado se o dia virou. */
    get(userId: string): Promise<AccountControls>;
    /** Liga/desliga. Ligar NÃO vale por cima de uma parada geral (devolve null nesse caso). */
    setAuto(userId: string, input: { autoEnabled: boolean; dailyLimit?: number }): Promise<AccountControls | null>;
    stopAll(userId: string, reason: string | null): Promise<AccountControls>;
    /** Retoma depois da parada; o automático continua DESLIGADO até alguém ligar. */
    resume(userId: string): Promise<AccountControls>;
    /**
     * Reserva uma vaga de entrada automática, de forma atômica: só reserva com o automático
     * ligado, sem parada geral e abaixo do limite do dia. Devolve a razão quando nega.
     */
    reserveAuto(userId: string): Promise<AutoGate>;
    /** Devolve a vaga quando a entrada não chegou a acontecer. */
    releaseAuto(userId: string): Promise<void>;
}
