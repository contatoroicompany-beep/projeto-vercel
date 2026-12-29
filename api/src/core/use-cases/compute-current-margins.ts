import type { Cents } from "../domain/money.js";
import type { SheetField } from "../domain/listing-sheet.js";
import type { MarginZone, PricingCalculationResult, PricingParameters } from "../domain/pricing.js";
import { resolveFormula } from "../engine/pricing/resolve-formula-version.js";
import {
    resolveProtection,
    type ResolveProtectionDeps,
} from "./resolve-protection.js";
import { sheetComputeInput } from "./listing-sheets.js";

export interface CurrentMarginRequest {
    mlb: string;
    price: Cents;
}

export type CurrentMarginResult =
    | {
          mlb: string;
          status: "computed";
          currentMarginPct: number;
          marginZone: MarginZone;
          floorMarginPct: number;
          targetMarginPct: number;
          /** Category of the matched rule, or null when the global default applied. */
          ruleCategory: string | null;
      }
    | {
          mlb: string;
          status: "floor_unreachable";
          floorMarginPct: number;
          ruleCategory: string | null;
      }
    | { mlb: string; status: "product_cost_missing"; missing?: SheetField[] }
    | { mlb: string; status: "pricing_parameters_missing"; missing?: SheetField[] };

/** Items computed at once — each does up to 3 queries, and the DB pool is deliberately small. */
const CONCURRENCY = 4;

/**
 * Margin of each listing at its current price, through the same resolver the sweep uses, so the painel
 * never shows a number the automation wouldn't agree with. Read-only: no ML calls, no audit log.
 */
export async function computeCurrentMargins(
    deps: ResolveProtectionDeps,
    userId: string,
    items: CurrentMarginRequest[],
): Promise<CurrentMarginResult[]> {
    if (deps.pricingRepository.getSheets) {
        // One load for every listing instead of a query round per listing.
        const sheets = await deps.pricingRepository.getSheets(userId, items.map((item) => item.mlb));
        return items.map(({ mlb, price }) => {
            const sheet = sheets.get(mlb)!;
            let computeInput;
            try {
                computeInput = sheetComputeInput(sheet);
            } catch {
                const costSide = sheet.missing.includes("cost") || sheet.missing.includes("freight");
                return { mlb, status: costSide ? "product_cost_missing" : "pricing_parameters_missing", missing: sheet.missing };
            }
            const pricing = resolveFormula(computeInput.formulaVersion)(
                { currentPrice: price, productCost: computeInput.productCost, offerRebate: 0 as Cents },
                computeInput.parameters,
            );
            return toResult(mlb, computeInput.parameters, pricing, null);
        });
    }
    const results: CurrentMarginResult[] = [];
    for (let start = 0; start < items.length; start += CONCURRENCY) {
        const chunk = items.slice(start, start + CONCURRENCY);
        results.push(
            ...(await Promise.all(
                chunk.map((item) => computeOne(deps, userId, item)),
            )),
        );
    }
    return results;
}

async function computeOne(
    deps: ResolveProtectionDeps,
    userId: string,
    { mlb, price }: CurrentMarginRequest,
): Promise<CurrentMarginResult> {
    const protection = await resolveProtection(deps, userId, mlb, price);
    switch (protection.kind) {
        case "product_cost_missing":
        case "pricing_parameters_missing":
            return { mlb, status: protection.kind };
        case "margin": {
            const { pricing, computeInput } = protection;
            return toResult(mlb, computeInput.parameters, pricing, computeInput.ruleCategory ?? null);
        }
    }
}

function toResult(
    mlb: string,
    parameters: PricingParameters,
    pricing: PricingCalculationResult,
    ruleCategory: string | null,
): CurrentMarginResult {
    if (pricing.status === "floor_unreachable") {
        return { mlb, status: "floor_unreachable", floorMarginPct: parameters.floorMarginPct, ruleCategory };
    }
    return {
        mlb,
        status: "computed",
        currentMarginPct: pricing.currentMarginPct,
        marginZone: pricing.marginZone,
        floorMarginPct: parameters.floorMarginPct,
        targetMarginPct: parameters.targetMarginPct,
        ruleCategory,
    };
}
