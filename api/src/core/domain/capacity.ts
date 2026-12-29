/**
 * Capacity × demand of the warehouse, the e-commerce version of a production line: every
 * order goes through the same stations, and the slowest one caps how many orders a day the
 * operation can ship — the bottleneck.
 */

export type StationKey = "separacao" | "embalagem" | "expedicao";

export interface Station {
    key: StationKey;
    label: string;
    people: number;
    hoursPerDay: number;
    /** Orders one person finishes per hour at this station. */
    ordersPerPersonHour: number;
}

/** Starting point until the seller informs the real numbers — shown as an estimate. */
export const DEFAULT_STATIONS: Station[] = [
    { key: "separacao", label: "Separação (bipagem)", people: 1, hoursPerDay: 8, ordersPerPersonHour: 30 },
    { key: "embalagem", label: "Embalagem", people: 1, hoursPerDay: 8, ordersPerPersonHour: 20 },
    { key: "expedicao", label: "Etiqueta e expedição", people: 1, hoursPerDay: 8, ordersPerPersonHour: 60 },
];

export type StationStatus = "folga" | "atencao" | "gargalo";

export interface StationCapacity extends Station {
    /** Orders per day this station can finish. */
    capacityPerDay: number;
    /** Peak-day demand over capacity (1 = exactly full). */
    utilizationPeak: number;
    utilizationAvg: number;
    status: StationStatus;
    bottleneck: boolean;
    /** The pace came from real picking scans instead of the seller's estimate. */
    measured: boolean;
}

export interface CapacityReport {
    stations: StationCapacity[];
    /** The line ships what its slowest station allows. */
    lineCapacityPerDay: number;
    bottleneck: StationKey | null;
    demand: { avgOrdersPerDay: number; peakOrdersPerDay: number; peakDay: string | null };
    /** Orders per day still possible on a peak day; negative = the peak doesn't fit. */
    headroomPeak: number;
    /** Real orders/hour measured at the picking station, when there were enough scans. */
    measuredPickingRate: number | null;
    /** Settings never saved: every number is the default estimate. */
    estimated: boolean;
}

const SAO_PAULO_HOUR = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
});

/**
 * Real picking pace: orders confirmed per working hour, the median over the hours that had
 * real activity (≥ 3 orders) — idle hours and the odd single scan don't drag it down.
 * Null until there are at least 5 such hours: too little to trust.
 */
export function measurePickingRate(pickedAt: Date[]): number | null {
    const perHour = new Map<string, number>();
    for (const at of pickedAt) {
        const hour = SAO_PAULO_HOUR.format(at);
        perHour.set(hour, (perHour.get(hour) ?? 0) + 1);
    }
    const busy = [...perHour.values()].filter((count) => count >= 3).sort((a, b) => a - b);
    if (busy.length < 5) return null;
    const middle = Math.floor(busy.length / 2);
    return busy.length % 2 ? busy[middle]! : (busy[middle - 1]! + busy[middle]!) / 2;
}

export function computeCapacity(
    stations: Station[],
    demand: { avgOrdersPerDay: number; peakOrdersPerDay: number; peakDay: string | null },
    options: { measuredPickingRate?: number | null; estimated?: boolean } = {},
): CapacityReport {
    const measured = options.measuredPickingRate ?? null;
    const rows = stations.map((station) => {
        const useMeasured = station.key === "separacao" && measured !== null && station.people > 0;
        const perPersonHour = useMeasured ? measured / station.people : station.ordersPerPersonHour;
        const capacityPerDay = Math.max(0, Math.floor(station.people * station.hoursPerDay * perPersonHour));
        return { ...station, ordersPerPersonHour: perPersonHour, capacityPerDay, measured: useMeasured };
    });
    const lineCapacityPerDay = rows.length > 0 ? Math.min(...rows.map((row) => row.capacityPerDay)) : 0;
    const bottleneck = rows.length > 0 ? rows.reduce((min, row) => (row.capacityPerDay < min.capacityPerDay ? row : min)).key : null;

    const ratio = (orders: number, capacity: number) => (capacity > 0 ? orders / capacity : orders > 0 ? Infinity : 0);
    return {
        stations: rows.map((row) => {
            const utilizationPeak = ratio(demand.peakOrdersPerDay, row.capacityPerDay);
            const status: StationStatus = utilizationPeak > 1 ? "gargalo" : utilizationPeak >= 0.75 ? "atencao" : "folga";
            return {
                ...row,
                utilizationPeak,
                utilizationAvg: ratio(demand.avgOrdersPerDay, row.capacityPerDay),
                status,
                bottleneck: row.key === bottleneck,
            };
        }),
        lineCapacityPerDay,
        bottleneck,
        demand,
        headroomPeak: lineCapacityPerDay - demand.peakOrdersPerDay,
        measuredPickingRate: measured,
        estimated: options.estimated ?? false,
    };
}

/** Minutes from `now` to today's cutoff ("HH:MM", São Paulo); negative once it has passed. */
export function minutesToCutoff(cutoff: string, now: Date): number | null {
    const match = /^(\d{1,2}):(\d{2})$/.exec(cutoff);
    if (!match) return null;
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .format(now)
        .split(":")
        .map(Number);
    return Number(match[1]) * 60 + Number(match[2]) - (parts[0]! * 60 + parts[1]!);
}
