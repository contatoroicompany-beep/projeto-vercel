/** "YYYY-MM-DD" in São Paulo time, for API date params. */
export function isoDate(date: Date): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date);
}

export const PERIOD_PRESETS = [
    { key: "today", label: "Hoje", days: 0 },
    { key: "7", label: "7 dias", days: 6 },
    { key: "30", label: "30 dias", days: 29 },
    { key: "60", label: "60 dias", days: 59 },
] as const;

export type PeriodKey = (typeof PERIOD_PRESETS)[number]["key"] | "month";

/** Resolves a preset (or the current month) to an inclusive [from, to] pair of dates. */
export function resolvePeriod(key: string | undefined, now: Date = new Date()): { key: PeriodKey; from: string; to: string } {
    const to = isoDate(now);
    if (key === "month") {
        return { key: "month", from: `${to.slice(0, 8)}01`, to };
    }
    const preset = PERIOD_PRESETS.find((item) => item.key === key) ?? PERIOD_PRESETS[2];
    const from = isoDate(new Date(now.getTime() - preset.days * 24 * 60 * 60 * 1000));
    return { key: preset.key, from, to };
}
