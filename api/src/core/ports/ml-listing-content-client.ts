import type { Cents } from "../domain/money.js";

/** What a listing says about itself on ML: what the AI reads and may improve. */
export interface ListingContent {
    mlb: string;
    sellerId: string;
    title: string;
    price: Cents;
    status: string;
    categoryId: string;
    listingType: string | null;
    soldQuantity: number;
    permalink: string | null;
    pictures: number;
    /** Plain-text description ("" when the listing has none). */
    description: string;
    attributes: { id: string; name: string; value: string | null }[];
}

/** One attribute the listing's category accepts. */
export interface CategoryAttribute {
    id: string;
    name: string;
    required: boolean;
    /** Values ML accepts, when the attribute is a closed list (first ones only). */
    values: string[];
    hint: string | null;
}

export interface MLListingContentClient {
    getListingContent(accessToken: string, mlb: string): Promise<ListingContent>;
    /** Public: the category's attributes (no token needed). */
    getCategoryAttributes(categoryId: string): Promise<CategoryAttribute[]>;
    /** Changes the title and/or attributes of a listing; ML may refuse a field (e.g. title of a listing with sales). */
    updateListing(accessToken: string, mlb: string, patch: { title?: string; attributes?: { id: string; value: string }[] }): Promise<void>;
    updateDescription(accessToken: string, mlb: string, plainText: string): Promise<void>;
}
