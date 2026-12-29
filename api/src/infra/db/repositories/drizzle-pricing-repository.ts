import { and, eq, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
    PricingParametersNotFoundError,
    ProductCostNotFoundError,
} from "../../../core/domain/errors.js";
import { reaisStringToCents } from "../../../core/domain/money.js";
import type { ProductCost } from "../../../core/domain/pricing.js";
import type {
    PricingComputeInputResult,
    PricingRepository,
} from "../../../core/ports/pricing-repository.js";
import { pricingParameters, productCosts } from "../drizzle/schema.js";

export class DrizzlePricingRepository implements PricingRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async getComputeInput(
        userId: string,
        mlb: string,
    ): Promise<PricingComputeInputResult> {
        const [costRow] = await this.db
            .select()
            .from(productCosts)
            .where(and(eq(productCosts.userId, userId), eq(productCosts.mlb, mlb)));

        if (!costRow) {
            throw new ProductCostNotFoundError(`No product_costs row for mlb ${mlb}`);
        }

        const productCost: ProductCost = {
            finalCost: reaisStringToCents(costRow.finalCost),
            shippingCost: reaisStringToCents(costRow.shippingCost),
            shippingTaxCredit: reaisStringToCents(costRow.shippingTaxCredit),
        };

        const [categoryRow] = await this.db
            .select()
            .from(pricingParameters)
            .where(
                and(
                    eq(pricingParameters.userId, userId),
                    eq(pricingParameters.category, costRow.category),
                ),
            );

        const [globalRow] = categoryRow
            ? []
            : await this.db
                  .select()
                  .from(pricingParameters)
                  .where(
                      and(
                          eq(pricingParameters.userId, userId),
                          isNull(pricingParameters.category),
                      ),
                  );

        const parametersRow = categoryRow ?? globalRow;
        if (!parametersRow) {
            throw new PricingParametersNotFoundError(
                `No pricing_parameters row for category ${costRow.category}`,
            );
        }

        return {
            productCost,
            parameters: {
                commissionRate: Number(parametersRow.commissionRate),
                commissionCreditRate: Number(parametersRow.commissionCreditRate),
                salesTaxRate: Number(parametersRow.salesTaxRate),
                floorMarginPct: Number(parametersRow.floorMarginPct),
                targetMarginPct: Number(parametersRow.targetMarginPct),
            },
            formulaVersion: parametersRow.formulaVersion,
            ruleCategory: categoryRow ? costRow.category : null,
        };
    }
}
