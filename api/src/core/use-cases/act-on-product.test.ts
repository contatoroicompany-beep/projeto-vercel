import { describe, expect, it, vi } from "vitest";
import { evaluateAutoGate, DEFAULT_CONTROLS, type AccountControls, type AutoGate } from "../domain/auto-gate.js";
import { MLApiError } from "../domain/errors.js";
import { toCents } from "../domain/money.js";
import type { PromotionCandidate } from "../domain/ml-promotions.js";
import { actOnProduct, type ActOnProductDeps } from "./act-on-product.js";

const price = (over: Partial<Extract<PromotionCandidate, { kind: "price" }>> = {}): PromotionCandidate => ({
    kind: "price",
    type: "SELLER_CAMPAIGN",
    status: "candidate",
    id: "P1",
    originalPrice: toCents(10000),
    minDiscountedPrice: toCents(8000),
    maxDiscountedPrice: toCents(9500),
    suggestedDiscountedPrice: toCents(9000),
    ...over,
});

interface Opts {
    controls?: AccountControls;
    candidates?: PromotionCandidate[];
    /** Estado das propostas depois do join (releitura). Padrão: a promoção aparece como "started". */
    afterJoin?: PromotionCandidate[];
    recentChange?: boolean;
    itemPrice?: number;
    joinError?: Error;
    reserved?: number;
}

function build(opts: Opts = {}) {
    const controls = opts.controls ?? { ...DEFAULT_CONTROLS, autoEnabled: true };
    const records: { action: string; reason: string }[] = [];
    let reads = 0;
    let used = opts.reserved ?? 0;
    const joinPromotion = vi.fn(async () => {
        if (opts.joinError) throw opts.joinError;
        return { offerId: "O1" };
    });
    const reserveAuto = vi.fn(async (): Promise<AutoGate> => {
        const gate = evaluateAutoGate(controls, used);
        if (gate.allowed) used++;
        return gate;
    });
    const releaseAuto = vi.fn(async () => void used--);
    const candidates = opts.candidates ?? [price()];
    const deps = {
        mlAuthTokenProvider: { getValidAccessToken: async () => "tok" },
        mlApiClient: {
            getItem: async () => ({ mlb: "MLB1", title: "x", price: toCents(opts.itemPrice ?? 10000), availableQuantity: 5, status: "active" }),
            getPromotionCandidates: async () => {
                reads++;
                if (reads === 1) return candidates;
                return opts.afterJoin ?? candidates.map((c) => ({ ...c, status: "started" as const }));
            },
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
            hasRecentChange: async () => opts.recentChange ?? false,
        },
        accountControlsRepository: { get: async () => controls, reserveAuto, releaseAuto },
    } as unknown as ActOnProductDeps;
    return { deps, joinPromotion, reserveAuto, releaseAuto, records };
}
const input = { mlb: "MLB1", userId: "u1", scenarioId: "s1", sweepId: null };

describe("actOnProduct com trava de escrita", () => {
    it("automático desligado: não entra e registra como sugestão", async () => {
        const { deps, joinPromotion, records } = build({ controls: DEFAULT_CONTROLS });
        const result = await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(result).toEqual({ auto: 0, pending: 1, skip: 0 });
        expect(records).toEqual([{ action: "pending_review", reason: "auto_disabled" }]);
    });
    it("parada geral: não entra, mesmo com automático ligado", async () => {
        const { deps, joinPromotion, records } = build({ controls: { ...DEFAULT_CONTROLS, autoEnabled: true, stopAll: true } });
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(records[0]).toEqual({ action: "pending_review", reason: "stopped" });
    });
    it("limite diário atingido: não entra", async () => {
        const { deps, joinPromotion, records } = build({ controls: { ...DEFAULT_CONTROLS, autoEnabled: true, dailyLimit: 2 }, reserved: 2 });
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(records[0]!.reason).toBe("daily_limit_reached");
    });
    it("ligado, dentro do limite e confirmado: entra uma vez", async () => {
        const { deps, joinPromotion, records } = build();
        const result = await actOnProduct(input, deps);
        expect(joinPromotion).toHaveBeenCalledTimes(1);
        expect(result.auto).toBe(1);
        expect(records.map((r) => r.action)).toEqual(["enter_auto"]);
    });
});

describe("escrita conferida (regra 6)", () => {
    it("se o Mercado Livre não mostra a promoção depois do join, NÃO marca como aplicada", async () => {
        const { deps, records } = build({ afterJoin: [price({ status: "candidate" })] });
        const result = await actOnProduct(input, deps);
        expect(result).toEqual({ auto: 0, pending: 1, skip: 0 });
        expect(records).toEqual([{ action: "pending_review", reason: "join_not_confirmed" }]);
    });
    it("recusa do Mercado Livre devolve a vaga do dia", async () => {
        const { deps, releaseAuto, records } = build({ joinError: new MLApiError("recusou", 400, "MLB1") });
        await actOnProduct(input, deps);
        expect(releaseAuto).toHaveBeenCalledTimes(1);
        expect(records[0]!.action).toBe("enter_auto_failed");
    });
    it("erro desconhecido não devolve a vaga (pode ter entrado) e sobe", async () => {
        const { deps, releaseAuto } = build({ joinError: new Error("rede caiu") });
        await expect(actOnProduct(input, deps)).rejects.toThrow("rede caiu");
        expect(releaseAuto).not.toHaveBeenCalled();
    });
});

describe("condições da entrada automática (seção 9.1)", () => {
    it("relâmpago nunca entra sozinha", async () => {
        const { deps, joinPromotion, records } = build({ candidates: [price({ type: "LIGHTNING", refId: "R1", stock: 5 })] });
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(records[0]!.reason).toBe("requires_approval_type");
    });
    it("oferta do dia nunca entra sozinha", async () => {
        const { deps, joinPromotion } = build({ candidates: [price({ type: "DOD" })] });
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
    });
    it("preço que sobe mais de 20% pede aprovação; exatamente 20% passa", async () => {
        // item a R$ 70,00: teto de alta = R$ 84,00; a campanha pede R$ 90,00 (acima).
        const above = build({ itemPrice: 7000 });
        await actOnProduct(input, above.deps);
        expect(above.joinPromotion).not.toHaveBeenCalled();
        expect(above.records[0]!.reason).toBe("price_rise_above_cap");
        // item a R$ 75,00: teto = R$ 90,00; a campanha pede R$ 90,00 (no limite).
        const edge = build({ itemPrice: 7500 });
        await actOnProduct(input, edge.deps);
        expect(edge.joinPromotion).toHaveBeenCalledTimes(1);
    });
    it("troca nos últimos 7 dias pede aprovação", async () => {
        const { deps, joinPromotion, records } = build({ recentChange: true });
        await actOnProduct(input, deps);
        expect(joinPromotion).not.toHaveBeenCalled();
        expect(records[0]!.reason).toBe("changed_in_last_7_days");
    });
    it("duas promoções de preço no mesmo anúncio: só uma entra por rodada", async () => {
        const { deps, joinPromotion, records } = build({ candidates: [price({ id: "P1" }), price({ id: "P2" })] });
        const result = await actOnProduct(input, deps);
        expect(joinPromotion).toHaveBeenCalledTimes(1);
        expect(result.auto).toBe(1);
        expect(records.map((r) => r.reason)).toContain("one_price_promotion_per_run");
    });
    it("limite diário no meio das propostas: entra até o limite e o resto vira sugestão", async () => {
        const shared = (id: string): PromotionCandidate => ({ kind: "shared", type: "SMART", status: "candidate", id, refId: `o${id}`, price: toCents(9000), meliPercentage: 5, sellerPercentage: 1 });
        const { deps, joinPromotion, records } = build({
            controls: { ...DEFAULT_CONTROLS, autoEnabled: true, dailyLimit: 1 },
            candidates: [shared("A"), shared("B")],
        });
        const result = await actOnProduct(input, deps);
        expect(joinPromotion).toHaveBeenCalledTimes(1);
        expect(result.auto).toBe(1);
        expect(records.map((r) => r.reason)).toContain("daily_limit_reached");
    });
});

describe("falhas depois de entrar (rodada 2 da auditoria)", () => {
    it("falha ao rereler NÃO devolve a vaga: a entrada já aconteceu e vira 'não confirmado'", async () => {
        const { deps, releaseAuto, records } = build();
        let reads = 0;
        (deps.mlApiClient as { getPromotionCandidates: unknown }).getPromotionCandidates = async () => {
            reads++;
            if (reads === 1) return [price()];
            throw new MLApiError("fora do ar", 503, "MLB1");
        };
        const result = await actOnProduct(input, deps);
        expect(releaseAuto).not.toHaveBeenCalled();
        expect(result).toEqual({ auto: 0, pending: 1, skip: 0 });
        expect(records).toEqual([{ action: "pending_review", reason: "join_not_confirmed" }]);
    });
    it("queda de rede no join: desfecho desconhecido fica registrado e o erro sobe", async () => {
        const { deps, records } = build({ joinError: new Error("rede caiu") });
        await expect(actOnProduct(input, deps)).rejects.toThrow("rede caiu");
        expect(records).toEqual([{ action: "pending_review", reason: "join_outcome_unknown" }]);
    });
});
