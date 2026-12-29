import { toCents, type Cents } from "./money.js";

/** "KIT12-TAT-50X50X10-VERDE" → 12 × "TAT-50X50X10-VERDE"; null when the SKU isn't a kit by name. */
export function parseKitSku(sku: string): { quantity: number; baseSku: string } | null {
    const match = /^KIT\s*0*(\d{1,3})[\s_-]+(.+)$/i.exec(sku.trim());
    if (!match) return null;
    const quantity = Number(match[1]);
    const baseSku = match[2]!.trim().toUpperCase();
    if (quantity < 2 || baseSku.length === 0) return null;
    return { quantity, baseSku };
}

/** "Kit 12 Tapete Tatame Eva 50x50 10mm Verde" → "Tapete Tatame Eva 50x50 10mm Verde". */
export function unitNameFromKitName(name: string | null): string | null {
    if (!name) return null;
    const stripped = name.replace(/^\s*kit\s*(c\/|com)?\s*\d+\s*(un(idades?)?|p[çc]s?|pe[çc]as)?\s*/i, "").trim();
    return stripped.length > 0 ? stripped : name;
}

export interface CostedSku {
    sku: string;
    cost: Cents | null;
}

export interface KitPart {
    kitSku: string;
    componentSku: string;
    quantity: number;
}

/**
 * The cost of one unit of each SKU: its own cost when set, otherwise the sum of its kit
 * components (one level — components are physical units). A kit with any component missing
 * a cost stays unknown, never partially summed.
 */
export function effectiveSkuCosts(products: CostedSku[], parts: KitPart[]): Map<string, Cents | null> {
    const own = new Map(products.map((product) => [product.sku, product.cost]));
    const byKit = new Map<string, KitPart[]>();
    for (const part of parts) byKit.set(part.kitSku, [...(byKit.get(part.kitSku) ?? []), part]);

    const result = new Map<string, Cents | null>();
    for (const sku of new Set([...own.keys(), ...byKit.keys()])) {
        const direct = own.get(sku) ?? null;
        const kitParts = byKit.get(sku);
        if (direct !== null || !kitParts) {
            result.set(sku, direct);
            continue;
        }
        let total = 0;
        let complete = true;
        for (const part of kitParts) {
            const cost = own.get(part.componentSku) ?? null;
            if (cost === null) complete = false;
            else total += cost * part.quantity;
        }
        result.set(sku, complete ? toCents(total) : null);
    }
    return result;
}

export interface KitSuggestion {
    kitSku: string;
    kitName: string | null;
    quantity: number;
    baseSku: string;
    /** Cost typed on the kit itself, if any. */
    kitCost: Cents | null;
    /** kitCost / quantity, rounded to cents. */
    impliedUnitCost: Cents | null;
    /** The unit SKU's own cost, when it already exists with one. */
    baseCost: Cents | null;
    baseExists: boolean;
    /** The unit cost this kit implies is far (> 15%) from the one most kits of the same unit agree on. */
    divergent: boolean;
    /** The unit cost most kits of the same unit agree on (median), or the unit's own cost when no kit has one. */
    suggestedUnitCost: Cents | null;
    /** The unit's own cost is far (> 15%) from what its kits agree on — applying would replace it. */
    baseDivergent: boolean;
}

function median(values: number[]): number | null {
    if (values.length === 0) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle]! : Math.round((sorted[middle - 1]! + sorted[middle]!) / 2);
}

/**
 * Kits recognizable by SKU ("KITnn-<unit>") that aren't linked to their unit yet, with the unit
 * cost each implies. Kits of the same unit should agree; one that doesn't (a unit cost typed
 * where the kit cost belonged, say) is flagged instead of being trusted.
 */
export function suggestKits(
    products: { sku: string; name: string | null; cost: Cents | null }[],
    linkedKits: Set<string>,
): KitSuggestion[] {
    const bySku = new Map(products.map((product) => [product.sku, product]));
    const drafts = products
        .filter((product) => !linkedKits.has(product.sku))
        .flatMap((product) => {
            const kit = parseKitSku(product.sku);
            return kit ? [{ product, ...kit }] : [];
        });

    const impliedByBase = new Map<string, number[]>();
    for (const draft of drafts) {
        if (draft.product.cost === null) continue;
        impliedByBase.set(draft.baseSku, [...(impliedByBase.get(draft.baseSku) ?? []), Math.round(draft.product.cost / draft.quantity)]);
    }

    return drafts.map(({ product, quantity, baseSku }) => {
        const base = bySku.get(baseSku);
        const baseCost = base?.cost ?? null;
        const implied = product.cost === null ? null : toCents(Math.round(product.cost / quantity));
        // The kits' agreement beats a single unit cost: several kits typed independently that agree
        // are more likely right than one unit record (which may be a different pack, say).
        const consensus = median(impliedByBase.get(baseSku) ?? []) ?? baseCost;
        const far = (value: number | null) => value !== null && consensus !== null && consensus > 0 && Math.abs(value - consensus) / consensus > 0.15;
        const divergent = far(implied);
        return {
            kitSku: product.sku,
            kitName: product.name,
            quantity,
            baseSku,
            kitCost: product.cost,
            impliedUnitCost: implied,
            baseCost,
            baseExists: Boolean(base),
            divergent,
            suggestedUnitCost: consensus === null ? null : toCents(consensus),
            baseDivergent: far(baseCost),
        };
    });
}
