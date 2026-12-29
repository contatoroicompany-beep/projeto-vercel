import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import type { SaleProfit } from "@/lib/api-client";
import { formatBrl, formatDateTime, formatPct } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const MISSING_LABEL = { cost: "custo", freight: "frete", tax: "imposto" } as const;

function Money({ value }: { value: number | null }) {
    return <span className="tabular">{value === null ? "—" : formatBrl(value)}</span>;
}

function ProfitCell({ sale }: { sale: SaleProfit }) {
    if (sale.profit === null) {
        return (
            <Badge tone="warning">
                Falta {sale.missing.map((item) => MISSING_LABEL[item]).join(", ")}
            </Badge>
        );
    }
    const loss = sale.profit < 0;
    return (
        <div className="leading-tight">
            <span className={`tabular font-semibold ${loss ? "text-danger" : "text-success"}`}>{formatBrl(sale.profit)}</span>
            {sale.marginPct !== null ? <span className="tabular block text-xs text-ink-3">{formatPct(sale.marginPct)}</span> : null}
        </div>
    );
}

export function SalesProfitTable({ sales, accountNames = null }: { sales: SaleProfit[]; accountNames?: Record<string, string> | null }) {
    if (sales.length === 0) {
        return (
            <EmptyState
                icon={ShoppingCart}
                title="Nenhuma venda neste período"
                description="As vendas aparecem aqui depois de sincronizadas. Use “Sincronizar vendas” para atualizar."
            />
        );
    }
    return (
        <>
            <div className="hidden lg:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Data</TableHead>
                            <TableHead>Produto</TableHead>
                            <TableHead className="text-right">Qtd</TableHead>
                            <TableHead className="text-right">Venda</TableHead>
                            <TableHead className="text-right">Comissão</TableHead>
                            <TableHead className="text-right">Frete</TableHead>
                            <TableHead className="text-right">Imposto</TableHead>
                            <TableHead className="text-right">Custo</TableHead>
                            <TableHead className="text-right">Lucro</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sales.map((sale) => (
                            <TableRow key={`${sale.orderId}-${sale.mlb}`} className={sale.profit !== null && sale.profit < 0 ? "bg-danger-soft/30" : undefined}>
                                <TableCell className="tabular text-xs whitespace-nowrap text-ink-2">{formatDateTime(sale.orderedAt)}</TableCell>
                                <TableCell className="max-w-xs">
                                    <Link href={`/ml-items/${sale.mlb}`} className="line-clamp-1 text-sm font-medium text-ink hover:text-brand-blue">
                                        {sale.title ?? sale.mlb}
                                    </Link>
                                    <span className="font-mono text-xs text-ink-3">{sale.sku ?? sale.mlb}</span>
                                    {accountNames && sale.mlUserId ? (
                                        <span className="ml-2 rounded bg-surface-muted px-1.5 py-0.5 text-[0.6875rem] font-medium text-ink-2">
                                            {accountNames[sale.mlUserId] ?? sale.mlUserId}
                                        </span>
                                    ) : null}
                                </TableCell>
                                <TableCell className="tabular text-right">{sale.quantity}</TableCell>
                                <TableCell className="text-right font-medium"><Money value={sale.revenue} /></TableCell>
                                <TableCell className="text-right text-ink-2"><Money value={sale.fee} /></TableCell>
                                <TableCell className="text-right text-ink-2"><Money value={sale.freight} /></TableCell>
                                <TableCell className="text-right text-ink-2"><Money value={sale.tax} /></TableCell>
                                <TableCell className="text-right text-ink-2"><Money value={sale.cost} /></TableCell>
                                <TableCell className="text-right"><ProfitCell sale={sale} /></TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
            <ul className="divide-y divide-line lg:hidden">
                {sales.map((sale) => (
                    <li key={`${sale.orderId}-${sale.mlb}`} className="space-y-1.5 px-4 py-3.5">
                        <div className="flex items-start justify-between gap-3">
                            <p className="line-clamp-2 text-sm font-medium text-ink">{sale.title ?? sale.mlb}</p>
                            <ProfitCell sale={sale} />
                        </div>
                        <p className="tabular text-xs text-ink-2">
                            {formatDateTime(sale.orderedAt)} · {sale.quantity} un · venda {formatBrl(sale.revenue)}
                        </p>
                    </li>
                ))}
            </ul>
        </>
    );
}
