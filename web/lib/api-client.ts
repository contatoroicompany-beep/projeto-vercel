export interface Scenario {
    id: string;
    userId: string;
    name: string;
    active: boolean;
    mlbFilter: string[];
    /** Present on ?all=true / single-scenario responses. */
    createdAt?: string;
    updatedAt?: string;
}

export interface ScenarioInput {
    name: string;
    active: boolean;
    mlbFilter: string[];
}

export type ActionLogBranch = "auto" | "upgrade" | "pending" | "skip" | "exit";

export type ActionLogAction =
    | "enter_auto"
    | "enter_upgrade"
    | "pending_review"
    | "skip_item"
    | "upgrade_failed"
    | "enter_auto_failed"
    | "dry_run_exit"
    | "exit_confirmed"
    | "exit_failed"
    | "copy_applied"
    | "controls_changed";

export interface ActionLogRecord {
    id: number;
    userId: string;
    sweepId: string | null;
    scenarioId: string | null;
    mlb: string;
    branch: ActionLogBranch;
    action: ActionLogAction;
    reason: string;
    request: Record<string, unknown> | null;
    response: Record<string, unknown> | null;
    createdAt: string;
    /** Numbers behind the decision, as recorded when it was made. */
    explanation?: ActionExplanation | null;
}

export interface ActionExplanation {
    floorMarginPct: number | null;
    targetMarginPct: number | null;
    marginBeforePct: number | null;
    marginAfterPct: number | null;
    /** Cents. */
    listPrice: number | null;
    /** Cents. */
    promotedPrice: number | null;
    discountPct: number | null;
    /** Cents. */
    minSafePrice: number | null;
    promotionType: string | null;
}

export interface MlAccountSummary {
    mlUserId: string;
    nickname: string | null;
    credentialId: string;
    credentialLabel: string;
    /** The first connected account. */
    primary: boolean;
}

/** The primary account's fields are at the top level; `accounts` lists every connected one. */
export type MlAccountStatus =
    | { connected: false; accounts?: MlAccountSummary[] }
    | { connected: true; mlUserId: string; credentialId: string; credentialLabel: string; accounts?: MlAccountSummary[] };

/** Every connected account (older API answers only carried the primary one). */
export function connectedAccounts(status: MlAccountStatus): MlAccountSummary[] {
    if (!status.connected) return [];
    return status.accounts?.length
        ? status.accounts
        : [{ mlUserId: status.mlUserId, nickname: null, credentialId: status.credentialId, credentialLabel: status.credentialLabel, primary: true }];
}

export interface MlCredential {
    id: string;
    userId: string;
    label: string;
    clientId: string;
}

export interface MlListing {
    mlb: string;
    title: string;
    /** Cents. */
    price: number;
    availableQuantity: number;
    permalink: string;
    thumbnail: string | null;
    categoryId: string | null;
}

export type MlListingResult = { status: "ok"; listing: MlListing } | { status: "unavailable"; mlb: string };

export interface ActiveListingsPage {
    listings: MlListingResult[];
    total: number;
    page: number;
    pageSize: number;
}

export type PromotionStatus = "candidate" | "started" | "pending" | "programmed";

export type PromotionCandidate =
    | {
          kind: "price";
          type: "SELLER_CAMPAIGN" | "DEAL" | "DOD" | "LIGHTNING";
          status: PromotionStatus;
          id: string;
          refId?: string;
          /** Cents. */
          originalPrice: number;
          minDiscountedPrice?: number;
          maxDiscountedPrice?: number;
          suggestedDiscountedPrice?: number;
          price?: number;
          stock?: number;
      }
    | {
          kind: "shared";
          type: "SMART" | "MARKETPLACE_CAMPAIGN";
          status: PromotionStatus;
          id: string;
          refId?: string;
          /** Cents. */
          price: number;
          meliPercentage: number;
          sellerPercentage: number;
      }
    | { kind: "coupon"; type: "SELLER_COUPON_CAMPAIGN"; status: PromotionStatus; id: string };

export type ClassifyBranch = "auto" | "pending" | "skip";

export type ClassifyReason =
    | "already_joined"
    | "floor_unreachable"
    | "coupon_auto_managed"
    | "shared_missing_offer_ref"
    | "shared_seller_percentage_within_ceiling"
    | "seller_percentage_above_ceiling"
    | "price_candidate_missing_range"
    | "lightning_missing_ref_or_stock"
    | "campaign_forces_discount_below_floor"
    | "price_deal_within_floor"
    | "stopped"
    | "auto_disabled"
    | "daily_limit_reached"
    | "requires_approval_type"
    | "price_rise_above_cap"
    | "changed_in_last_7_days"
    | "one_price_promotion_per_run"
    | "join_not_confirmed";

export type PricingPreview =
    | {
          status: "computed";
          /** Cents. */
          minSafePrice: number;
          ceilingPct: number;
          currentMarginPct: number;
          marginZone: "risk" | "attention" | "comfortable";
          formulaVersion: string;
      }
    | { status: "floor_unreachable"; netRate: number; formulaVersion: string };

export interface PromotionPreviewEntry {
    candidate: PromotionCandidate;
    decision: { branch: ClassifyBranch; reason: ClassifyReason };
    impact?: {
        /** Cents. */
        effectivePrice: number;
        marginAfterPct: number | null;
    };
}

export interface PricingParameters {
    commissionRate: number;
    commissionCreditRate: number;
    salesTaxRate: number;
    floorMarginPct: number;
    targetMarginPct: number;
}

export interface ProductCostValues {
    /** Cents. */
    finalCost: number;
    /** Cents. */
    shippingCost: number;
    /** Cents. */
    shippingTaxCredit: number;
}

export type PromotionPreviewClassification =
    | { status: "no_candidates" }
    | { status: "product_cost_missing" }
    | { status: "pricing_parameters_missing" }
    | {
          status: "classified";
          pricing: PricingPreview;
          inputs: { productCost: ProductCostValues; parameters: PricingParameters; ruleCategory: string | null };
          entries: PromotionPreviewEntry[];
      };

export interface PromotionPreview {
    item: { mlb: string; title: string; /** Cents. */ price: number; availableQuantity: number; status: string };
    candidates: PromotionCandidate[];
    classification: PromotionPreviewClassification;
}

export interface ApiClientConfig {
    baseUrl: string;
    accessToken: string;
}

export class ApiClientError extends Error {
    constructor(
        public readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = "ApiClientError";
    }
}

async function apiGet<T>(path: string, config: ApiClientConfig): Promise<T> {
    const response = await fetch(`${config.baseUrl}${path}`, {
        headers: {
            Authorization: `Bearer ${config.accessToken}`,
            Accept: "application/json",
        },
        cache: "no-store",
    });

    if (!response.ok) {
        throw new ApiClientError(response.status, `${path} failed with status ${response.status}`);
    }

    return response.json() as Promise<T>;
}

async function apiPost<T>(path: string, body: unknown, config: ApiClientConfig): Promise<T> {
    const response = await fetch(`${config.baseUrl}${path}`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${config.accessToken}`,
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        throw new ApiClientError(response.status, `${path} failed with status ${response.status}`);
    }

    return response.json() as Promise<T>;
}

async function apiPatch<T>(path: string, body: unknown, config: ApiClientConfig): Promise<T> {
    const response = await fetch(`${config.baseUrl}${path}`, {
        method: "PATCH",
        headers: {
            Authorization: `Bearer ${config.accessToken}`,
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        throw new ApiClientError(response.status, `${path} failed with status ${response.status}`);
    }

    return response.json() as Promise<T>;
}

async function apiPut<T>(path: string, body: unknown, config: ApiClientConfig): Promise<T> {
    const response = await fetch(`${config.baseUrl}${path}`, {
        method: "PUT",
        headers: {
            Authorization: `Bearer ${config.accessToken}`,
            Accept: "application/json",
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        throw new ApiClientError(response.status, `${path} failed with status ${response.status}`);
    }

    return response.json() as Promise<T>;
}

async function apiDelete(path: string, config: ApiClientConfig): Promise<void> {
    const response = await fetch(`${config.baseUrl}${path}`, {
        method: "DELETE",
        headers: {
            Authorization: `Bearer ${config.accessToken}`,
            Accept: "application/json",
        },
    });

    if (!response.ok) {
        throw new ApiClientError(response.status, `${path} failed with status ${response.status}`);
    }
}

export async function getScenarios(config: ApiClientConfig): Promise<Scenario[]> {
    return apiGet<Scenario[]>("/scenarios", config);
}

export async function getActionLog(config: ApiClientConfig, limit?: number): Promise<ActionLogRecord[]> {
    const query = limit !== undefined ? `?limit=${limit}` : "";
    return apiGet<ActionLogRecord[]>(`/action-log${query}`, config);
}

export async function getMlAccountStatus(config: ApiClientConfig): Promise<MlAccountStatus> {
    return apiGet<MlAccountStatus>("/ml-account/status", config);
}

export async function getMlCredentials(config: ApiClientConfig): Promise<MlCredential[]> {
    return apiGet<MlCredential[]>("/ml-credentials", config);
}

export async function createMlCredential(
    input: { label: string; clientId: string; clientSecret: string },
    config: ApiClientConfig,
): Promise<MlCredential> {
    return apiPost<MlCredential>("/ml-credentials", input, config);
}

export async function updateMlCredential(
    credentialId: string,
    input: { label?: string; clientId?: string; clientSecret?: string },
    config: ApiClientConfig,
): Promise<MlCredential> {
    return apiPatch<MlCredential>(`/ml-credentials/${encodeURIComponent(credentialId)}`, input, config);
}

export async function deleteMlCredential(credentialId: string, config: ApiClientConfig): Promise<void> {
    return apiDelete(`/ml-credentials/${encodeURIComponent(credentialId)}`, config);
}

/** Disconnects one account (or every account when mlUserId is omitted). */
export async function disconnectMlAccount(config: ApiClientConfig, mlUserId?: string): Promise<void> {
    return apiDelete(mlUserId ? `/ml-account?${new URLSearchParams({ mlUserId })}` : "/ml-account", config);
}

export async function getMlAuthorizationUrl(credentialId: string, config: ApiClientConfig): Promise<string> {
    const { url } = await apiGet<{ url: string }>(
        `/oauth/ml/start?credentialId=${encodeURIComponent(credentialId)}`,
        config,
    );
    return url;
}

export async function getMlItems(config: ApiClientConfig, page: number): Promise<ActiveListingsPage> {
    return apiGet<ActiveListingsPage>(`/ml-items?page=${page}`, config);
}

export async function getMlItemPromotions(config: ApiClientConfig, mlb: string): Promise<PromotionPreview> {
    return apiGet<PromotionPreview>(`/ml-items/${encodeURIComponent(mlb)}/promotions`, config);
}

// --- Scenarios --------------------------------------------------------------------------

export async function getAllScenarios(config: ApiClientConfig): Promise<Scenario[]> {
    return apiGet<Scenario[]>("/scenarios?all=true", config);
}

export async function getScenario(config: ApiClientConfig, id: string): Promise<Scenario> {
    return apiGet<Scenario>(`/scenarios/${encodeURIComponent(id)}`, config);
}

export async function createScenario(input: ScenarioInput, config: ApiClientConfig): Promise<Scenario> {
    return apiPost<Scenario>("/scenarios", input, config);
}

export async function updateScenario(
    id: string,
    input: Partial<ScenarioInput>,
    config: ApiClientConfig,
): Promise<Scenario> {
    return apiPatch<Scenario>(`/scenarios/${encodeURIComponent(id)}`, input, config);
}

export async function deleteScenario(id: string, config: ApiClientConfig): Promise<void> {
    return apiDelete(`/scenarios/${encodeURIComponent(id)}`, config);
}

// --- Pricing parameters & product costs -------------------------------------------------

export interface PricingParametersRecord extends PricingParameters {
    id: string;
    /** null = global default. */
    category: string | null;
    formulaVersion: string;
    updatedAt: string;
}

export interface ProductCostRecord extends ProductCostValues {
    mlb: string;
    category: string;
    updatedAt: string;
}

export async function getPricingParameters(config: ApiClientConfig): Promise<PricingParametersRecord[]> {
    return apiGet<PricingParametersRecord[]>("/pricing-parameters", config);
}




export async function getProductCosts(config: ApiClientConfig): Promise<ProductCostRecord[]> {
    return apiGet<ProductCostRecord[]>("/product-costs", config);
}



export type CurrentMargin =
    | {
          mlb: string;
          status: "computed";
          currentMarginPct: number;
          marginZone: "risk" | "attention" | "comfortable";
          floorMarginPct: number;
          targetMarginPct: number;
          ruleCategory: string | null;
      }
    | { mlb: string; status: "floor_unreachable"; floorMarginPct: number; ruleCategory: string | null }
    | { mlb: string; status: "product_cost_missing" }
    | { mlb: string; status: "pricing_parameters_missing" };

/** Up to 100 items per call (API limit). */
export async function getCurrentMargins(
    items: { mlb: string; price: number }[],
    config: ApiClientConfig,
): Promise<CurrentMargin[]> {
    if (items.length === 0) {
        return [];
    }
    return apiPost<CurrentMargin[]>("/pricing/current-margins", { items }, config);
}

// --- Sweeps -----------------------------------------------------------------------------

export interface SweepRunSummary {
    id: string;
    status: "running" | "completed";
    totals: { auto: number; pending: number; skip: number; failed: number };
    queue: { pending: number; running: number; done: number; failed: number };
    startedAt: string;
    finishedAt: string | null;
}

export interface EnqueueSweepResult {
    sweepsCreated: number;
    itemsEnqueued: number;
    usersSkippedNoAccount: number;
}

export async function getSweepRuns(config: ApiClientConfig, limit = 10): Promise<SweepRunSummary[]> {
    return apiGet<SweepRunSummary[]>(`/sweep/runs?limit=${limit}`, config);
}

export async function triggerSweep(config: ApiClientConfig): Promise<EnqueueSweepResult> {
    return apiPost<EnqueueSweepResult>("/sweep/trigger", {}, config);
}

export type ProcessSweepResult =
    | { status: "idle" }
    | { status: "processed"; sweepId: string; processed: number; completed: boolean };

/** Runs one batch of the caller's oldest running sweep (up to ~40 s server-side). */
export async function processSweep(config: ApiClientConfig): Promise<ProcessSweepResult> {
    return apiPost<ProcessSweepResult>("/sweep/process", {}, config);
}

// --- Sales history (Mercado Livre orders) ------------------------------------------------

export interface SalesSyncResult {
    ordersImported: number;
    shipmentsPriced: number;
    /** Sales still waiting for their freight after this chunk. */
    freightPending: number;
    categoriesCached: number;
    syncedThrough: string | null;
    done: boolean;
    progress: number;
}

export interface SalesStatus {
    syncedThrough: string | null;
    lastRunAt: string | null;
    lastError: string | null;
    listings: number;
    windowDays: number;
}

export interface ListingSalesStats {
    mlb: string;
    sku: string | null;
    categoryId: string | null;
    categoryName: string | null;
    units: number;
    units30: number;
    /** Cents. */
    revenue: number;
    /** Cents — average sale price over the window (informational). */
    averagePrice: number;
    commissionRate: number;
    /** Cents; null until a freight sample was fetched. */
    freightUnit: number | null;
    lastSoldAt: string;
}

export interface CategoryCommission {
    category: string;
    commissionRate: number;
    /** Cents. */
    revenue: number;
    units: number;
    listings: number;
}

export interface CostImportPlan {
    entries: {
        key: string;
        mlb: string;
        /** Cents. */
        cost: number;
        category: string;
        /** Cents. */
        shippingCost: number;
        shippingTaxCredit: number;
        filledFromSales: boolean;
        action: "create" | "update";
    }[];
    unmatched: string[];
    applied: boolean;
}

/** restart: re-import the whole history window from scratch (only on the first chunk). */
export async function syncSalesChunk(config: ApiClientConfig, restart = false): Promise<SalesSyncResult> {
    return apiPost<SalesSyncResult>("/sales/sync", { restart }, config);
}

export async function getSalesStatus(config: ApiClientConfig): Promise<SalesStatus> {
    return apiGet<SalesStatus>("/sales/status", config);
}

export async function getSalesStats(config: ApiClientConfig): Promise<ListingSalesStats[]> {
    return apiGet<ListingSalesStats[]>("/sales/stats", config);
}



// --- Product catalog (SKU) & per-sale profit ---------------------------------------------

export interface Product {
    sku: string;
    name: string | null;
    gtin: string | null;
    /** Cents; null = not informed. */
    cost: number | null;
    /** Fraction; null = not informed (listings use their own sheet's tax anyway). */
    taxRate: number | null;
    stockQty: number;
    minStock: number | null;
    location: string | null;
    updatedAt: string;
    /** Kit composition (empty = not a kit). */
    components: { sku: string; quantity: number }[];
    /** Cents per unit: own cost, or a kit's sum of its units; null = unknown. */
    effectiveCost: number | null;
}

export interface KitSuggestion {
    kitSku: string;
    kitName: string | null;
    quantity: number;
    baseSku: string;
    kitCost: number | null;
    impliedUnitCost: number | null;
    baseCost: number | null;
    baseExists: boolean;
    divergent: boolean;
    suggestedUnitCost: number | null;
    /** The unit's own cost disagrees with what its kits agree on. */
    baseDivergent: boolean;
}

export interface KitLink {
    kitSku: string;
    baseSku: string;
    quantity: number;
    /** Cents for ONE unit; null keeps the unit's current cost. */
    unitCost: number | null;
}

export async function getKitSuggestions(config: ApiClientConfig): Promise<KitSuggestion[]> {
    return apiGet<KitSuggestion[]>("/products/kits/suggestions", config);
}

export async function applyKitLinks(links: KitLink[], config: ApiClientConfig): Promise<{ linked: number; unitsCreated: number }> {
    return apiPost("/products/kits/apply", { links }, config);
}

export type ProductInput = Partial<Pick<Product, "name" | "gtin" | "cost" | "taxRate" | "minStock" | "location">>;

export interface SaleProfit {
    orderId: string;
    /** The ML account (seller id) the sale came through. */
    mlUserId?: string | null;
    mlb: string;
    sku: string | null;
    title: string | null;
    quantity: number;
    orderedAt: string;
    /** Cents (line totals). */
    revenue: number;
    fee: number;
    freight: number | null;
    tax: number | null;
    cost: number | null;
    profit: number | null;
    marginPct: number | null;
    missing: ("cost" | "freight" | "tax")[];
}

export interface SalesProfitSummary {
    orders: number;
    units: number;
    revenue: number;
    fee: number;
    freight: number;
    tax: number;
    cost: number;
    profit: number;
    marginPct: number | null;
    incomplete: number;
    lossMaking: number;
}

export interface SalesProfitPage {
    summary: SalesProfitSummary;
    total: number;
    page: number;
    pageSize: number;
    sales: SaleProfit[];
}

export async function getProducts(config: ApiClientConfig): Promise<Product[]> {
    return apiGet<Product[]>("/products", config);
}

export async function putProduct(sku: string, input: ProductInput, config: ApiClientConfig): Promise<Product> {
    return apiPut<Product>(`/products/${encodeURIComponent(sku)}`, input, config);
}

export async function deleteProduct(sku: string, config: ApiClientConfig): Promise<void> {
    return apiDelete(`/products/${encodeURIComponent(sku)}`, config);
}

export async function syncProductsFromSales(config: ApiClientConfig): Promise<{ added: number; kitsLinked: number; total: number }> {
    return apiPost<{ added: number; kitsLinked: number; total: number }>("/products/sync-from-sales", {}, config);
}

export async function importProducts(
    rows: { sku: string; name?: string; cost?: number | null; taxRate?: number | null }[],
    config: ApiClientConfig,
): Promise<{ imported: number; withCost: number }> {
    return apiPost<{ imported: number; withCost: number }>("/products/import", { rows }, config);
}

export async function getSalesProfit(
    config: ApiClientConfig,
    query: { from: string; to: string; filter?: "all" | "loss" | "incomplete"; page?: number },
): Promise<SalesProfitPage> {
    const params = new URLSearchParams({
        from: query.from,
        to: query.to,
        filter: query.filter ?? "all",
        page: String(query.page ?? 1),
    });
    return apiGet<SalesProfitPage>(`/sales/profit?${params}`, config);
}

// --- Stock -------------------------------------------------------------------------------

export interface StockMovement {
    id: number;
    sku: string;
    quantity: number;
    kind: "entrada" | "ajuste" | "separacao" | "estorno";
    reference: string | null;
    note: string | null;
    balanceAfter: number;
    createdAt: string;
}

export interface KitComponent {
    kitSku: string;
    componentSku: string;
    quantity: number;
}

export async function getStockMovements(config: ApiClientConfig, options: { sku?: string; limit?: number } = {}): Promise<StockMovement[]> {
    const params = new URLSearchParams({ limit: String(options.limit ?? 100) });
    if (options.sku) params.set("sku", options.sku);
    return apiGet<StockMovement[]>(`/stock/movements?${params}`, config);
}

export async function postStockMovement(
    input: { kind: "entrada"; sku: string; quantity: number; note?: string } | { kind: "ajuste"; sku: string; countedQty: number; note?: string },
    config: ApiClientConfig,
): Promise<unknown> {
    return apiPost<unknown>("/stock/movements", input, config);
}

export async function getKitComponents(config: ApiClientConfig): Promise<KitComponent[]> {
    return apiGet<KitComponent[]>("/stock/components", config);
}

export async function putKitComponents(
    kitSku: string,
    components: { componentSku: string; quantity: number }[],
    config: ApiClientConfig,
): Promise<void> {
    const response = await fetch(`${config.baseUrl}/products/${encodeURIComponent(kitSku)}/components`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ components }),
    });
    if (!response.ok) {
        throw new ApiClientError(response.status, `components failed with status ${response.status}`);
    }
}

// --- Picking -----------------------------------------------------------------------------

export interface PickingQueueItem {
    shipmentId: string;
    /** The ML account that sold it (older API answers omit it). */
    mlUserId?: string;
    orderIds: string[];
    orderedAt: string;
    /** "self_service" = Flex, "cross_docking"/"drop_off" = coleta/agência. */
    logisticType: string | null;
    substatus: string | null;
    lines: { mlb: string; sku: string | null; title: string | null; quantity: number }[];
}

export interface PickingRecord {
    orderId: string;
    shipmentId: string | null;
    pickedBy: string | null;
    labelPrintedAt: string | null;
    createdAt: string;
}

export async function getPickingQueue(config: ApiClientConfig): Promise<PickingQueueItem[]> {
    return apiGet<PickingQueueItem[]>("/picking/queue", config);
}

export async function getRecentPicking(config: ApiClientConfig): Promise<PickingRecord[]> {
    return apiGet<PickingRecord[]>("/picking/recent", config);
}

/** Throws ApiClientError; on 409/400 the body has { error, message }. */
export async function postPicking(
    action: "confirm" | "undo",
    input: { shipmentId: string; orderIds: string[]; pickedBy?: string | null; mlUserId?: string | null },
    config: ApiClientConfig,
): Promise<{ linesWithoutSku?: string[] } | { error: string; message: string }> {
    const response = await fetch(`${config.baseUrl}/picking/${action}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(input),
    });
    if (response.status === 409 || response.status === 400) {
        return (await response.json()) as { error: string; message: string };
    }
    if (!response.ok) {
        throw new ApiClientError(response.status, `picking ${action} failed with status ${response.status}`);
    }
    return (await response.json()) as { linesWithoutSku?: string[] };
}

// --- Finance (DRE, expenses, Mercado Pago statement) --------------------------------------

export interface DreMonth {
    month: string;
    grossRevenue: number;
    fees: number;
    freight: number;
    taxes: number;
    netRevenue: number;
    cogs: number;
    contributionMargin: number;
    expenses: number;
    expensesByCategory: { category: string; amount: number }[];
    operatingResult: number;
    gaps: { salesWithoutCost: number; revenueWithoutCost: number; salesWithoutFreight: number };
    mercadoPago: { credits: number; debits: number; lines: number } | null;
}

export interface Expense {
    id: string;
    month: string;
    category: string;
    description: string | null;
    /** Cents. */
    amount: number;
}

export async function getDre(config: ApiClientConfig, months: number): Promise<DreMonth[]> {
    return apiGet<DreMonth[]>(`/finance/dre?months=${months}`, config);
}

export async function getExpenses(config: ApiClientConfig): Promise<Expense[]> {
    return apiGet<Expense[]>("/expenses", config);
}

export async function createExpense(input: Omit<Expense, "id">, config: ApiClientConfig): Promise<Expense> {
    return apiPost<Expense>("/expenses", input, config);
}

export async function deleteExpense(id: string, config: ApiClientConfig): Promise<void> {
    return apiDelete(`/expenses/${encodeURIComponent(id)}`, config);
}

export async function importMpStatement(
    lines: { releaseDate: string; description: string; referenceId: string | null; amount: number }[],
    config: ApiClientConfig,
): Promise<{ received: number; imported: number; skipped: number }> {
    return apiPost<{ received: number; imported: number; skipped: number }>("/finance/mp-statement", { lines }, config);
}

// ── Listing sheets ("CPF do anúncio") ─────────────────────────────────────────

export type SheetField = "cost" | "freight" | "commission" | "tax" | "floor_margin" | "target_margin";

export interface ListingSheet {
    mlb: string;
    title: string | null;
    sku: string | null;
    /** gold_special = Clássico, gold_pro = Premium. */
    listingType: string | null;
    price: number | null;
    /** Cents per unit sold: components + extra cost. */
    cost: number | null;
    costSource: "composition" | "sku" | "legacy" | null;
    components: { sku: string; quantity: number }[];
    componentsWithoutCost: string[];
    extraCost: number;
    freight: number | null;
    freightSource: "override" | "sales" | "legacy" | null;
    commissionRate: number | null;
    commissionSource: "sales" | "ml_quote" | null;
    taxRate: number | null;
    taxSource: "listing" | "sku" | null;
    floorMarginPct: number | null;
    targetMarginPct: number | null;
    missing: SheetField[];
}

export interface ListingSheetPatch {
    taxRate?: number | null;
    floorMarginPct?: number | null;
    targetMarginPct?: number | null;
    extraCost?: number;
    freightOverride?: number | null;
}

export async function getListingSheets(config: ApiClientConfig): Promise<{ lastSyncedAt: string | null; sheets: ListingSheet[] }> {
    return apiGet("/listing-sheets", config);
}

export async function syncListingSheets(config: ApiClientConfig): Promise<{ listings: number; feeQuotes: number }> {
    return apiPost("/listing-sheets/sync", {}, config);
}

export async function patchListingSheets(
    target: { mlbs: string[] } | { listingType: "gold_special" | "gold_pro" },
    patch: ListingSheetPatch,
    config: ApiClientConfig,
): Promise<{ updated: number }> {
    return apiPatch("/listing-sheets", { ...target, ...patch }, config);
}

export async function importListingSheets(
    rows: ({ mlb: string } & ListingSheetPatch)[],
    config: ApiClientConfig,
): Promise<{ updated: number }> {
    return apiPost("/listing-sheets/import", { rows }, config);
}

export async function putListingComponents(
    mlb: string,
    components: { sku: string; quantity: number }[],
    config: ApiClientConfig,
): Promise<{ mlb: string }> {
    return apiPut(`/listing-sheets/${encodeURIComponent(mlb)}/components`, { components }, config);
}

// ── 3D overview ("Maquete") ──────────────────────────────────────────────────

export interface OverviewListing {
    mlb: string;
    title: string | null;
    sku: string | null;
    units: number;
    orders: number;
    /** Cents. */
    revenue: number;
    /** Cents, over the sales whose profit is known. */
    profit: number;
    marginPct: number | null;
    incomplete: number;
    lossMaking: number;
}

export interface Overview {
    from: string;
    to: string;
    totals: {
        orders: number;
        units: number;
        revenue: number;
        profit: number;
        marginPct: number | null;
        fee: number;
        freight: number;
        tax: number;
        cost: number;
        incomplete: number;
        lossMaking: number;
    };
    listings: OverviewListing[];
    days: { day: string; revenue: number; profit: number; units: number; orders: number }[];
    stock: {
        sku: string;
        name: string | null;
        qty: number;
        minStock: number | null;
        location: string | null;
        /** Physical units sold per day (kits counted as their units). */
        unitsPerDay: number;
        /** Days the stock lasts at that pace; null when it didn't sell. */
        coverageDays: number | null;
    }[];
    capacity: CapacityReport;
}

export type StationKey = "separacao" | "embalagem" | "expedicao";

export interface Station {
    key: StationKey;
    label: string;
    people: number;
    hoursPerDay: number;
    ordersPerPersonHour: number;
}

export interface StationCapacity extends Station {
    capacityPerDay: number;
    utilizationPeak: number;
    utilizationAvg: number;
    status: "folga" | "atencao" | "gargalo";
    bottleneck: boolean;
    measured: boolean;
}

export interface CapacityReport {
    stations: StationCapacity[];
    lineCapacityPerDay: number;
    bottleneck: StationKey | null;
    demand: { avgOrdersPerDay: number; peakOrdersPerDay: number; peakDay: string | null };
    headroomPeak: number;
    measuredPickingRate: number | null;
    estimated: boolean;
}

export interface OperationSettings {
    stations: Station[];
    pickupCutoff: string | null;
    estimated?: boolean;
}

export interface OperationToday {
    pending: { shipments: number; units: number; oldest: string | null } | null;
    pickedToday: number;
    labelsToday: number;
    pickupCutoff: string | null;
    minutesToCutoff: number | null;
}

export async function getOperationSettings(config: ApiClientConfig): Promise<OperationSettings> {
    return apiGet<OperationSettings>("/operation/settings", config);
}

export async function putOperationSettings(settings: { stations: Station[]; pickupCutoff: string | null }, config: ApiClientConfig): Promise<OperationSettings> {
    return apiPut<OperationSettings>("/operation/settings", settings, config);
}

export async function getOperationToday(config: ApiClientConfig): Promise<OperationToday> {
    return apiGet<OperationToday>("/operation/today", config);
}

export async function getOverview(config: ApiClientConfig, range: { from: string; to: string }): Promise<Overview> {
    return apiGet<Overview>(`/overview?${new URLSearchParams(range)}`, config);
}

// ── Browser extension ─────────────────────────────────────────────────────────

export interface ExtensionTokenInfo {
    id: string;
    label: string | null;
    createdAt: string;
    lastUsedAt: string | null;
}

export async function createExtensionToken(label: string | null, config: ApiClientConfig): Promise<{ id: string; token: string }> {
    return apiPost<{ id: string; token: string }>("/extension/tokens", { label }, config);
}

export async function listExtensionTokens(config: ApiClientConfig): Promise<ExtensionTokenInfo[]> {
    return apiGet<ExtensionTokenInfo[]>("/extension/tokens", config);
}

export async function revokeExtensionToken(id: string, config: ApiClientConfig): Promise<void> {
    return apiDelete(`/extension/tokens/${encodeURIComponent(id)}`, config);
}

export async function getAiUsage(config: ApiClientConfig): Promise<{ month: string; calls: number; limit: number; configured: boolean }> {
    return apiGet("/ai/usage", config);
}

// --- Controles de escrita automática (parada geral) ------------------------------------

export interface AccountControls {
    autoEnabled: boolean;
    stopAll: boolean;
    dailyLimit: number;
    stoppedAt: string | null;
    stoppedReason: string | null;
    updatedAt: string | null;
    /** Entradas automáticas feitas hoje. */
    autoToday: number;
}

export async function getControls(config: ApiClientConfig): Promise<AccountControls> {
    return apiGet<AccountControls>("/controls", config);
}

export async function setAutoControl(
    config: ApiClientConfig,
    input: { autoEnabled: boolean; dailyLimit?: number },
): Promise<void> {
    await apiPut<unknown>("/controls/auto", input, config);
}

export async function stopAllControl(config: ApiClientConfig, reason?: string): Promise<void> {
    await apiPost<unknown>("/controls/stop-all", { reason }, config);
}

export async function resumeControl(config: ApiClientConfig): Promise<void> {
    await apiPost<unknown>("/controls/resume", {}, config);
}

// --- Publicidade (Mercado Ads) --------------------------------------------------------------

export interface AdsWindowStats {
    days: number;
    investCents: number;
    revenueCents: number;
    unitsAds: number;
    roas: number | null;
    acos: number | null;
}

export interface AdsPeriodStats extends AdsWindowStats {
    totalRevenueCents: number | null;
    organicRevenueCents: number | null;
    tacos: number | null;
    partialDays: number;
}

/** Um dia do período. Dia sem Ads importado tem `hasData: false` e valores null: nunca zero. */
export interface AdsDaySeriesPoint {
    day: string;
    hasData: boolean;
    investCents: number | null;
    adsRevenueCents: number | null;
    unitsAds: number | null;
    roas: number | null;
    acos: number | null;
    totalRevenueCents: number | null;
    organicRevenueCents: number | null;
    tacos: number | null;
    partial: boolean;
}

export interface AdsAdDailyPoint {
    day: string;
    investCents: number | null;
    revenueCents: number | null;
    unitsAds: number | null;
    roas: number | null;
    acos: number | null;
    position: number | null;
    partial: boolean;
}

export type AdsSignalCode =
    | "loss_before_ads" | "below_breakeven" | "no_breakeven" | "cut_acos_35_3d" | "cut_spend_without_sale_7d"
    | "scale_candidate" | "learning_lock" | "position_dropped" | "buying_ranking" | "stopped_spending";

export interface AdsSignal {
    code: AdsSignalCode;
    severity: "critical" | "warning" | "info" | "good";
    text: string;
}

export interface AdsAdSummary {
    adKey: string;
    mlb: string | null;
    campaign: string | null;
    roasTarget: number | null;
    paused: boolean;
    keyword: string | null;
    period: AdsWindowStats;
    comparePeriod: AdsWindowStats | null;
    daily: AdsAdDailyPoint[];
    last7: AdsWindowStats;
    prev7: AdsWindowStats;
    position: { current: number | null; page: number | null; delta7: number | null };
    marginBeforeAds: number | null;
    averagePriceCents: number | null;
    unitProfitCents: number | null;
    breakevenRoas: number | null;
    breakevenAcos: number | null;
    profitPeriodAfterAdsCents: number | null;
    profit7AfterAdsCents: number | null;
    daysSinceChange: number | null;
    signals: AdsSignal[];
}

export interface AdsPlanItem {
    n: number;
    adKey: string;
    kind: "raise_target" | "cut" | "scale" | "review_cost" | "watch" | "fix_offer";
    severity: AdsSignal["severity"];
    title: string;
    reason: string;
    /** O que muda, de → para. */
    change: { from: string; to: string } | null;
    /** R$ por dia em jogo (null = não dá para estimar). */
    impactPerDayCents: number | null;
    locked: boolean;
}

export interface AdsMonthBlock {
    key: string;
    investCents: number;
    adsRevenueCents: number;
    totalRevenueCents: number | null;
    tacos: number | null;
}

export type AdsCompareMode = "previous" | "month" | "none";

export interface AdsOverview {
    empty: boolean;
    /** Intervalo de dias com dados importados. */
    range: { from: string; to: string } | null;
    today: string;
    lastCompleteDay: string | null;
    period: { from: string; to: string; days: number } | null;
    compare: { from: string; to: string; mode: "previous" | "month" } | null;
    includesPartial: boolean;
    series: AdsDaySeriesPoint[];
    compareSeries: AdsDaySeriesPoint[];
    account: {
        period: AdsPeriodStats;
        compare: AdsPeriodStats | null;
        last7: AdsPeriodStats;
        prev7: AdsPeriodStats;
        month: AdsMonthBlock;
        prevMonth: AdsMonthBlock | null;
    } | null;
    ads: AdsAdSummary[];
    plan: AdsPlanItem[];
    unmappedAds: string[];
}

export interface AdsDayRowDto {
    day: string;
    adKey: string;
    campaign: string | null;
    roasTarget: number | null;
    paused: boolean;
    keyword: string | null;
    page: number | null;
    position: number | null;
    investCents: number;
    revenueCents: number;
    unitsAds: number;
    unitsOrganic: number | null;
    marginCents: number | null;
    note: string | null;
    isPartial: boolean;
}

export interface AdsAdjustmentDto {
    code: string;
    day: string | null;
    target: string | null;
    change: string | null;
    hypothesis: string | null;
    expected: string | null;
    rollback: string | null;
    beforeText: string | null;
    reviewOn: string | null;
    afterText: string | null;
    result: string | null;
    learning: string | null;
    status: string | null;
}

export interface AdsImportPreview {
    totalRows: number;
    invalid: { index: number; key: string; reason: string }[];
    created: number;
    changed: number;
    unchanged: number;
    duplicates: string[];
    changes: { key: string; fields: string[]; before: Record<string, unknown>; after: Record<string, unknown> }[];
    adjustmentsNew: number;
    adjustmentsExisting: number;
    range: { from: string; to: string } | null;
    totals: { investCents: number; revenueCents: number };
}

export interface AdsImportRecord {
    id: string;
    filename: string | null;
    rowsDaily: number;
    rowsAdjustments: number;
    summary: Record<string, unknown> | null;
    createdAt: string;
    undoneAt: string | null;
}

export async function getAdsOverview(config: ApiClientConfig, period: { from?: string; to?: string; compare?: AdsCompareMode } = {}): Promise<AdsOverview> {
    const params = new URLSearchParams();
    if (period.from) params.set("from", period.from);
    if (period.to) params.set("to", period.to);
    if (period.compare) params.set("compare", period.compare);
    const query = params.toString();
    return apiGet<AdsOverview>(`/ads/overview${query ? `?${query}` : ""}`, config);
}

export async function getAdsDaily(config: ApiClientConfig, range: { from?: string; to?: string } = {}): Promise<{ range: { from: string; to: string } | null; rows: AdsDayRowDto[] }> {
    const params = new URLSearchParams();
    if (range.from) params.set("from", range.from);
    if (range.to) params.set("to", range.to);
    const query = params.toString();
    return apiGet(`/ads/daily${query ? `?${query}` : ""}`, config);
}

export async function getAdsAdjustments(config: ApiClientConfig): Promise<AdsAdjustmentDto[]> {
    return apiGet<AdsAdjustmentDto[]>("/ads/adjustments", config);
}

export async function getAdsImports(config: ApiClientConfig): Promise<AdsImportRecord[]> {
    return apiGet<AdsImportRecord[]>("/ads/imports", config);
}

export interface AdsImportBody {
    filename?: string | null;
    rows: AdsDayRowDto[];
    adjustments: AdsAdjustmentDto[];
}

export async function previewAdsImport(config: ApiClientConfig, body: AdsImportBody): Promise<AdsImportPreview> {
    return apiPost<AdsImportPreview>("/ads/import/preview", body, config);
}

export async function commitAdsImport(config: ApiClientConfig, body: AdsImportBody): Promise<{ importId: string; preview: AdsImportPreview }> {
    return apiPost<{ importId: string; preview: AdsImportPreview }>("/ads/import/commit", body, config);
}

export async function undoAdsImport(config: ApiClientConfig, id: string): Promise<{ removed: number; restored: number }> {
    return apiPost<{ removed: number; restored: number }>(`/ads/imports/${id}/undo`, {}, config);
}

export const ADS_ROW_LIMIT = 12_000;

export async function getAdsMap(config: ApiClientConfig): Promise<Record<string, string>> {
    return apiGet<Record<string, string>>("/ads/map", config);
}

export async function setAdsMapping(config: ApiClientConfig, adKey: string, mlb: string | null): Promise<void> {
    await apiPut<unknown>("/ads/map", { adKey, mlb }, config);
}
