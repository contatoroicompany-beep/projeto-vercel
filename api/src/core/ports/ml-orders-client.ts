import type { Cents } from "../domain/money.js";

export interface MLOrderLine {
    mlb: string;
    sku: string | null;
    title: string | null;
    categoryId: string | null;
    listingType: string | null;
    quantity: number;
    /** Per unit. */
    unitPrice: Cents;
    /** ML's selling fee per unit (commission + any fixed fee). */
    saleFee: Cents;
}

export interface MLOrder {
    id: string;
    status: string;
    dateCreated: Date;
    shipmentId: string | null;
    lines: MLOrderLine[];
}

export interface MLOrdersPage {
    orders: MLOrder[];
    total: number;
}

export interface MLShipment {
    id: string;
    /** e.g. "ready_to_ship", "shipped", "delivered", "cancelled". */
    status: string;
    /** e.g. "ready_to_print", "printed". */
    substatus: string | null;
    /** "fulfillment" (Full — ML picks it), "self_service" (Flex), "cross_docking"/"drop_off" (coleta/agência)… */
    logisticType: string | null;
}

export type LabelFormat = "pdf" | "zpl2";

export interface MLOrdersClient {
    /** Seller's paid orders created within [from, to]; page through them with offset. */
    searchOrders(
        accessToken: string,
        sellerId: string,
        query: { from: Date; to: Date; offset: number; limit: number },
    ): Promise<MLOrdersPage>;
    /** What the seller paid to ship this shipment, or null when ML reports no seller cost. */
    getShipmentSellerCost(accessToken: string, shipmentId: string): Promise<Cents | null>;
    getOrder(accessToken: string, orderId: string): Promise<MLOrder>;
    getShipment(accessToken: string, shipmentId: string): Promise<MLShipment>;
    /** The official shipping label. PDF for regular printers, ZPL for thermal ones (a zip from ML). */
    getShipmentLabel(
        accessToken: string,
        shipmentId: string,
        format: LabelFormat,
    ): Promise<{ contentType: string; body: Buffer }>;
    /** Full category path, e.g. "Esportes e Fitness / Fitness e Musculação / Steps". Public endpoint. */
    /** The selling fee ML quotes for a listing (fraction of the price, fixed fee included). */
    getListingFeeRate(price: Cents, listingType: string, categoryId: string): Promise<number | null>;
    getCategoryPath(categoryId: string): Promise<string>;
}
