export type StockMovementKind = "entrada" | "ajuste" | "separacao" | "estorno";

export interface StockMovement {
    id: number;
    sku: string;
    /** Signed: entries positive, exits negative. */
    quantity: number;
    kind: StockMovementKind;
    reference: string | null;
    note: string | null;
    balanceAfter: number;
    createdAt: Date;
}

export interface KitComponent {
    kitSku: string;
    componentSku: string;
    quantity: number;
}

export interface StockRepository {
    /**
     * Adds `delta` to the SKU's stock (creating the product if needed) and records the movement
     * with the resulting balance, atomically. Returns the movement.
     */
    applyMovement(
        userId: string,
        movement: { sku: string; delta: number; kind: StockMovementKind; reference?: string | null; note?: string | null },
    ): Promise<StockMovement>;
    listMovements(userId: string, options: { sku?: string; limit: number }): Promise<StockMovement[]>;
    listComponents(userId: string): Promise<KitComponent[]>;
    /** Replaces a kit's composition (empty list = not a kit anymore). */
    setComponents(userId: string, kitSku: string, components: { componentSku: string; quantity: number }[]): Promise<void>;
    /** Replaces the composition of many kits at once (each kit gets exactly the parts listed for it). */
    setManyComponents(userId: string, parts: KitComponent[]): Promise<void>;
}
