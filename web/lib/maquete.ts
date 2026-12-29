import type { Overview, OverviewListing } from "@/lib/api-client";

export const STATION_COLORS = { folga: "#22a55a", atencao: "#f5c518", gargalo: "#e23d3d" } as const;

export type MarginTone = "great" | "ok" | "thin" | "loss" | "unknown";

/** Tone of a listing by its real margin; unknown when no sale of it has a computable profit. */
export function marginTone(listing: Pick<OverviewListing, "marginPct">): MarginTone {
    const margin = listing.marginPct;
    if (margin === null) return "unknown";
    if (margin < 0) return "loss";
    if (margin < 0.05) return "thin";
    if (margin < 0.15) return "ok";
    return "great";
}

export const TONE_COLORS: Record<MarginTone, string> = {
    great: "#22a55a",
    ok: "#f5c518",
    thin: "#f08a24",
    loss: "#e23d3d",
    unknown: "#a3acb9",
};

export const TONE_LABELS: Record<MarginTone, string> = {
    great: "Margem ≥ 15%",
    ok: "5% a 15%",
    thin: "0% a 5%",
    loss: "Prejuízo",
    unknown: "Sem custo/frete",
};

export interface Building {
    listing: OverviewListing;
    x: number;
    z: number;
    height: number;
    tone: MarginTone;
}

const CITY_SIZE = 5.6;
const MIN_HEIGHT = 0.25;
const MAX_HEIGHT = 3.4;

/**
 * The top listings by revenue as a square-ish grid of buildings, tallest first from the back
 * so nothing hides behind a tower. Height follows revenue on a square-root scale: a best seller
 * stands out without flattening everything else.
 */
export function layoutCity(listings: OverviewListing[], max = 25): Building[] {
    const top = listings.filter((listing) => listing.revenue > 0).slice(0, max);
    if (top.length === 0) return [];
    const columns = Math.ceil(Math.sqrt(top.length));
    const rows = Math.ceil(top.length / columns);
    const step = CITY_SIZE / Math.max(columns, rows);
    const peak = Math.sqrt(top[0]!.revenue);
    return top.map((listing, index) => {
        const row = Math.floor(index / columns);
        const column = index % columns;
        return {
            listing,
            x: (column - (columns - 1) / 2) * step,
            z: (row - (rows - 1) / 2) * step,
            height: MIN_HEIGHT + (MAX_HEIGHT - MIN_HEIGHT) * (Math.sqrt(listing.revenue) / peak),
            tone: marginTone(listing),
        };
    });
}

/** Footprint of one building, leaving a street between neighbours. */
export function buildingWidth(count: number): number {
    const columns = Math.max(1, Math.ceil(Math.sqrt(count)));
    return (CITY_SIZE / columns) * 0.62;
}

export interface FencePost {
    day: string;
    revenue: number;
    profit: number;
    units: number;
    height: number;
}

/** Daily revenue as posts along the front edge, scaled to the best day. */
export function layoutFence(days: Overview["days"], maxHeight = 1.4): FencePost[] {
    const peak = Math.max(1, ...days.map((day) => day.revenue));
    return days.map((day) => ({ ...day, height: 0.06 + (maxHeight * day.revenue) / peak }));
}

export interface StockStack {
    sku: string;
    name: string | null;
    qty: number;
    minStock: number | null;
    location: string | null;
    coverageDays: number | null;
    /** repor: below the minimum or under a week of sales; atencao: under two weeks. */
    risk: StockRisk;
    /** Boxes drawn: a stack never grows past the shelf, the label carries the real number. */
    boxes: number;
}

export type StockRisk = "repor" | "atencao" | "ok";

export const STOCK_COLORS: Record<StockRisk, string> = { repor: "#e23d3d", atencao: "#f0a524", ok: "#c8a06a" };

/** Days of sales under which a SKU needs restocking, and under which it deserves attention. */
const RESTOCK_DAYS = 7;
const ATTENTION_DAYS = 15;

function stockRisk(item: { qty: number; minStock: number | null; coverageDays: number | null }): StockRisk {
    if (isLow(item) || (item.coverageDays !== null && item.coverageDays < RESTOCK_DAYS)) return "repor";
    if (item.coverageDays !== null && item.coverageDays < ATTENTION_DAYS) return "atencao";
    return "ok";
}

const RISK_ORDER: Record<StockRisk, number> = { repor: 0, atencao: 1, ok: 2 };

/** Stacks stay under the warehouse roof. */
const MAX_BOXES = 4;

export function layoutStock(stock: Overview["stock"], max = 12): StockStack[] {
    const sorted = [...stock].sort((a, b) => RISK_ORDER[stockRisk(a)] - RISK_ORDER[stockRisk(b)] || b.qty - a.qty);
    const peak = Math.max(1, ...sorted.map((item) => item.qty));
    return sorted.slice(0, max).map((item) => ({
        sku: item.sku,
        name: item.name,
        qty: item.qty,
        minStock: item.minStock,
        location: item.location,
        coverageDays: item.coverageDays,
        risk: stockRisk(item),
        boxes: item.qty <= 0 ? 0 : Math.max(1, Math.round((MAX_BOXES * item.qty) / peak)),
    }));
}

function isLow(item: { qty: number; minStock: number | null }): boolean {
    return item.minStock !== null && item.qty <= item.minStock;
}

/** Orders per day → truck speed (loop fraction per second), so a busy store visibly hums. */
export function truckSpeed(orders: number, days: number): number {
    const perDay = orders / Math.max(1, days);
    return 0.02 + Math.min(0.12, perDay / 300);
}

/** Point and heading on a rectangular loop (half-sizes hx, hz) at fraction t of the lap. */
export function loopPoint(t: number, hx: number, hz: number): { x: number; z: number; heading: number } {
    const perimeter = 4 * (hx + hz);
    let d = (((t % 1) + 1) % 1) * perimeter;
    if (d < 2 * hx) return { x: -hx + d, z: hz, heading: Math.PI / 2 };
    d -= 2 * hx;
    if (d < 2 * hz) return { x: hx, z: hz - d, heading: Math.PI };
    d -= 2 * hz;
    if (d < 2 * hx) return { x: hx - d, z: -hz, heading: -Math.PI / 2 };
    d -= 2 * hx;
    return { x: -hx, z: -hz + d, heading: 0 };
}
