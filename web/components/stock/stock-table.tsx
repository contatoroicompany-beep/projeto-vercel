"use client";

import { useMemo, useState } from "react";
import { Boxes, MoreHorizontal, PackageMinus, PackagePlus, Puzzle, SearchX } from "lucide-react";
import type { KitComponent, Product } from "@/lib/api-client";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "cn";
import { KitModal } from "./kit-modal";
import { StockMovementModal } from "./stock-movement-modal";

type Filter = "all" | "low" | "zero" | "kits";

function stockState(product: Product, isKit: boolean): "kit" | "zero" | "low" | "ok" {
    if (isKit) return "kit";
    if (product.stockQty <= 0) return "zero";
    if (product.minStock !== null && product.stockQty <= product.minStock) return "low";
    return "ok";
}

export function StockTable({ products, components }: { products: Product[]; components: KitComponent[] }) {
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [movement, setMovement] = useState<{ product: Product; kind: "entrada" | "ajuste" } | null>(null);
    const [kit, setKit] = useState<Product | null>(null);

    const kitParts = useMemo(() => {
        const map = new Map<string, KitComponent[]>();
        for (const component of components) map.set(component.kitSku, [...(map.get(component.kitSku) ?? []), component]);
        return map;
    }, [components]);

    const filters: { key: Filter; label: string; test: (product: Product) => boolean }[] = [
        { key: "all", label: "Todos", test: () => true },
        { key: "low", label: "Abaixo do mínimo", test: (product) => stockState(product, kitParts.has(product.sku)) === "low" },
        { key: "zero", label: "Zerados", test: (product) => stockState(product, kitParts.has(product.sku)) === "zero" },
        { key: "kits", label: "Kits", test: (product) => kitParts.has(product.sku) },
    ];

    const visible = products.filter((product) => {
        const q = query.trim().toLowerCase();
        return (
            filters.find((item) => item.key === filter)!.test(product) &&
            (q === "" || product.sku.toLowerCase().includes(q) || (product.name ?? "").toLowerCase().includes(q))
        );
    });

    return (
        <div className="rounded-xl border border-line bg-surface shadow-card">
            <div className="flex flex-col gap-3 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <SearchInput
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar por SKU ou nome…"
                    aria-label="Buscar no estoque"
                    className="lg:max-w-sm"
                />
                <div role="tablist" aria-label="Filtrar estoque" className="flex gap-1 overflow-x-auto rounded-lg bg-surface-muted p-1">
                    {filters.map((item) => (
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
                <EmptyState icon={Boxes} title="Nenhum produto no catálogo" description="Cadastre ou puxe os SKUs em Produtos para controlar o estoque." />
            ) : visible.length === 0 ? (
                <EmptyState icon={SearchX} title="Nada por aqui" description="Ajuste a busca ou o filtro." />
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Produto</TableHead>
                            <TableHead className="hidden md:table-cell">Local</TableHead>
                            <TableHead className="text-right">Saldo</TableHead>
                            <TableHead className="text-right">Mínimo</TableHead>
                            <TableHead>Situação</TableHead>
                            <TableHead>
                                <span className="sr-only">Ações</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {visible.map((product) => {
                            const parts = kitParts.get(product.sku);
                            const state = stockState(product, Boolean(parts));
                            return (
                                <TableRow key={product.sku}>
                                    <TableCell className="max-w-md">
                                        <p className="font-mono text-xs font-medium text-ink">{product.sku}</p>
                                        <p className="line-clamp-1 text-sm text-ink-2">{product.name ?? "—"}</p>
                                        {parts ? (
                                            <p className="mt-0.5 text-xs text-ink-3">
                                                Kit: {parts.map((part) => `${part.quantity}× ${part.componentSku}`).join(" + ")}
                                            </p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="hidden text-sm text-ink-2 md:table-cell">{product.location ?? "—"}</TableCell>
                                    <TableCell className="tabular text-right text-base font-semibold">
                                        {parts ? <span className="text-sm font-normal text-ink-3">—</span> : product.stockQty}
                                    </TableCell>
                                    <TableCell className="tabular text-right text-ink-2">{product.minStock ?? "—"}</TableCell>
                                    <TableCell>
                                        {state === "kit" ? (
                                            <Badge tone="info">Kit (baixa nos componentes)</Badge>
                                        ) : state === "zero" ? (
                                            <StatusBadge status="failed" label="Zerado" />
                                        ) : state === "low" ? (
                                            <StatusBadge status="attention" label="Abaixo do mínimo" />
                                        ) : (
                                            <StatusBadge status="configured" label="OK" />
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right whitespace-nowrap">
                                        <div className="flex items-center justify-end gap-1">
                                            {!parts ? (
                                                <Button variant="outline" size="sm" onClick={() => setMovement({ product, kind: "entrada" })}>
                                                    <PackagePlus aria-hidden />
                                                    Entrada
                                                </Button>
                                            ) : null}
                                            <DropdownMenu
                                                trigger={
                                                    <Button variant="ghost" size="icon-sm" aria-label={`Mais ações para ${product.sku}`}>
                                                        <MoreHorizontal aria-hidden />
                                                    </Button>
                                                }
                                            >
                                                {!parts ? (
                                                    <DropdownMenuItem onClick={() => setMovement({ product, kind: "ajuste" })}>
                                                        <PackageMinus aria-hidden />
                                                        Ajuste por contagem
                                                    </DropdownMenuItem>
                                                ) : null}
                                                <DropdownMenuItem onClick={() => setKit(product)}>
                                                    <Puzzle aria-hidden />
                                                    {parts ? "Editar composição" : "Transformar em kit"}
                                                </DropdownMenuItem>
                                            </DropdownMenu>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            )}

            <StockMovementModal
                key={movement ? `${movement.product.sku}-${movement.kind}` : "none"}
                product={movement?.product ?? null}
                kind={movement?.kind ?? "entrada"}
                onClose={() => setMovement(null)}
            />
            <KitModal key={kit?.sku ?? "none"} kit={kit} components={kit ? (kitParts.get(kit.sku) ?? []) : []} catalog={products} onClose={() => setKit(null)} />
        </div>
    );
}
