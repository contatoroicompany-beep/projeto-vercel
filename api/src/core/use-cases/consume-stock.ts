import { normalizeSku } from "../ports/product-repository.js";
import type { KitComponent, StockMovement, StockMovementKind, StockRepository } from "../ports/stock-repository.js";

/**
 * Turns sold units into stock exits per physical SKU: a kit SKU expands into its components
 * (a kit has no shelf stock of its own); any other SKU is taken as-is. Pure, for testing.
 */
export function expandToPhysical(
    items: { sku: string; quantity: number }[],
    components: KitComponent[],
): { sku: string; quantity: number }[] {
    const byKit = new Map<string, KitComponent[]>();
    for (const component of components) {
        const list = byKit.get(component.kitSku) ?? [];
        list.push(component);
        byKit.set(component.kitSku, list);
    }
    const totals = new Map<string, number>();
    for (const item of items) {
        const sku = normalizeSku(item.sku);
        const parts = byKit.get(sku);
        if (parts && parts.length > 0) {
            for (const part of parts) totals.set(part.componentSku, (totals.get(part.componentSku) ?? 0) + part.quantity * item.quantity);
        } else {
            totals.set(sku, (totals.get(sku) ?? 0) + item.quantity);
        }
    }
    return [...totals].map(([sku, quantity]) => ({ sku, quantity }));
}

/** Records the stock movements for a set of items (exits for picking, entries for a reversal). */
export async function moveStock(
    deps: { stockRepository: Pick<StockRepository, "listComponents" | "applyMovement"> },
    userId: string,
    items: { sku: string; quantity: number }[],
    movement: { kind: Extract<StockMovementKind, "separacao" | "estorno">; reference: string },
): Promise<StockMovement[]> {
    const components = await deps.stockRepository.listComponents(userId);
    const sign = movement.kind === "separacao" ? -1 : 1;
    const results: StockMovement[] = [];
    for (const item of expandToPhysical(items, components)) {
        results.push(
            await deps.stockRepository.applyMovement(userId, {
                sku: item.sku,
                delta: sign * item.quantity,
                kind: movement.kind,
                reference: movement.reference,
            }),
        );
    }
    return results;
}
