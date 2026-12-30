import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONTROLS } from "../domain/auto-gate.js";
import type { QueueItem } from "../ports/queue-repository.js";
import { runSweepTick, type RunSweepTickDeps } from "./run-sweep-tick.js";

const item = (id: number, userId: string): QueueItem => ({
    id, userId, sweepId: "sw", scenarioId: "sc", mlb: `MLB${id}`, status: "running", attempts: 0, lastError: null, claimedAt: new Date(),
});

function build(batch: QueueItem[], stopped: string[]) {
    const markDone = vi.fn(async () => undefined);
    const markFailed = vi.fn(async () => undefined);
    const release = vi.fn(async () => undefined);
    const requeueStale = vi.fn(async (_sweepId: string, _olderThanMs: number) => 0);
    const countOpen = vi.fn(async (_sweepId: string) => 0);
    const markCompleted = vi.fn(async () => undefined);
    const getItem = vi.fn(async () => ({ mlb: "x", title: "x", price: 1000, availableQuantity: 1, status: "paused" }));
    const deps = {
        queueRepository: { claimBatch: async () => batch, markDone, markFailed, release, requeueStale, countOpen, enqueue: async () => undefined },
        sweepRunRepository: { markCompleted, incrementTotals: vi.fn(async () => undefined) },
        accountControlsRepository: { get: async (userId: string) => ({ ...DEFAULT_CONTROLS, stopAll: stopped.includes(userId) }) },
        mlAuthTokenProvider: { getValidAccessToken: async () => "t" },
        mlApiClient: { getItem },
    } as unknown as RunSweepTickDeps;
    return { deps, markDone, markFailed, release, requeueStale, getItem, countOpen, markCompleted };
}

describe("runSweepTick", () => {
    it("só devolve à fila itens velhos de execuções que caíram, nunca os que outro tick acabou de pegar", async () => {
        const { deps, requeueStale } = build([item(1, "a")], []);
        await runSweepTick("sw", deps);
        expect(requeueStale).toHaveBeenCalledTimes(1);
        expect(requeueStale.mock.calls[0]![1]).toBeGreaterThanOrEqual(60_000);
    });
    it("parada geral de uma conta não trava o lote: a conta parada não é processada e as outras seguem", async () => {
        const { deps, markDone, markFailed, getItem } = build([item(1, "parada"), item(2, "ok")], ["parada"]);
        const result = await runSweepTick("sw", deps);
        expect(markFailed).toHaveBeenCalledWith(1, "held: parada geral");
        expect(markDone).toHaveBeenCalledWith(2);
        expect(getItem).toHaveBeenCalledTimes(1); // nada foi lido para a conta parada
        expect(result.processed).toBe(2);
    });

    it("lote vazio com itens ainda em andamento NÃO conclui a varredura", async () => {
        const { deps, countOpen, markCompleted } = build([], []);
        countOpen.mockResolvedValueOnce(2);
        const result = await runSweepTick("sw", deps);
        expect(result.completed).toBe(false);
        expect(markCompleted).not.toHaveBeenCalled();
    });
    it("lote vazio e nada em aberto conclui a varredura", async () => {
        const { deps, markCompleted } = build([], []);
        const result = await runSweepTick("sw", deps);
        expect(result.completed).toBe(true);
        expect(markCompleted).toHaveBeenCalledTimes(1);
    });
});
