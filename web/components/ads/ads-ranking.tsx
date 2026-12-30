"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AdsAdSummary } from "@/lib/api-client";
import { cn } from "cn";
import { brl, pct, xRoas } from "./format";
import { axisLabel } from "./metrics";

type RankKey = "invest" | "revenue" | "roas" | "profit" | "units";
const OPTIONS: { key: RankKey; label: string; kind: "money" | "ratio" | "count" }[] = [
    { key: "invest", label: "Investimento", kind: "money" },
    { key: "revenue", label: "Receita do Ads", kind: "money" },
    { key: "roas", label: "ROAS", kind: "ratio" },
    { key: "profit", label: "Lucro depois do Ads", kind: "money" },
    { key: "units", label: "Vendas", kind: "count" },
];

const valueOf = (ad: AdsAdSummary, key: RankKey): number | null => {
    switch (key) {
        case "invest": return ad.period.investCents;
        case "revenue": return ad.period.revenueCents;
        case "roas": return ad.period.roas;
        case "profit": return ad.profitPeriodAfterAdsCents;
        case "units": return ad.period.unitsAds;
    }
};

/** Ranking dos anúncios por métrica: onde o dinheiro está indo e o que está devolvendo. */
export function AdsRanking({ ads, onOpen }: { ads: AdsAdSummary[]; onOpen: (adKey: string) => void }) {
    const [key, setKey] = useState<RankKey>("invest");
    const option = OPTIONS.find((item) => item.key === key)!;
    const rows = useMemo(
        () =>
            ads
                .map((ad) => ({ adKey: ad.adKey, value: valueOf(ad, key) }))
                .filter((row): row is { adKey: string; value: number } => row.value !== null && (key === "profit" || row.value > 0))
                .sort((a, b) => (key === "profit" ? a.value - b.value : b.value - a.value))
                .slice(0, 10),
        [ads, key],
    );
    const total = key === "invest" || key === "revenue" ? ads.reduce((sum, ad) => sum + (valueOf(ad, key) ?? 0), 0) : null;
    const format = (value: number) => (option.kind === "money" ? brl(value) : option.kind === "ratio" ? xRoas(value) : value.toLocaleString("pt-BR"));

    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="text-[0.9375rem] font-semibold text-ink">Ranking dos anúncios</h3>
                    <p className="text-xs text-ink-2">Os 10 maiores no período. Clique em uma barra para abrir o detalhe do anúncio.</p>
                </div>
                <div role="group" aria-label="Métrica do ranking" className="flex flex-wrap gap-1">
                    {OPTIONS.map((item) => (
                        <button key={item.key} type="button" aria-pressed={key === item.key} onClick={() => setKey(item.key)} className={cn("rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors", key === item.key ? "border-brand-blue bg-brand-blue text-white" : "border-line text-ink-2 hover:bg-surface-muted")}>
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>
            {rows.length === 0 ? (
                <p className="rounded-lg bg-surface-muted px-4 py-6 text-sm text-ink-2">{key === "profit" ? "Nenhum anúncio com custo e imposto preenchidos neste período." : "Sem dados deste período."}</p>
            ) : (
                <div style={{ height: rows.length * 34 + 40 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 80, bottom: 0, left: 8 }} onClick={(state) => { const row = (state as { activePayload?: { payload: { adKey: string } }[] } | undefined)?.activePayload?.[0]?.payload; if (row) onOpen(row.adKey); }}>
                            <CartesianGrid stroke="#e6e8ec" horizontal={false} />
                            <XAxis type="number" tickFormatter={(v: number) => axisLabel(option.kind === "ratio" ? "ratio" : option.kind === "money" ? "money" : "count", v)} tick={{ fill: "#8a909c", fontSize: 11 }} tickLine={false} axisLine={false} />
                            <YAxis type="category" dataKey="adKey" width={150} tick={{ fill: "#16191f", fontSize: 12 }} tickLine={false} axisLine={false} />
                            <Tooltip
                                cursor={{ fill: "rgb(37 125 224 / 0.08)" }}
                                content={({ active, payload }) => {
                                    if (!active || !payload?.length) return null;
                                    const row = payload[0]!.payload as { adKey: string; value: number };
                                    return (
                                        <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
                                            <p className="font-semibold text-ink">{row.adKey}</p>
                                            <p className="text-ink-2">{option.label}: <span className="tabular font-medium text-ink">{format(row.value)}</span></p>
                                            {total ? <p className="text-ink-2">Participação: <span className="tabular font-medium text-ink">{pct(row.value / total, 1)}</span></p> : null}
                                        </div>
                                    );
                                }}
                            />
                            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false} cursor="pointer" label={{ position: "right", fill: "#16191f", fontSize: 11, formatter: (v: unknown) => format(Number(v)) }}>
                                {rows.map((row) => (
                                    <Cell key={row.adKey} fill={key === "profit" ? (row.value >= 0 ? "#16875a" : "#c93636") : "#257de0"} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
        </section>
    );
}
