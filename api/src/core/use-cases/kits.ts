import { effectiveSkuCosts, parseKitSku, suggestKits, unitNameFromKitName, type KitSuggestion } from "../domain/kits.js";
import type { Cents } from "../domain/money.js";
import type { ProductRepository } from "../ports/product-repository.js";
import type { SalesRepository } from "../ports/sales-repository.js";
import type { StockRepository } from "../ports/stock-repository.js";

export interface KitDeps {
    productRepository: Pick<ProductRepository, "list" | "insertMissing" | "setCosts">;
    stockRepository: Pick<StockRepository, "listComponents" | "setManyComponents">;
}

/** Kits recognizable by SKU that aren't linked to their unit yet. */
export async function planKits(deps: KitDeps, userId: string): Promise<KitSuggestion[]> {
    const [catalog, components] = await Promise.all([deps.productRepository.list(userId), deps.stockRepository.listComponents(userId)]);
    return suggestKits(catalog, new Set(components.map((part) => part.kitSku)));
}

export interface KitLink {
    kitSku: string;
    baseSku: string;
    quantity: number;
    /** Cost of ONE unit; null keeps the unit's current cost (or leaves it unknown). */
    unitCost: Cents | null;
}

/**
 * Links each kit to its unit ("KIT12-X" = 12 × "X"): creates the unit SKU when missing, sets its
 * cost, and clears the cost typed on the kit — from now on the kit costs quantity × unit, so one
 * number per unit keeps every kit of it consistent. Stock and picking already expand kits into units.
 */
export async function applyKits(deps: KitDeps, userId: string, links: KitLink[]): Promise<{ linked: number; unitsCreated: number }> {
    if (links.length === 0) return { linked: 0, unitsCreated: 0 };
    const catalog = await deps.productRepository.list(userId);
    const nameBySku = new Map(catalog.map((product) => [product.sku, product.name]));

    const unitsCreated = await deps.productRepository.insertMissing(
        userId,
        links.map((link) => ({ sku: link.baseSku, name: unitNameFromKitName(nameBySku.get(link.kitSku) ?? null) })),
    );
    const unitCosts = new Map<string, Cents>();
    for (const link of links) if (link.unitCost !== null) unitCosts.set(link.baseSku, link.unitCost);
    await deps.productRepository.setCosts(userId, [...unitCosts].map(([sku, cost]) => ({ sku, cost })));
    await deps.stockRepository.setManyComponents(
        userId,
        links.map((link) => ({ kitSku: link.kitSku, componentSku: link.baseSku, quantity: link.quantity })),
    );

    // Only clear a kit's own cost when its unit now has one: the kit must never end up costless.
    const unitHasCost = new Set([...unitCosts.keys(), ...catalog.filter((product) => product.cost !== null).map((product) => product.sku)]);
    await deps.productRepository.setCosts(
        userId,
        links.filter((link) => unitHasCost.has(link.baseSku)).map((link) => ({ sku: link.kitSku, cost: null })),
    );
    return { linked: links.length, unitsCreated };
}

/**
 * Keeps the catalog in step with the sales: every SKU sold becomes a product, and a new kit
 * SKU (no cost of its own yet) is linked to its unit right away, so it inherits the unit's
 * cost. Kits that already carry a typed cost are left for the seller to review (planKits).
 */
export async function refreshCatalogFromSales(
    deps: KitDeps & { salesRepository: Pick<SalesRepository, "listSoldSkus"> },
    userId: string,
): Promise<{ added: number; kitsLinked: number }> {
    const sold = await deps.salesRepository.listSoldSkus(userId);
    const added = await deps.productRepository.insertMissing(
        userId,
        sold.map((entry) => ({ sku: entry.sku, name: entry.title })),
    );
    if (added === 0) return { added, kitsLinked: 0 };

    const [catalog, components] = await Promise.all([deps.productRepository.list(userId), deps.stockRepository.listComponents(userId)]);
    const linked = new Set(components.map((part) => part.kitSku));
    const links = catalog
        .filter((product) => product.cost === null && !linked.has(product.sku))
        .flatMap((product) => {
            const kit = parseKitSku(product.sku);
            return kit ? [{ kitSku: product.sku, baseSku: kit.baseSku, quantity: kit.quantity, unitCost: null }] : [];
        });
    if (links.length > 0) await applyKits(deps, userId, links);
    return { added, kitsLinked: links.length };
}

/** Cost per unit of every SKU, kits summed from their units — what sheets and profit use. */
export async function loadEffectiveCosts(
    deps: { productRepository: Pick<ProductRepository, "list">; stockRepository: Pick<StockRepository, "listComponents"> },
    userId: string,
): Promise<Map<string, Cents | null>> {
    const [catalog, components] = await Promise.all([deps.productRepository.list(userId), deps.stockRepository.listComponents(userId)]);
    return effectiveSkuCosts(catalog, components);
}
