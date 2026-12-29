import { and, asc, eq, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { centsToReaisString, reaisStringToCents } from "../../../core/domain/money.js";
import type { PricingParameters } from "../../../core/domain/pricing.js";
import type {
    PricingParametersRecord,
    PricingSettingsRepository,
    ProductCostInput,
    ProductCostRecord,
} from "../../../core/ports/pricing-settings-repository.js";
import { pricingParameters, productCosts } from "../drizzle/schema.js";

type ParametersRow = typeof pricingParameters.$inferSelect;
type CostRow = typeof productCosts.$inferSelect;

function toParametersRecord(row: ParametersRow): PricingParametersRecord {
    return {
        id: row.id,
        category: row.category,
        commissionRate: Number(row.commissionRate),
        commissionCreditRate: Number(row.commissionCreditRate),
        salesTaxRate: Number(row.salesTaxRate),
        floorMarginPct: Number(row.floorMarginPct),
        targetMarginPct: Number(row.targetMarginPct),
        formulaVersion: row.formulaVersion,
        updatedAt: row.updatedAt,
    };
}

function toCostRecord(row: CostRow): ProductCostRecord {
    return {
        mlb: row.mlb,
        category: row.category,
        finalCost: reaisStringToCents(row.finalCost),
        shippingCost: reaisStringToCents(row.shippingCost),
        shippingTaxCredit: reaisStringToCents(row.shippingTaxCredit),
        updatedAt: row.updatedAt,
    };
}

// numeric(5,4) columns: fractions with at most 4 decimal places (0.1600 = 16%).
function rate(value: number): string {
    return value.toFixed(4);
}

export class DrizzlePricingSettingsRepository implements PricingSettingsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async listParameters(userId: string): Promise<PricingParametersRecord[]> {
        const rows = await this.db
            .select()
            .from(pricingParameters)
            .where(eq(pricingParameters.userId, userId))
            .orderBy(asc(pricingParameters.createdAt));

        return rows.map(toParametersRecord);
    }

    async upsertParameters(
        userId: string,
        category: string | null,
        parameters: PricingParameters,
    ): Promise<PricingParametersRecord> {
        const values = {
            commissionRate: rate(parameters.commissionRate),
            commissionCreditRate: rate(parameters.commissionCreditRate),
            salesTaxRate: rate(parameters.salesTaxRate),
            floorMarginPct: rate(parameters.floorMarginPct),
            targetMarginPct: rate(parameters.targetMarginPct),
        };
        // Uniqueness lives in two partial unique indexes (global vs per category), which
        // ON CONFLICT can't target generically — update first, insert when nothing matched.
        const match = and(
            eq(pricingParameters.userId, userId),
            category === null ? isNull(pricingParameters.category) : eq(pricingParameters.category, category),
        );

        return this.db.transaction(async (tx) => {
            const [updated] = await tx
                .update(pricingParameters)
                .set({ ...values, updatedAt: new Date() })
                .where(match)
                .returning();
            if (updated) {
                return toParametersRecord(updated);
            }
            const [inserted] = await tx
                .insert(pricingParameters)
                .values({ userId, category, ...values })
                .returning();
            return toParametersRecord(inserted!);
        });
    }

    async deleteCategoryParameters(userId: string, category: string): Promise<boolean> {
        const deleted = await this.db
            .delete(pricingParameters)
            .where(and(eq(pricingParameters.userId, userId), eq(pricingParameters.category, category)))
            .returning({ id: pricingParameters.id });

        return deleted.length > 0;
    }

    async listProductCosts(userId: string): Promise<ProductCostRecord[]> {
        const rows = await this.db
            .select()
            .from(productCosts)
            .where(eq(productCosts.userId, userId))
            .orderBy(asc(productCosts.mlb));

        return rows.map(toCostRecord);
    }

    async upsertProductCost(userId: string, mlb: string, input: ProductCostInput): Promise<ProductCostRecord> {
        const values = {
            category: input.category,
            finalCost: centsToReaisString(input.finalCost),
            shippingCost: centsToReaisString(input.shippingCost),
            shippingTaxCredit: centsToReaisString(input.shippingTaxCredit),
        };

        const [row] = await this.db
            .insert(productCosts)
            .values({ userId, mlb, ...values })
            .onConflictDoUpdate({
                target: [productCosts.userId, productCosts.mlb],
                set: { ...values, updatedAt: new Date() },
            })
            .returning();

        return toCostRecord(row!);
    }

    async deleteProductCost(userId: string, mlb: string): Promise<boolean> {
        const deleted = await this.db
            .delete(productCosts)
            .where(and(eq(productCosts.userId, userId), eq(productCosts.mlb, mlb)))
            .returning({ id: productCosts.id });

        return deleted.length > 0;
    }
}
