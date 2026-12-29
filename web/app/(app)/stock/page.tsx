import type { Metadata } from "next";
import { AlertTriangle, Boxes, PackageX, Package } from "lucide-react";
import { getKitComponents, getProducts, getStockMovements } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { requireApiConfig, settle, withSession } from "@/lib/server/api";
import { StockTable } from "@/components/stock/stock-table";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Estoque" };

const KIND: Record<string, { label: string; tone: BadgeTone }> = {
    entrada: { label: "Entrada", tone: "success" },
    ajuste: { label: "Ajuste", tone: "neutral" },
    separacao: { label: "Separação", tone: "info" },
    estorno: { label: "Estorno", tone: "warning" },
};

export default async function StockPage() {
    const config = await requireApiConfig();
    const [products, components, movements] = await Promise.all([
        withSession((c) => getProducts(c)),
        settle(getKitComponents(config)),
        settle(getStockMovements(config, { limit: 30 })),
    ]);
    const kits = new Set((components ?? []).map((component) => component.kitSku));
    const physical = products.filter((product) => !kits.has(product.sku));
    const units = physical.reduce((total, product) => total + Math.max(0, product.stockQty), 0);
    const low = physical.filter((product) => product.stockQty > 0 && product.minStock !== null && product.stockQty <= product.minStock).length;
    const zero = physical.filter((product) => product.stockQty <= 0).length;

    return (
        <>
            <PageHeader
                title="Estoque"
                description="Saldo por SKU no galpão. Entradas e contagens aqui; a baixa acontece sozinha na separação dos pedidos."
            />
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Produtos físicos" value={physical.length} icon={Package} tone="info" context={`${kits.size} kit(s) cadastrados`} />
                <MetricCard label="Unidades em estoque" value={units.toLocaleString("pt-BR")} icon={Boxes} tone="brand" context="somando todos os SKUs" />
                <MetricCard label="Abaixo do mínimo" value={low} icon={AlertTriangle} tone="warning" context="hora de repor" />
                <MetricCard label="Zerados" value={zero} icon={PackageX} tone="warning" context="sem saldo no sistema" />
            </div>

            <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem]">
                <StockTable products={products} components={components ?? []} />
                <section className="rounded-xl border border-line bg-surface shadow-card">
                    <h2 className="border-b border-line px-5 py-4 text-[0.9375rem] font-semibold text-ink">Últimas movimentações</h2>
                    {(movements ?? []).length === 0 ? (
                        <p className="px-5 py-6 text-sm text-ink-2">Nenhuma movimentação ainda.</p>
                    ) : (
                        <ul className="divide-y divide-line">
                            {(movements ?? []).map((movement) => (
                                <li key={movement.id} className="px-5 py-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-xs font-medium text-ink">{movement.sku}</span>
                                        <span className={`tabular text-sm font-semibold ${movement.quantity < 0 ? "text-danger" : "text-success"}`}>
                                            {movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}
                                        </span>
                                    </div>
                                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-3">
                                        <Badge tone={KIND[movement.kind]?.tone ?? "neutral"}>{KIND[movement.kind]?.label ?? movement.kind}</Badge>
                                        <span className="tabular">saldo {movement.balanceAfter} · {formatDateTime(movement.createdAt)}</span>
                                    </div>
                                    {movement.note || movement.reference ? (
                                        <p className="mt-1 line-clamp-1 text-xs text-ink-2">{movement.note ?? `Pedido ${movement.reference}`}</p>
                                    ) : null}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}
