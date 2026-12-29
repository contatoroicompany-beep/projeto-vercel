"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { formatBrl, formatPct } from "@/lib/format";
import { parseProductSheet, type ParsedProductRow } from "@/lib/product-sheet";
import { importProductsAction } from "@/app/(app)/products/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

/** Bulk SKU import — the way to bring the Mercado Turbo catalog over. Always previews first. */
export function ProductImport() {
    const router = useRouter();
    const toast = useToast();
    const fileInput = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [rows, setRows] = useState<ParsedProductRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    function close() {
        setOpen(false);
        setText("");
        setRows(null);
        setError(null);
    }

    function preview(source: string) {
        const parsed = parseProductSheet(source);
        setRows(parsed.rows);
        setError(parsed.rows.length === 0 ? "Nenhuma linha com SKU encontrada. A planilha precisa de uma coluna “sku”." : null);
    }

    async function onFile(file: File | undefined) {
        if (!file) return;
        const content = await file.text();
        setText(content);
        preview(content);
    }

    function apply() {
        if (!rows) return;
        startTransition(async () => {
            const result = await importProductsAction(rows);
            if (!result.ok) {
                setError(result.error);
                return;
            }
            toast(`${result.imported} SKU(s) importado(s), ${result.withCost} com custo.`, "success");
            close();
            router.refresh();
        });
    }

    return (
        <>
            <Button variant="outline" onClick={() => setOpen(true)}>
                <Upload aria-hidden />
                Importar SKUs
            </Button>
            <Modal
                open={open}
                onOpenChange={(next) => (next ? setOpen(true) : close())}
                title="Importar SKUs"
                description="Envie o CSV ou cole as colunas, com cabeçalho: sku (obrigatório), custo, imposto (%) e nome. Aceita o arquivo exportado do Mercado Turbo."
                size="xl"
                footer={
                    <>
                        <Button variant="outline" onClick={close} disabled={pending}>
                            Cancelar
                        </Button>
                        {rows ? (
                            <Button onClick={apply} disabled={pending || rows.length === 0}>
                                {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                                Importar {rows.length} SKU(s)
                            </Button>
                        ) : (
                            <Button onClick={() => preview(text)} disabled={text.trim() === ""}>
                                Ver prévia
                            </Button>
                        )}
                    </>
                }
            >
                {!rows ? (
                    <div className="space-y-3">
                        <button
                            type="button"
                            onClick={() => fileInput.current?.click()}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => {
                                event.preventDefault();
                                void onFile(event.dataTransfer.files[0]);
                            }}
                            className="flex w-full flex-col items-center rounded-xl border-2 border-dashed border-line-strong bg-surface-muted px-6 py-6 text-center transition-colors hover:border-brand-blue/50 hover:bg-brand-blue-soft/40"
                        >
                            <FileSpreadsheet aria-hidden className="size-7 text-ink-3" />
                            <span className="mt-2 text-sm font-medium text-ink">Arraste o arquivo .csv aqui ou clique para selecionar</span>
                        </button>
                        <input
                            ref={fileInput}
                            type="file"
                            accept=".csv,.txt,text/csv"
                            className="hidden"
                            onChange={(event) => void onFile(event.target.files?.[0])}
                        />
                        <p className="text-xs font-medium text-ink-2">…ou cole as colunas:</p>
                        <textarea
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            rows={10}
                            aria-label="Planilha de SKUs"
                            placeholder={"sku;nome;custo;imposto\nKIT6-TAT-50X50X10-VERDE;Kit 6 tatames verde;30,72;11,20"}
                            className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 font-mono text-xs text-ink outline-none placeholder:text-ink-3 focus-visible:border-brand-blue focus-visible:ring-3 focus-visible:ring-brand-blue/20"
                        />
                        <p className="text-xs text-ink-2">
                            Dica: no Excel ou Google Sheets, selecione as colunas e cole aqui. O custo de cada SKU passa a valer para todos os anúncios dele.
                        </p>
                        {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="flex flex-wrap gap-2">
                            <Badge tone="info">{rows.length} SKU(s)</Badge>
                            <Badge tone="success">{rows.filter((row) => row.cost !== undefined).length} com custo</Badge>
                            <Badge tone="success">{rows.filter((row) => row.taxRate !== undefined).length} com imposto</Badge>
                            {rows.some((row) => row.zeroCost) ? (
                                <Badge tone="warning">{rows.filter((row) => row.zeroCost).length} com custo 0,00 (ignorado)</Badge>
                            ) : null}
                        </div>
                        {rows.length > 0 && rows.every((row) => row.cost === undefined) ? (
                            <p className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3.5 py-2.5 text-sm text-warning">
                                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                                Nenhuma linha tem custo. Confira se a planilha tem a coluna “custo” no cabeçalho.
                            </p>
                        ) : null}
                        <div className="max-h-[22rem] overflow-y-auto rounded-lg border border-line">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>SKU</TableHead>
                                        <TableHead>Nome</TableHead>
                                        <TableHead className="text-right">Custo</TableHead>
                                        <TableHead className="text-right">Imposto</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.slice(0, 300).map((row, index) => (
                                        <TableRow key={`${row.sku}-${index}`}>
                                            <TableCell className="font-mono text-xs">{row.sku}</TableCell>
                                            <TableCell className="text-sm text-ink-2">{row.name ?? "—"}</TableCell>
                                            <TableCell className="tabular text-right">
                                                {row.cost !== undefined ? formatBrl(row.cost) : row.zeroCost ? <span className="text-warning">0,00 (ignorado)</span> : "—"}
                                            </TableCell>
                                            <TableCell className="tabular text-right">{row.taxRate !== undefined ? formatPct(row.taxRate) : "—"}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                        <button type="button" onClick={() => setRows(null)} className="text-sm font-medium text-brand-blue hover:underline">
                            ← Voltar e editar
                        </button>
                        {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
                    </div>
                )}
            </Modal>
        </>
    );
}
