"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Loader2, Wallet } from "lucide-react";
import { formatBrl } from "@/lib/format";
import { parseMpStatement, type StatementLine } from "@/lib/mp-statement";
import { importStatementAction } from "@/app/(app)/expenses/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Mercado Pago statement CSV → cash lines for the DRE's reconciliation. Previews before importing. */
export function StatementImport() {
    const router = useRouter();
    const toast = useToast();
    const fileInput = useRef<HTMLInputElement>(null);
    const [parsed, setParsed] = useState<{ name: string; lines: StatementLine[]; skipped: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    async function onFile(file: File | undefined) {
        if (!file) return;
        const result = parseMpStatement(await file.text());
        if (result.error) {
            setError(result.error);
            setParsed(null);
            return;
        }
        setError(null);
        setParsed({ name: file.name, lines: result.lines, skipped: result.skipped });
    }

    function importLines() {
        if (!parsed) return;
        startTransition(async () => {
            const result = await importStatementAction(parsed.lines);
            if (!result.ok) {
                setError(result.error);
                return;
            }
            toast(`${result.imported} movimentação(ões) importada(s)${result.skipped > 0 ? `, ${result.skipped} já existiam` : ""}.`, "success");
            setParsed(null);
            router.refresh();
        });
    }

    const credits = parsed?.lines.filter((line) => line.amount > 0).reduce((total, line) => total + line.amount, 0) ?? 0;
    const debits = parsed?.lines.filter((line) => line.amount < 0).reduce((total, line) => total + line.amount, 0) ?? 0;
    const dates = parsed?.lines.map((line) => line.releaseDate).sort() ?? [];

    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-brand-blue">
                    <Wallet aria-hidden className="size-4" />
                </span>
                <div>
                    <h2 className="text-[0.9375rem] font-semibold text-ink">Extrato do Mercado Pago</h2>
                    <p className="text-sm text-ink-2">
                        No Mercado Pago: Seu dinheiro → Relatórios → Extrato (ou Dinheiro em conta) → baixe em CSV. Importar o mesmo período de novo não duplica.
                    </p>
                </div>
            </div>
            <button
                type="button"
                onClick={() => fileInput.current?.click()}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                    event.preventDefault();
                    void onFile(event.dataTransfer.files[0]);
                }}
                className="mt-4 flex w-full flex-col items-center rounded-xl border-2 border-dashed border-line-strong bg-surface-muted px-6 py-6 text-center transition-colors hover:border-brand-blue/50 hover:bg-brand-blue-soft/40"
            >
                <FileSpreadsheet aria-hidden className="size-7 text-ink-3" />
                <span className="mt-2 text-sm font-medium text-ink">Arraste o CSV do extrato ou clique para selecionar</span>
            </button>
            <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void onFile(event.target.files?.[0])} />
            {parsed ? (
                <div className="mt-4 space-y-3 rounded-lg bg-surface-muted px-4 py-3">
                    <p className="text-sm font-medium text-ink">{parsed.name}</p>
                    <div className="flex flex-wrap gap-2">
                        <Badge tone="info">{parsed.lines.length} movimentações</Badge>
                        <Badge tone="success">Entradas {formatBrl(credits)}</Badge>
                        <Badge tone="danger">Saídas {formatBrl(debits)}</Badge>
                        {dates.length > 0 ? (
                            <Badge>
                                {dates[0]!.split("-").reverse().join("/")} a {dates[dates.length - 1]!.split("-").reverse().join("/")}
                            </Badge>
                        ) : null}
                        {parsed.skipped > 0 ? <Badge>{parsed.skipped} linha(s) ignorada(s)</Badge> : null}
                    </div>
                    <div className="flex gap-2">
                        <Button onClick={importLines} disabled={pending || parsed.lines.length === 0}>
                            {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                            Importar extrato
                        </Button>
                        <Button variant="outline" onClick={() => setParsed(null)} disabled={pending}>
                            Cancelar
                        </Button>
                    </div>
                </div>
            ) : null}
            {error ? <p className="mt-3 text-sm font-medium text-danger">{error}</p> : null}
        </section>
    );
}
