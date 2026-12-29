import type { ClassifyDecision } from "./classify.js";
import type { MLItemSnapshot, PromotionCandidate } from "./ml-promotions.js";
import type { Cents } from "./money.js";
import type { PricingCalculationResult, PricingParameters, ProductCost } from "./pricing.js";

export interface PromotionImpact {
    /** Price the seller effectively sells at under this promotion (after their share of the discount). */
    effectivePrice: Cents;
    /** Margin at effectivePrice; null when the formula version has no read-side margin helper. */
    marginAfterPct: number | null;
}

export interface PromotionPreviewEntry {
    candidate: PromotionCandidate;
    decision: ClassifyDecision;
    /** Absent for coupons and candidates without a usable price. */
    impact?: PromotionImpact;
}

/** The inputs behind the decision, so the painel can explain it rather than just show it. */
export interface PromotionPreviewInputs {
    productCost: ProductCost;
    parameters: PricingParameters;
    /** Category whose rule was applied, or null for the global default. */
    ruleCategory: string | null;
}

export type PromotionPreviewClassification =
    | { status: "no_candidates" }
    | { status: "product_cost_missing" }
    | { status: "pricing_parameters_missing" }
    | {
          status: "classified";
          pricing: PricingCalculationResult;
          inputs: PromotionPreviewInputs;
          entries: PromotionPreviewEntry[];
      };

export interface PromotionPreview {
    item: MLItemSnapshot;
    /** Raw candidates from ML — always present, even when they could not be classified. */
    candidates: PromotionCandidate[];
    classification: PromotionPreviewClassification;
}
