import { toCents, type Cents } from "./money.js";
import type { PricingParameters, ProductCost } from "./pricing.js";

/** ML listing types the seller sees as "Clássico" and "Premium". */
export const LISTING_TYPE_LABELS: Record<string, string> = {
    gold_special: "Clássico",
    gold_pro: "Premium",
    free: "Grátis",
};

/** What the seller sets on a listing; null = not informed. */
export interface ListingSettings {
    mlb: string;
    title: string | null;
    sku: string | null;
    listingType: string | null;
    categoryId: string | null;
    price: Cents | null;
    /** Fee ML quotes for this price/type/category (fraction) — used only before the first sale. */
    mlFeeRate: number | null;
    syncedAt: Date | null;
    taxRate: number | null;
    floorMarginPct: number | null;
    targetMarginPct: number | null;
    extraCost: Cents;
    freightOverride: Cents | null;
    updatedAt: Date;
}

export interface ListingComponent {
    sku: string;
    quantity: number;
}

export type SheetField = "cost" | "freight" | "commission" | "tax" | "floor_margin" | "target_margin";

/** Where a value of the sheet came from, so the painel can say it. */
export type CostSource = "composition" | "sku" | "legacy";
export type FreightSource = "override" | "sales" | "legacy";
export type CommissionSource = "sales" | "ml_quote";
export type TaxSource = "listing" | "sku";

/**
 * Everything one MLB's margin depends on, resolved: the listing is its own unit ("CPF do
 * anúncio") — cost from its composition, freight and commission from its own sales, tax and
 * margins from its own settings. No global or category rule fills a gap: anything missing is
 * listed, and the listing goes to review instead of being decided on a guess.
 */
export interface ListingSheet {
    mlb: string;
    title: string | null;
    sku: string | null;
    listingType: string | null;
    /** Per unit sold: components + extra cost. */
    cost: Cents | null;
    costSource: CostSource | null;
    components: ListingComponent[];
    /** Component SKUs without a cost in the catalog. */
    componentsWithoutCost: string[];
    extraCost: Cents;
    freight: Cents | null;
    freightSource: FreightSource | null;
    commissionRate: number | null;
    commissionSource: CommissionSource | null;
    taxRate: number | null;
    taxSource: TaxSource | null;
    floorMarginPct: number | null;
    targetMarginPct: number | null;
    missing: SheetField[];
}

export interface ListingSheetInputs {
    mlb: string;
    settings: ListingSettings | null;
    /** Explicit composition; empty = the listing's own SKU × 1. */
    components: ListingComponent[];
    /** Catalog by normalized SKU. */
    products: Map<string, { cost: Cents | null; taxRate: number | null }>;
    /** From the listing's own sales; null when it never sold in the window. */
    sales: { sku: string | null; listingType: string | null; commissionRate: number; freightUnit: Cents | null; units: number } | null;
    /** The old per-MLB cost record (Custos page), kept as a fallback for cost and freight. */
    legacy: { finalCost: Cents; shippingCost: Cents } | null;
}

function normalizeSku(sku: string): string {
    return sku.trim().toUpperCase();
}

export function resolveListingSheet(inputs: ListingSheetInputs): ListingSheet {
    const { settings, products, sales, legacy } = inputs;
    const sku = settings?.sku ?? sales?.sku ?? null;
    const extraCost = settings?.extraCost ?? toCents(0);

    const components = inputs.components.length > 0 ? inputs.components : sku ? [{ sku: normalizeSku(sku), quantity: 1 }] : [];
    const componentsWithoutCost = components.filter((component) => products.get(normalizeSku(component.sku))?.cost == null).map((c) => c.sku);

    let cost: Cents | null = null;
    let costSource: CostSource | null = null;
    if (components.length > 0 && componentsWithoutCost.length === 0) {
        const total = components.reduce((sum, component) => sum + products.get(normalizeSku(component.sku))!.cost! * component.quantity, 0);
        cost = toCents(total + extraCost);
        costSource = inputs.components.length > 0 ? "composition" : "sku";
    } else if (inputs.components.length === 0 && legacy) {
        cost = toCents(legacy.finalCost + extraCost);
        costSource = "legacy";
    }

    let freight: Cents | null = null;
    let freightSource: FreightSource | null = null;
    if (settings?.freightOverride != null) {
        freight = settings.freightOverride;
        freightSource = "override";
    } else if (sales?.freightUnit != null) {
        freight = sales.freightUnit;
        freightSource = "sales";
    } else if (legacy) {
        freight = legacy.shippingCost;
        freightSource = "legacy";
    }

    let commissionRate: number | null = null;
    let commissionSource: CommissionSource | null = null;
    if (sales && sales.units > 0) {
        commissionRate = sales.commissionRate;
        commissionSource = "sales";
    } else if (settings?.mlFeeRate != null) {
        commissionRate = settings.mlFeeRate;
        commissionSource = "ml_quote";
    }

    // Tax is always the seller's: set on the listing, or the one they gave the SKU (single SKU only).
    let taxRate: number | null = null;
    let taxSource: TaxSource | null = null;
    if (settings?.taxRate != null) {
        taxRate = settings.taxRate;
        taxSource = "listing";
    } else if (inputs.components.length === 0 && sku) {
        const skuTax = products.get(normalizeSku(sku))?.taxRate;
        if (skuTax != null) {
            taxRate = skuTax;
            taxSource = "sku";
        }
    }

    const floorMarginPct = settings?.floorMarginPct ?? null;
    const targetMarginPct = settings?.targetMarginPct ?? null;

    const missing: SheetField[] = [];
    if (cost === null) missing.push("cost");
    if (freight === null) missing.push("freight");
    if (commissionRate === null) missing.push("commission");
    if (taxRate === null) missing.push("tax");
    if (floorMarginPct === null) missing.push("floor_margin");
    if (targetMarginPct === null) missing.push("target_margin");

    return {
        mlb: inputs.mlb,
        title: settings?.title ?? null,
        sku,
        listingType: settings?.listingType ?? sales?.listingType ?? null,
        cost,
        costSource,
        components,
        componentsWithoutCost,
        extraCost,
        freight,
        freightSource,
        commissionRate,
        commissionSource,
        taxRate,
        taxSource,
        floorMarginPct,
        targetMarginPct,
        missing,
    };
}

/** The engine's inputs from a complete sheet; null when anything is missing. */
export function sheetToPricingInputs(sheet: ListingSheet): { productCost: ProductCost; parameters: PricingParameters } | null {
    if (sheet.missing.length > 0) return null;
    return {
        productCost: { finalCost: sheet.cost!, shippingCost: sheet.freight!, shippingTaxCredit: toCents(0) },
        parameters: {
            commissionRate: sheet.commissionRate!,
            // ML's share of a promotion's discount is handled per offer by the classifier.
            commissionCreditRate: 0,
            salesTaxRate: sheet.taxRate!,
            floorMarginPct: sheet.floorMarginPct!,
            targetMarginPct: sheet.targetMarginPct!,
        },
    };
}
