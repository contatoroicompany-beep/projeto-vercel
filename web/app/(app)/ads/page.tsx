import type { Metadata } from "next";
import Link from "next/link";
import { FileSpreadsheet, Megaphone } from "lucide-react";
import { getAdsAdjustments, getAdsDaily, getAdsImports, getAdsOverview } from "@/lib/api-client";
import { requireApiConfig, settle } from "@/lib/server/api";
import { parsePeriodParams, periodLabel, periodQuery, resolvePreset, todayInSaoPaulo } from "@/lib/ads/periods";
import { AdsAdjustments } from "@/components/ads/ads-adjustments";
import { AdsDashboard } from "@/components/ads/ads-dashboard";
import { AdsHistory } from "@/components/ads/ads-history";
import { AdsImport } from "@/components/ads/ads-import";
import { PeriodBar } from "@/components/ads/period-bar";
import { AdsPlan } from "@/components/ads/ads-plan";
import { longDay } from "@/components/ads/format";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "cn";

function addDaysIso(day: string, delta: number): string {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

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
    const period = parsePeriodParams(params, todayInSaoPaulo());
    const [overview, imports] = await Promise.all([
        settle(getAdsOverview(config, { from: period.from, to: period.to, compare: period.compare })),
        settle(getAdsImports(config)),
    ]);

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
                    href={`/ads?${periodQuery(period, { tab: item.key })}`}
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
    if (tab === "visao" || tab === "anuncios") {
        const noData = !!overview.account && overview.account.period.days === 0;
        const fallback = overview.lastCompleteDay ? { from: resolvePreset("7d", addDaysIso(overview.lastCompleteDay, 1)).from, to: overview.lastCompleteDay } : null;
        body = (
            <>
                <PeriodBar
                    period={period}
                    tab={tab}
                    compareLabel={overview.compare ? periodLabel(overview.compare.from, overview.compare.to) : null}
                    includesPartial={overview.includesPartial}
                    dataThrough={overview.range?.to ?? null}
                />
                {noData ? (
                    <div className="mb-6 rounded-xl border border-line bg-warning-soft px-5 py-4 text-sm text-warning">
                        <p className="font-semibold">Não há Publicidade importada neste período.</p>
                        <p className="mt-0.5">Os dados vão até {overview.range ? periodLabel(overview.range.to, overview.range.to) : "—"}. O Ads entra no sistema no dia seguinte, pela importação da planilha.</p>
                        {fallback ? (
                            <Link href={`/ads?${periodQuery({ preset: "custom", from: fallback.from, to: fallback.to, compare: period.compare }, { tab })}`} className="mt-2 inline-block font-medium underline">
                                Ver os últimos 7 dias com dados ({periodLabel(fallback.from, fallback.to)})
                            </Link>
                        ) : null}
                    </div>
                ) : null}
                <AdsDashboard overview={overview} view={tab} />
            </>
        );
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
