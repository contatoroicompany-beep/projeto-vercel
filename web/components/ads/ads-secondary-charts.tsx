"use client";

import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AdsDaySeriesPoint } from "@/lib/api-client";
import { brl, longDay, pct, shortDay, weekdayShort } from "./format";
import { axisLabel } from "./metrics";

const BLUE = "#257de0";
const AQUA = "#00b894";
const ORANGE = "#f47230";
const VIOLET = "#6a4ce2";
const GRID = "#e6e8ec";
const AXIS = "#8a909c";

function Card({ title, subtitle, legend, children }: { title: string; subtitle: string; legend: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="text-[0.9375rem] font-semibold text-ink">{title}</h3>
                    <p className="text-xs text-ink-2">{subtitle}</p>
                </div>
                <div className="flex gap-3">{legend}</div>
            </div>
            <div className="h-64">{children}</div>
        </section>
    );
}

const Swatch = ({ color, label }: { color: string; label: string }) => (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
        <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
        {label}
    </span>
);

interface TipItem { name: string; value: number | null | undefined; color: string }
function Tip({ day, partial, items, format }: { day: string; partial: boolean; items: TipItem[]; format: (value: number) => string }) {
    return (
        <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
            <p className="mb-1 font-semibold text-ink">{weekdayShort(day)}, {longDay(day)}{partial ? " · dia parcial" : ""}</p>
            {items.map((item) => (
                <p key={item.name} className="flex items-center gap-2 text-ink-2">
                    <span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{ background: item.color }} />
                    {item.name}: <span className="tabular font-medium text-ink">{item.value === null || item.value === undefined ? "sem dado" : format(item.value)}</span>
                </p>
            ))}
        </div>
    );
}

/** Dois gráficos de apoio: de onde vem o faturamento (Ads × orgânico) e a eficiência (TACOS e ACOS). */
export function AdsSecondaryCharts({ series }: { series: AdsDaySeriesPoint[] }) {
    const hasTotals = series.some((point) => point.totalRevenueCents !== null);
    return (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card
                title="De onde vem o faturamento"
                subtitle={hasTotals ? "Total dos pedidos dividido entre o que o Ads trouxe e o resto (orgânico)" : "Pedidos desses dias ainda não importados: só a receita do Ads aparece"}
                legend={<><Swatch color={BLUE} label="Receita do Ads" /><Swatch color={AQUA} label="Orgânico" /></>}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke={GRID} vertical={false} />
                        <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                        <YAxis tickFormatter={(v: number) => axisLabel("money", v)} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={80} />
                        <Tooltip
                            content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const point = payload[0]!.payload as AdsDaySeriesPoint;
                                return <Tip day={point.day} partial={point.partial} format={brl} items={[{ name: "Receita do Ads", value: point.adsRevenueCents, color: BLUE }, { name: "Orgânico", value: point.organicRevenueCents, color: AQUA }, { name: "Total", value: point.totalRevenueCents, color: AXIS }]} />;
                            }}
                        />
                        <Area type="monotone" dataKey="adsRevenueCents" stackId="1" stroke={BLUE} strokeWidth={2} fill={BLUE} fillOpacity={0.35} isAnimationActive={false} connectNulls={false} />
                        <Area type="monotone" dataKey="organicRevenueCents" stackId="1" stroke={AQUA} strokeWidth={2} fill={AQUA} fillOpacity={0.35} isAnimationActive={false} connectNulls={false} />
                    </AreaChart>
                </ResponsiveContainer>
            </Card>
            <Card
                title="Eficiência: TACOS e ACOS"
                subtitle="TACOS = investimento ÷ faturamento total. ACOS = investimento ÷ receita do Ads"
                legend={<><Swatch color={VIOLET} label="TACOS" /><Swatch color={ORANGE} label="ACOS" /></>}
            >
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={series} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke={GRID} vertical={false} />
                        <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                        <YAxis tickFormatter={(v: number) => axisLabel("percent", v)} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={56} domain={[0, "auto"]} />
                        <Tooltip
                            content={({ active, payload }) => {
                                if (!active || !payload?.length) return null;
                                const point = payload[0]!.payload as AdsDaySeriesPoint;
                                return <Tip day={point.day} partial={point.partial} format={(v) => pct(v, 1)} items={[{ name: "TACOS", value: point.tacos, color: VIOLET }, { name: "ACOS", value: point.acos, color: ORANGE }]} />;
                            }}
                        />
                        <Line type="monotone" dataKey="tacos" stroke={VIOLET} strokeWidth={2.5} dot={series.length <= 2 ? { r: 4 } : false} activeDot={{ r: 5 }} isAnimationActive={false} connectNulls={false} />
                        <Line type="monotone" dataKey="acos" stroke={ORANGE} strokeWidth={2.5} dot={series.length <= 2 ? { r: 4 } : false} activeDot={{ r: 5 }} isAnimationActive={false} connectNulls={false} />
                    </LineChart>
                </ResponsiveContainer>
            </Card>
        </div>
    );
}
