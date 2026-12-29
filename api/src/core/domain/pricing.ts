import type { Cents } from "./money.js";

export type MarginZone = "risk" | "attention" | "comfortable";

export interface PricingParameters {
    commissionRate: number;
    commissionCreditRate: number;
    salesTaxRate: number;
    floorMarginPct: number;
    targetMarginPct: number;
}

export interface ProductCost {
    finalCost: Cents;
    shippingCost: Cents;
    shippingTaxCredit: Cents;
}

export interface PricingCalculationInput {
    currentPrice: Cents;
    productCost: ProductCost;
    offerRebate: Cents;
}

export type PricingCalculationResult =
    | {
          status: "computed";
          minSafePrice: Cents;
          ceilingPct: number;
          currentMarginPct: number;
          marginZone: MarginZone;
          formulaVersion: string;
      }
    | { status: "floor_unreachable"; netRate: number; formulaVersion: string };

