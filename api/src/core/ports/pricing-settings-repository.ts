import type { Cents } from "../domain/money.js";
import type { PricingParameters, ProductCost } from "../domain/pricing.js";

/**
 * Write side of the pricing inputs the engine reads through PricingRepository: the seller
 * maintains margin rules (global default + per category) and per-MLB costs here.
 */

export interface PricingParametersRecord extends PricingParameters {
    id: string;
    /** null = the user's global default, used when no category-specific rule exists. */
    category: string | null;
    formulaVersion: string;
    updatedAt: Date;
}

export interface ProductCostRecord extends ProductCost {
    mlb: string;
    category: string;
    updatedAt: Date;
}

export interface ProductCostInput {
    category: string;
    finalCost: Cents;
    shippingCost: Cents;
    shippingTaxCredit: Cents;
}

export interface PricingSettingsRepository {
    listParameters(userId: string): Promise<PricingParametersRecord[]>;
    upsertParameters(
        userId: string,
        category: string | null,
        parameters: PricingParameters,
    ): Promise<PricingParametersRecord>;
    /** Only category rules can be deleted — the global default is always kept once set. */
    deleteCategoryParameters(userId: string, category: string): Promise<boolean>;

    listProductCosts(userId: string): Promise<ProductCostRecord[]>;
    upsertProductCost(userId: string, mlb: string, input: ProductCostInput): Promise<ProductCostRecord>;
    deleteProductCost(userId: string, mlb: string): Promise<boolean>;
}
