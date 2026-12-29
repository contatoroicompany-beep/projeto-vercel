"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Info, Loader2, Play, ShieldCheck } from "lucide-react";
import type { SweepRunSummary } from "@/lib/api-client";
import { formatDateTime, formatRelative } from "@/lib/format";
import { triggerSweepAction } from "@/app/(app)/sweeps/actions";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/ui/badge";
import { FLASH_MESSAGES, useToast } from "@/components/ui/toast";

const BATCH_SIZE = 15; // run-sweep-tick's BATCH_LIMIT: one "lote" per worker tick.
const PAUSE_BETWEEN_BATCHES_MS = 1500;

function runProgress(run: SweepRunSummary) {
    const total = run.queue.pending + run.queue.running + run.queue.done + run.queue.failed;
    const processed = run.queue.done + run.queue.failed;
    return {
        total,
        processed,
        pct: total === 0 ? 0 : (processed / total) * 100,
        batches: Math.max(1, Math.ceil(total / BATCH_SIZE)),
        currentBatch: Math.min(Math.ceil(total / BATCH_SIZE), Math.floor(processed / BATCH_SIZE) + 1),
    };
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-xs text-ink-2">{label}</dt>
            <dd className="mt-1 truncate text-sm font-semibold text-ink">{children}</dd>
        </div>
    );
}

export function AutomationCenter({
    initialRun,
    activeScenarios,
    monitoredCount,
    connected,
}: {
    initialRun: SweepRunSummary | null;
    activeScenarios: number;
    monitoredCount: number;
    connected: boolean;
}) {
    const [run, setRun] = useState(initialRun);
    const [isPending, startTransition] = useTransition();
    const toast = useToast();
    const router = useRouter();
    const running = run?.status === "running";

    const refresh = useCallback(async (process = false) => {
        const response = await fetch("/api/sweep-runs", { method: process ? "POST" : "GET", cache: "no-store" });
        if (!response.ok) return;
        const latest = (await response.json()) as SweepRunSummary | null;
        setRun((previous) => {
            if (previous?.status === "running" && latest?.status === "completed") {
                router.refresh(); // metrics and recent decisions change when a run finishes
            }
            return latest;
        });
    }, [router]);

    // While a run is open, process it batch after batch (one request at a time, never
    // overlapping). Nothing blocks: the rest of the page stays fully usable meanwhile.
    useEffect(() => {
        if (!running) return;
        let cancelled = false;
        void (async () => {
            while (!cancelled) {
                await refresh(true);
                await new Promise((resolve) => window.setTimeout(resolve, PAUSE_BETWEEN_BATCHES_MS));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [running, refresh]);

    function startSweep() {
        startTransition(async () => {
            const outcome = await triggerSweepAction();
            if (outcome === "started") {
                const flash = FLASH_MESSAGES.sweep_started;
                toast(flash.message, flash.tone);
                await refresh();
            } else if (outcome === "nothing") {
                toast(FLASH_MESSAGES.sweep_nothing.message, "warning");
            } else if (outcome === "no_account") {
                toast(FLASH_MESSAGES.sweep_no_account.message, "warning");
            } else {
                toast("Não foi possível iniciar a varredura. Tente novamente.", "warning");
            }
        });
    }

    const automationActive = connected && activeScenarios > 0;
    const progress = run ? runProgress(run) : null;

    return (
        <section
            aria-labelledby="automation-center-title"
            className="relative overflow-hidden rounded-xl border border-line bg-surface shadow-card"
        >
            <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-brand-yellow" />
            <div className="flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2 id="automation-center-title" className="text-base font-semibold text-ink">
                            Central de Automação
                        </h2>
                        {automationActive ? (
                            <StatusBadge status="active" label="Automação ativa" />
                        ) : (
                            <StatusBadge
                                status="paused"
                                label={connected ? "Nenhum cenário ativo" : "Conta não conectada"}
                            />
                        )}
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-ink-2">
                        <ShieldCheck aria-hidden className="size-4 text-success" />
                        Só adere a promoções que mantêm cada anúncio acima da margem mínima.
                    </p>

                    <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                        <Stat label="Última varredura">
                            {run ? (
                                <span title={formatDateTime(run.startedAt)}>{formatRelative(run.startedAt)}</span>
                            ) : (
                                "Nunca executada"
                            )}
                        </Stat>
                        <Stat label="Anúncios analisados">
                            <span className="tabular">{progress ? `${progress.processed} de ${progress.total}` : "—"}</span>
                        </Stat>
                        <Stat label="Monitorados agora">
                            <span className="tabular">{monitoredCount}</span>
                        </Stat>
                        <Stat label="Próxima varredura">
                            <span className="inline-flex items-center gap-1.5">
                                <CalendarClock aria-hidden className="size-3.5 text-ink-3" />
                                Diária, 8h
                            </span>
                        </Stat>
                    </dl>
                </div>

                <div className="flex w-full shrink-0 flex-col gap-2 lg:w-72">
                    <Button size="lg" onClick={startSweep} disabled={isPending || running || !automationActive}>
                        {isPending || running ? (
                            <Loader2 aria-hidden className="animate-spin" />
                        ) : (
                            <Play aria-hidden className="fill-current" />
                        )}
                        {running ? "Varredura em andamento" : isPending ? "Iniciando…" : "Rodar varredura agora"}
                    </Button>
                    {!automationActive ? (
                        <p className="text-center text-xs text-ink-2">
                            {connected ? (
                                <>
                                    <Link href="/scenarios" className="text-brand-blue hover:underline">
                                        Ative um cenário
                                    </Link>{" "}
                                    para liberar a varredura.
                                </>
                            ) : (
                                <>
                                    <Link href="/ml-account" className="text-brand-blue hover:underline">
                                        Conecte sua conta
                                    </Link>{" "}
                                    do Mercado Livre.
                                </>
                            )}
                        </p>
                    ) : null}
                </div>
            </div>

            {running && progress ? (
                <div className="border-t border-line bg-surface-muted px-5 py-4 sm:px-6">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-ink">
                            Analisando anúncios… lote {progress.currentBatch} de {progress.batches}
                        </span>
                        <span className="tabular text-ink-2">{Math.round(progress.pct)}%</span>
                    </div>
                    <Progress value={progress.pct} label="Progresso da varredura" />
                    <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-2">
                        <Info aria-hidden className="mt-px size-3.5 shrink-0" />
                        A varredura avança enquanto esta tela estiver aberta — você pode continuar usando o painel. O que
                        faltar é retomado na varredura automática diária.
                    </p>
                </div>
            ) : null}
        </section>
    );
}
