"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, SearchX } from "lucide-react";
import type { CurrentMargin } from "@/lib/api-client";
import { formatBrl } from "@/lib/format";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "cn";
import { ListingThumb } from "./listing-thumb";
import { MarginIndicator } from "./margin-indicator";

export interface ListingRow {
    mlb: string;
    title: string;
    thumbnail: string | null;
    /** Cents. */
    price: number;
    availableQuantity: number;
    permalink: string;
    margin: CurrentMargin | null;
    scenarioNames: string[];
}

type Filter = "all" | "ready" | "missing" | "monitored";

const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "Todos" },
    { key: "ready", label: "Prontos" },
    { key: "missing", label: "Sem custo" },
    { key: "monitored", label: "Em cenário" },
];

function matches(row: ListingRow, filter: Filter): boolean {
    switch (filter) {
        case "all":
            return true;
        case "ready":
            return row.margin?.status === "computed";
        case "missing":
            return row.margin?.status === "product_cost_missing";
        case "monitored":
            return row.scenarioNames.length > 0;
    }
}

function ScenarioCell({ names }: { names: string[] }) {
    if (names.length === 0) {
        return <span className="text-xs text-ink-3">Fora de cenários</span>;
    }
    return (
        <div className="flex flex-wrap gap-1">
            {names.slice(0, 2).map((name) => (
                <Badge key={name} tone="info">
                    {name}
                </Badge>
            ))}
            {names.length > 2 ? <Badge>+{names.length - 2}</Badge> : null}
        </div>
    );
}

export function ListingsTable({ rows }: { rows: ListingRow[] }) {
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return rows.filter(
            (row) => matches(row, filter) && (q === "" || row.title.toLowerCase().includes(q) || row.mlb.toLowerCase().includes(q)),
        );
    }, [rows, query, filter]);

    return (
        <div className="rounded-xl border border-line bg-surface shadow-card">
            <div className="flex flex-col gap-3 border-b border-line px-5 py-4 md:flex-row md:items-center md:justify-between">
                <SearchInput
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar por título ou MLB nesta página…"
                    aria-label="Buscar anúncios"
                    className="md:max-w-sm"
                />
                <div role="tablist" aria-label="Filtrar anúncios" className="flex gap-1 overflow-x-auto rounded-lg bg-surface-muted p-1">
                    {FILTERS.map((item) => {
                        const count = rows.filter((row) => matches(row, item.key)).length;
                        const selected = filter === item.key;
                        return (
                            <button
                                key={item.key}
                                role="tab"
                                aria-selected={selected}
                                onClick={() => setFilter(item.key)}
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors",
                                    selected ? "bg-surface text-ink shadow-card" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {item.label} <span className="tabular text-ink-3">{count}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {visible.length === 0 ? (
                <EmptyState icon={SearchX} title="Nenhum anúncio encontrado" description="Ajuste a busca ou o filtro." />
            ) : (
                <>
                    {/* Desktop / tablet: table */}
                    <div className="hidden md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Anúncio</TableHead>
                                    <TableHead className="text-right">Preço</TableHead>
                                    <TableHead className="text-right">Estoque</TableHead>
                                    <TableHead>Margem atual</TableHead>
                                    <TableHead className="hidden xl:table-cell">Cenário</TableHead>
                                    <TableHead>
                                        <span className="sr-only">Ações</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {visible.map((row) => (
                                    <TableRow key={row.mlb}>
                                        <TableCell className="max-w-md">
                                            <div className="flex items-center gap-3">
                                                <ListingThumb src={row.thumbnail} alt="" />
                                                <div className="min-w-0">
                                                    <Link
                                                        href={`/ml-items/${row.mlb}`}
                                                        className="line-clamp-2 text-sm font-medium text-ink hover:text-brand-blue"
                                                    >
                                                        {row.title}
                                                    </Link>
                                                    <span className="font-mono text-xs text-ink-3">{row.mlb}</span>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="tabular text-right font-medium whitespace-nowrap">{formatBrl(row.price)}</TableCell>
                                        <TableCell className="tabular text-right text-ink-2">{row.availableQuantity}</TableCell>
                                        <TableCell>
                                            <MarginIndicator margin={row.margin} />
                                        </TableCell>
                                        <TableCell className="hidden xl:table-cell">
                                            <ScenarioCell names={row.scenarioNames} />
                                        </TableCell>
                                        <TableCell className="text-right whitespace-nowrap">
                                            <div className="flex items-center justify-end gap-1">
                                                <a
                                                    href={row.permalink}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    aria-label={`Ver ${row.mlb} no Mercado Livre`}
                                                    className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
                                                >
                                                    <ExternalLink aria-hidden />
                                                </a>
                                                <Link href={`/ml-items/${row.mlb}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                                                    Abrir detalhes
                                                </Link>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    {/* Mobile: cards */}
                    <ul className="divide-y divide-line md:hidden">
                        {visible.map((row) => (
                            <li key={row.mlb}>
                                <Link href={`/ml-items/${row.mlb}`} className="flex gap-3 px-4 py-4 hover:bg-surface-muted/70">
                                    <ListingThumb src={row.thumbnail} alt="" />
                                    <div className="min-w-0 flex-1 space-y-2">
                                        <div>
                                            <p className="line-clamp-2 text-sm font-medium text-ink">{row.title}</p>
                                            <p className="font-mono text-xs text-ink-3">{row.mlb}</p>
                                        </div>
                                        <div className="flex items-end justify-between gap-2">
                                            <MarginIndicator margin={row.margin} />
                                            <span className="tabular text-sm font-semibold text-ink">{formatBrl(row.price)}</span>
                                        </div>
                                    </div>
                                    <ArrowRight aria-hidden className="mt-1 size-4 shrink-0 text-ink-3" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </div>
    );
}
