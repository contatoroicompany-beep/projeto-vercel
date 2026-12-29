import { tokenForItem } from "../ports/ml-auth-token-provider.js";
import type { ClassifyDecision } from "../domain/classify.js";
import type { PromotionCandidate } from "../domain/ml-promotions.js";
import { toCents, type Cents } from "../domain/money.js";
import type { PromotionImpact, PromotionPreview } from "../domain/promotion-preview.js";
import { classify } from "../engine/classify.js";
import { marginAtPrice } from "../engine/pricing/v1/formula.js";
import type { MLApiClient } from "../ports/ml-api-client.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import type { PricingComputeInputResult, PricingRepository } from "../ports/pricing-repository.js";
import { resolveProtection } from "./resolve-protection.js";

export interface PreviewPromotionCandidatesDeps {
    mlAuthTokenProvider: MLAuthTokenProvider;
    /** Read-only subset: the preview must never join or leave a promotion. */
    mlApiClient: Pick<MLApiClient, "getItem" | "getPromotionCandidates">;
    pricingRepository: PricingRepository;
}

/**
 * Read-only dry view of what the sweep would decide for one item: no ML writes, no audit log.
 * The seller-scoped promotions endpoint is EXPECTED to reject an MLB outside the caller's account
 * (not yet confirmed against the real API; see docs/roadmap.md), so candidates are requested
 * before the item to fail before any item data is fetched.
 */
export async function previewPromotionCandidates(
    deps: PreviewPromotionCandidatesDeps,
    userId: string,
    mlb: string,
): Promise<PromotionPreview> {
    const accessToken = await tokenForItem(deps.mlAuthTokenProvider, userId, mlb);
    const candidates = await deps.mlApiClient.getPromotionCandidates(accessToken, mlb);
    const item = await deps.mlApiClient.getItem(accessToken, mlb);

    if (candidates.length === 0) {
        return { item, candidates, classification: { status: "no_candidates" } };
    }

    const protection = await resolveProtection(deps, userId, mlb, item.price);
    if (protection.kind === "product_cost_missing" || protection.kind === "pricing_parameters_missing") {
        return { item, candidates, classification: { status: protection.kind } };
    }
    const { computeInput, pricing } = protection;
    const entries = candidates.map((candidate) => {
        const decision = classify(candidate, pricing);
        const impact = promotionImpact(candidate, decision, item.price, computeInput);
        return impact ? { candidate, decision, impact } : { candidate, decision };
    });

    return {
        item,
        candidates,
        classification: {
            status: "classified",
            pricing,
            inputs: {
                productCost: computeInput.productCost,
                parameters: computeInput.parameters,
                ruleCategory: computeInput.ruleCategory ?? null,
            },
            entries,
        },
    };
}

/**
 * Which price the seller would effectively sell at: the deal price classify() picked when it
 * would join, ML's suggestion otherwise; for shared campaigns, the list price minus only the
 * seller's share of the discount (ML funds the rest).
 */
function effectivePriceFor(candidate: PromotionCandidate, decision: ClassifyDecision, listPrice: Cents): Cents | null {
    switch (candidate.kind) {
        case "price":
            if (decision.payload?.kind === "price") {
                return decision.payload.dealPrice;
            }
            return candidate.suggestedDiscountedPrice ?? candidate.price ?? null;
        case "shared":
            return toCents(Math.round(listPrice * (1 - candidate.sellerPercentage / 100)));
        case "coupon":
            return null;
    }
}

function promotionImpact(
    candidate: PromotionCandidate,
    decision: ClassifyDecision,
    listPrice: Cents,
    computeInput: PricingComputeInputResult,
): PromotionImpact | null {
    const effectivePrice = effectivePriceFor(candidate, decision, listPrice);
    if (effectivePrice === null || effectivePrice <= 0) {
        return null;
    }
    const marginAfterPct =
        computeInput.formulaVersion === "v1"
            ? marginAtPrice(effectivePrice, computeInput.productCost, computeInput.parameters)
            : null;
    return { effectivePrice, marginAfterPct };
}
