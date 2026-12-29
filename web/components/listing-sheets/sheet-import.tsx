"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { parseSheetImport, type SheetImportResult } from "@/lib/listing-sheet";
import { importSheetsAction } from "@/app/(app)/listing-sheets/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

const EXAMPLE = "MLB;IMPOSTO;MARGEM_MIN;MARGEM_ALVO;CUSTO_EXTRA\nMLB5873990312;8,5;10;20;1,50\nMLB4412093381;11,2;12;25;";

/** Bulk sheet values from a spreadsheet: one row per MLB, empty cells left as they are. */
export function SheetImport() {
    const router = useRouter();
    const toast = useToast();
    const fileInput = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [parsed, setParsed] = useState<SheetImportResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    function load(content: string) {
        setText(content);
        setParsed(content.trim() === "" ? null : parseSheetImport(content));
        setError(null);
    }

    function apply() {
        if (!parsed || parsed.rows.length === 0) return;
        startTransition(async () => {
            const result = await importSheetsAction(parsed.rows);
            if (!result.ok) return setError(result.error);
            toast(`${result.updated} ficha(s) atualizada(s) pela planilha.`, "success");
            setOpen(false);
            load("");
            router.refresh();
        });
    }

    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)}>
                <Upload aria-hidden />
                Importar planilha
            </Button>
            <Modal
                open={open}
                onOpenChange={(next) => {
                    setOpen(next);
                    if (!next) load("");
                }}
                title="Importar fichas por planilha"
                description="Uma linha por anúncio (MLB). Colunas aceitas: MLB, IMPOSTO, MARGEM_MIN, MARGEM_ALVO, CUSTO_EXTRA, FRETE. Percentuais como 8,5 ou 8,5%."
                size="lg"
                footer={
                    <>
                        <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
                            Cancelar
                        </Button>
                        <Button onClick={apply} disabled={pending || !parsed || parsed.rows.length === 0}>
                            {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                            Importar {parsed?.rows.length ?? 0} ficha(s)
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <button
                        type="button"
                        onClick={() => fileInput.current?.click()}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault();
                            void event.dataTransfer.files[0]?.text().then(load);
                        }}
                        className="flex w-full flex-col items-center rounded-xl border-2 border-dashed border-line-strong bg-surface-muted px-6 py-6 text-center transition-colors hover:border-brand-blue/50 hover:bg-brand-blue-soft/40"
                    >
                        <FileSpreadsheet aria-hidden className="size-7 text-ink-3" />
                        <span className="mt-2 text-sm font-medium text-ink">Arraste o .csv aqui ou clique para selecionar</span>
                    </button>
                    <input
                        ref={fileInput}
                        type="file"
                        accept=".csv,.txt,text/csv"
                        className="hidden"
                        onChange={(event) => void event.target.files?.[0]?.text().then(load)}
                    />
                    <textarea
                        aria-label="Colar planilha"
                        value={text}
                        onChange={(event) => load(event.target.value)}
                        rows={6}
                        placeholder={EXAMPLE}
                        className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs text-ink outline-none placeholder:text-ink-3 focus-visible:border-brand-blue focus-visible:ring-3 focus-visible:ring-brand-blue/20"
                    />
                    {parsed ? (
                        <div className="flex flex-wrap gap-2">
                            <Badge tone="success">{parsed.rows.length} linha(s) prontas</Badge>
                            {parsed.skipped.length > 0 ? (
                                <Badge tone="warning">
                                    {parsed.skipped.length} ignorada(s): linha {parsed.skipped.slice(0, 8).join(", ")}
                                    {parsed.skipped.length > 8 ? "…" : ""}
                                </Badge>
                            ) : null}
                        </div>
                    ) : null}
                    {parsed && parsed.rows.length === 0 && parsed.skipped.length > 0 ? (
                        <p className="text-xs text-ink-2">Confira se a primeira linha tem o cabeçalho com a coluna MLB.</p>
                    ) : null}
                    {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
                </div>
            </Modal>
        </>
    );
}
