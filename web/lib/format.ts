export { formatBrl } from "@/lib/ml-items/format-brl";

const PCT = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DATE_TIME = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
});
const TIME = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/** Fraction → "21,4%". */
export function formatPct(fraction: number): string {
    return PCT.format(fraction);
}

/** Difference of two fractions in percentage points → "3,4 p.p.". */
export function formatPoints(fractionDelta: number): string {
    return `${(fractionDelta * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.`;
}

/** Fraction → "16,00" for an input field that shows percent. */
export function fractionToPercentInput(fraction: number): string {
    return (fraction * 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Cents → "82,50" for a currency input field. */
export function centsToInput(cents: number): string {
    return (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Accepts "16", "16,5", "16.5", "1.234,56" → number, or null when not a number. */
export function parseLocaleNumber(value: string): number | null {
    const cleaned = value.trim().replace(/\s|R\$|%/g, "");
    if (cleaned === "") return null;
    const normalized = cleaned.includes(",") ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
}

export function formatDateTime(value: string | Date): string {
    return DATE_TIME.format(new Date(value));
}

export function formatRelative(value: string | Date, now: Date = new Date()): string {
    const date = new Date(value);
    const seconds = Math.round((now.getTime() - date.getTime()) / 1000);
    if (seconds < 60) return "agora há pouco";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `há ${minutes} min`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `há ${hours} h`;
    const days = Math.round(hours / 24);
    if (days === 1) return `ontem, ${TIME.format(date)}`;
    if (days < 7) return `há ${days} dias`;
    return formatDateTime(date);
}

/** Epoch ms of "now minus N days" — for time-window filters. */
export function daysAgo(days: number): number {
    return Date.now() - days * 24 * 60 * 60 * 1000;
}
