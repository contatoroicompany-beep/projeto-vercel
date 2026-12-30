"use client";

import { useState } from "react";
import Link from "next/link";
import type { AdsOverview } from "@/lib/api-client";
import { periodLabel } from "@/lib/ads/periods";
import { AdDrawer } from "./ad-drawer";
import { AdsEfficiencyMap } from "./ads-efficiency-map";
import { AdsKpiGrid } from "./ads-kpi-grid";
import { AdsMainChart } from "./ads-main-chart";
import { AdsPlan } from "./ads-plan";
import { AdsRanking } from "./ads-ranking";
import { AdsSecondaryCharts } from "./ads-secondary-charts";
import { AdsTable } from "./ads-table";
import type { MetricKey } from "./metrics";
import { RoasVsBreakeven } from "./roas-vs-breakeven";

/** Painel interativo: cartões que trocam o gráfico, ranking, mapa, tabela e a gaveta de detalhe de cada anúncio. */
export function AdsDashboard({ overview, view }: { overview: AdsOverview; view: "visao" | "anuncios" }) {
    const [metric, setMetric] = useState<MetricKey>("invest");
    const [open, setOpen] = useState<string | null>(null);
    const openAd = open ? overview.ads.find((ad) => ad.adKey === open) ?? null : null;
    const compareLabel = overview.compare ? periodLabel(overview.compare.from, overview.compare.to) : null;
    const top = overview.ads.flatMap((ad) => ad.signals.filter((signal) => signal.severity === "critical").map((signal) => ({ ad, signal }))).slice(0, 4);

    return (
        <div className="space-y-6">
            {view === "visao" ? (
                <>
                    <AdsKpiGrid overview={overview} selected={metric} onSelect={setMetric} />
                    <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-[0.9375rem] font-semibold text-ink">O que o sistema vê hoje</h2>
                            <Link href="/ads?tab=plano" className="text-sm font-medium text-brand-blue hover:underline">Ver o plano completo</Link>
                        </div>
                        {top.length === 0 ? (
                            <p className="text-sm text-ink-2">Nenhum anúncio com prejuízo ou corte pendente nos últimos 7 dias completos.</p>
                        ) : (
                            <ul className="space-y-2 text-sm">
                                {top.map(({ ad, signal }) => (
                                    <li key={`${ad.adKey}-${signal.code}`} className="flex gap-2">
                                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-danger" aria-hidden />
                                        <span>
                                            <button type="button" onClick={() => setOpen(ad.adKey)} className="font-semibold text-brand-blue hover:underline">{ad.adKey}:</button>{" "}
                                            <span className="text-ink-2">{signal.text}</span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {overview.unmappedAds.length > 0 ? (
                            <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning">
                                {overview.unmappedAds.length} anúncio(s) com gasto ainda sem vínculo com o código do Mercado Livre — sem isso não há ROAS de equilíbrio. Vincule na aba <Link href="/ads?tab=anuncios" className="font-medium underline">Anúncios</Link>.
                            </p>
                        ) : null}
                    </section>
                    <AdsMainChart key={metric} overview={overview} metric={metric} />
                    <AdsSecondaryCharts series={overview.series} />
                    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                        <AdsRanking ads={overview.ads} onOpen={setOpen} />
                        <AdsEfficiencyMap ads={overview.ads} />
                    </div>
                    <section>
                        <h2 className="mb-3 text-[0.9375rem] font-semibold text-ink">Prioridades do plano</h2>
                        <AdsPlan plan={overview.plan} limit={5} />
                    </section>
                </>
            ) : (
                <>
                    <RoasVsBreakeven ads={overview.ads} />
                    <AdsTable ads={overview.ads} onOpen={setOpen} compareLabel={compareLabel} />
                </>
            )}
            {openAd ? <AdDrawer ad={openAd} plan={overview.plan} onClose={() => setOpen(null)} /> : null}
        </div>
    );
}
