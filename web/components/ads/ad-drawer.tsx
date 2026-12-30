"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { AdsAdSummary, AdsPlanItem } from "@/lib/api-client";
import { brl, longDay, pct, shortDay, signedPct, weekdayShort, xRoas } from "./format";
import { axisLabel, relativeChange } from "./metrics";
import { SignalBadge } from "./signal-badge";

const BLUE = "#257de0";
const AQUA = "#00b894";
const ORANGE = "#f47230";
const GRAY = "#8a909c";
const GRID = "#e6e8ec";

function Stat({ label, value, base, better, format }: { label: string; value: number | null; base: number | null; better: "up" | "down"; format: (v: number | null) => string }) {
    const change = relativeChange(value, base);
    const good = change === null || Math.abs(change) < 0.0005 ? null : better === "up" ? change > 0 : change < 0;
    return (
        <div className="rounded-lg border border-line bg-surface-muted px-3 py-2.5">
            <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</p>
            <p className="tabular mt-1 text-lg font-semibold text-ink">{format(value)}</p>
            <p className={`tabular text-xs ${good === null ? "text-ink-3" : good ? "text-success" : "text-danger"}`}>
                {change === null ? "sem comparação" : `${signedPct(change)} vs. antes (${format(base)})`}
            </p>
        </div>
    );
}

/** Gaveta com o detalhe de um anúncio: números do período, gráficos diários, posição, sinais e plano. Fecha com Esc. */
export function AdDrawer({ ad, plan, onClose }: { ad: AdsAdSummary; plan: AdsPlanItem[]; onClose: () => void }) {
    const closeRef = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = previous;
        };
    }, [onClose]);

    const base = ad.comparePeriod;
    const hasPosition = ad.daily.some((point) => point.position !== null);
    const mine = plan.filter((item) => item.adKey === ad.adKey);
    const days = [...ad.daily].reverse().filter((point) => point.investCents !== null);

    return (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={`Detalhe do anúncio ${ad.adKey}`}>
            <button type="button" aria-label="Fechar detalhe" onClick={onClose} className="absolute inset-0 bg-ink/40" tabIndex={-1} />
            <div className="relative flex h-full w-full max-w-3xl flex-col overflow-y-auto bg-surface shadow-raised">
                <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-line bg-surface px-6 py-4">
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-ink">{ad.adKey}</h2>
                        <p className="truncate text-xs text-ink-2">{ad.campaign ?? "sem campanha"}{ad.roasTarget !== null ? ` · ROAS objetivo ${xRoas(ad.roasTarget)}` : ""}{ad.mlb ? ` · ${ad.mlb}` : " · sem vínculo com o anúncio no ML"}</p>
                    </div>
                    <button ref={closeRef} type="button" onClick={onClose} className="rounded-lg border border-line p-1.5 text-ink-2 hover:bg-surface-muted" aria-label="Fechar">
                        <X aria-hidden className="size-4" />
                    </button>
                </header>
                <div className="space-y-6 px-6 py-5">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <Stat label="Investimento" value={ad.period.investCents} base={base?.investCents ?? null} better="down" format={brl} />
                        <Stat label="Receita do Ads" value={ad.period.revenueCents} base={base?.revenueCents ?? null} better="up" format={brl} />
                        <Stat label="Vendas" value={ad.period.unitsAds} base={base?.unitsAds ?? null} better="up" format={(v) => (v === null ? "—" : v.toLocaleString("pt-BR"))} />
                        <Stat label="ROAS" value={ad.period.roas} base={base?.roas ?? null} better="up" format={xRoas} />
                        <Stat label="ACOS" value={ad.period.acos} base={base?.acos ?? null} better="down" format={(v) => pct(v)} />
                        <div className="rounded-lg border border-line bg-surface-muted px-3 py-2.5">
                            <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">Equilíbrio e lucro</p>
                            <p className="tabular mt-1 text-lg font-semibold text-ink">{ad.breakevenRoas === null ? "falta custo" : xRoas(ad.breakevenRoas)}</p>
                            <p className="tabular text-xs text-ink-3">{ad.profitPeriodAfterAdsCents === null ? "lucro desconhecido" : `lucro do período: ${brl(ad.profitPeriodAfterAdsCents)}`}</p>
                        </div>
                    </div>

                    {ad.signals.length > 0 || mine.length > 0 ? (
                        <section className="space-y-2">
                            <h3 className="text-sm font-semibold text-ink">O que o sistema vê (últimos 7 dias)</h3>
                            <div className="flex flex-wrap gap-1.5">{ad.signals.map((signal) => <SignalBadge key={signal.code} signal={signal} />)}</div>
                            <ul className="space-y-1.5 text-sm text-ink-2">
                                {ad.signals.map((signal) => <li key={signal.code}>{signal.text}</li>)}
                            </ul>
                            {mine.map((item) => (
                                <p key={item.n} className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-ink">
                                    <strong>Plano {item.n}:</strong> {item.title}
                                    {item.change ? <span className="tabular text-ink-2"> ({item.change.from} → {item.change.to})</span> : null}
                                </p>
                            ))}
                        </section>
                    ) : null}

                    <section>
                        <h3 className="mb-2 text-sm font-semibold text-ink">Investimento e receita por dia</h3>
                        <div className="h-60">
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={ad.daily} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                                    <CartesianGrid stroke={GRID} vertical={false} />
                                    <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                                    <YAxis tickFormatter={(v: number) => axisLabel("money", v)} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} width={80} />
                                    <Tooltip
                                        content={({ active, payload }) => {
                                            if (!active || !payload?.length) return null;
                                            const p = payload[0]!.payload as AdsAdSummary["daily"][number];
                                            return (
                                                <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
                                                    <p className="mb-1 font-semibold text-ink">{weekdayShort(p.day)}, {longDay(p.day)}{p.partial ? " · dia parcial" : ""}</p>
                                                    <p className="text-ink-2">Investimento: <span className="tabular font-medium text-ink">{brl(p.investCents)}</span></p>
                                                    <p className="text-ink-2">Receita do Ads: <span className="tabular font-medium text-ink">{brl(p.revenueCents)}</span></p>
                                                    <p className="text-ink-2">ROAS: <span className="tabular font-medium text-ink">{xRoas(p.roas)}</span> · vendas {p.unitsAds ?? "—"}</p>
                                                </div>
                                            );
                                        }}
                                    />
                                    <Bar dataKey="investCents" name="Investimento" fill={BLUE} radius={[3, 3, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                                    <Line type="monotone" dataKey="revenueCents" name="Receita do Ads" stroke={AQUA} strokeWidth={2.5} dot={false} isAnimationActive={false} connectNulls={false} />
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                        <p className="mt-1 flex gap-4 text-xs text-ink-2"><span><span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm" style={{ background: BLUE }} />Investimento</span><span><span aria-hidden className="mr-1 inline-block size-2.5 rounded-sm" style={{ background: AQUA }} />Receita do Ads</span></p>
                    </section>

                    <section>
                        <h3 className="mb-2 text-sm font-semibold text-ink">ROAS por dia{ad.breakevenRoas !== null ? " contra o equilíbrio" : ""}</h3>
                        <div className="h-52">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={ad.daily} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                                    <CartesianGrid stroke={GRID} vertical={false} />
                                    <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                                    <YAxis tickFormatter={(v: number) => axisLabel("ratio", v)} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} width={44} domain={[0, "auto"]} />
                                    {ad.breakevenRoas !== null ? <ReferenceLine y={ad.breakevenRoas} stroke="#16191f" strokeDasharray="4 4" label={{ value: `Equilíbrio ${xRoas(ad.breakevenRoas)}`, position: "insideTopRight", fill: "#5b6270", fontSize: 11 }} /> : null}
                                    <Tooltip formatter={(v) => [xRoas(Number(v)), "ROAS"]} labelFormatter={(l) => longDay(String(l))} />
                                    <Line type="monotone" dataKey="roas" stroke={ORANGE} strokeWidth={2.5} dot={ad.daily.length <= 2 ? { r: 4 } : false} isAnimationActive={false} connectNulls={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </section>

                    {hasPosition ? (
                        <section>
                            <h3 className="mb-2 text-sm font-semibold text-ink">Posição na busca{ad.keyword ? ` · “${ad.keyword}”` : ""}</h3>
                            <div className="h-44">
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={ad.daily} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                                        <CartesianGrid stroke={GRID} vertical={false} />
                                        <XAxis dataKey="day" tickFormatter={shortDay} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={18} />
                                        <YAxis reversed tickFormatter={(v: number) => `${v}º`} tick={{ fill: GRAY, fontSize: 11 }} tickLine={false} axisLine={false} width={40} domain={[1, "auto"]} allowDecimals={false} />
                                        <Tooltip formatter={(v) => [`${v}º lugar`, "Posição"]} labelFormatter={(l) => longDay(String(l))} />
                                        <Line type="monotone" dataKey="position" stroke={BLUE} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} connectNulls={false} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                            <p className="text-xs text-ink-3">Quanto menor o número, melhor. A posição é lançada manualmente e muda conforme quem busca.</p>
                        </section>
                    ) : null}

                    <section>
                        <h3 className="mb-2 text-sm font-semibold text-ink">Dia a dia</h3>
                        <div className="max-h-72 overflow-auto rounded-lg border border-line">
                            <table className="w-full text-sm">
                                <thead className="sticky top-0 bg-surface-muted text-xs text-ink-2">
                                    <tr>
                                        <th className="px-3 py-2 text-left font-medium">Data</th>
                                        <th className="px-3 py-2 text-right font-medium">Invest.</th>
                                        <th className="px-3 py-2 text-right font-medium">Receita</th>
                                        <th className="px-3 py-2 text-right font-medium">Vendas</th>
                                        <th className="px-3 py-2 text-right font-medium">ROAS</th>
                                        <th className="px-3 py-2 text-right font-medium">ACOS</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {days.map((point) => (
                                        <tr key={point.day}>
                                            <td className="tabular px-3 py-1.5">{longDay(point.day)}{point.partial ? " (parcial)" : ""}</td>
                                            <td className="tabular px-3 py-1.5 text-right">{brl(point.investCents)}</td>
                                            <td className="tabular px-3 py-1.5 text-right">{brl(point.revenueCents)}</td>
                                            <td className="tabular px-3 py-1.5 text-right">{point.unitsAds ?? "—"}</td>
                                            <td className="tabular px-3 py-1.5 text-right">{xRoas(point.roas)}</td>
                                            <td className="tabular px-3 py-1.5 text-right">{pct(point.acos)}</td>
                                        </tr>
                                    ))}
                                    {days.length === 0 ? <tr><td colSpan={6} className="px-3 py-4 text-center text-ink-2">Sem dados deste anúncio no período.</td></tr> : null}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}
