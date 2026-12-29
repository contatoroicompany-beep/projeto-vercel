import type { ClassifyDecision } from "../domain/classify.js";
import type { PromotionCandidate } from "../domain/ml-promotions.js";
import type { PricingCalculationResult } from "../domain/pricing.js";
import { pickDealPrice } from "./ceiling.js";

function assertNever(x: never): never {
    throw new Error(`Unhandled candidate kind: ${JSON.stringify(x)}`);
}

export function classify(
    candidate: PromotionCandidate,
    pricingResult: PricingCalculationResult,
): ClassifyDecision {
    if (candidate.status !== "candidate") {
        return { branch: "skip", reason: "already_joined" };
    }
    if (pricingResult.status === "floor_unreachable") {
        return { branch: "pending", reason: "floor_unreachable" };
    }

    switch (candidate.kind) {
        case "coupon":
            return { branch: "skip", reason: "coupon_auto_managed" };

        case "shared": {
            if (candidate.refId === undefined) {
                return { branch: "pending", reason: "shared_missing_offer_ref" };
            }
            if (candidate.sellerPercentage / 100 <= pricingResult.ceilingPct) {
                return {
                    branch: "auto",
                    reason: "shared_seller_percentage_within_ceiling",
                    payload: {
                        kind: "shared",
                        promotionType: candidate.type,
                        promotionId: candidate.id,
                        offerId: candidate.refId,
                    },
                };
            }
            return { branch: "skip", reason: "seller_percentage_above_ceiling" };
        }

        case "price": {
            if (
                candidate.minDiscountedPrice === undefined ||
                candidate.maxDiscountedPrice === undefined ||
                candidate.suggestedDiscountedPrice === undefined
            ) {
                return { branch: "pending", reason: "price_candidate_missing_range" };
            }
            if (candidate.type === "LIGHTNING" && (candidate.refId === undefined || candidate.stock === undefined)) {
                return { branch: "pending", reason: "lightning_missing_ref_or_stock" };
            }

            const floor = Math.max(candidate.minDiscountedPrice, pricingResult.minSafePrice);
            if (floor > candidate.maxDiscountedPrice) {
                return { branch: "skip", reason: "campaign_forces_discount_below_floor" };
            }

            const dealPrice = pickDealPrice(
                {
                    minDiscountedPrice: candidate.minDiscountedPrice,
                    maxDiscountedPrice: candidate.maxDiscountedPrice,
                    suggestedDiscountedPrice: candidate.suggestedDiscountedPrice,
                },
                pricingResult.minSafePrice,
            );
            const promotionId = candidate.type === "LIGHTNING" ? candidate.refId! : candidate.id;
            return {
                branch: "auto",
                reason: "price_deal_within_floor",
                payload: {
                    kind: "price",
                    promotionType: candidate.type,
                    promotionId,
                    dealPrice,
                    stock: candidate.stock,
                },
            };
        }

        default:
            return assertNever(candidate);
    }
}
