"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { History, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import type { SalesStatus } from "@/lib/api-client";
import { formatRelative } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";

type SyncError = "orders_permission_missing" | "ml_account_not_linked" | "sync_failed";

const ERRORS: Record<SyncError, string> = {
    orders_permission_missing:
        "O app do Mercado Livre não tem permissão para ler pedidos. Ative a permissão de vendas/pedidos no app (developers.mercadolivre.com.br) e reconecte a conta em Configurações.",
    ml_account_not_linked: "Conecte sua conta do Mercado Livre em Configurações para importar as vendas.",
    sync_failed: "O Mercado Livre não respondeu agora. Tente de novo em instantes.",
};

/** Stale after 12 h: opening the screen then refreshes the history on its own. */
const STALE_MS = 12 * 60 * 60 * 1000;

/**
 * Imports the seller's sales history from Mercado Livre in bounded chunks, looping while the
 * screen is open. Runs on its own the first time (or when stale); the rest of the page stays usable.
 */
export function SalesSyncCard({ status, compact = false }: { status: SalesStatus | null; compact?: boolean }) {
    const router = useRouter();
    const toast = useToast();
    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState(0);
    const [freightPending, setFreightPending] = useState<number | null>(null);
    const [error, setError] = useState<SyncError | null>(null);
    const cancelled = useRef(false);

    const run = useCallback(async (restart = false) => {
        setRunning(true);
        setError(null);
        cancelled.current = false;
        try {
            for (let first = true; !cancelled.current; first = false) {
                const response = await fetch("/api/sales-sync", {
                    method: "POST",
                    cache: "no-store",
                    headers: { "Content-Type": "application/json" },
                    // Only the first chunk restarts; the following ones continue from its progress.
                    body: JSON.stringify({ restart: restart && first }),
                });
                const body = (await response.json().catch(() => ({}))) as {
                    error?: SyncError;
                    done?: boolean;
                    progress?: number;
                    freightPending?: number;
                };
                if (!response.ok) {
                    setError(body.error && body.error in ERRORS ? body.error : "sync_failed");
                    return;
                }
                setProgress(Math.round((body.progress ?? 0) * 100));
                setFreightPending(body.freightPending ?? null);
                if (body.done) {
                    toast("Vendas sincronizadas. Fretes e comissões atualizados.", "success");
                    router.refresh();
                    return;
                }
            }
        } catch {
            setError("sync_failed");
        } finally {
            setRunning(false);
        }
    }, [router, toast]);

    // Auto-run once per mount when the history is missing or stale (and the last run didn't fail).
    useEffect(() => {
        const stale = !status?.lastRunAt || Date.now() - new Date(status.lastRunAt).getTime() > STALE_MS;
        const timer = status !== null && !status.lastError && stale ? window.setTimeout(() => void run(), 0) : undefined;
        return () => {
            window.clearTimeout(timer);
            cancelled.current = true;
        };
    }, [status, run]);

    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-yellow-soft text-brand-yellow-ink">
                        <History aria-hidden className="size-4" />
                    </span>
                    <div>
                        <h2 className="text-[0.9375rem] font-semibold text-ink">Histórico de vendas</h2>
                        <p className="text-sm text-ink-2">
                            {status?.lastRunAt
                                ? `${status.listings} anúncio(s) com vendas nos últimos ${status.windowDays} dias · atualizado ${formatRelative(status.lastRunAt)}`
                                : "Importa seus pedidos do Mercado Livre para sugerir frete, categoria e comissão real de cada anúncio."}
                        </p>
                        {!compact ? (
                            <p className="mt-1 text-xs text-ink-3">
                                Base da tela Vendas (lucro de cada venda) e das sugestões de frete e comissão. A automação de
                                promoções decide apenas com o custo que você cadastrar.
                            </p>
                        ) : null}
                    </div>
                </div>
                <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
                    <Button variant="outline" onClick={() => void run()} disabled={running}>
                        {running ? <Loader2 aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />}
                        {running ? "Sincronizando…" : "Sincronizar vendas"}
                    </Button>
                    {!running && status?.lastRunAt ? (
                        <button
                            type="button"
                            onClick={() => void run(true)}
                            className="text-center text-xs font-medium text-ink-2 hover:text-brand-blue hover:underline sm:text-right"
                        >
                            Reimportar tudo (120 dias)
                        </button>
                    ) : null}
                </div>
            </div>
            {running ? (
                <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-xs text-ink-2">
                        <span>
                            {freightPending ? `Buscando o frete de cada venda… faltam ${freightPending.toLocaleString("pt-BR")}` : "Importando pedidos, fretes e categorias…"}
                        </span>
                        <span className="tabular">{progress}%</span>
                    </div>
                    <Progress value={progress} label="Progresso da sincronização de vendas" />
                </div>
            ) : null}
            {error ?? status?.lastError ? (
                <p className="mt-4 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-sm text-warning">
                    <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
                    {error ? ERRORS[error] : "A última sincronização falhou. Clique em “Sincronizar vendas” para tentar de novo."}
                </p>
            ) : null}
        </section>
    );
}
