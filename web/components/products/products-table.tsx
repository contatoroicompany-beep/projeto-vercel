"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DownloadCloud, Loader2, Package, Pencil, Plus, SearchX } from "lucide-react";
import type { Product } from "@/lib/api-client";
import { formatBrl, formatPct } from "@/lib/format";
import { syncFromSalesAction } from "@/app/(app)/products/actions";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { cn } from "cn";
import { ProductDrawer } from "./product-drawer";
import { KitReview } from "./kit-review";
import { ProductImport } from "./product-import";

type Filter = "all" | "missing" | "ok" | "kits" | "low";

const FILTERS: { key: Filter; label: string; test: (product: Product) => boolean }[] = [
    { key: "all", label: "Todos", test: () => true },
    { key: "missing", label: "Sem custo", test: (product) => product.effectiveCost === null },
    { key: "ok", label: "Com custo", test: (product) => product.effectiveCost !== null },
    { key: "kits", label: "Kits", test: (product) => product.components.length > 0 },
    { key: "low", label: "Estoque baixo", test: (product) => product.minStock !== null && product.stockQty <= product.minStock },
];

export function ProductsTable({ products }: { products: Product[] }) {
    const router = useRouter();
    const toast = useToast();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [editing, setEditing] = useState<Product | "new" | null>(null);
    const [syncing, startSync] = useTransition();

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        const test = FILTERS.find((item) => item.key === filter)!.test;
        return products.filter(
            (product) => test(product) && (q === "" || product.sku.toLowerCase().includes(q) || (product.name ?? "").toLowerCase().includes(q)),
        );
    }, [products, query, filter]);

    function syncFromSales() {
        startSync(async () => {
            const result = await syncFromSalesAction();
            if (!result.ok) {
                toast("Não foi possível buscar os SKUs das vendas.", "warning");
                return;
            }
            toast(
                result.added > 0
                    ? `${result.added} SKU(s) novo(s) das vendas${result.kitsLinked > 0 ? `, ${result.kitsLinked} kit(s) ligado(s) à unidade` : ""}.`
                    : "Todos os SKUs vendidos já estão no catálogo.",
                "success",
            );
            router.refresh();
        });
    }

    return (
        <>
            <div className="mb-4 flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={syncFromSales} disabled={syncing}>
                    {syncing ? <Loader2 aria-hidden className="animate-spin" /> : <DownloadCloud aria-hidden />}
                    Puxar SKUs das vendas
                </Button>
                <KitReview />
                <ProductImport />
                <Button onClick={() => setEditing("new")}>
                    <Plus aria-hidden />
                    Novo produto
                </Button>
            </div>

            <div className="rounded-xl border border-line bg-surface shadow-card">
                <div className="flex flex-col gap-3 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                    <SearchInput
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Buscar por SKU ou nome…"
                        aria-label="Buscar produtos"
                        className="lg:max-w-sm"
                    />
                    <div role="tablist" aria-label="Filtrar produtos" className="flex gap-1 overflow-x-auto rounded-lg bg-surface-muted p-1">
                        {FILTERS.map((item) => (
                            <button
                                key={item.key}
                                role="tab"
                                aria-selected={filter === item.key}
                                onClick={() => setFilter(item.key)}
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors",
                                    filter === item.key ? "bg-surface text-ink shadow-card" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {item.label} <span className="tabular text-ink-3">{products.filter(item.test).length}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {products.length === 0 ? (
                    <EmptyState
                        icon={Package}
                        title="Nenhum produto cadastrado"
                        description="Puxe os SKUs das suas vendas ou importe a lista do Mercado Turbo para começar."
                    />
                ) : visible.length === 0 ? (
                    <EmptyState icon={SearchX} title="Nada por aqui" description="Ajuste a busca ou o filtro." />
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Produto</TableHead>
                                <TableHead className="text-right">Custo</TableHead>
                                <TableHead className="text-right">Imposto</TableHead>
                                <TableHead className="text-right">Estoque</TableHead>
                                <TableHead className="hidden md:table-cell">Local</TableHead>
                                <TableHead>
                                    <span className="sr-only">Ações</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {visible.map((product) => {
                                const low = product.minStock !== null && product.stockQty <= product.minStock;
                                return (
                                    <TableRow key={product.sku} className={product.effectiveCost === null ? "bg-warning-soft/30" : undefined}>
                                        <TableCell className="max-w-md">
                                            <p className="font-mono text-xs font-medium text-ink">{product.sku}</p>
                                            <p className="line-clamp-1 text-sm text-ink-2">{product.name ?? "—"}</p>
                                        </TableCell>
                                        <TableCell className="tabular text-right">
                                            {product.effectiveCost !== null ? formatBrl(product.effectiveCost) : <StatusBadge status="incomplete" label="Sem custo" />}
                                            {product.components.length > 0 ? (
                                                <span className="block text-xs text-ink-3">
                                                    kit: {product.components.map((part) => `${part.quantity} × ${part.sku}`).join(" + ")}
                                                    {product.cost !== null ? " · custo próprio" : ""}
                                                </span>
                                            ) : null}
                                        </TableCell>
                                        <TableCell className="tabular text-right text-sm text-ink-2">
                                            {product.taxRate !== null ? formatPct(product.taxRate) : "—"}
                                        </TableCell>
                                        <TableCell className="tabular text-right">
                                            <span className={low ? "font-semibold text-warning" : "text-ink"}>{product.stockQty}</span>
                                            {product.minStock !== null ? <span className="block text-xs text-ink-3">mín. {product.minStock}</span> : null}
                                        </TableCell>
                                        <TableCell className="hidden text-sm text-ink-2 md:table-cell">{product.location ?? "—"}</TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant={product.effectiveCost === null ? "secondary" : "ghost"}
                                                size="sm"
                                                onClick={() => setEditing(product)}
                                                aria-label={`Editar ${product.sku}`}
                                            >
                                                <Pencil aria-hidden />
                                                Editar
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                )}
            </div>

            <ProductDrawer
                product={editing === "new" ? null : editing}
                open={editing !== null}
                onClose={() => setEditing(null)}
            />
        </>
    );
}
