"use client";

import { useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Pause, Pencil, Play, Trash2 } from "lucide-react";
import type { Scenario } from "@/lib/api-client";
import { formatRelative } from "@/lib/format";
import { deleteScenarioAction, setScenarioActiveAction } from "@/app/(app)/scenarios/actions";
import { StatusBadge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { cn } from "cn";

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-ink-2">{label}</dt>
            <dd className="tabular mt-0.5 truncate text-sm font-semibold text-ink">{children}</dd>
        </div>
    );
}

export function ScenarioCard({
    scenario,
    incompleteSheets,
    lastDecisionAt,
}: {
    scenario: Scenario;
    /** Listings whose sheet misses cost, tax or margin — they go to manual review. */
    incompleteSheets: number;
    lastDecisionAt: string | null;
}) {
    const [confirm, setConfirm] = useState<"pause" | "delete" | null>(null);
    const count = scenario.mlbFilter.length;

    return (
        <article
            className={cn(
                "group relative rounded-xl border bg-surface shadow-card transition-shadow hover:shadow-raised",
                scenario.active ? "border-line" : "border-dashed border-line-strong bg-surface-muted/60",
            )}
        >
            <span
                aria-hidden
                className={cn("absolute inset-y-4 left-0 w-1 rounded-r-full", scenario.active ? "bg-success" : "bg-line-strong")}
            />
            <div className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center">
                <div className="min-w-0 lg:w-64">
                    <div className="flex items-center gap-2">
                        <h2 className={cn("truncate text-[0.9375rem] font-semibold", scenario.active ? "text-ink" : "text-ink-2")}>
                            {scenario.name}
                        </h2>
                    </div>
                    <p className="tabular mt-0.5 text-sm text-ink-2">
                        {count} {count === 1 ? "anúncio" : "anúncios"}
                    </p>
                    <div className="mt-2">
                        {scenario.active ? <StatusBadge status="active" /> : <StatusBadge status="paused" />}
                    </div>
                </div>

                <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
                    <Metric label="Fichas completas">
                        {count - incompleteSheets} de {count}
                    </Metric>
                    <Metric label="Fichas incompletas">
                        {incompleteSheets > 0 ? <span className="text-warning">{incompleteSheets}</span> : <span className="text-success">0</span>}
                    </Metric>
                    <Metric label="Última decisão">{lastDecisionAt ? formatRelative(lastDecisionAt) : "Nenhuma"}</Metric>
                </dl>

                <div className="flex items-center gap-2 lg:justify-end">
                    <Link href={`/scenarios/${scenario.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        Abrir cenário
                    </Link>
                    <DropdownMenu
                        trigger={
                            <Button variant="ghost" size="icon-sm" aria-label={`Opções do cenário ${scenario.name}`}>
                                <MoreHorizontal aria-hidden />
                            </Button>
                        }
                    >
                        <Link
                            href={`/scenarios/${scenario.id}`}
                            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink hover:bg-surface-muted"
                        >
                            <Pencil aria-hidden className="size-4" />
                            Editar
                        </Link>
                        {scenario.active ? (
                            <DropdownMenuItem onClick={() => setConfirm("pause")}>
                                <Pause aria-hidden />
                                Pausar
                            </DropdownMenuItem>
                        ) : (
                            <DropdownMenuItem onClick={() => void setScenarioActiveAction(scenario.id, true)}>
                                <Play aria-hidden />
                                Reativar
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem tone="danger" onClick={() => setConfirm("delete")}>
                            <Trash2 aria-hidden />
                            Excluir
                        </DropdownMenuItem>
                    </DropdownMenu>
                </div>
            </div>
            <p className="border-t border-line px-5 py-2.5 text-xs text-ink-3">
                Cada anúncio decide pela própria ficha (imposto e margens). Fichas incompletas vão para revisão.
            </p>

            <ConfirmDialog
                open={confirm === "pause"}
                onOpenChange={(open) => !open && setConfirm(null)}
                title="Pausar cenário?"
                description={
                    <>
                        <strong className="text-ink">{scenario.name}</strong> deixa de entrar nas próximas varreduras. As promoções em
                        que os anúncios já estão continuam como estão.
                    </>
                }
                confirmLabel="Pausar cenário"
                onConfirm={() => setScenarioActiveAction(scenario.id, false)}
            />
            <ConfirmDialog
                open={confirm === "delete"}
                onOpenChange={(open) => !open && setConfirm(null)}
                title="Excluir cenário?"
                tone="danger"
                description={
                    <>
                        <strong className="text-ink">{scenario.name}</strong> será removido. O histórico de decisões é mantido. Esta ação
                        não pode ser desfeita.
                    </>
                }
                confirmLabel="Excluir cenário"
                onConfirm={() => deleteScenarioAction(scenario.id)}
            />
        </article>
    );
}
