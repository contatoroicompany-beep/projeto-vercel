import type { Cents } from "./money.js";

export interface MLListing {
    mlb: string;
    title: string;
    price: Cents;
    availableQuantity: number;
    permalink: string;
    /** https URL of the listing thumbnail, null when ML returned none. */
    thumbnail: string | null;
    /** ML category id (e.g. "MLB1055"), null when absent. */
    categoryId: string | null;
    /** gold_special = Clássico, gold_pro = Premium; null when absent. */
    listingType?: string | null;
    /** The seller's SKU (SELLER_SKU attribute), null when not set. */
    sku?: string | null;
}

/** A listing that failed inside a multiget batch stays visible as "unavailable" instead of vanishing. */
export type MLListingResult =
    | { status: "ok"; listing: MLListing }
    | { status: "unavailable"; mlb: string };

export interface ActiveListingsPage {
    listings: MLListingResult[];
    total: number;
    page: number;
    pageSize: number;
}
