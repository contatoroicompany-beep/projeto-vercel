import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Minus, Radar, ScanSearch, XCircle } from "lucide-react";
import {
    getActionLog,
    getAllScenarios,
    getMlAccountStatus,
    getSweepRuns,
    type SweepRunSummary,
} from "@/lib/api-client";
import { formatDateTime, formatRelative } from "@/lib/format";
import { requireApiConfig, settle } from "@/lib/server/api";
import { AutomationCenter } from "@/components/dashboard/automation-center";
import { HistoryTable } from "@/components/history/history-table";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "cn";

export const metadata: Metadata = { title: "Varreduras" };

type SearchParams = { [key: string]: string | string[] | undefined };

function SummaryStat({
    label,
    value,
    icon: Icon,
    tone,
}: {
    label: string;
    value: number;
    icon: typeof CheckCircle2;
    tone: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 shadow-card">
            <Icon aria-hidden className={cn("size-5 shrink-0", tone)} />
            <div>
                <p className="tabular text-xl leading-none font-semibold text-ink">{value}</p>
                <p className="mt-1 text-xs text-ink-2">{label}</p>
            </div>
        </div>
    );
}

function processed(run: SweepRunSummary) {
    return run.queue.done + run.queue.failed;
}

export default async function SweepsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const config = await requireApiConfig();
    const [runs, log, scenarios, account] = await Promise.all([
        settle(getSweepRuns(config, 10)),
        settle(getActionLog(config, 200)),
        settle(getAllScenarios(config)),
        settle(getMlAccountStatus(config)),
    ]);

    const activeScenarios = (scenarios ?? []).filter((scenario) => scenario.active);
    const monitored = new Set(activeScenarios.flatMap((scenario) => scenario.mlbFilter));
    const scenarioNames = Object.fromEntries((scenarios ?? []).map((scenario) => [scenario.id, scenario.name]));
    const selectedId = typeof params.run === "string" ? params.run : runs?.[0]?.id;
    const selected = (runs ?? []).find((run) => run.id === selectedId) ?? null;
    const results = selected ? (log ?? []).filter((entry) => entry.sweepId === selected.id) : [];

    return (
        <>
            <PageHeader
                title="Varredura de promoções"
                description="Cada varredura analisa os anúncios dos cenários ativos e decide, promoção por promoção, o que fazer."
            />

            <AutomationCenter
                initialRun={runs?.[0] ?? null}
                activeScenarios={activeScenarios.length}
                monitoredCount={monitored.size}
                connected={account?.connected === true}
            />

            {!runs || runs.length === 0 ? (
                <div className="mt-6 rounded-xl border border-line bg-surface shadow-card">
                    <EmptyState
                        icon={Radar}
                        title="Nenhuma varredura ainda"
                        description="Rode a primeira varredura com poucos anúncios e confira as decisões no resultado antes de ampliar."
                    />
                </div>
            ) : (
                <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[16rem_minmax(0,1fr)]">
                    <nav aria-label="Varreduras recentes" className="rounded-xl border border-line bg-surface shadow-card">
                        <h2 className="border-b border-line px-4 py-3 text-sm font-semibold text-ink">Recentes</h2>
                        <ul className="divide-y divide-line">
                            {runs.map((run) => {
                                const isSelected = run.id === selected?.id;
                                return (
                                    <li key={run.id}>
                                        <Link
                                            href={`/sweeps?run=${run.id}`}
                                            aria-current={isSelected ? "true" : undefined}
                                            className={cn(
                                                "block px-4 py-3 transition-colors",
                                                isSelected ? "bg-brand-blue-soft/60" : "hover:bg-surface-muted/70",
                                            )}
                                        >
                                            <span className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-medium text-ink" title={formatDateTime(run.startedAt)}>
                                                    {formatRelative(run.startedAt)}
                                                </span>
                                                <StatusBadge status={run.status === "running" ? "running" : "completed"} label={run.status === "running" ? "Em andamento" : "Concluída"} />
                                            </span>
                                            <span className="tabular mt-0.5 block text-xs text-ink-2">
                                                {processed(run)} anúncio(s) · {run.totals.auto} adesão(ões)
                                            </span>
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    </nav>

                    {selected ? (
                        <div className="min-w-0 space-y-4">
                            <div>
                                <h2 className="text-[0.9375rem] font-semibold text-ink">Resultado da varredura</h2>
                                <p className="text-sm text-ink-2">
                                    Iniciada em {formatDateTime(selected.startedAt)}
                                    {selected.finishedAt ? ` · concluída em ${formatDateTime(selected.finishedAt)}` : " · ainda em andamento"}
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-5">
                                <SummaryStat label="Anúncios analisados" value={processed(selected)} icon={ScanSearch} tone="text-brand-blue" />
                                <SummaryStat label="Aderiu" value={selected.totals.auto} icon={CheckCircle2} tone="text-success" />
                                <SummaryStat label="Para revisão" value={selected.totals.pending} icon={AlertTriangle} tone="text-warning" />
                                <SummaryStat label="Ignoradas" value={selected.totals.skip} icon={Minus} tone="text-ink-3" />
                                <SummaryStat label="Falhas" value={selected.totals.failed} icon={XCircle} tone="text-danger" />
                            </div>
                            <HistoryTable entries={results} scenarioNames={scenarioNames} hideFilters />
                        </div>
                    ) : null}
                </div>
            )}
        </>
    );
}
