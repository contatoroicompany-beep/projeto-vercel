import type { Cents } from "../domain/money.js";

export interface Product {
    sku: string;
    name: string | null;
    gtin: string | null;
    /** Per unit; null = not informed. */
    cost: Cents | null;
    /** Fraction of the sale price; null = use the pricing rule's tax. */
    taxRate: number | null;
    stockQty: number;
    minStock: number | null;
    location: string | null;
    updatedAt: Date;
}

export interface ProductInput {
    name?: string | null;
    gtin?: string | null;
    cost?: Cents | null;
    taxRate?: number | null;
    minStock?: number | null;
    location?: string | null;
}

/** SKUs are compared trimmed and upper-cased everywhere (ML returns them as typed). */
export function normalizeSku(sku: string): string {
    return sku.trim().toUpperCase();
}

export interface ProductRepository {
    list(userId: string): Promise<Product[]>;
    get(userId: string, sku: string): Promise<Product | null>;
    /** Creates the SKU if missing; only the given fields change. */
    upsert(userId: string, sku: string, input: ProductInput): Promise<Product>;
    delete(userId: string, sku: string): Promise<boolean>;
    /** Inserts the SKUs that don't exist yet (with optional names); returns how many were added. */
    insertMissing(userId: string, entries: { sku: string; name: string | null }[]): Promise<number>;
    /** Sets the cost of many SKUs in one statement (null clears it); SKUs that don't exist are ignored. */
    setCosts(userId: string, entries: { sku: string; cost: Cents | null }[]): Promise<void>;
}
