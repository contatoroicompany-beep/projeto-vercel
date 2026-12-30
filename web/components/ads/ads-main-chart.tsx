"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, Brush, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AdsOverview } from "@/lib/api-client";
import { cn } from "cn";
import { longDay, shortDay, signedPct, weekdayShort } from "./format";
import { axisLabel, formatMetric, metricDef, pointValue, relativeChange, type MetricKey } from "./metrics";

const GRAY = "#8a909c";
const ORANGE = "#f47230";
const GRID = "#e6e8ec";
const COLORS: Record<MetricKey, string> = { invest: "#257de0", adsRevenue: "#257de0", totalRevenue: "#00b894", tacos: "#6a4ce2", roas: "#f47230", units: "#257de0" };

type ChartType = "bars" | "lines" | "area";

interface Row {
    day: string;
    value: number | null;
    compare: number | null;
    compareDay: string | null;
    average: number | null;
    partial: boolean;
}

function movingAverage(values: (number | null)[], window = 7): (number | null)[] {
    return values.map((value, index) => {
        if (value === null || index < window - 1) return null;
        const slice = values.slice(index - window + 1, index + 1).filter((v): v is number => v !== null);
        return slice.length >= Math.ceil(window / 2) ? slice.reduce((a, b) => a + b, 0) / slice.length : null;
    });
}

/** Gráfico principal: a métrica vem do cartão escolhido. Barras, linhas ou área; comparação sobreposta; média móvel; zoom. */
export function AdsMainChart({ overview, metric }: { overview: AdsOverview; metric: MetricKey }) {
    const def = metricDef(metric);
    const [type, setType] = useState<ChartType>(def.kind === "money" || def.kind === "count" ? "bars" : "lines");
    const [showCompare, setShowCompare] = useState(true);
    const [showAverage, setShowAverage] = useState(false);

    const rows: Row[] = useMemo(() => {
        const values = overview.series.map((point) => pointValue(point, metric));
        const average = movingAverage(values);
        return overview.series.map((point, index) => {
            const other = overview.compareSeries[index];
            return {
                day: point.day,
                value: values[index] ?? null,
                compare: other ? pointValue(other, metric) : null,
                compareDay: other?.day ?? null,
                average: average[index] ?? null,
                partial: point.partial,
            };
        });
    }, [overview.series, overview.compareSeries, metric]);

    const color = COLORS[metric];
    const hasCompare = overview.compareSeries.length > 0;
    const compareOn = hasCompare && showCompare;
    const withBrush = rows.length > 24;
    const empty = rows.every((row) => row.value === null);
    const effective: ChartType = type;

    const common = (
        <>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
            <YAxis tickFormatter={(v: number) => axisLabel(def.kind, v)} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} width={80} domain={[0, "auto"]} />
            <Tooltip
                cursor={{ stroke: GRAY, strokeDasharray: "3 3" }}
                content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0]!.payload as Row;
                    const change = relativeChange(row.value, row.compare);
                    return (
                        <div className="min-w-48 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
                            <p className="mb-1 font-semibold text-ink">
                                {weekdayShort(row.day)}, {longDay(row.day)}
                                {row.partial ? " · dia parcial" : ""}
                            </p>
                            <p className="flex items-center justify-between gap-4 text-ink-2">
                                <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{ background: color }} />{def.label}</span>
                                <span className="tabular font-semibold text-ink">{row.value === null ? "sem dado" : formatMetric(def.kind, row.value, 2)}</span>
                            </p>
                            {compareOn ? (
                                <p className="flex items-center justify-between gap-4 text-ink-2">
                                    <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-0.5 w-3 bg-ink-3" />{row.compareDay ? longDay(row.compareDay).slice(0, 5) : "comparação"}</span>
                                    <span className="tabular">{row.compare === null ? "sem dado" : formatMetric(def.kind, row.compare, 2)}</span>
                                </p>
                            ) : null}
                            {compareOn && change !== null ? <p className="mt-1 text-ink-2">Variação: <strong className="tabular text-ink">{signedPct(change)}</strong></p> : null}
                            {showAverage && row.average !== null ? <p className="text-ink-2">Média de 7 dias: <span className="tabular">{formatMetric(def.kind, row.average, 2)}</span></p> : null}
                        </div>
                    );
                }}
            />
        </>
    );

    const overlays = (
        <>
            {compareOn ? <Line type="monotone" dataKey="compare" name="Comparação" stroke={GRAY} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} connectNulls={false} /> : null}
            {showAverage ? <Line type="monotone" dataKey="average" name="Média de 7 dias" stroke={ORANGE} strokeWidth={2.5} dot={false} isAnimationActive={false} connectNulls /> : null}
            {withBrush ? <Brush dataKey="day" height={22} stroke={color} travellerWidth={8} tickFormatter={shortDay} fill="#f8f9fb" /> : null}
        </>
    );

    const margin = { top: 6, right: 12, bottom: 0, left: 0 };

    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card" aria-label={`Gráfico de ${def.label}`}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h3 className="text-[0.9375rem] font-semibold text-ink">{def.label} por dia</h3>
                    <p className="text-xs text-ink-2">{def.help} Clique em outro cartão acima para trocar a métrica.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div role="group" aria-label="Tipo de gráfico" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
                        {([["bars", "Barras"], ["lines", "Linhas"], ["area", "Área"]] as const).map(([key, label]) => (
                            <button key={key} type="button" aria-pressed={type === key} onClick={() => setType(key)} className={cn("rounded-md px-2.5 py-1 font-medium transition-colors", type === key ? "bg-brand-blue text-white" : "text-ink-2 hover:bg-surface-muted")}>
                                {label}
                            </button>
                        ))}
                    </div>
                    <label className={cn("inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 font-medium", hasCompare ? "text-ink-2" : "text-ink-3 opacity-60")}>
                        <input type="checkbox" checked={compareOn} disabled={!hasCompare} onChange={(event) => setShowCompare(event.target.checked)} /> Comparação
                    </label>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 font-medium text-ink-2">
                        <input type="checkbox" checked={showAverage} onChange={(event) => setShowAverage(event.target.checked)} /> Média de 7 dias
                    </label>
                </div>
            </div>
            {empty ? (
                <p className="flex h-72 items-center justify-center rounded-lg bg-surface-muted text-sm text-ink-2">Sem dados deste período para esta métrica.</p>
            ) : (
                <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                        {effective === "bars" ? (
                            <ComposedChart data={rows} margin={margin}>
                                {common}
                                <Bar dataKey="value" name={def.label} fill={color} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                                {overlays}
                            </ComposedChart>
                        ) : effective === "area" ? (
                            <AreaChart data={rows} margin={margin}>
                                {common}
                                <Area type="monotone" dataKey="value" name={def.label} stroke={color} strokeWidth={2} fill={color} fillOpacity={0.18} dot={rows.length <= 2} isAnimationActive={false} connectNulls={false} />
                                {overlays}
                            </AreaChart>
                        ) : (
                            <ComposedChart data={rows} margin={margin}>
                                {common}
                                <Line type="monotone" dataKey="value" name={def.label} stroke={color} strokeWidth={2.5} dot={rows.length <= 2 ? { r: 4 } : false} activeDot={{ r: 5 }} isAnimationActive={false} connectNulls={false} />
                                {overlays}
                            </ComposedChart>
                        )}
                    </ResponsiveContainer>
                </div>
            )}
            <p className="mt-2 text-xs text-ink-3">Dia sem Ads importado aparece como buraco no gráfico, nunca como zero.{withBrush ? " Arraste as alças abaixo do gráfico para dar zoom." : ""}</p>
        </section>
    );
}
