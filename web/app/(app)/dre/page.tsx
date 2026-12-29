import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CircleDollarSign, Percent, TrendingUp } from "lucide-react";
import { getDre, type DreMonth } from "@/lib/api-client";
import { formatBrl, formatPct } from "@/lib/format";
import { withSession } from "@/lib/server/api";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "cn";

export const metadata: Metadata = { title: "DRE" };

type SearchParams = { [key: string]: string | string[] | undefined };
const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });

type Row = {
    label: string;
    value: (month: DreMonth) => number;
    kind: "total" | "deduction" | "subtotal" | "result";
};

const ROWS: Row[] = [
    { label: "Receita bruta de vendas", value: (m) => m.grossRevenue, kind: "total" },
    { label: "(−) Comissões Mercado Livre", value: (m) => -m.fees, kind: "deduction" },
    { label: "(−) Fretes", value: (m) => -m.freight, kind: "deduction" },
    { label: "(−) Impostos sobre venda", value: (m) => -m.taxes, kind: "deduction" },
    { label: "(=) Receita líquida", value: (m) => m.netRevenue, kind: "subtotal" },
    { label: "(−) Custo dos produtos vendidos", value: (m) => -m.cogs, kind: "deduction" },
    { label: "(=) Margem de contribuição", value: (m) => m.contributionMargin, kind: "subtotal" },
    { label: "(−) Despesas operacionais", value: (m) => -m.expenses, kind: "deduction" },
    { label: "(=) Resultado operacional", value: (m) => m.operatingResult, kind: "result" },
];

function Cell({ value, kind }: { value: number; kind: Row["kind"] }) {
    return (
        <td
            className={cn(
                "tabular px-4 py-2.5 text-right whitespace-nowrap",
                kind === "deduction" && "text-ink-2",
                (kind === "subtotal" || kind === "total") && "font-semibold text-ink",
                kind === "result" && (value < 0 ? "font-bold text-danger" : "font-bold text-success"),
            )}
        >
            {formatBrl(value)}
        </td>
    );
}

export default async function DrePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const requested = Number(Array.isArray(params.months) ? params.months[0] : params.months);
    const count = [3, 6, 12].includes(requested) ? requested : 6;
    const months = await withSession((config) => getDre(config, count));
    const current = months[months.length - 1];
    const sum = (pick: (month: DreMonth) => number) => months.reduce((total, month) => total + pick(month), 0);
    const totalRevenue = sum((m) => m.grossRevenue);
    const totalResult = sum((m) => m.operatingResult);
    const gaps = months.filter((month) => month.gaps.salesWithoutCost > 0 || month.gaps.salesWithoutFreight > 0);
    const categories = [...new Set(months.flatMap((month) => month.expensesByCategory.map((entry) => entry.category)))];

    return (
        <>
            <PageHeader
                title="DRE"
                description="Demonstrativo de resultado por mês: vendas do Mercado Livre, custos dos produtos e despesas operacionais."
                actions={
                    <div role="tablist" aria-label="Meses" className="flex gap-1 rounded-lg bg-surface p-1 shadow-card ring-1 ring-line">
                        {[3, 6, 12].map((option) => (
                            <Link
                                key={option}
                                href={`/dre?months=${option}`}
                                role="tab"
                                aria-selected={count === option}
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium",
                                    count === option ? "bg-brand-blue-soft text-brand-blue" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {option} meses
                            </Link>
                        ))}
                    </div>
                }
            />

            {current ? (
                <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <MetricCard label="Faturamento do mês" value={formatBrl(current.grossRevenue)} icon={TrendingUp} tone="info" context={`${count} meses: ${formatBrl(totalRevenue)}`} />
                    <MetricCard
                        label="Resultado do mês"
                        value={formatBrl(current.operatingResult)}
                        icon={CircleDollarSign}
                        tone={current.operatingResult < 0 ? "warning" : "success"}
                        context={`${count} meses: ${formatBrl(totalResult)}`}
                    />
                    <MetricCard
                        label="Margem de contribuição"
                        value={current.grossRevenue > 0 ? formatPct(current.contributionMargin / current.grossRevenue) : "—"}
                        icon={Percent}
                        tone="brand"
                        context="do faturamento do mês"
                    />
                </div>
            ) : null}

            {gaps.length > 0 ? (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning">
                    <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <div>
                        <p className="font-medium">Alguns meses estão incompletos:</p>
                        <ul className="mt-1 list-disc pl-5">
                            {gaps.map((month) => (
                                <li key={month.month}>
                                    {MONTH.format(new Date(`${month.month}T00:00:00Z`))}:{" "}
                                    {month.gaps.salesWithoutCost > 0
                                        ? `${month.gaps.salesWithoutCost} venda(s) sem custo (${formatBrl(month.gaps.revenueWithoutCost)} de receita fora do CMV)`
                                        : ""}
                                    {month.gaps.salesWithoutCost > 0 && month.gaps.salesWithoutFreight > 0 ? "; " : ""}
                                    {month.gaps.salesWithoutFreight > 0 ? `${month.gaps.salesWithoutFreight} venda(s) sem frete conhecido` : ""}
                                </li>
                            ))}
                        </ul>
                        <p className="mt-1">
                            Cadastre os custos em{" "}
                            <Link href="/products" className="font-medium underline">
                                Produtos
                            </Link>
                            . O frete é buscado venda a venda nos últimos 60 dias.
                        </p>
                    </div>
                </div>
            ) : null}

            <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-surface-muted">
                            <tr className="border-b border-line">
                                <th className="sticky left-0 bg-surface-muted px-5 py-3 text-left text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">Conta</th>
                                {months.map((month) => (
                                    <th key={month.month} className="px-4 py-3 text-right text-[0.6875rem] font-semibold tracking-wider whitespace-nowrap text-ink-3 uppercase">
                                        {MONTH.format(new Date(`${month.month}T00:00:00Z`))}
                                    </th>
                                ))}
                                <th className="px-4 py-3 text-right text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {ROWS.map((row) => (
                                <tr
                                    key={row.label}
                                    className={cn("border-b border-line", (row.kind === "subtotal" || row.kind === "result") && "bg-surface-muted/60")}
                                >
                                    <th
                                        scope="row"
                                        className={cn(
                                            "sticky left-0 px-5 py-2.5 text-left font-normal whitespace-nowrap",
                                            row.kind === "deduction" ? "bg-surface pl-8 text-ink-2" : "bg-surface-muted/60 font-semibold text-ink",
                                            row.kind === "total" && "bg-surface",
                                        )}
                                    >
                                        {row.label}
                                    </th>
                                    {months.map((month) => (
                                        <Cell key={month.month} value={row.value(month)} kind={row.kind} />
                                    ))}
                                    <Cell value={sum(row.value)} kind={row.kind} />
                                </tr>
                            ))}
                            {categories.map((category) => (
                                <tr key={category} className="border-b border-line/60 text-xs">
                                    <th scope="row" className="sticky left-0 bg-surface py-1.5 pr-5 pl-12 text-left font-normal text-ink-3">
                                        {category}
                                    </th>
                                    {months.map((month) => (
                                        <td key={month.month} className="tabular px-4 py-1.5 text-right text-ink-3">
                                            {formatBrl(-(month.expensesByCategory.find((entry) => entry.category === category)?.amount ?? 0))}
                                        </td>
                                    ))}
                                    <td className="tabular px-4 py-1.5 text-right text-ink-3">
                                        {formatBrl(-sum((month) => month.expensesByCategory.find((entry) => entry.category === category)?.amount ?? 0))}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="mt-6 overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
                    <div>
                        <h2 className="text-[0.9375rem] font-semibold text-ink">Caixa no Mercado Pago</h2>
                        <p className="text-sm text-ink-2">Visão de caixa do extrato importado, para conferir com o DRE (que é por data da venda).</p>
                    </div>
                    <Link href="/expenses" className="text-sm font-medium text-brand-blue hover:underline">
                        Importar extrato →
                    </Link>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <tbody>
                            {[
                                { label: "Entradas liberadas", pick: (m: DreMonth) => m.mercadoPago?.credits ?? null },
                                { label: "Saídas e tarifas", pick: (m: DreMonth) => m.mercadoPago?.debits ?? null },
                            ].map((row) => (
                                <tr key={row.label} className="border-b border-line last:border-0">
                                    <th scope="row" className="sticky left-0 bg-surface px-5 py-2.5 text-left font-normal whitespace-nowrap text-ink-2">
                                        {row.label}
                                    </th>
                                    {months.map((month) => {
                                        const value = row.pick(month);
                                        return (
                                            <td key={month.month} className="tabular px-4 py-2.5 text-right whitespace-nowrap text-ink">
                                                {value === null ? <span className="text-ink-3">sem extrato</span> : formatBrl(value)}
                                            </td>
                                        );
                                    })}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </>
    );
}
