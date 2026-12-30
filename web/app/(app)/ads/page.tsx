import type { Metadata } from "next";
import Link from "next/link";
import { FileSpreadsheet, Megaphone } from "lucide-react";
import { getAdsAdjustments, getAdsDaily, getAdsImports, getAdsOverview } from "@/lib/api-client";
import { requireApiConfig, settle } from "@/lib/server/api";
import { AdsAdjustments } from "@/components/ads/ads-adjustments";
import { AdsCharts } from "@/components/ads/ads-charts";
import { AdsHistory } from "@/components/ads/ads-history";
import { AdsImport } from "@/components/ads/ads-import";
import { AdsKpis } from "@/components/ads/ads-kpis";
import { AdsPlan } from "@/components/ads/ads-plan";
import { AdsTable } from "@/components/ads/ads-table";
import { longDay } from "@/components/ads/format";
import { RoasVsBreakeven } from "@/components/ads/roas-vs-breakeven";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "cn";

export const metadata: Metadata = { title: "Publicidade" };

const TABS = [
    { key: "visao", label: "Visão geral" },
    { key: "anuncios", label: "Anúncios" },
    { key: "plano", label: "Plano de ajustes" },
    { key: "historico", label: "Histórico" },
    { key: "ajustes", label: "Registro de ajustes" },
    { key: "importar", label: "Importar" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function AdsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const params = await searchParams;
    const one = (name: string) => (typeof params[name] === "string" ? (params[name] as string) : "");
    const tab: TabKey = TABS.some((item) => item.key === one("tab")) ? (one("tab") as TabKey) : "visao";
    const config = await requireApiConfig();
    const [overview, imports] = await Promise.all([settle(getAdsOverview(config)), settle(getAdsImports(config))]);

    const header = (
        <PageHeader
            title="Publicidade"
            description={
                overview && !overview.empty && overview.lastCompleteDay
                    ? `Mercado Ads · dados importados até ${longDay(overview.lastCompleteDay)} (último dia completo) · a missão é reduzir a dependência do Ads sem perder faturamento nem margem.`
                    : "Mercado Ads: investimento, ROAS contra o equilíbrio, TACOS e plano de ajustes."
            }
            actions={
                <Link href="/ads?tab=importar">
                    <Button variant="outline" size="sm">
                        <FileSpreadsheet aria-hidden className="size-4" /> Importar planilha
                    </Button>
                </Link>
            }
        />
    );

    const tabs = (
        <nav aria-label="Seções de Publicidade" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map((item) => (
                <Link
                    key={item.key}
                    href={`/ads?tab=${item.key}`}
                    aria-current={tab === item.key ? "page" : undefined}
                    className={cn(
                        "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                        tab === item.key ? "border-brand-blue text-brand-blue" : "border-transparent text-ink-2 hover:text-ink",
                    )}
                >
                    {item.label}
                    {item.key === "plano" && overview && overview.plan.length > 0 ? (
                        <span className="tabular ml-1.5 rounded-full bg-danger-soft px-1.5 py-0.5 text-xs text-danger">{overview.plan.length}</span>
                    ) : null}
                </Link>
            ))}
        </nav>
    );

    // Importar não depende de haver dados.
    if (tab === "importar") {
        return (
            <>
                {header}
                {tabs}
                <AdsImport imports={imports ?? []} />
            </>
        );
    }

    if (!overview) {
        return (
            <>
                {header}
                <EmptyState icon={Megaphone} title="Não foi possível carregar a Publicidade" description="A API não respondeu. Nada foi alterado. Tente de novo em instantes." />
            </>
        );
    }
    if (overview.empty) {
        return (
            <>
                {header}
                {tabs}
                <EmptyState
                    icon={Megaphone}
                    title="Ainda não há histórico de Publicidade"
                    description="Importe a planilha de acompanhamento para trazer o histórico diário e o registro de ajustes. A partir daí o sistema calcula TACOS, ROAS contra o equilíbrio e o plano de ajustes."
                    action={
                        <Link href="/ads?tab=importar">
                            <Button>Importar a planilha</Button>
                        </Link>
                    }
                />
            </>
        );
    }

    let body: React.ReactNode;
    if (tab === "visao") {
        const top = overview.ads.flatMap((ad) => ad.signals.filter((signal) => signal.severity === "critical").map((signal) => ({ ad, signal }))).slice(0, 4);
        body = (
            <div className="space-y-6">
                <AdsKpis overview={overview} />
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
                                    <span><strong className="text-ink">{ad.adKey}:</strong> <span className="text-ink-2">{signal.text}</span></span>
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
                <AdsCharts series={overview.series} />
                <RoasVsBreakeven ads={overview.ads} />
                <section>
                    <h2 className="mb-3 text-[0.9375rem] font-semibold text-ink">Prioridades do plano</h2>
                    <AdsPlan plan={overview.plan} limit={5} />
                </section>
            </div>
        );
    } else if (tab === "anuncios") {
        body = <AdsTable ads={overview.ads} />;
    } else if (tab === "plano") {
        body = (
            <div className="space-y-4">
                <p className="text-sm text-ink-2">Sugestões numeradas, com o número que as sustenta. O sistema não aplica nada: cada mudança em Publicidade precisa da sua aprovação.</p>
                <AdsPlan plan={overview.plan} />
            </div>
        );
    } else if (tab === "historico") {
        const range = overview.range!;
        const from = /^\d{4}-\d{2}-\d{2}$/.test(one("from")) ? one("from") : range.from;
        const to = /^\d{4}-\d{2}-\d{2}$/.test(one("to")) ? one("to") : range.to;
        const daily = await settle(getAdsDaily(config, { from, to }));
        if (!daily) {
            // Falha ao buscar NÃO pode parecer "nenhuma linha neste filtro".
            body = <EmptyState icon={Megaphone} title="Não foi possível carregar o histórico" description="A API não respondeu. Nada foi alterado. Atualize a página em instantes." />;
        } else {
            const adKeys = [...new Set(daily.rows.map((row) => row.adKey))].sort();
            body = <AdsHistory rows={daily.rows} adKeys={adKeys} filters={{ from, to, ad: one("ad") }} />;
        }
    } else {
        const adjustments = await settle(getAdsAdjustments(config));
        body = adjustments ? (
            <AdsAdjustments adjustments={adjustments} />
        ) : (
            <EmptyState icon={Megaphone} title="Não foi possível carregar o registro de ajustes" description="A API não respondeu. Nada foi alterado. Atualize a página em instantes." />
        );
    }

    return (
        <>
            {header}
            {tabs}
            {body}
        </>
    );
}
