import type { ListingSheet } from "../domain/listing-sheet.js";
import type { PricingParameters, ProductCost } from "../domain/pricing.js";

export interface PricingComputeInputResult {
    productCost: ProductCost;
    parameters: PricingParameters;
    formulaVersion: string;
    /** Always null since the inputs come from the listing's own sheet (kept for old callers). */
    ruleCategory?: string | null;
    /** The resolved sheet the inputs came from, so the painel can say where each value came from. */
    sheet?: ListingSheet;
}

export interface PricingRepository {
    getComputeInput(userId: string, mlb: string): Promise<PricingComputeInputResult>;
    /** Many listings at once, in a fixed number of queries; every requested MLB gets a sheet. */
    getSheets?(userId: string, mlbs: string[]): Promise<Map<string, ListingSheet>>;
}
