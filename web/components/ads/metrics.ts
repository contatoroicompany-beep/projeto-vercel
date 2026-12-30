import type { AdsDaySeriesPoint, AdsPeriodStats } from "@/lib/api-client";
import { brl, pct, xRoas } from "./format";

export type MetricKey = "invest" | "adsRevenue" | "totalRevenue" | "tacos" | "roas" | "units";
export type MetricKind = "money" | "percent" | "ratio" | "count";

export interface MetricDef {
    key: MetricKey;
    label: string;
    kind: MetricKind;
    /** O que é "melhor": subir ou descer. Define a cor da variação. */
    better: "up" | "down";
    help: string;
}

export const METRICS: MetricDef[] = [
    { key: "invest", label: "Investimento em Ads", kind: "money", better: "down", help: "Quanto saiu do caixa em Mercado Ads." },
    { key: "adsRevenue", label: "Receita do Ads", kind: "money", better: "up", help: "Vendas atribuídas ao Ads (inclui itens que o comprador levou junto)." },
    { key: "totalRevenue", label: "Faturamento total", kind: "money", better: "up", help: "Tudo que entrou em pedidos (Ads + orgânico), bruto." },
    { key: "tacos", label: "TACOS", kind: "percent", better: "down", help: "Investimento ÷ faturamento total. Métrica-norte: cai quando o Ads pesa menos no negócio." },
    { key: "roas", label: "ROAS", kind: "ratio", better: "up", help: "Receita do Ads para cada R$ 1 investido. Só vale comparado ao ROAS de equilíbrio de cada anúncio." },
    { key: "units", label: "Vendas pelo Ads", kind: "count", better: "up", help: "Unidades vendidas com atribuição ao Ads." },
];

export const metricDef = (key: MetricKey): MetricDef => METRICS.find((item) => item.key === key)!;

export function pointValue(point: AdsDaySeriesPoint, key: MetricKey): number | null {
    switch (key) {
        case "invest": return point.investCents;
        case "adsRevenue": return point.adsRevenueCents;
        case "totalRevenue": return point.totalRevenueCents;
        case "tacos": return point.tacos;
        case "roas": return point.roas;
        case "units": return point.unitsAds;
    }
}

export function periodValue(stats: AdsPeriodStats, key: MetricKey): number | null {
    if (stats.days === 0) return null;
    switch (key) {
        case "invest": return stats.investCents;
        case "adsRevenue": return stats.revenueCents;
        case "totalRevenue": return stats.totalRevenueCents;
        case "tacos": return stats.tacos;
        case "roas": return stats.roas;
        case "units": return stats.unitsAds;
    }
}

export function formatMetric(kind: MetricKind, value: number | null, digits = 1): string {
    if (value === null) return "—";
    switch (kind) {
        case "money": return brl(value);
        case "percent": return pct(value, digits);
        case "ratio": return xRoas(value);
        case "count": return value.toLocaleString("pt-BR");
    }
}

/** Variação relativa (fração) entre período e comparação; null quando não há base. */
export function relativeChange(current: number | null, previous: number | null): number | null {
    if (current === null || previous === null || previous === 0) return null;
    return (current - previous) / Math.abs(previous);
}

/** Valor do eixo, curto: "R$ 1,2 mil", "8%", "5x". */
export function axisLabel(kind: MetricKind, value: number): string {
    switch (kind) {
        case "money": {
            const reais = Math.round(value / 100);
            return reais >= 1000 ? `R$ ${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${reais}`;
        }
        case "percent": return `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
        case "ratio": return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`;
        case "count": return value.toLocaleString("pt-BR");
    }
}
