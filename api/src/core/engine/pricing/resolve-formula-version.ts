import { UnknownFormulaVersionError } from "../../domain/errors.js";
import type {
    PricingCalculationInput,
    PricingCalculationResult,
    PricingParameters,
} from "../../domain/pricing.js";
import { computePricing as computePricingV1 } from "./v1/formula.js";

export type PricingFormula = (
    input: PricingCalculationInput,
    parameters: PricingParameters,
) => PricingCalculationResult;

// Every version module exports the same name (`computePricing`), so the
// registry must alias each import on the way in — this is the only place
// version identifiers are wired up. Adding v2 means adding a `v2/formula.ts`
// + one entry here, never touching v1.
const FORMULA_VERSIONS: Record<string, PricingFormula> = {
    v1: computePricingV1,
};

export function resolveFormula(version: string): PricingFormula {
    const formula = FORMULA_VERSIONS[version];
    if (!formula) {
        throw new UnknownFormulaVersionError(version);
    }
    return formula;
}
