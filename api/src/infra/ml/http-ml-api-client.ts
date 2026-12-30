import { resilientFetch } from "./resilient-fetch.js";
import type { CategoryAttribute, ListingContent, MLListingContentClient } from "../../core/ports/ml-listing-content-client.js";
import { env } from "../../config/env.js";
import { MLApiError } from "../../core/domain/errors.js";
import type { MLListingResult } from "../../core/domain/ml-listings.js";
import type {
    JoinPromotionInput,
    LeavePromotionInput,
    MLItemSnapshot,
    PriceCampaignType,
    PromotionCandidate,
    PromotionStatus,
    SharedCampaignType,
} from "../../core/domain/ml-promotions.js";
import { centsToReaisNumber, reaisNumberToCents, toCents, type Cents } from "../../core/domain/money.js";
import type { LabelFormat, MLOrder, MLOrdersClient, MLOrdersPage, MLShipment } from "../../core/ports/ml-orders-client.js";
import type { MLApiClient } from "../../core/ports/ml-api-client.js";
import {
    ML_MULTIGET_MAX_IDS,
    type ActiveItemIdsPage,
    type MLListingsClient,
} from "../../core/ports/ml-listings-client.js";

export { ML_MULTIGET_MAX_IDS };

interface RawItemSearchResponse {
    results: string[];
    paging: { total: number };
}

interface RawMultigetEntryBody {
    id?: string | null;
    title?: string | null;
    price?: number | null;
    available_quantity?: number | null;
    permalink?: string | null;
    thumbnail?: string | null;
    secure_thumbnail?: string | null;
    category_id?: string | null;
    listing_type_id?: string | null;
    seller_custom_field?: string | null;
    attributes?: { id?: string; value_name?: string | null }[] | null;
}

interface RawMultigetEntry {
    code: number;
    body: RawMultigetEntryBody | null;
}

const LISTING_ATTRIBUTES =
    "id,title,price,available_quantity,permalink,thumbnail,secure_thumbnail,category_id,listing_type_id,seller_custom_field,attributes";

interface RawCandidate {
    id?: string;
    ref_id?: string;
    type?: string;
    status?: string;
    original_price?: number;
    min_discounted_price?: number;
    max_discounted_price?: number;
    suggested_discounted_price?: number;
    price?: number;
    stock?: number;
    meli_percentage?: number;
    seller_percentage?: number;
}

interface RawApiErrorBody {
    message?: string;
    cause?: { error_code?: string }[];
}

const PRICE_TYPES = new Set(["SELLER_CAMPAIGN", "DEAL", "DOD", "LIGHTNING"]);
const SHARED_TYPES = new Set(["SMART", "MARKETPLACE_CAMPAIGN"]);
const COUPON_TYPE = "SELLER_COUPON_CAMPAIGN";

function hasStringBodyId(
    entry: RawMultigetEntry,
): entry is RawMultigetEntry & { body: RawMultigetEntryBody & { id: string } } {
    return typeof entry.body?.id === "string";
}

function isHttpsUrl(value: string): boolean {
    try {
        return new URL(value).protocol === "https:";
    } catch {
        return false;
    }
}

/**
 * ML still returns plain-http thumbnails on some items (mlstatic serves the same path over
 * https), and the painel is served over https in production — upgrade instead of dropping.
 */
function toHttpsThumbnail(value: string | null | undefined): string | null {
    if (typeof value !== "string" || value.length === 0) {
        return null;
    }
    const upgraded = value.startsWith("http://") ? `https://${value.slice("http://".length)}` : value;
    return isHttpsUrl(upgraded) ? upgraded : null;
}

interface RawOrderItem {
    item?: { id?: string; title?: string | null; seller_sku?: string | null; category_id?: string | null } | null;
    quantity?: number;
    unit_price?: number;
    sale_fee?: number | null;
    listing_type_id?: string | null;
}

interface RawOrder {
    id?: number | string;
    status?: string;
    date_created?: string;
    shipping?: { id?: number | string | null } | null;
    order_items?: RawOrderItem[];
}

/** The seller's SKU of an item: the SELLER_SKU attribute, or the older seller_custom_field. */
function itemSku(body: RawMultigetEntryBody): string | null {
    const attribute = body.attributes?.find((entry) => entry.id === "SELLER_SKU")?.value_name;
    const sku = (attribute ?? body.seller_custom_field ?? "").trim();
    return sku.length > 0 ? sku : null;
}

function toMoneyCents(value: unknown): Cents | null {
    return typeof value === "number" && Number.isFinite(value) && value >= 0 ? reaisNumberToCents(value) : null;
}

export class HttpMLApiClient implements MLApiClient, MLListingsClient, MLOrdersClient, MLListingContentClient {
    constructor(private readonly baseUrl: string = env.ML_API_BASE_URL) {}

    async getItem(accessToken: string, mlb: string): Promise<MLItemSnapshot> {
        const url = this.buildUrl(`/items/${mlb}`, {
            attributes: "title,price,available_quantity,status",
        });
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, mlb);
        }
        const body = (await response.json()) as {
            title: string;
            price: number;
            available_quantity: number;
            status: string;
        };
        return {
            mlb,
            title: body.title,
            price: reaisNumberToCents(body.price),
            availableQuantity: body.available_quantity,
            status: body.status,
        };
    }

    async getPromotionCandidates(
        accessToken: string,
        mlb: string,
    ): Promise<PromotionCandidate[]> {
        const url = this.buildUrl(`/seller-promotions/items/${mlb}`, {});
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, mlb);
        }
        const body = (await response.json()) as RawCandidate[];
        const candidates: PromotionCandidate[] = [];
        for (const raw of body) {
            const candidate = this.toDomainCandidate(raw);
            if (candidate) {
                candidates.push(candidate);
            }
        }
        return candidates;
    }

    async joinPromotion(
        accessToken: string,
        mlb: string,
        input: JoinPromotionInput,
    ): Promise<{ offerId: string }> {
        const url = this.buildUrl(`/seller-promotions/items/${mlb}`, {});
        const response = await resilientFetch(url, {
            method: "POST",
            headers: {
                ...this.authHeaders(accessToken),
                "Content-Type": "application/json",
            },
            body: JSON.stringify(this.toJoinBody(input)),
        });
        if (!response.ok) {
            throw await this.toApiError(response, mlb);
        }
        const responseBody = (await response.json()) as { offer_id: string };
        return { offerId: responseBody.offer_id };
    }

    async leavePromotion(
        accessToken: string,
        mlb: string,
        input: LeavePromotionInput,
    ): Promise<void> {
        const url = this.buildUrl(`/seller-promotions/items/${mlb}`, {
            promotion_id: input.promotionId,
            promotion_type: input.promotionType,
        });
        const response = await resilientFetch(url, {
            method: "DELETE",
            headers: this.authHeaders(accessToken),
        });
        if (response.status === 404) {
            return;
        }
        if (!response.ok) {
            throw await this.toApiError(response, mlb);
        }
    }

    async listActiveItemIds(
        accessToken: string,
        mlUserId: string,
        page: { offset: number; limit: number },
    ): Promise<ActiveItemIdsPage> {
        const url = this.buildUrl(`/users/${encodeURIComponent(mlUserId)}/items/search`, {
            status: "active",
            offset: String(page.offset),
            limit: String(page.limit),
        });
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, `user:${mlUserId}`);
        }
        const body = (await response.json()) as RawItemSearchResponse;
        return { ids: body.results, total: body.paging.total };
    }

    async getItems(accessToken: string, ids: string[]): Promise<MLListingResult[]> {
        if (ids.length > ML_MULTIGET_MAX_IDS) {
            throw new RangeError(`getItems accepts at most ${ML_MULTIGET_MAX_IDS} ids, got ${ids.length}`);
        }
        if (ids.length === 0) {
            return [];
        }
        const url = this.buildUrl("/items", { ids: ids.join(","), attributes: LISTING_ATTRIBUTES });
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, ids.join(","));
        }
        const parsedBody: unknown = await response.json();
        if (!Array.isArray(parsedBody)) {
            throw new MLApiError(
                "ML multiget response was not an array",
                response.status,
                ids.join(","),
            );
        }
        const entries = parsedBody as RawMultigetEntry[];
        // ML's multiget does NOT preserve request order (observed 2026-09-23, see the design
        // doc's appendix). Every entry — success or failure — carries the requested id in
        // body.id, so we index by that and rebuild the result in requested-ids order. A
        // malformed entry (e.g. body: null) is simply skipped here and its id later resolves
        // to "unavailable" via toListingResult's fallback for a missing entry.
        const entriesById = new Map(
            entries.filter(hasStringBodyId).map((entry) => [entry.body.id, entry]),
        );
        return ids.map((mlb) => this.toListingResult(mlb, entriesById.get(mlb)));
    }

    async searchOrders(
        accessToken: string,
        sellerId: string,
        query: { from: Date; to: Date; offset: number; limit: number },
    ): Promise<MLOrdersPage> {
        const url = this.buildUrl("/orders/search", {
            seller: sellerId,
            "order.status": "paid",
            "order.date_created.from": query.from.toISOString(),
            "order.date_created.to": query.to.toISOString(),
            sort: "date_asc",
            offset: String(query.offset),
            limit: String(query.limit),
        });
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, `orders:${sellerId}`);
        }
        const body = (await response.json()) as { results?: RawOrder[]; paging?: { total?: number } };
        const orders: MLOrder[] = [];
        for (const raw of body.results ?? []) {
            const order = this.toDomainOrder(raw);
            if (order) orders.push(order);
        }
        return { orders, total: body.paging?.total ?? orders.length };
    }

    async getShipmentSellerCost(accessToken: string, shipmentId: string): Promise<Cents | null> {
        const url = this.buildUrl(`/shipments/${encodeURIComponent(shipmentId)}/costs`, {});
        const response = await resilientFetch(url, {
            headers: { ...this.authHeaders(accessToken), "x-format-new": "true" },
        });
        if (!response.ok) {
            throw await this.toApiError(response, `shipment:${shipmentId}`);
        }
        const body = (await response.json()) as { senders?: { cost?: number }[] };
        const costs = (body.senders ?? []).map((sender) => toMoneyCents(sender.cost)).filter((cost) => cost !== null);
        return costs.length > 0 ? toCents(costs.reduce((sum, cost) => sum + cost, 0)) : null;
    }

    async getOrder(accessToken: string, orderId: string): Promise<MLOrder> {
        const url = this.buildUrl(`/orders/${encodeURIComponent(orderId)}`, {});
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, `order:${orderId}`);
        }
        const order = this.toDomainOrder((await response.json()) as RawOrder);
        if (!order) {
            throw new MLApiError(`order ${orderId} has an unexpected shape`, 502, `order:${orderId}`);
        }
        return order;
    }

    async getShipment(accessToken: string, shipmentId: string): Promise<MLShipment> {
        const url = this.buildUrl(`/shipments/${encodeURIComponent(shipmentId)}`, {});
        const response = await resilientFetch(url, { headers: { ...this.authHeaders(accessToken), "x-format-new": "true" } });
        if (!response.ok) {
            throw await this.toApiError(response, `shipment:${shipmentId}`);
        }
        const body = (await response.json()) as {
            id?: number | string;
            status?: string;
            substatus?: string | null;
            logistic?: { type?: string | null } | null;
            logistic_type?: string | null;
        };
        return {
            id: String(body.id ?? shipmentId),
            status: body.status ?? "unknown",
            substatus: body.substatus ?? null,
            // The new format nests it under "logistic"; the legacy one keeps it at the top level.
            logisticType: body.logistic?.type ?? body.logistic_type ?? null,
        };
    }

    async getShipmentLabel(
        accessToken: string,
        shipmentId: string,
        format: LabelFormat,
    ): Promise<{ contentType: string; body: Buffer }> {
        const url = this.buildUrl("/shipment_labels", { shipment_ids: shipmentId, response_type: format });
        const response = await resilientFetch(url, { headers: this.authHeaders(accessToken) });
        if (!response.ok) {
            throw await this.toApiError(response, `label:${shipmentId}`);
        }
        return {
            contentType: response.headers.get("content-type") ?? (format === "pdf" ? "application/pdf" : "application/zip"),
            body: Buffer.from(await response.arrayBuffer()),
        };
    }

    async getListingFeeRate(price: Cents, listingType: string, categoryId: string): Promise<number | null> {
        const url = this.buildUrl("/sites/MLB/listing_prices", {
            price: (price / 100).toFixed(2),
            listing_type_id: listingType,
            category_id: categoryId,
        });
        const response = await resilientFetch(url);
        if (!response.ok) {
            throw await this.toApiError(response, `listing_prices:${categoryId}`);
        }
        const body = (await response.json()) as { sale_fee_amount?: number } | { sale_fee_amount?: number }[];
        const quote = Array.isArray(body) ? body[0] : body;
        const fee = quote?.sale_fee_amount;
        if (typeof fee !== "number" || price <= 0) return null;
        // The whole fee (percentage + fixed per-unit fee of cheap items) as a share of the price.
        return Math.round((fee / (price / 100)) * 10000) / 10000;
    }

    async getCategoryPath(categoryId: string): Promise<string> {
        const url = this.buildUrl(`/categories/${encodeURIComponent(categoryId)}`, {});
        const response = await resilientFetch(url);
        if (!response.ok) {
            throw await this.toApiError(response, `category:${categoryId}`);
        }
        const body = (await response.json()) as { name?: string; path_from_root?: { name?: string }[] };
        const path = (body.path_from_root ?? []).map((node) => node.name).filter((name): name is string => Boolean(name));
        return path.length > 0 ? path.join(" / ") : (body.name ?? categoryId);
    }

    private toDomainOrder(raw: RawOrder): MLOrder | null {
        if (raw.id === undefined || typeof raw.date_created !== "string") {
            return null;
        }
        const lines: MLOrder["lines"] = [];
        for (const item of raw.order_items ?? []) {
            const mlb = item.item?.id;
            const unitPrice = toMoneyCents(item.unit_price);
            const quantity = item.quantity;
            if (typeof mlb !== "string" || unitPrice === null || typeof quantity !== "number" || quantity <= 0) {
                continue;
            }
            lines.push({
                mlb,
                sku: item.item?.seller_sku || null,
                title: item.item?.title || null,
                categoryId: item.item?.category_id || null,
                listingType: item.listing_type_id || null,
                quantity,
                unitPrice,
                saleFee: toMoneyCents(item.sale_fee) ?? toCents(0),
            });
        }
        const shipmentId = raw.shipping?.id;
        return {
            id: String(raw.id),
            status: raw.status ?? "unknown",
            dateCreated: new Date(raw.date_created),
            shipmentId: shipmentId === undefined || shipmentId === null ? null : String(shipmentId),
            lines,
        };
    }

    private buildUrl(path: string, params: Record<string, string>): string {
        const url = new URL(`${this.baseUrl}${path}`);
        url.searchParams.set("app_version", "v2");
        for (const [key, value] of Object.entries(params)) {
            url.searchParams.set(key, value);
        }
        return url.toString();
    }

    private authHeaders(accessToken: string): Record<string, string> {
        return { Authorization: `Bearer ${accessToken}` };
    }

    async getListingContent(accessToken: string, mlb: string): Promise<ListingContent> {
        const [itemResponse, descriptionResponse] = await Promise.all([
            resilientFetch(this.buildUrl(`/items/${encodeURIComponent(mlb)}`, {}), { headers: this.authHeaders(accessToken) }),
            resilientFetch(this.buildUrl(`/items/${encodeURIComponent(mlb)}/description`, {}), { headers: this.authHeaders(accessToken) }),
        ]);
        if (!itemResponse.ok) {
            throw await this.toApiError(itemResponse, mlb);
        }
        const item = (await itemResponse.json()) as {
            id: string;
            seller_id: number | string;
            title: string;
            price: number;
            status: string;
            category_id: string;
            listing_type_id?: string | null;
            sold_quantity?: number;
            permalink?: string | null;
            pictures?: unknown[];
            attributes?: { id: string; name: string; value_name?: string | null }[];
        };
        // A listing without a description answers 404: that is "no description", not an error.
        const description = descriptionResponse.ok ? (((await descriptionResponse.json()) as { plain_text?: string }).plain_text ?? "") : "";
        return {
            mlb: item.id,
            sellerId: String(item.seller_id),
            title: item.title,
            price: reaisNumberToCents(item.price),
            status: item.status,
            categoryId: item.category_id,
            listingType: item.listing_type_id ?? null,
            soldQuantity: item.sold_quantity ?? 0,
            permalink: item.permalink ?? null,
            pictures: item.pictures?.length ?? 0,
            description,
            attributes: (item.attributes ?? []).map((attribute) => ({ id: attribute.id, name: attribute.name, value: attribute.value_name ?? null })),
        };
    }

    async getCategoryAttributes(categoryId: string): Promise<CategoryAttribute[]> {
        const response = await resilientFetch(this.buildUrl(`/categories/${encodeURIComponent(categoryId)}/attributes`, {}));
        if (!response.ok) {
            throw await this.toApiError(response, `category:${categoryId}`);
        }
        const body = (await response.json()) as {
            id: string;
            name: string;
            tags?: Record<string, unknown>;
            values?: { name?: string }[];
            hint?: string;
        }[];
        return body
            // Read-only and hidden attributes can't be set by the seller.
            .filter((attribute) => !attribute.tags?.read_only && !attribute.tags?.hidden)
            .map((attribute) => ({
                id: attribute.id,
                name: attribute.name,
                required: Boolean(attribute.tags?.required || attribute.tags?.catalog_required),
                values: (attribute.values ?? []).map((value) => value.name ?? "").filter(Boolean).slice(0, 25),
                hint: attribute.hint ?? null,
            }));
    }

    async updateListing(accessToken: string, mlb: string, patch: { title?: string; attributes?: { id: string; value: string }[] }): Promise<void> {
        const body: Record<string, unknown> = {};
        if (patch.title !== undefined) body.title = patch.title;
        if (patch.attributes?.length) body.attributes = patch.attributes.map((attribute) => ({ id: attribute.id, value_name: attribute.value }));
        const response = await resilientFetch(this.buildUrl(`/items/${encodeURIComponent(mlb)}`, {}), {
            method: "PUT",
            headers: { ...this.authHeaders(accessToken), "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        if (!response.ok) {
            throw await this.toApiError(response, mlb);
        }
    }

    async updateDescription(accessToken: string, mlb: string, plainText: string): Promise<void> {
        const response = await resilientFetch(this.buildUrl(`/items/${encodeURIComponent(mlb)}/description`, { api_version: "2" }), {
            method: "PUT",
            headers: { ...this.authHeaders(accessToken), "Content-Type": "application/json" },
            body: JSON.stringify({ plain_text: plainText }),
        });
        if (!response.ok) {
            throw await this.toApiError(response, mlb);
        }
    }

    private async toApiError(response: Response, mlb: string): Promise<MLApiError> {
        const body = (await response.json().catch(() => undefined)) as
            | RawApiErrorBody
            | undefined;
        const mlErrorCode = body?.cause?.[0]?.error_code;
        const message = body?.message ?? `ML API request failed with status ${response.status}`;
        return new MLApiError(message, response.status, mlb, mlErrorCode);
    }

    private toJoinBody(input: JoinPromotionInput): Record<string, unknown> {
        if (input.kind === "price") {
            const body: Record<string, unknown> = {
                promotion_id: input.promotionId,
                promotion_type: input.promotionType,
                deal_price: centsToReaisNumber(input.dealPrice),
            };
            if (input.stock !== undefined) {
                body.stock = input.stock;
            }
            return body;
        }
        if (input.kind === "shared") {
            return {
                promotion_id: input.promotionId,
                promotion_type: input.promotionType,
                offer_id: input.offerId,
            };
        }
        return {
            promotion_id: input.promotionId,
            promotion_type: input.promotionType,
        };
    }

    private toListingResult(mlb: string, entry: RawMultigetEntry | undefined): MLListingResult {
        const body = entry?.body;
        if (
            entry?.code !== 200 ||
            body === null ||
            body === undefined ||
            typeof body.title !== "string" ||
            typeof body.price !== "number" ||
            !Number.isFinite(body.price) ||
            typeof body.available_quantity !== "number" ||
            typeof body.permalink !== "string" ||
            !isHttpsUrl(body.permalink)
        ) {
            return { status: "unavailable", mlb };
        }
        return {
            status: "ok",
            listing: {
                mlb,
                title: body.title,
                price: reaisNumberToCents(body.price),
                availableQuantity: body.available_quantity,
                permalink: body.permalink,
                thumbnail: toHttpsThumbnail(body.secure_thumbnail ?? body.thumbnail),
                categoryId: typeof body.category_id === "string" ? body.category_id : null,
                listingType: typeof body.listing_type_id === "string" ? body.listing_type_id : null,
                sku: itemSku(body),
            },
        };
    }

    private toDomainCandidate(raw: RawCandidate): PromotionCandidate | null {
        if (!raw.id) {
            return null;
        }
        const status = (raw.status ?? "candidate") as PromotionStatus;
        const type = raw.type ?? "";

        if (PRICE_TYPES.has(type)) {
            if (raw.original_price === undefined) {
                console.warn(
                    `HttpMLApiClient: dropping price candidate ${raw.id}, missing original_price`,
                );
                return null;
            }
            return {
                kind: "price",
                type: type as PriceCampaignType,
                status,
                id: raw.id,
                refId: raw.ref_id,
                originalPrice: reaisNumberToCents(raw.original_price),
                minDiscountedPrice:
                    raw.min_discounted_price !== undefined
                        ? reaisNumberToCents(raw.min_discounted_price)
                        : undefined,
                maxDiscountedPrice:
                    raw.max_discounted_price !== undefined
                        ? reaisNumberToCents(raw.max_discounted_price)
                        : undefined,
                suggestedDiscountedPrice:
                    raw.suggested_discounted_price !== undefined
                        ? reaisNumberToCents(raw.suggested_discounted_price)
                        : undefined,
                price: raw.price !== undefined ? reaisNumberToCents(raw.price) : undefined,
                stock: raw.stock,
            };
        }

        if (SHARED_TYPES.has(type)) {
            if (raw.price === undefined) {
                return null;
            }
            return {
                kind: "shared",
                type: type as SharedCampaignType,
                status,
                id: raw.id,
                refId: raw.ref_id,
                price: reaisNumberToCents(raw.price),
                meliPercentage: raw.meli_percentage ?? 0,
                sellerPercentage: raw.seller_percentage ?? 0,
            };
        }

        if (type === COUPON_TYPE) {
            return {
                kind: "coupon",
                type: COUPON_TYPE,
                status,
                id: raw.id,
            };
        }

        console.warn(
            `HttpMLApiClient: unrecognized promotion type "${type}", dropping candidate ${raw.id}`,
        );
        return null;
    }
}
