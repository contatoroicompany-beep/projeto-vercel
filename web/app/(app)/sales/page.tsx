import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CircleDollarSign, Percent, ShoppingCart, TrendingDown } from "lucide-react";
import { connectedAccounts, getMlAccountStatus, getSalesProfit, getSalesStatus } from "@/lib/api-client";
import { formatBrl, formatPct } from "@/lib/format";
import { PERIOD_PRESETS, resolvePeriod } from "@/lib/period";
import { requireApiConfig, settle, withSession } from "@/lib/server/api";
import { SalesProfitTable } from "@/components/sales/sales-profit-table";
import { SalesSyncCard } from "@/components/sales/sales-sync-card";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { cn } from "cn";

export const metadata: Metadata = { title: "Vendas" };

type SearchParams = { [key: string]: string | string[] | undefined };
const FILTERS = [
    { key: "all", label: "Todas" },
    { key: "loss", label: "Com prejuízo" },
    { key: "incomplete", label: "Sem lucro calculado" },
] as const;

function one(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export default async function SalesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const period = resolvePeriod(one(params.period));
    const filter = FILTERS.find((item) => item.key === one(params.filter))?.key ?? "all";
    const page = Math.max(1, Number(one(params.page)) || 1);
    const config = await requireApiConfig();
    const [report, salesStatus, accountStatus] = await Promise.all([
        withSession((c) => getSalesProfit(c, { from: period.from, to: period.to, filter, page })),
        settle(getSalesStatus(config)),
        settle(getMlAccountStatus(config)),
    ]);
    // With several ML accounts, each sale shows which one it came through.
    const accounts = accountStatus ? connectedAccounts(accountStatus) : [];
    const accountNames = accounts.length > 1 ? Object.fromEntries(accounts.map((a) => [a.mlUserId, a.nickname ?? a.mlUserId])) : null;
    const { summary } = report;
    const href = (changes: Record<string, string>) =>
        `/sales?${new URLSearchParams({ period: period.key, filter, ...changes }).toString()}`;
    const lastPage = Math.max(1, Math.ceil(report.total / report.pageSize));

    return (
        <>
            <PageHeader
                title="Vendas"
                description="O lucro real de cada venda: preço − comissão − frete − imposto − custo do produto."
                actions={
                    <div role="tablist" aria-label="Período" className="flex gap-1 rounded-lg bg-surface p-1 shadow-card ring-1 ring-line">
                        {[...PERIOD_PRESETS, { key: "month" as const, label: "Mês atual" }].map((preset) => (
                            <Link
                                key={preset.key}
                                href={href({ period: preset.key, page: "1" })}
                                aria-selected={period.key === preset.key}
                                role="tab"
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap",
                                    period.key === preset.key ? "bg-brand-blue-soft text-brand-blue" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {preset.label}
                            </Link>
                        ))}
                    </div>
                }
            />

            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                    label="Faturamento"
                    value={formatBrl(summary.revenue)}
                    icon={ShoppingCart}
                    tone="info"
                    context={`${summary.orders} pedidos · ${summary.units} unidades`}
                />
                <MetricCard
                    label="Lucro"
                    value={formatBrl(summary.profit)}
                    icon={CircleDollarSign}
                    tone="success"
                    context={summary.incomplete > 0 ? `sem contar ${summary.incomplete} venda(s) sem lucro calculado` : "de todas as vendas do período"}
                />
                <MetricCard
                    label="Margem"
                    value={summary.marginPct !== null ? formatPct(summary.marginPct) : "—"}
                    icon={Percent}
                    tone="brand"
                    context={`comissões ${formatBrl(summary.fee)} · fretes ${formatBrl(summary.freight)}`}
                />
                <MetricCard
                    label="Com prejuízo"
                    value={summary.lossMaking}
                    icon={TrendingDown}
                    tone="warning"
                    context="vendas que deram prejuízo"
                />
            </div>

            {summary.incomplete > 0 ? (
                <p className="mb-4 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-4 py-2.5 text-sm text-warning">
                    <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <span>
                        {summary.incomplete} venda(s) sem lucro calculado. Normalmente falta o custo do SKU —{" "}
                        <Link href="/products" className="font-medium underline">
                            cadastre em Produtos
                        </Link>
                        . Fretes de vendas com mais de 60 dias não são buscados um a um.
                    </span>
                </p>
            ) : null}

            <div className="rounded-xl border border-line bg-surface shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                    <div role="tablist" aria-label="Filtrar vendas" className="flex gap-1 overflow-x-auto rounded-lg bg-surface-muted p-1">
                        {FILTERS.map((item) => (
                            <Link
                                key={item.key}
                                href={href({ filter: item.key, page: "1" })}
                                role="tab"
                                aria-selected={filter === item.key}
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap",
                                    filter === item.key ? "bg-surface text-ink shadow-card" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </div>
                    <span className="tabular text-xs text-ink-3">
                        {period.from.split("-").reverse().join("/")} a {period.to.split("-").reverse().join("/")}
                    </span>
                </div>
                <SalesProfitTable sales={report.sales} accountNames={accountNames} />
            </div>
            {lastPage > 1 ? (
                <div className="mt-4">
                    <Pagination
                        label={`Página ${page} de ${lastPage} · ${report.total} venda(s)`}
                        previousHref={page > 1 ? href({ page: String(page - 1) }) : null}
                        nextHref={page < lastPage ? href({ page: String(page + 1) }) : null}
                    />
                </div>
            ) : null}

            <div className="mt-6">
                <SalesSyncCard status={salesStatus} compact />
            </div>
        </>
    );
}
