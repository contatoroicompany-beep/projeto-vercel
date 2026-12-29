import type { Cents } from "../domain/money.js";
import type { PricingParameters, ProductCost } from "../domain/pricing.js";
import { marginAtPrice } from "../engine/pricing/v1/formula.js";
import type { ActionLogRecord } from "../ports/audit-log-repository.js";

/**
 * Numbers behind one automation decision, reconstructed from what act-on-product stored in
 * the audit log's request payload at decision time — never recomputed from today's costs.
 */
export interface ActionExplanation {
    floorMarginPct: number | null;
    targetMarginPct: number | null;
    marginBeforePct: number | null;
    marginAfterPct: number | null;
    /** Cents. */
    listPrice: number | null;
    /** Cents — the price the seller would sell at under the promotion. */
    promotedPrice: number | null;
    /** Fraction of the list price (0.15 = 15% OFF). */
    discountPct: number | null;
    /** Cents. */
    minSafePrice: number | null;
    promotionType: string | null;
}

export type ExplainedActionLogRecord = ActionLogRecord & {
    explanation: ActionExplanation | null;
};

interface StoredRequest {
    candidate?: {
        kind?: string;
        type?: string;
        originalPrice?: number;
        price?: number;
        sellerPercentage?: number;
    };
    pricingInput?: {
        productCost?: ProductCost;
        parameters?: PricingParameters;
        formulaVersion?: string;
    };
    pricingResult?: {
        status?: string;
        currentMarginPct?: number;
        minSafePrice?: number;
    };
    join?: { kind?: string; dealPrice?: number };
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === "number" && Number.isFinite(value);
}

export function explainAction(
    record: ActionLogRecord,
): ActionExplanation | null {
    const request = record.request as StoredRequest | null;
    const pricingInput = request?.pricingInput;
    if (!request || !pricingInput?.parameters) {
        return null;
    }
    const { parameters, productCost, formulaVersion } = pricingInput;
    const candidate = request.candidate;

    const listPrice = isFiniteNumber(candidate?.originalPrice)
        ? candidate.originalPrice
        : null;
    let promotedPrice: number | null = null;
    if (isFiniteNumber(request.join?.dealPrice)) {
        promotedPrice = request.join.dealPrice;
    } else if (
        candidate?.kind === "shared" &&
        isFiniteNumber(candidate.price) &&
        isFiniteNumber(candidate.sellerPercentage)
    ) {
        promotedPrice = Math.round(
            candidate.price * (1 - candidate.sellerPercentage / 100),
        );
    }

    const marginAfterPct =
        promotedPrice !== null &&
        promotedPrice > 0 &&
        productCost &&
        formulaVersion === "v1"
            ? marginAtPrice(promotedPrice as Cents, productCost, parameters)
            : null;

    return {
        floorMarginPct: parameters.floorMarginPct,
        targetMarginPct: parameters.targetMarginPct,
        marginBeforePct: isFiniteNumber(request.pricingResult?.currentMarginPct)
            ? request.pricingResult.currentMarginPct
            : null,
        marginAfterPct,
        listPrice,
        promotedPrice,
        discountPct:
            listPrice !== null && promotedPrice !== null && listPrice > 0
                ? Math.round((1 - promotedPrice / listPrice) * 10000) / 10000
                : candidate?.kind === "shared" &&
                    isFiniteNumber(candidate.sellerPercentage)
                  ? candidate.sellerPercentage / 100
                  : null,
        minSafePrice: isFiniteNumber(request.pricingResult?.minSafePrice)
            ? request.pricingResult.minSafePrice
            : null,
        promotionType:
            typeof candidate?.type === "string" ? candidate.type : null,
    };
}
