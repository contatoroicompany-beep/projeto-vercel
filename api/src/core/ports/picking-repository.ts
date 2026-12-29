export interface PickingRecord {
    orderId: string;
    shipmentId: string | null;
    pickedBy: string | null;
    labelPrintedAt: Date | null;
    createdAt: Date;
}

export interface PickingRepository {
    /** Shipment ids (of the given ones) that were already confirmed at the picking station. */
    listPickedShipments(userId: string, shipmentIds: string[]): Promise<Set<string>>;
    /**
     * Records the orders of a shipment as picked. Returns false (and records nothing) when the
     * shipment was already picked — the guard that makes double confirmation harmless.
     */
    recordShipment(userId: string, record: { shipmentId: string; orderIds: string[]; pickedBy: string | null }): Promise<boolean>;
    markLabelPrinted(userId: string, shipmentId: string): Promise<void>;
    deleteShipment(userId: string, shipmentId: string): Promise<boolean>;
    listRecent(userId: string, limit: number): Promise<PickingRecord[]>;
    /** When each order since `since` was confirmed at the picking station (one entry per order). */
    listPickedSince(userId: string, since: Date): Promise<{ pickedAt: Date; labelPrintedAt: Date | null }[]>;
}
