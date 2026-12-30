import { isRealDay } from "./parse-planilha";

export type PeriodPreset = "hoje" | "ontem" | "7d" | "14d" | "30d" | "60d" | "90d" | "mes" | "mes_passado" | "custom";
export type CompareMode = "previous" | "month" | "none";

export const PRESETS: { key: Exclude<PeriodPreset, "custom">; label: string }[] = [
    { key: "hoje", label: "Hoje" },
    { key: "ontem", label: "Ontem" },
    { key: "7d", label: "7 dias" },
    { key: "14d", label: "14 dias" },
    { key: "30d", label: "30 dias" },
    { key: "60d", label: "60 dias" },
    { key: "90d", label: "90 dias" },
    { key: "mes", label: "Este mês" },
    { key: "mes_passado", label: "Mês passado" },
];

export const COMPARE_OPTIONS: { key: CompareMode; label: string }[] = [
    { key: "previous", label: "Período anterior" },
    { key: "month", label: "Mesmo período do mês anterior" },
    { key: "none", label: "Sem comparação" },
];

export const MAX_PERIOD_DAYS = 366;
export const DEFAULT_PRESET: PeriodPreset = "7d";

export function addDays(day: string, delta: number): string {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

const SP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
/** O dia de hoje no fuso de São Paulo, "AAAA-MM-DD". */
export const todayInSaoPaulo = (now: Date = new Date()) => SP.format(now);

/**
 * Presets terminam ONTEM (hoje ainda está aberto e os dados entram no dia seguinte), exceto "Hoje" e "Este mês",
 * que vão até hoje. Dia sem dado aparece como "sem dado", nunca como zero.
 */
export function resolvePreset(preset: Exclude<PeriodPreset, "custom">, today: string): { from: string; to: string } {
    const yesterday = addDays(today, -1);
    switch (preset) {
        case "hoje":
            return { from: today, to: today };
        case "ontem":
            return { from: yesterday, to: yesterday };
        case "7d":
            return { from: addDays(yesterday, -6), to: yesterday };
        case "14d":
            return { from: addDays(yesterday, -13), to: yesterday };
        case "30d":
            return { from: addDays(yesterday, -29), to: yesterday };
        case "60d":
            return { from: addDays(yesterday, -59), to: yesterday };
        case "90d":
            return { from: addDays(yesterday, -89), to: yesterday };
        case "mes":
            return { from: `${today.slice(0, 7)}-01`, to: today };
        case "mes_passado": {
            const lastOfPrev = addDays(`${today.slice(0, 7)}-01`, -1);
            return { from: `${lastOfPrev.slice(0, 7)}-01`, to: lastOfPrev };
        }
    }
}

export interface ParsedPeriod {
    preset: PeriodPreset;
    from: string;
    to: string;
    compare: CompareMode;
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** Lê o período da URL. Qualquer valor inválido cai no padrão (7 dias): a tela nunca quebra por causa da URL. */
export function parsePeriodParams(params: Record<string, string | string[] | undefined>, today: string): ParsedPeriod {
    const compareRaw = first(params.compare);
    const compare: CompareMode = compareRaw === "month" || compareRaw === "none" ? compareRaw : "previous";
    const presetRaw = first(params.periodo);
    const preset = PRESETS.find((item) => item.key === presetRaw)?.key;
    if (preset) return { preset, ...resolvePreset(preset, today), compare };
    const from = first(params.de);
    const to = first(params.ate);
    if (presetRaw === "custom" && from && to && isRealDay(from) && isRealDay(to) && from <= to && daysBetween(from, to) <= MAX_PERIOD_DAYS) {
        return { preset: "custom", from, to, compare };
    }
    return { preset: DEFAULT_PRESET, ...resolvePreset(DEFAULT_PRESET as Exclude<PeriodPreset, "custom">, today), compare };
}

export function periodQuery(period: Pick<ParsedPeriod, "preset" | "from" | "to" | "compare">, extra: Record<string, string> = {}): string {
    const params = new URLSearchParams(extra);
    params.set("periodo", period.preset);
    if (period.preset === "custom") {
        params.set("de", period.from);
        params.set("ate", period.to);
    }
    if (period.compare !== "previous") params.set("compare", period.compare);
    return params.toString();
}

const fmt = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
export function periodLabel(from: string, to: string): string {
    return from === to ? fmt(from) : `${fmt(from)} a ${fmt(to)}`;
}
