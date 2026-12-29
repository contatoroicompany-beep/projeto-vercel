import { PricingParametersNotFoundError, ProductCostNotFoundError } from "../domain/errors.js";
import { toCents, type Cents } from "../domain/money.js";
import type { PricingCalculationResult } from "../domain/pricing.js";
import { resolveFormula } from "../engine/pricing/resolve-formula-version.js";
import type { PricingComputeInputResult, PricingRepository } from "../ports/pricing-repository.js";

export interface ResolveProtectionDeps {
    pricingRepository: PricingRepository;
}

export type Protection =
    | { kind: "margin"; computeInput: PricingComputeInputResult; pricing: PricingCalculationResult }
    | { kind: "product_cost_missing" }
    | { kind: "pricing_parameters_missing" };

/**
 * The one place that decides what bounds a listing's decisions: the margin floor, computed
 * from the product cost and the pricing rules. Without either, there is nothing safe to bound
 * the decision with, and callers send the listing to manual review. (Sales history is never
 * used as a floor: a store may have been selling at a loss, and the floor would inherit it.)
 */
export async function resolveProtection(
    deps: ResolveProtectionDeps,
    userId: string,
    mlb: string,
    currentPrice: Cents,
): Promise<Protection> {
    let computeInput: PricingComputeInputResult;
    try {
        computeInput = await deps.pricingRepository.getComputeInput(userId, mlb);
    } catch (error) {
        if (error instanceof ProductCostNotFoundError) {
            return { kind: "product_cost_missing" };
        }
        if (error instanceof PricingParametersNotFoundError) {
            return { kind: "pricing_parameters_missing" };
        }
        throw error;
    }
    const pricing = resolveFormula(computeInput.formulaVersion)(
        { currentPrice, productCost: computeInput.productCost, offerRebate: toCents(0) },
        computeInput.parameters,
    );
    return { kind: "margin", computeInput, pricing };
}
