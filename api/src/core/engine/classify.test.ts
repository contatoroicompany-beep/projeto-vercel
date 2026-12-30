import { describe, expect, it } from "vitest";
import { toCents } from "../domain/money.js";
import type { PromotionCandidate } from "../domain/ml-promotions.js";
import type { PricingCalculationResult } from "../domain/pricing.js";
import { classify } from "./classify.js";

const pricing: PricingCalculationResult = {
    status: "computed",
    minSafePrice: toCents(5000),
    ceilingPct: 0.3,
    currentMarginPct: 0.2,
    marginZone: "comfortable",
    formulaVersion: "v1",
};
const base = {
    kind: "price" as const,
    status: "candidate" as const,
    id: "P",
    originalPrice: toCents(10000),
    minDiscountedPrice: toCents(6000),
    maxDiscountedPrice: toCents(9500),
    suggestedDiscountedPrice: toCents(8000),
};

describe("classify", () => {
    it.each(["LIGHTNING", "DOD"] as const)("%s sempre vai para aprovação", (type) => {
        const candidate: PromotionCandidate = { ...base, type, refId: "R", stock: 3 };
        expect(classify(candidate, pricing)).toEqual({ branch: "pending", reason: "requires_approval_type" });
    });
    it("campanha do vendedor dentro da faixa segue como automática (a trava de escrita é outra camada)", () => {
        const decision = classify({ ...base, type: "SELLER_CAMPAIGN" }, pricing);
        expect(decision.branch).toBe("auto");
    });
    it("campanha que obriga desconto abaixo do preço mínimo é ignorada", () => {
        const decision = classify({ ...base, type: "SELLER_CAMPAIGN", maxDiscountedPrice: toCents(4000) }, pricing);
        expect(decision).toEqual({ branch: "skip", reason: "campaign_forces_discount_below_floor" });
    });
});
