import type { Cents } from "../domain/money.js";
import type { ListingComponent, ListingSettings } from "../domain/listing-sheet.js";

/** What a sync with ML refreshes on a listing's sheet (the seller's fields are never touched). */
export interface ListingSyncedFields {
    mlb: string;
    /** The ML account that owns the listing. */
    mlUserId: string | null;
    title: string | null;
    sku: string | null;
    listingType: string | null;
    categoryId: string | null;
    price: Cents | null;
    mlFeeRate: number | null;
}

/** The seller's fields; only the given ones change, null clears. */
export interface ListingSettingsPatch {
    taxRate?: number | null;
    floorMarginPct?: number | null;
    targetMarginPct?: number | null;
    extraCost?: Cents;
    freightOverride?: Cents | null;
}

export interface ListingSettingsRepository {
    list(userId: string): Promise<ListingSettings[]>;
    /** Upserts ML's view of each listing, keeping the seller's settings. */
    upsertSynced(userId: string, rows: ListingSyncedFields[]): Promise<void>;
    /** Applies the same patch to every MLB given (creating the sheet when missing); returns how many. */
    patch(userId: string, mlbs: string[], patch: ListingSettingsPatch): Promise<number>;
    /** Every explicit composition of the user, by MLB. */
    listComponents(userId: string): Promise<Map<string, ListingComponent[]>>;
    /** Replaces the composition of one MLB; an empty list goes back to "its own SKU × 1". */
    setComponents(userId: string, mlb: string, components: ListingComponent[]): Promise<void>;
}
