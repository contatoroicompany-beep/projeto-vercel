"use client";

import { useMemo, useState } from "react";
import {
    Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { AdsDaySeriesPoint } from "@/lib/api-client";
import { brl, longDay, pct, shortDay } from "./format";

// Paleta categórica validada (azul, aqua, laranja, violeta), na ordem fixa.
const BLUE = "#257de0";
const AQUA = "#00b894";
const ORANGE = "#f47230";
const VIOLET = "#6a4ce2";
const GRID = "#e6e8ec";
const AXIS = "#8a909c";

type Range = 14 | 30 | 60;

function Card({ title, subtitle, children, legend }: { title: string; subtitle: string; children: React.ReactNode; legend?: React.ReactNode }) {
    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="text-[0.9375rem] font-semibold text-ink">{title}</h3>
                    <p className="text-xs text-ink-2">{subtitle}</p>
                </div>
                {legend}
            </div>
            <div className="h-64">{children}</div>
        </section>
    );
}

function Swatch({ color, label }: { color: string; label: string }) {
    return (
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
            <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
            {label}
        </span>
    );
}

interface TipProps {
    active?: boolean;
    label?: string;
    payload?: { name: string; value: number | null; color: string; payload: AdsDaySeriesPoint }[];
    kind: "money" | "percent";
}

function Tip({ active, label, payload, kind }: TipProps) {
    if (!active || !payload?.length) return null;
    const point = payload[0]!.payload;
    return (
        <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
            <p className="mb-1 font-semibold text-ink">
                {longDay(String(label))}
                {point.partial ? " · dia parcial" : ""}
            </p>
            {payload.map((item) => (
                <p key={item.name} className="flex items-center gap-2 text-ink-2">
                    <span aria-hidden className="inline-block h-2 w-2 rounded-sm" style={{ background: item.color }} />
                    {item.name}: <span className="tabular font-medium text-ink">{item.value === null ? "sem dado" : kind === "money" ? brl(item.value) : pct(item.value)}</span>
                </p>
            ))}
        </div>
    );
}

const axisMoney = (cents: number) => {
    const reais = Math.round(cents / 100);
    return reais >= 1000 ? `R$ ${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : `R$ ${reais}`;
};
const axisPct = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Gráficos diários da conta. Um eixo por gráfico; dia parcial marcado no tooltip e fora das linhas de média. */
export function AdsCharts({ series }: { series: AdsDaySeriesPoint[] }) {
    const [range, setRange] = useState<Range>(30);
    const data = useMemo(() => series.slice(-range), [series, range]);
    const hasTotals = data.some((point) => point.totalRevenueCents !== null);

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">Evolução diária</h2>
                <div role="group" aria-label="Período dos gráficos" className="inline-flex rounded-lg border border-line bg-surface p-0.5 text-xs">
                    {([14, 30, 60] as Range[]).map((value) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={range === value}
                            onClick={() => setRange(value)}
                            className={`rounded-md px-3 py-1 font-medium transition-colors ${range === value ? "bg-brand-blue text-white" : "text-ink-2 hover:bg-surface-muted"}`}
                        >
                            {value} dias
                        </button>
                    ))}
                </div>
            </div>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                <Card title="Investimento em Ads por dia" subtitle="Quanto saiu do caixa, dia a dia" legend={<Swatch color={BLUE} label="Investimento" />}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke={GRID} vertical={false} />
                            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
                            <YAxis tickFormatter={axisMoney} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={76} />
                            <Tooltip cursor={{ fill: "rgb(37 125 224 / 0.08)" }} content={<Tip kind="money" />} />
                            <Bar dataKey="investCents" name="Investimento" fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                        </BarChart>
                    </ResponsiveContainer>
                </Card>
                <Card
                    title="Faturamento: Ads e orgânico"
                    subtitle={hasTotals ? "Total dos pedidos dividido entre o que o Ads trouxe e o resto" : "Pedidos desses dias ainda não importados: só a receita do Ads aparece"}
                    legend={
                        <span className="flex gap-3">
                            <Swatch color={BLUE} label="Receita do Ads" />
                            <Swatch color={AQUA} label="Orgânico" />
                        </span>
                    }
                >
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke={GRID} vertical={false} />
                            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
                            <YAxis tickFormatter={axisMoney} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={76} />
                            <Tooltip content={<Tip kind="money" />} />
                            <Area type="monotone" dataKey="adsRevenueCents" name="Receita do Ads" stackId="1" stroke={BLUE} strokeWidth={2} fill={BLUE} fillOpacity={0.35} isAnimationActive={false} />
                            <Area type="monotone" dataKey="organicRevenueCents" name="Orgânico" stackId="1" stroke={AQUA} strokeWidth={2} fill={AQUA} fillOpacity={0.35} isAnimationActive={false} connectNulls={false} />
                        </AreaChart>
                    </ResponsiveContainer>
                </Card>
                <Card
                    title="TACOS e ACOS"
                    subtitle="TACOS = investimento ÷ faturamento total. ACOS = investimento ÷ receita do Ads"
                    legend={
                        <span className="flex gap-3">
                            <Swatch color={VIOLET} label="TACOS" />
                            <Swatch color={ORANGE} label="ACOS" />
                        </span>
                    }
                >
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke={GRID} vertical={false} />
                            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
                            <YAxis tickFormatter={axisPct} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
                            <Tooltip content={<Tip kind="percent" />} />
                            <Line type="monotone" dataKey="tacos" name="TACOS" stroke={VIOLET} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls={false} />
                            <Line type="monotone" dataKey="acos" name="ACOS" stroke={ORANGE} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </Card>
                <Card title="ROAS por dia" subtitle="Receita do Ads para cada R$ 1 investido" legend={<Swatch color={AQUA} label="ROAS" />}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke={GRID} vertical={false} />
                            <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={16} />
                            <YAxis tickFormatter={(v: number) => `${v}x`} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} width={40} />
                            <Tooltip
                                content={({ active, label, payload }) =>
                                    active && payload?.length ? (
                                        <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
                                            <p className="mb-1 font-semibold text-ink">{longDay(String(label))}</p>
                                            <p className="text-ink-2">
                                                ROAS: <span className="tabular font-medium text-ink">{payload[0]!.value === null || payload[0]!.value === undefined ? "sem investimento" : `${Number(payload[0]!.value).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x`}</span>
                                            </p>
                                        </div>
                                    ) : null
                                }
                            />
                            <Line type="monotone" dataKey="roas" name="ROAS" stroke={AQUA} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} connectNulls={false} />
                            <Legend wrapperStyle={{ display: "none" }} />
                        </LineChart>
                    </ResponsiveContainer>
                </Card>
            </div>
        </div>
    );
}
