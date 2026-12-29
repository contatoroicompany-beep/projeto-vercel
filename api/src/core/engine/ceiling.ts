import type { Cents } from "../domain/money.js";
import { toCents } from "../domain/money.js";

export function pickDealPrice(
    candidate: {
        minDiscountedPrice: Cents;
        maxDiscountedPrice: Cents;
        suggestedDiscountedPrice: Cents;
    },
    minSafePrice: Cents,
): Cents {
    const target = Math.max(candidate.suggestedDiscountedPrice, minSafePrice);
    const clamped = Math.min(Math.max(target, candidate.minDiscountedPrice), candidate.maxDiscountedPrice);
    return toCents(clamped);
}
