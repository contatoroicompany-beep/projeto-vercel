import { formatBrl } from "@/lib/format";

export const brl = (cents: number | null) => (cents === null ? "—" : formatBrl(cents));
export const pct = (fraction: number | null, digits = 1) =>
    fraction === null ? "—" : `${(fraction * 100).toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
export const xRoas = (value: number | null) =>
    value === null ? "—" : `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}x`;
export const shortDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const longDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Variação relativa entre duas janelas; null quando não dá para comparar (sem base). */
export function deltaFraction(current: number | null, previous: number | null): number | null {
    if (current === null || previous === null || previous === 0) return null;
    return (current - previous) / previous;
}

export const MONTHS_PT = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const monthName = (key: string) => `${MONTHS_PT[Number(key.slice(5, 7)) - 1] ?? key} de ${key.slice(0, 4)}`;

export const signedPct = (fraction: number | null) =>
    fraction === null ? "—" : `${fraction > 0 ? "+" : ""}${(fraction * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
export const weekdayShort = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
