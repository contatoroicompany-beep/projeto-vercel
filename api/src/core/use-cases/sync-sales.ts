import { MLAccountNotLinkedError, MLApiError } from "../domain/errors.js";
import { toCents } from "../domain/money.js";
import type { MLAccountRepository } from "../ports/ml-account-repository.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import type { MLOrdersClient } from "../ports/ml-orders-client.js";
import type { OrderLineInput, SalesRepository } from "../ports/sales-repository.js";

/** How far back the first import goes — also the window of the historical average. */
export const SALES_HISTORY_DAYS = 120;
const PAGE_SIZE = 50;
/**
 * Orders are imported one day-window at a time, paging each window by offset to its end.
 * Advancing by "date of the last order on the page" skipped whole blocks of orders, because
 * ML's sort order doesn't reliably follow date_created — a bounded window doesn't depend on it.
 */
const WINDOW_MS = 24 * 60 * 60 * 1000;
/** Shipments priced in parallel — ML answers each in ~0.3 s, and the backlog can be thousands. */
const FREIGHT_CONCURRENCY = 6;
const FREIGHT_BATCH = 300;
const DEFAULT_TIME_BUDGET_MS = 35_000;

export interface SyncSalesDeps {
    mlAccountRepository: Pick<MLAccountRepository, "listAccounts" | "setSalesSyncedThrough">;
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlOrdersClient: Pick<MLOrdersClient, "searchOrders" | "getShipmentSellerCost" | "getCategoryPath">;
    salesRepository: SalesRepository;
}

export interface SyncSalesResult {
    ordersImported: number;
    shipmentsPriced: number;
    categoriesCached: number;
    /** Newest order date imported so far. */
    syncedThrough: Date | null;
    /** Shipments still missing freight after this run. */
    freightPending: number;
    /** Orders fully caught up and no freight or category name left to fetch. */
    done: boolean;
    /** 0–1, for a progress bar: orders progress over the history window, then the freight backlog. */
    progress: number;
}

export function historyStart(now: Date = new Date()): Date {
    return new Date(now.getTime() - SALES_HISTORY_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * One bounded chunk of the sales import: new orders first (resuming from the last run), then
 * the freight of every sale (newest first), then category names. Safe to call repeatedly or concurrently-ish:
 * every write is an idempotent upsert, so a re-run only redoes work, never duplicates it.
 */
export async function syncSales(
    deps: SyncSalesDeps,
    userId: string,
    options: { timeBudgetMs?: number; now?: () => number; restart?: boolean } = {},
): Promise<SyncSalesResult> {
    const now = options.now ?? Date.now;
    const deadline = now() + (options.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS);
    const accounts = await deps.mlAccountRepository.listAccounts(userId);
    if (accounts.length === 0) {
        throw new MLAccountNotLinkedError(`user ${userId} has no linked ML account`);
    }
    const start = historyStart(new Date(now()));
    const until = new Date(now());
    const windowMs = until.getTime() - start.getTime();

    let ordersImported = 0;
    // Progress of each account through the history window (0–1), for one combined bar.
    const accountProgress: number[] = [];
    let oldestFrom: Date = until;

    try {
        // Every connected ML account is imported in turn, each from where it stopped.
        for (const account of accounts) {
        const accessToken = await deps.mlAuthTokenProvider.getValidAccessToken(userId, account.mlUserId);
        const saved = options.restart ? null : account.salesSyncedThrough;
        let from = saved && saved > start ? saved : start;
        windows: while (from < until && now() < deadline) {
            const to = new Date(Math.min(from.getTime() + WINDOW_MS, until.getTime()));
            for (let offset = 0; ; ) {
                if (now() >= deadline) break windows; // unfinished window is redone next run (upserts are idempotent)
                const page = await deps.mlOrdersClient.searchOrders(accessToken, account.mlUserId, {
                    from,
                    to,
                    offset,
                    limit: PAGE_SIZE,
                });
                const lines: OrderLineInput[] = [];
                for (const order of page.orders) {
                    if (order.status !== "paid") continue;
                    for (const line of order.lines) {
                        lines.push({ ...line, orderId: order.id, mlUserId: account.mlUserId, shipmentId: order.shipmentId, orderedAt: order.dateCreated });
                    }
                }
                await deps.salesRepository.upsertOrderLines(userId, lines);
                ordersImported += page.orders.length;
                offset += page.orders.length;
                if (page.orders.length === 0 || offset >= page.total) break;
            }
            from = to;
            await deps.mlAccountRepository.setSalesSyncedThrough(userId, account.mlUserId, to);
        }
        if (options.restart && from === start) await deps.mlAccountRepository.setSalesSyncedThrough(userId, account.mlUserId, null);
        accountProgress.push(from >= until ? 1 : Math.min(1, Math.max(0, (from.getTime() - start.getTime()) / windowMs)));
        if (from < oldestFrom) oldestFrom = from;
        }
        const ordersCaughtUp = accountProgress.every((progress) => progress >= 1);
        const from = oldestFrom;

        let shipmentsPriced = 0;
        let freightPending = 0;
        let freightUnpriceable = 0;
        if (ordersCaughtUp) {
            freightPending = await deps.salesRepository.countShipmentsToPrice(userId);
            // Envios que o Mercado Livre não soube precificar agora: ficam SEM frete (nunca R$ 0) e
            // aparecem como "falta frete" no lucro. Voltam a ser tentados na próxima sincronização.
            const unpriced = new Set<string>();
            const priced = new Set<string>();
            const countUnpriced = () => (freightUnpriceable = unpriced.size);
            freight: while (freightPending > 0 && now() < deadline) {
                const listed = await deps.salesRepository.listShipmentsToPrice(userId, FREIGHT_BATCH);
                const shipments = listed.filter((shipment) => !unpriced.has(shipment.shipmentId));
                if (shipments.length === 0) break;
                for (let start = 0; start < shipments.length; start += FREIGHT_CONCURRENCY) {
                    if (now() >= deadline) break freight;
                    const chunk = shipments.slice(start, start + FREIGHT_CONCURRENCY);
                    await Promise.all(
                        chunk.map(async (shipment) => {
                            // A shipment is priced with the token of the account that sold it.
                            const owner = accounts.find((account) => account.mlUserId === shipment.mlUserId) ?? accounts[0]!;
                            const accessToken = await deps.mlAuthTokenProvider.getValidAccessToken(userId, owner.mlUserId);
                            const cost = await deps.mlOrdersClient
                                .getShipmentSellerCost(accessToken, shipment.shipmentId)
                                .catch((error: unknown) => {
                                    // One odd shipment (cancelled, other carrier) must not stop the import.
                                    if (error instanceof MLApiError) return null;
                                    throw error;
                                });
                            if (cost === null || shipment.units === 0) {
                                unpriced.add(shipment.shipmentId);
                                return;
                            }
                            await deps.salesRepository.setShipmentFreight(userId, shipment.shipmentId, toCents(Math.round(cost / shipment.units)));
                            priced.add(shipment.shipmentId);
                        }),
                    );
                    countUnpriced();
                    shipmentsPriced = priced.size;
                    freightPending = Math.max(0, freightPending - chunk.filter((shipment) => priced.has(shipment.shipmentId)).length);
                }
            }
        }

        let categoriesCached = 0;
        let categoriesPending = 0;
        // Envios que o Mercado Livre não soube precificar não seguram o resto: seguem visíveis em `freightPending`.
        const freightBlocking = Math.max(0, freightPending - freightUnpriceable);
        if (ordersCaughtUp && freightBlocking === 0) {
            const categories = await deps.salesRepository.listUncachedCategoryIds(userId);
            categoriesPending = categories.length;
            for (const categoryId of categories) {
                if (now() >= deadline) break;
                const path = await deps.mlOrdersClient.getCategoryPath(categoryId).catch(() => categoryId);
                await deps.salesRepository.cacheCategory(categoryId, path);
                categoriesCached++;
                categoriesPending--;
            }
        }

        const done = ordersCaughtUp && freightBlocking === 0 && categoriesPending === 0;
        await deps.salesRepository.saveSyncState(userId, { lastRunAt: new Date(now()), lastError: null });

        const ordersProgress = accountProgress.reduce((sum, progress) => sum + progress, 0) / accountProgress.length;
        return {
            ordersImported,
            shipmentsPriced,
            categoriesCached,
            syncedThrough: from,
            freightPending,
            done,
            progress: done
                ? 1
                : ordersCaughtUp
                  ? 0.5 + 0.49 * (shipmentsPriced / Math.max(1, shipmentsPriced + freightPending))
                  : Math.min(0.49, ordersProgress * 0.5),
        };
    } catch (error) {
        await deps.salesRepository.saveSyncState(userId, {
            lastRunAt: new Date(now()),
            lastError: error instanceof Error ? error.message.slice(0, 500) : String(error),
        });
        throw error;
    }
}
