import { Decimal } from "decimal.js";
import { InvalidPricingInputError } from "../../../domain/errors.js";
import { toCents, type Cents } from "../../../domain/money.js";
import type {
    MarginZone,
    PricingCalculationInput,
    PricingCalculationResult,
    PricingParameters,
} from "../../../domain/pricing.js";

const Money = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_UP });

export const FORMULA_VERSION = "v1";

export function computePricing(
    input: PricingCalculationInput,
    parameters: PricingParameters,
): PricingCalculationResult {
    if (input.currentPrice <= 0) {
        throw new InvalidPricingInputError("currentPrice must be > 0");
    }
    if (input.offerRebate < 0) {
        throw new InvalidPricingInputError("offerRebate must be >= 0");
    }

    const commissionRate = new Money(parameters.commissionRate);
    const commissionCreditRate = new Money(parameters.commissionCreditRate);
    const salesTaxRate = new Money(parameters.salesTaxRate);
    const floorMarginPct = new Money(parameters.floorMarginPct);

    const netRate = new Money(1)
        .minus(commissionRate.times(new Money(1).minus(commissionCreditRate)))
        .minus(salesTaxRate);

    if (netRate.lessThanOrEqualTo(floorMarginPct)) {
        // netRate here is a diagnostic value on this early-exit path, not a
        // money/percentage output — rule 3's explicit-rounding requirement
        // doesn't apply (nothing downstream consumes it as a formatted amount).
        return {
            status: "floor_unreachable",
            netRate: netRate.toNumber(),
            formulaVersion: FORMULA_VERSION,
        };
    }

    // Cents -> Decimal reais. Dividing an integer by 100 in base-10 arbitrary
    // precision arithmetic is always exact (no rounding, unlike float64).
    const currentPrice = new Money(input.currentPrice).dividedBy(100);
    const finalCost = new Money(input.productCost.finalCost).dividedBy(100);
    const shippingCost = new Money(input.productCost.shippingCost).dividedBy(100);
    const shippingTaxCredit = new Money(input.productCost.shippingTaxCredit).dividedBy(100);
    const offerRebate = new Money(input.offerRebate).dividedBy(100);

    // fixedCost can go negative when offerRebate exceeds finalCost+shippingCost
    // (net of shippingTaxCredit) — intentionally not clamped. See
    // docs/pricing-rules.md §8 item 5: whether such extreme rebates are
    // realistic per candidate is an open, unconfirmed business question, not
    // an engine defect. See formula.test.ts for the pinned edge-case behavior.
    const fixedCost = finalCost.plus(shippingCost).minus(shippingTaxCredit).minus(offerRebate);

    // The only two explicit, named roundings in the whole computation
    // (docs/pricing-rules.md's financial precision section, ADR-0007, rule 3).
    const minSafePriceReais = fixedCost
        .dividedBy(netRate.minus(floorMarginPct))
        .toDecimalPlaces(2, Money.ROUND_CEIL);
    const minSafePrice: Cents = toCents(minSafePriceReais.times(100).toNumber());

    const rawCeilingPct = new Money(1).minus(minSafePriceReais.dividedBy(currentPrice));
    const ceilingPct = Money.max(Money.min(rawCeilingPct, 1), 0)
        .toDecimalPlaces(4, Money.ROUND_HALF_UP)
        .toNumber();

    const currentMarginPct = netRate
        .minus(fixedCost.dividedBy(currentPrice))
        .toDecimalPlaces(4, Money.ROUND_HALF_UP)
        .toNumber();

    return {
        status: "computed",
        minSafePrice,
        ceilingPct,
        currentMarginPct,
        marginZone: classifyZone(currentMarginPct, parameters),
        formulaVersion: FORMULA_VERSION,
    };
}

function classifyZone(
    currentMarginPct: number,
    parameters: PricingParameters,
): MarginZone {
    if (currentMarginPct < parameters.floorMarginPct) return "risk";
    if (currentMarginPct < parameters.targetMarginPct) return "attention";
    return "comfortable";
}

/**
 * Contribution margin (fraction of the sale price) at an arbitrary sale price, with the same
 * v1 cost model as computePricing and no offer rebate. Read-only helper for the painel's
 * "margem após promoção" — the sweep's decisions still go exclusively through classify().
 */
export function marginAtPrice(
    price: Cents,
    productCost: PricingCalculationInput["productCost"],
    parameters: PricingParameters,
): number {
    if (price <= 0) {
        throw new InvalidPricingInputError("price must be > 0");
    }
    const netRate = new Money(1)
        .minus(new Money(parameters.commissionRate).times(new Money(1).minus(parameters.commissionCreditRate)))
        .minus(parameters.salesTaxRate);
    const fixedCost = new Money(productCost.finalCost)
        .plus(productCost.shippingCost)
        .minus(productCost.shippingTaxCredit)
        .dividedBy(100);

    return netRate
        .minus(fixedCost.dividedBy(new Money(price).dividedBy(100)))
        .toDecimalPlaces(4, Money.ROUND_HALF_UP)
        .toNumber();
}
