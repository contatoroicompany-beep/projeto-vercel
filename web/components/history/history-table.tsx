"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, History, SearchX } from "lucide-react";
import type { ActionLogRecord } from "@/lib/api-client";
import { formatDateTime, formatPct } from "@/lib/format";
import { actionStatus, promotionTypeLabel, reasonText } from "@/lib/labels";
import { StatusBadge, type StatusKind } from "@/components/ui/badge";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DecisionExplanation } from "./decision-explanation";

const STATUS_OPTIONS: { value: StatusKind | "all"; label: string }[] = [
    { value: "all", label: "Todos os status" },
    { value: "joined", label: "Aderiu" },
    { value: "upgraded", label: "Trocou promoção" },
    { value: "review", label: "Revisão necessária" },
    { value: "skipped", label: "Ignorado" },
    { value: "failed", label: "Falhou" },
];

const PERIODS = [
    { value: "all", label: "Todo o período", days: null },
    { value: "1", label: "Últimas 24 horas", days: 1 },
    { value: "7", label: "Últimos 7 dias", days: 7 },
    { value: "30", label: "Últimos 30 dias", days: 30 },
] as const;

function MarginCell({ entry }: { entry: ActionLogRecord }) {
    const e = entry.explanation;
    if (!e || e.marginAfterPct === null) return <span className="text-ink-3">—</span>;
    const ok = e.floorMarginPct === null || e.marginAfterPct >= e.floorMarginPct;
    return (
        <div className="tabular leading-tight">
            <span className={ok ? "font-semibold text-ink" : "font-semibold text-danger"}>{formatPct(e.marginAfterPct)}</span>
            {e.floorMarginPct !== null ? <span className="block text-xs text-ink-3">piso {formatPct(e.floorMarginPct)}</span> : null}
        </div>
    );
}

function PromotionCell({ entry }: { entry: ActionLogRecord }) {
    const e = entry.explanation;
    if (!e?.promotionType) return <span className="text-ink-3">—</span>;
    return (
        <div className="leading-tight">
            <span className="text-sm text-ink">{promotionTypeLabel(e.promotionType)}</span>
            {e.discountPct !== null ? <span className="tabular block text-xs text-ink-2">{formatPct(e.discountPct)} OFF</span> : null}
        </div>
    );
}

export function HistoryTable({
    entries,
    scenarioNames,
    initialStatus,
    initialMlb,
    hideFilters = false,
}: {
    entries: ActionLogRecord[];
    scenarioNames: Record<string, string>;
    initialStatus?: string;
    initialMlb?: string;
    hideFilters?: boolean;
}) {
    const [status, setStatus] = useState<string>(
        STATUS_OPTIONS.some((option) => option.value === initialStatus) ? initialStatus! : "all",
    );
    const [period, setPeriod] = useState<string>("all");
    const [scenario, setScenario] = useState<string>("all");
    const [query, setQuery] = useState(initialMlb ?? "");
    const [open, setOpen] = useState<ActionLogRecord | null>(null);
    // Period windows are relative to when the page was opened, not re-evaluated every render.
    const [openedAt] = useState(() => Date.now());

    const filtered = useMemo(() => {
        const days = PERIODS.find((item) => item.value === period)?.days ?? null;
        const since = days === null ? null : openedAt - days * 24 * 60 * 60 * 1000;
        const q = query.trim().toUpperCase();
        return entries.filter(
            (entry) =>
                (status === "all" || actionStatus(entry.action) === status) &&
                (scenario === "all" || entry.scenarioId === scenario) &&
                (since === null || new Date(entry.createdAt).getTime() >= since) &&
                (q === "" || entry.mlb.includes(q)),
        );
    }, [entries, status, period, scenario, query, openedAt]);

    if (entries.length === 0) {
        return (
            <div className="rounded-xl border border-line bg-surface shadow-card">
                <EmptyState
                    icon={History}
                    title="Nenhuma automação registrada"
                    description="Cada decisão da automação fica registrada aqui, com o motivo e os números usados."
                />
            </div>
        );
    }

    return (
        <div className="rounded-xl border border-line bg-surface shadow-card">
            {hideFilters ? null : (
                <div className="grid grid-cols-1 gap-3 border-b border-line px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Select aria-label="Período" value={period} onChange={(event) => setPeriod(event.target.value)}>
                        {PERIODS.map((item) => (
                            <option key={item.value} value={item.value}>
                                {item.label}
                            </option>
                        ))}
                    </Select>
                    <Select aria-label="Cenário" value={scenario} onChange={(event) => setScenario(event.target.value)}>
                        <option value="all">Todos os cenários</option>
                        {Object.entries(scenarioNames).map(([id, name]) => (
                            <option key={id} value={id}>
                                {name}
                            </option>
                        ))}
                    </Select>
                    <Select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
                        {STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </Select>
                    <SearchInput
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Anúncio (MLB)…"
                        aria-label="Filtrar por anúncio"
                    />
                </div>
            )}

            {filtered.length === 0 ? (
                <EmptyState icon={SearchX} title="Nenhum registro com esses filtros" />
            ) : (
                <>
                    <div className="hidden lg:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Data</TableHead>
                                    <TableHead>Anúncio</TableHead>
                                    <TableHead>Resultado</TableHead>
                                    <TableHead>Promoção</TableHead>
                                    <TableHead>Margem final</TableHead>
                                    <TableHead>Motivo</TableHead>
                                    <TableHead>
                                        <span className="sr-only">Detalhes</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.map((entry) => (
                                    <TableRow key={entry.id} className="cursor-pointer" onClick={() => setOpen(entry)}>
                                        <TableCell className="tabular text-sm whitespace-nowrap text-ink-2">{formatDateTime(entry.createdAt)}</TableCell>
                                        <TableCell>
                                            <Link
                                                href={`/ml-items/${entry.mlb}`}
                                                onClick={(event) => event.stopPropagation()}
                                                className="font-mono text-xs font-medium text-brand-blue hover:underline"
                                            >
                                                {entry.mlb}
                                            </Link>
                                            {entry.scenarioId && scenarioNames[entry.scenarioId] ? (
                                                <span className="block text-xs text-ink-3">{scenarioNames[entry.scenarioId]}</span>
                                            ) : null}
                                        </TableCell>
                                        <TableCell>
                                            <StatusBadge status={actionStatus(entry.action)} />
                                        </TableCell>
                                        <TableCell>
                                            <PromotionCell entry={entry} />
                                        </TableCell>
                                        <TableCell>
                                            <MarginCell entry={entry} />
                                        </TableCell>
                                        <TableCell className="max-w-xs">
                                            <span className="line-clamp-2 text-sm text-ink-2">{reasonText(entry)}</span>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <button
                                                type="button"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    setOpen(entry);
                                                }}
                                                aria-label={`Ver detalhes da decisão sobre ${entry.mlb}`}
                                                className="rounded-lg p-1.5 text-ink-3 hover:bg-surface-muted hover:text-ink"
                                            >
                                                <ChevronRight aria-hidden className="size-4" />
                                            </button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <ul className="divide-y divide-line lg:hidden">
                        {filtered.map((entry) => (
                            <li key={entry.id}>
                                <button type="button" onClick={() => setOpen(entry)} className="flex w-full items-start gap-3 px-4 py-4 text-left hover:bg-surface-muted/70">
                                    <div className="min-w-0 flex-1 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <StatusBadge status={actionStatus(entry.action)} />
                                            <span className="tabular text-xs text-ink-3">{formatDateTime(entry.createdAt)}</span>
                                        </div>
                                        <p className="font-mono text-xs font-medium text-ink">{entry.mlb}</p>
                                        <p className="line-clamp-2 text-sm text-ink-2">{reasonText(entry)}</p>
                                    </div>
                                    <ChevronRight aria-hidden className="mt-1 size-4 shrink-0 text-ink-3" />
                                </button>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            <Drawer open={open !== null} onOpenChange={(next) => !next && setOpen(null)} title="Detalhes da decisão">
                {open ? (
                    <DecisionExplanation entry={open} scenarioName={open.scenarioId ? (scenarioNames[open.scenarioId] ?? null) : null} />
                ) : null}
            </Drawer>
        </div>
    );
}
