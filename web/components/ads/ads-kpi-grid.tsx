"use client";

import { ArrowDownRight, ArrowUpRight, Info, Minus } from "lucide-react";
import type { AdsOverview } from "@/lib/api-client";
import { cn } from "cn";
import { brl, signedPct } from "./format";
import { METRICS, formatMetric, periodValue, pointValue, relativeChange, type MetricDef, type MetricKey } from "./metrics";
import { Sparkline } from "./sparkline";

const COLORS: Record<MetricKey, string> = { invest: "#257de0", adsRevenue: "#257de0", totalRevenue: "#00b894", tacos: "#6a4ce2", roas: "#f47230", units: "#257de0" };

function Delta({ change, better, label }: { change: number | null; better: MetricDef["better"]; label: string }) {
    if (change === null) return <span className="text-xs text-ink-3">sem base para comparar</span>;
    const flat = Math.abs(change) < 0.0005;
    const up = change > 0;
    const good = flat ? null : better === "up" ? up : !up;
    const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
    return (
        <span className={cn("inline-flex items-center gap-1 text-xs font-medium", good === null ? "text-ink-2" : good ? "text-success" : "text-danger")}>
            <Icon aria-hidden className="size-3.5" />
            {signedPct(change)}
            <span className="font-normal text-ink-3">{label}</span>
            <span className="sr-only">{flat ? "estável" : good ? "melhor" : "pior"}</span>
        </span>
    );
}

/**
 * Cartões do placar. Clicar em um cartão troca a métrica do gráfico principal. Cada um mostra o valor
 * do período, a variação contra a comparação escolhida e a tendência do período.
 */
export function AdsKpiGrid({ overview, selected, onSelect }: { overview: AdsOverview; selected: MetricKey; onSelect: (key: MetricKey) => void }) {
    const account = overview.account;
    if (!account) return null;
    const compareWord = overview.compare ? (overview.compare.mode === "month" ? "vs. mês anterior" : "vs. período anterior") : "";
    const known = overview.ads.filter((ad) => ad.profitPeriodAfterAdsCents !== null);
    const profit = known.reduce((sum, ad) => sum + (ad.profitPeriodAfterAdsCents ?? 0), 0);
    const withSpend = overview.ads.filter((ad) => ad.period.investCents > 0).length;
    const critical = overview.ads.filter((ad) => ad.signals.some((signal) => signal.severity === "critical")).length;

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {METRICS.map((metric) => {
                const value = periodValue(account.period, metric.key);
                const base = account.compare ? periodValue(account.compare, metric.key) : null;
                const active = selected === metric.key;
                return (
                    <button
                        key={metric.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSelect(metric.key)}
                        title={metric.help}
                        className={cn(
                            "group rounded-xl border bg-surface p-5 text-left shadow-card transition-all hover:shadow-raised focus-visible:ring-3 focus-visible:ring-brand-blue/30 focus-visible:outline-none",
                            active ? "border-brand-blue ring-2 ring-brand-blue/20" : "border-line",
                        )}
                    >
                        <span className="flex items-start justify-between gap-2">
                            <span className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{metric.label}</span>
                            <Info aria-hidden className="size-3.5 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>
                        <span className="tabular mt-2 block truncate text-[1.625rem] leading-none font-semibold tracking-tight text-ink">{formatMetric(metric.kind, value)}</span>
                        <span className="mt-3 block">
                            <Sparkline values={overview.series.map((point) => pointValue(point, metric.key))} color={COLORS[metric.key]} width={180} height={28} />
                        </span>
                        <span className="mt-2 flex flex-col gap-0.5">
                            {account.compare ? <Delta change={relativeChange(value, base)} better={metric.better} label={compareWord} /> : <span className="text-xs text-ink-3">sem comparação</span>}
                            {account.compare && base !== null ? <span className="tabular text-xs text-ink-3">antes: {formatMetric(metric.kind, base)}</span> : null}
                        </span>
                    </button>
                );
            })}
            <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
                <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">Lucro depois do Ads</p>
                <p className="tabular mt-2 text-[1.625rem] leading-none font-semibold tracking-tight text-ink">{known.length > 0 ? brl(profit) : "—"}</p>
                <p className="mt-2 text-xs text-ink-2">
                    {known.length > 0 ? `${known.length} de ${withSpend} anúncios com custo e imposto no período` : "falta custo, imposto ou vínculo com o anúncio"}
                </p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
                <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">Pedem atenção</p>
                <p className="tabular mt-2 text-[1.625rem] leading-none font-semibold tracking-tight text-ink">{critical}</p>
                <p className="mt-2 text-xs text-ink-2">{critical === 0 ? "nenhum anúncio com sinal crítico (últimos 7 dias)" : "anúncios com sinal crítico nos últimos 7 dias — veja o plano"}</p>
            </div>
        </div>
    );
}
