import { MLAccountNotLinkedError, MLApiError } from "../domain/errors.js";
import type { MLAccountRepository } from "../ports/ml-account-repository.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import type { LabelFormat, MLOrder, MLOrdersClient } from "../ports/ml-orders-client.js";
import type { PickingRepository } from "../ports/picking-repository.js";
import type { StockMovement, StockRepository } from "../ports/stock-repository.js";
import { moveStock } from "./consume-stock.js";

/** How far back the queue looks for orders still waiting to be shipped. */
export const PICKING_LOOKBACK_DAYS = 5;
const PAGE_SIZE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SHIPMENTS_CHECKED = 150;
const SHIPMENT_CONCURRENCY = 5;

export class PickingError extends Error {
    constructor(
        readonly code: "not_ready" | "fulfillment" | "already_picked" | "not_picked" | "order_mismatch",
        message: string,
    ) {
        super(message);
        this.name = "PickingError";
    }
}

export interface PickingDeps {
    mlAccountRepository: Pick<MLAccountRepository, "listAccounts">;
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlOrdersClient: Pick<MLOrdersClient, "searchOrders" | "getOrder" | "getShipment" | "getShipmentLabel">;
    pickingRepository: PickingRepository;
    stockRepository: Pick<StockRepository, "listComponents" | "applyMovement">;
}

export interface PickingQueueItem {
    shipmentId: string;
    /** The ML account that sold it: confirmation and label use its token. */
    mlUserId: string;
    orderIds: string[];
    orderedAt: Date;
    logisticType: string | null;
    substatus: string | null;
    lines: { mlb: string; sku: string | null; title: string | null; quantity: number }[];
}

async function accountsOf(deps: PickingDeps, userId: string) {
    const accounts = await deps.mlAccountRepository.listAccounts(userId);
    if (accounts.length === 0) throw new MLAccountNotLinkedError(`user ${userId} has no linked ML account`);
    return accounts;
}

/**
 * The token of the account that owns a shipment: the one the client named, or — for a
 * shipment of unknown owner — the first account ML shows it to.
 */
async function shipmentSession(deps: PickingDeps, userId: string, shipmentId: string, mlUserId?: string | null) {
    const accounts = await accountsOf(deps, userId);
    const ordered = mlUserId ? [...accounts.filter((a) => a.mlUserId === mlUserId), ...accounts.filter((a) => a.mlUserId !== mlUserId)] : accounts;
    let lastError: unknown = null;
    for (const account of ordered) {
        const accessToken = await deps.mlAuthTokenProvider.getValidAccessToken(userId, account.mlUserId);
        try {
            const shipment = await deps.mlOrdersClient.getShipment(accessToken, shipmentId);
            return { accessToken, shipment, mlUserId: account.mlUserId };
        } catch (error) {
            if (!(error instanceof MLApiError)) throw error;
            lastError = error;
        }
    }
    throw lastError;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = [];
    for (let start = 0; start < items.length; start += limit) {
        results.push(...(await Promise.all(items.slice(start, start + limit).map(fn))));
    }
    return results;
}

/**
 * Orders waiting at the warehouse: paid orders of the last days, grouped by shipment (a cart
 * with several orders ships under one label), not yet picked here, still "ready_to_ship" at
 * ML, and not Full (ML's own warehouse picks those). Oldest first.
 */
export async function listPickingQueue(deps: PickingDeps, userId: string, now: Date = new Date()): Promise<PickingQueueItem[]> {
    const accounts = await accountsOf(deps, userId);
    const byShipment = new Map<string, { orders: MLOrder[]; mlUserId: string; accessToken: string }>();
    for (const account of accounts) {
    const accessToken = await deps.mlAuthTokenProvider.getValidAccessToken(userId, account.mlUserId);
    for (let from = new Date(now.getTime() - PICKING_LOOKBACK_DAYS * DAY_MS); from < now; ) {
        const to = new Date(Math.min(from.getTime() + DAY_MS, now.getTime()));
        for (let offset = 0; ; ) {
            const page = await deps.mlOrdersClient.searchOrders(accessToken, account.mlUserId, { from, to, offset, limit: PAGE_SIZE });
            for (const order of page.orders) {
                if (order.status !== "paid" || !order.shipmentId || order.lines.length === 0) continue;
                const group = byShipment.get(order.shipmentId) ?? { orders: [], mlUserId: account.mlUserId, accessToken };
                if (!group.orders.some((existing) => existing.id === order.id)) group.orders.push(order);
                byShipment.set(order.shipmentId, group);
            }
            offset += page.orders.length;
            if (page.orders.length === 0 || offset >= page.total) break;
        }
        from = to;
    }
    }

    const picked = await deps.pickingRepository.listPickedShipments(userId, [...byShipment.keys()]);
    const candidates = [...byShipment]
        .filter(([shipmentId]) => !picked.has(shipmentId))
        .map(([shipmentId, group]) => ({
            shipmentId,
            orders: group.orders,
            mlUserId: group.mlUserId,
            accessToken: group.accessToken,
            orderedAt: new Date(Math.min(...group.orders.map((order) => order.dateCreated.getTime()))),
        }))
        .sort((a, b) => a.orderedAt.getTime() - b.orderedAt.getTime())
        .slice(0, MAX_SHIPMENTS_CHECKED);

    const checked = await mapLimit(candidates, SHIPMENT_CONCURRENCY, async (candidate) => {
        const shipment = await deps.mlOrdersClient.getShipment(candidate.accessToken, candidate.shipmentId).catch((error: unknown) => {
            if (error instanceof MLApiError) return null; // one odd shipment must not hide the queue
            throw error;
        });
        return { candidate, shipment };
    });

    return checked
        .filter(({ shipment }) => shipment !== null && shipment.status === "ready_to_ship" && shipment.logisticType !== "fulfillment")
        .map(({ candidate, shipment }) => ({
            shipmentId: candidate.shipmentId,
            mlUserId: candidate.mlUserId,
            orderIds: candidate.orders.map((order) => order.id),
            orderedAt: candidate.orderedAt,
            logisticType: shipment!.logisticType,
            substatus: shipment!.substatus,
            lines: candidate.orders.flatMap((order) =>
                order.lines.map((line) => ({ mlb: line.mlb, sku: line.sku, title: line.title, quantity: line.quantity })),
            ),
        }));
}

/** Re-reads the shipment's orders from ML (never trusting the client) and checks they match. */
async function loadShipmentOrders(deps: PickingDeps, accessToken: string, shipmentId: string, orderIds: string[]) {
    const orders = await Promise.all(orderIds.map((orderId) => deps.mlOrdersClient.getOrder(accessToken, orderId)));
    if (orders.length === 0 || orders.some((order) => order.shipmentId !== shipmentId)) {
        throw new PickingError("order_mismatch", "Os pedidos informados não pertencem a este envio.");
    }
    return orders;
}

function stockItems(orders: MLOrder[]) {
    const lines = orders.flatMap((order) => order.lines);
    return {
        items: lines.filter((line) => line.sku).map((line) => ({ sku: line.sku!, quantity: line.quantity })),
        withoutSku: lines.filter((line) => !line.sku).map((line) => line.mlb),
    };
}

/**
 * Confirms a picked shipment: still ready at ML and not Full → recorded once (a repeated or
 * concurrent confirmation is rejected before touching stock) → stock taken out (kits expand to
 * their components). The label is fetched separately right after.
 */
export async function confirmPicking(
    deps: PickingDeps,
    userId: string,
    input: { shipmentId: string; orderIds: string[]; pickedBy: string | null; mlUserId?: string | null },
): Promise<{ movements: StockMovement[]; linesWithoutSku: string[] }> {
    const { accessToken, shipment } = await shipmentSession(deps, userId, input.shipmentId, input.mlUserId);
    if (shipment.logisticType === "fulfillment") {
        throw new PickingError("fulfillment", "Envio Full: quem separa é o Mercado Livre.");
    }
    if (shipment.status !== "ready_to_ship") {
        throw new PickingError("not_ready", `O envio não está pronto para envio (status: ${shipment.status}).`);
    }
    const orders = await loadShipmentOrders(deps, accessToken, input.shipmentId, input.orderIds);
    const recorded = await deps.pickingRepository.recordShipment(userId, {
        shipmentId: input.shipmentId,
        orderIds: orders.map((order) => order.id),
        pickedBy: input.pickedBy,
    });
    if (!recorded) {
        throw new PickingError("already_picked", "Este envio já foi separado.");
    }
    const { items, withoutSku } = stockItems(orders);
    const movements = await moveStock(deps, userId, items, { kind: "separacao", reference: input.shipmentId });
    return { movements, linesWithoutSku: withoutSku };
}

/** Reverses a confirmation made by mistake: stock goes back and the shipment returns to the queue. */
export async function undoPicking(
    deps: PickingDeps,
    userId: string,
    input: { shipmentId: string; orderIds: string[]; mlUserId?: string | null },
): Promise<{ movements: StockMovement[] }> {
    const { accessToken } = await shipmentSession(deps, userId, input.shipmentId, input.mlUserId);
    const orders = await loadShipmentOrders(deps, accessToken, input.shipmentId, input.orderIds);
    const deleted = await deps.pickingRepository.deleteShipment(userId, input.shipmentId);
    if (!deleted) {
        throw new PickingError("not_picked", "Este envio não está marcado como separado.");
    }
    const { items } = stockItems(orders);
    return { movements: await moveStock(deps, userId, items, { kind: "estorno", reference: input.shipmentId }) };
}

export async function fetchShippingLabel(
    deps: PickingDeps,
    userId: string,
    input: { shipmentId: string; format: LabelFormat; mlUserId?: string | null },
): Promise<{ contentType: string; body: Buffer }> {
    const { accessToken } = await shipmentSession(deps, userId, input.shipmentId, input.mlUserId);
    const label = await deps.mlOrdersClient.getShipmentLabel(accessToken, input.shipmentId, input.format);
    await deps.pickingRepository.markLabelPrinted(userId, input.shipmentId);
    return label;
}
