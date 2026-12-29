import Link from "next/link";
import { ArrowRight, History } from "lucide-react";
import type { ActionLogRecord } from "@/lib/api-client";
import { formatPct, formatRelative } from "@/lib/format";
import { actionStatus, reasonText } from "@/lib/labels";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

export function RecentDecisions({ entries }: { entries: ActionLogRecord[] }) {
    return (
        <section className="rounded-xl border border-line bg-surface shadow-card">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="text-[0.9375rem] font-semibold text-ink">Decisões recentes</h2>
                <Link href="/history" className="inline-flex items-center gap-1 text-sm font-medium text-brand-blue hover:underline">
                    Ver histórico
                    <ArrowRight aria-hidden className="size-4" />
                </Link>
            </div>
            {entries.length === 0 ? (
                <EmptyState
                    icon={History}
                    title="Nenhuma decisão ainda"
                    description="Quando a automação analisar seus anúncios, cada decisão aparece aqui com o motivo."
                />
            ) : (
                <ul className="divide-y divide-line">
                    {entries.map((entry) => {
                        const explanation = entry.explanation;
                        return (
                            <li key={entry.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-4">
                                <div className="w-44 shrink-0">
                                    <StatusBadge status={actionStatus(entry.action)} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm text-ink">
                                        <Link href={`/ml-items/${entry.mlb}`} className="font-mono text-xs font-medium text-brand-blue hover:underline">
                                            {entry.mlb}
                                        </Link>{" "}
                                        <span className="text-ink-2">— {reasonText(entry)}</span>
                                    </p>
                                    {explanation?.marginAfterPct != null && explanation.floorMarginPct != null ? (
                                        <p className="tabular mt-0.5 text-xs text-ink-2">
                                            Margem final {formatPct(explanation.marginAfterPct)} · piso {formatPct(explanation.floorMarginPct)}
                                        </p>
                                    ) : null}
                                </div>
                                <time dateTime={entry.createdAt} className="shrink-0 text-xs text-ink-3">
                                    {formatRelative(entry.createdAt)}
                                </time>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
