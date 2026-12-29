import { MLAccountNotLinkedError, PricingParametersNotFoundError, ProductCostNotFoundError } from "../domain/errors.js";
import type { MLListing } from "../domain/ml-listings.js";
import type { MLAccountRepository } from "../ports/ml-account-repository.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import { ML_MULTIGET_MAX_IDS, type MLListingsClient } from "../ports/ml-listings-client.js";
import type { MLOrdersClient } from "../ports/ml-orders-client.js";
import { resolveListingSheet, sheetToPricingInputs, type ListingSheet } from "../domain/listing-sheet.js";
import { FORMULA_VERSION } from "../engine/pricing/v1/formula.js";
import type { ListingSettingsRepository } from "../ports/listing-settings-repository.js";
import type { PricingSettingsRepository } from "../ports/pricing-settings-repository.js";
import type { PricingComputeInputResult, PricingRepository } from "../ports/pricing-repository.js";
import { normalizeSku, type ProductRepository } from "../ports/product-repository.js";
import type { SalesRepository } from "../ports/sales-repository.js";
import type { StockRepository } from "../ports/stock-repository.js";
import { effectiveSkuCosts } from "../domain/kits.js";

/** Commission and freight averages come from this many days of each listing's own sales. */
export const SHEET_SALES_DAYS = 60;

export interface ListingSheetDeps {
    listingSettingsRepository: Pick<ListingSettingsRepository, "list" | "listComponents">;
    productRepository: Pick<ProductRepository, "list">;
    /** Kit compositions by SKU: a kit with no cost of its own costs the sum of its units. */
    stockRepository: Pick<StockRepository, "listComponents">;
    salesRepository: Pick<SalesRepository, "listStats">;
    pricingSettingsRepository: Pick<PricingSettingsRepository, "listProductCosts">;
}

/**
 * Every listing's resolved sheet, keyed by MLB: the ones with settings, sales or an old cost
 * record. A fixed handful of queries however many listings there are — the painel and the
 * sweep resolve hundreds at once.
 */
export async function loadListingSheets(
    deps: ListingSheetDeps,
    userId: string,
    options: { now?: Date; since?: Date } = {},
): Promise<Map<string, ListingSheet>> {
    const now = options.now ?? new Date();
    const since = options.since ?? new Date(now.getTime() - SHEET_SALES_DAYS * 24 * 60 * 60 * 1000);
    const [settings, components, catalog, kitParts, stats, legacy] = await Promise.all([
        deps.listingSettingsRepository.list(userId),
        deps.listingSettingsRepository.listComponents(userId),
        deps.productRepository.list(userId),
        deps.stockRepository.listComponents(userId),
        deps.salesRepository.listStats(userId, since),
        deps.pricingSettingsRepository.listProductCosts(userId),
    ]);
    const costs = effectiveSkuCosts(catalog, kitParts);
    const products = new Map(
        catalog.map((product) => [normalizeSku(product.sku), { cost: costs.get(product.sku) ?? null, taxRate: product.taxRate }]),
    );
    const settingsByMlb = new Map(settings.map((row) => [row.mlb, row]));
    const statsByMlb = new Map(stats.map((row) => [row.mlb, row]));
    const legacyByMlb = new Map(legacy.map((row) => [row.mlb, row]));

    const mlbs = new Set([...settingsByMlb.keys(), ...statsByMlb.keys(), ...legacyByMlb.keys(), ...components.keys()]);
    const sheets = new Map<string, ListingSheet>();
    for (const mlb of mlbs) {
        const sales = statsByMlb.get(mlb);
        const old = legacyByMlb.get(mlb);
        sheets.set(
            mlb,
            resolveListingSheet({
                mlb,
                settings: settingsByMlb.get(mlb) ?? null,
                components: components.get(mlb) ?? [],
                products,
                sales: sales
                    ? {
                          sku: sales.sku,
                          listingType: sales.listingType,
                          commissionRate: sales.commissionRate,
                          freightUnit: sales.freightUnit,
                          units: sales.units,
                      }
                    : null,
                legacy: old ? { finalCost: old.finalCost, shippingCost: old.shippingCost } : null,
            }),
        );
    }
    return sheets;
}

/** An MLB nobody has seen yet: nothing is known, everything is missing. */
function emptySheet(mlb: string): ListingSheet {
    return resolveListingSheet({ mlb, settings: null, components: [], products: new Map(), sales: null, legacy: null });
}

/** A sheet as the engine's input, or the same errors the old per-category rules threw. */
export function sheetComputeInput(sheet: ListingSheet): PricingComputeInputResult {
    const inputs = sheetToPricingInputs(sheet);
    if (!inputs) {
        if (sheet.missing.includes("cost") || sheet.missing.includes("freight")) {
            throw new ProductCostNotFoundError(`listing ${sheet.mlb} is missing ${sheet.missing.join(", ")}`);
        }
        throw new PricingParametersNotFoundError(`listing ${sheet.mlb} is missing ${sheet.missing.join(", ")}`);
    }
    return { ...inputs, formulaVersion: FORMULA_VERSION, ruleCategory: null, sheet };
}

/** The engine's pricing inputs, read from each listing's own sheet. */
export class SheetPricingRepository implements PricingRepository {
    constructor(private readonly deps: ListingSheetDeps) {}

    async getComputeInput(userId: string, mlb: string): Promise<PricingComputeInputResult> {
        const sheets = await loadListingSheets(this.deps, userId);
        return sheetComputeInput(sheets.get(mlb) ?? emptySheet(mlb));
    }

    async getSheets(userId: string, mlbs: string[]): Promise<Map<string, ListingSheet>> {
        const sheets = await loadListingSheets(this.deps, userId);
        return new Map(mlbs.map((mlb) => [mlb, sheets.get(mlb) ?? emptySheet(mlb)]));
    }
}

export interface SyncListingSheetsDeps {
    mlAccountRepository: Pick<MLAccountRepository, "listAccounts">;
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlListingsClient: MLListingsClient;
    mlOrdersClient: Pick<MLOrdersClient, "getListingFeeRate">;
    salesRepository: Pick<SalesRepository, "listStats">;
    listingSettingsRepository: Pick<ListingSettingsRepository, "upsertSynced">;
}

const SYNC_PAGE_SIZE = 50;
const FEE_CONCURRENCY = 6;

/**
 * Refreshes every active listing's sheet with what ML says about it (title, SKU, Clássico or
 * Premium, category, price). Listings without recent sales also get ML's fee quote, so their
 * margin can be computed before the first sale. The seller's own fields are never touched.
 */
export async function syncListingSheets(deps: SyncListingSheetsDeps, userId: string): Promise<{ listings: number; feeQuotes: number }> {
    const accounts = await deps.mlAccountRepository.listAccounts(userId);
    if (accounts.length === 0) {
        throw new MLAccountNotLinkedError(`user ${userId} has no linked ML account`);
    }

    // Every account's listings, each remembering which account owns it.
    const listings: (MLListing & { mlUserId: string })[] = [];
    for (const account of accounts) {
    const accessToken = await deps.mlAuthTokenProvider.getValidAccessToken(userId, account.mlUserId);
    for (let offset = 0; ; offset += SYNC_PAGE_SIZE) {
        const { ids, total } = await deps.mlListingsClient.listActiveItemIds(accessToken, account.mlUserId, { offset, limit: SYNC_PAGE_SIZE });
        for (let start = 0; start < ids.length; start += ML_MULTIGET_MAX_IDS) {
            const results = await deps.mlListingsClient.getItems(accessToken, ids.slice(start, start + ML_MULTIGET_MAX_IDS));
            for (const result of results) if (result.status === "ok") listings.push({ ...result.listing, mlUserId: account.mlUserId });
        }
        // ML's plain item search stops at offset 1000.
        if (ids.length === 0 || offset + SYNC_PAGE_SIZE >= Math.min(total, 1000)) break;
    }
    }

    const since = new Date(Date.now() - SHEET_SALES_DAYS * 24 * 60 * 60 * 1000);
    const sold = new Set((await deps.salesRepository.listStats(userId, since)).filter((row) => row.units > 0).map((row) => row.mlb));
    const feeRates = new Map<string, number | null>();
    const toQuote = listings.filter((listing) => !sold.has(listing.mlb) && listing.listingType && listing.categoryId);
    for (let start = 0; start < toQuote.length; start += FEE_CONCURRENCY) {
        await Promise.all(
            toQuote.slice(start, start + FEE_CONCURRENCY).map(async (listing) => {
                const rate = await deps.mlOrdersClient
                    .getListingFeeRate(listing.price, listing.listingType!, listing.categoryId!)
                    .catch(() => null);
                feeRates.set(listing.mlb, rate);
            }),
        );
    }

    await deps.listingSettingsRepository.upsertSynced(
        userId,
        listings.map((listing) => ({
            mlb: listing.mlb,
            mlUserId: listing.mlUserId,
            title: listing.title,
            sku: listing.sku ?? null,
            listingType: listing.listingType ?? null,
            categoryId: listing.categoryId,
            price: listing.price,
            mlFeeRate: feeRates.get(listing.mlb) ?? null,
        })),
    );
    return { listings: listings.length, feeQuotes: [...feeRates.values()].filter((rate) => rate !== null).length };
}
