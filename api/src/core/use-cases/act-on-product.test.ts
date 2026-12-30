import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONTROLS, type AccountControls } from "../domain/auto-gate.js";
import { toCents } from "../domain/money.js";
import type { PromotionCandidate } from "../domain/ml-promotions.js";
import { actOnProduct, type ActOnProductDeps } from "./act-on-product.js";

const candidate: PromotionCandidate = {
    kind: "price",
    type: "SELLER_CAMPAIGN",
    status: "candidate",
    id: "P1",
    originalPrice: toCents(10000),
    minDiscountedPrice: toCents(8000),
    maxDiscountedPrice: toCents(9500),
    suggestedDiscountedPrice: toCents(9000),
};

function build(controls: AccountControls, autoToday = 0) {
    const joinPromotion = vi.fn(async () => ({ offerId: "O1" }));
    const records: { action: string; reason: string }[] = [];
    const deps = {
        mlAuthTokenProvider: { getValidAccessToken: async () => "tok" },
        mlApiClient: {
            getItem: async () => ({ mlb: "MLB1", title: "x", price: toCents(10000), availableQuantity: 5, status: "active" }),
            getPromotionCandidates: async () => [candidate],
            joinPromotion,
            leavePromotion: async () => undefined,
        },
        pricingRepository: {
            getComputeInput: async () => ({
                productCost: { finalCost: toCents(3000), shippingCost: toCents(0), shippingTaxCredit: toCents(0) },
                parameters: { commissionRate: 0.12, commissionCreditRate: 0, salesTaxRate: 0.1, floorMarginPct: 0.05, targetMarginPct: 0.1 },
                formulaVersion: "v1",
            }),
        },
        auditLogRepository: {
            record: async (e: { action: string; reason: string }) => void records.push({ action: e.action, reason: e.reason }),
            listForUser: async () => [],
        },
        accountControlsRepository: {
            get: async () => controls,
            countAutoToday: async () => autoToday,
            setAuto: async () => controls,
            stopAll: async () => controls,
            resume: async () => controls,
        },
    } as unknown as ActOnProductDeps;
    return { deps, joinPromotion, records };
}
const input = { mlb: "MLB1", userId: "u1", scenarioId: "s1", sweepId: null };

describe("actOnProduct com trava de escrita", () => {
    it("automático desligado: não chama o Mercado Livre para entrar e registra como sugestão", async () => {
        const { deps, joinPromotion, records } = build(DEFAULT_CONTROLS);
        const result = await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(result).toEqual({ auto: 0, pending: 1, skip: 0 });
        expect(records).toEqual([{ action: "pending_review", reason: "auto_disabled" }]);
    });
    it("parada geral: não entra, mesmo com automático ligado", async () => {
        const { deps, joinPromotion, records } = build({ ...DEFAULT_CONTROLS, autoEnabled: true, stopAll: true });
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(records[0]).toEqual({ action: "pending_review", reason: "stopped" });
    });
    it("limite diário atingido: não entra", async () => {
        const { deps, joinPromotion, records } = build({ ...DEFAULT_CONTROLS, autoEnabled: true, dailyLimit: 2 }, 2);
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(records[0]!.reason).toBe("daily_limit_reached");
    });
    it("ligado, sem parada e dentro do limite: entra uma vez", async () => {
        const { deps, joinPromotion, records } = build({ ...DEFAULT_CONTROLS, autoEnabled: true }, 0);
        const result = await actOnProduct(input, deps);
        expect(joinPromotion).toHaveBeenCalledTimes(1);
        expect(result.auto).toBe(1);
        expect(records[0]!.action).toBe("enter_auto");
    });
});
