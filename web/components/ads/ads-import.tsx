"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileSpreadsheet, Undo2, Upload } from "lucide-react";
import type { AdsImportRecord } from "@/lib/api-client";
import { commitImportAction, previewImportAction, undoImportAction, type CommitOutcome, type PreviewOutcome } from "@/app/(app)/ads/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { brl, longDay } from "./format";

const FIELD_LABELS: Record<string, string> = {
    campaign: "campanha", roasTarget: "ROAS objetivo", paused: "pausado", keyword: "palavra", page: "página", position: "posição",
    investCents: "investimento", revenueCents: "faturamento", unitsAds: "vendas", unitsOrganic: "vendas sem Ads", marginCents: "margem",
    note: "anotação", isPartial: "dia parcial",
};
const MONEY = new Set(["investCents", "revenueCents", "marginCents"]);
const show = (field: string, value: unknown) => (value === null || value === undefined || value === "" ? "—" : MONEY.has(field) ? brl(Number(value)) : String(value));

function Stat({ label, value, tone }: { label: string; value: string; tone?: "warning" }) {
    return (
        <div className="rounded-lg border border-line bg-surface-muted px-4 py-3">
            <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</p>
            <p className={`tabular mt-1 text-xl font-semibold ${tone === "warning" ? "text-warning" : "text-ink"}`}>{value}</p>
        </div>
    );
}

export function AdsImport({ imports }: { imports: AdsImportRecord[] }) {
    const router = useRouter();
    const input = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<PreviewOutcome | null>(null);
    const [result, setResult] = useState<CommitOutcome | null>(null);
    const [pending, start] = useTransition();

    const send = (): FormData => {
        const data = new FormData();
        data.set("file", file!);
        return data;
    };
    const runPreview = () =>
        start(async () => {
            setResult(null);
            setPreview(await previewImportAction(null, send()));
        });
    const runCommit = () =>
        start(async () => {
            const outcome = await commitImportAction(null, send());
            setResult(outcome);
            if (outcome.status === "ok") {
                setPreview(null);
                setFile(null);
                if (input.current) input.current.value = "";
                router.refresh();
            }
        });
    const [undoMessage, setUndoMessage] = useState<string | null>(null);
    const undo = (id: string) => {
        if (!window.confirm("Desfazer esta importação? As linhas que ela criou saem, e as que ela mudou voltam ao valor anterior.")) return;
        start(async () => {
            const outcome = await undoImportAction(id);
            setUndoMessage(
                outcome === "ok"
                    ? "Importação desfeita."
                    : outcome === "later_import_exists"
                      ? "Há uma importação mais recente. Desfaça primeiro a mais nova: desfazer uma antiga apagaria a mudança da outra."
                      : "Não foi possível desfazer. Nada foi alterado.",
            );
            router.refresh();
        });
    };

    const ok = preview?.status === "ok" ? preview : null;
    return (
        <div className="space-y-6">
            <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-ink">
                    <FileSpreadsheet aria-hidden className="size-4" /> Importar a planilha de acompanhamento
                </h2>
                <p className="mt-1 text-sm text-ink-2">
                    Envie o arquivo .xlsx (no Google Planilhas: Arquivo → Fazer download → Microsoft Excel). O sistema lê a aba <strong>Base Diária Chave</strong> e o <strong>Registro de ajustes</strong>, mostra o que vai mudar e só grava quando você confirmar. Importar o mesmo arquivo de novo não duplica nada.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                    <input
                        ref={input}
                        type="file"
                        accept=".xlsx"
                        aria-label="Arquivo da planilha (.xlsx)"
                        onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview(null); setResult(null); }}
                        className="text-sm text-ink-2 file:mr-3 file:rounded-lg file:border file:border-line-strong file:bg-surface file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-ink"
                    />
                    <Button onClick={runPreview} disabled={!file || pending}>
                        <Upload aria-hidden className="size-4" /> {pending && !ok ? "Lendo…" : "Ver prévia"}
                    </Button>
                </div>
                {preview?.status === "error" ? <p role="alert" className="mt-3 text-sm text-danger">{preview.message}</p> : null}
                {result?.status === "error" ? <p role="alert" className="mt-3 text-sm text-danger">{result.message}</p> : null}
                {result?.status === "ok" ? (
                    <p role="status" className="mt-3 text-sm text-success">
                        Importado: {result.created} linhas novas e {result.changed} atualizadas. Se algo ficou errado, desfaça abaixo em &ldquo;Importações&rdquo;.
                    </p>
                ) : null}
            </section>

            {ok ? (
                <section className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-[0.9375rem] font-semibold text-ink">Prévia · {ok.filename}</h3>
                        <p className="text-xs text-ink-2">
                            {ok.preview.range ? `${longDay(ok.preview.range.from)} a ${longDay(ok.preview.range.to)}` : ""} · investimento {brl(ok.preview.totals.investCents)} · receita do Ads {brl(ok.preview.totals.revenueCents)}
                        </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Stat label="Linhas novas" value={String(ok.preview.created)} />
                        <Stat label="Mudariam" value={String(ok.preview.changed)} tone={ok.preview.changed > 0 ? "warning" : undefined} />
                        <Stat label="Sem mudança" value={String(ok.preview.unchanged)} />
                        <Stat label="Ajustes novos" value={`${ok.preview.adjustmentsNew}${ok.preview.adjustmentsExisting ? ` (+${ok.preview.adjustmentsExisting} já existiam)` : ""}`} />
                    </div>
                    {ok.warnings.length > 0 ? (
                        <ul className="list-disc space-y-1 pl-5 text-sm text-warning">
                            {ok.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                        </ul>
                    ) : null}
                    {ok.preview.invalid.length > 0 ? (
                        <div className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
                            <p className="font-medium">{ok.preview.invalid.length} linha(s) inválidas não serão gravadas:</p>
                            <ul className="mt-1 list-disc pl-5">
                                {ok.preview.invalid.slice(0, 8).map((row) => <li key={row.index}>{row.key}: {row.reason}</li>)}
                            </ul>
                        </div>
                    ) : null}
                    {ok.preview.duplicates.length > 0 ? <p className="text-sm text-warning">Chaves repetidas no arquivo (vale a última linha): {ok.preview.duplicates.slice(0, 5).join(", ")}.</p> : null}
                    {ok.preview.changes.length > 0 ? (
                        <div>
                            <p className="mb-2 text-sm font-medium text-ink">O que mudaria (o Mercado Livre revisa valores passados; a versão anterior fica guardada):</p>
                            <ul className="divide-y divide-line rounded-lg border border-line text-sm">
                                {ok.preview.changes.map((change) => (
                                    <li key={change.key} className="px-4 py-2">
                                        <p className="font-medium text-ink">{change.key.replace("|", " · ")}</p>
                                        <p className="text-xs text-ink-2">
                                            {change.fields.map((field) => `${FIELD_LABELS[field] ?? field}: ${show(field, change.before[field])} → ${show(field, change.after[field])}`).join(" · ")}
                                        </p>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ) : null}
                    <div className="flex items-center gap-3">
                        <Button onClick={runCommit} disabled={pending || (ok.preview.created === 0 && ok.preview.changed === 0 && ok.preview.adjustmentsNew === 0)}>
                            {pending ? "Gravando…" : "Confirmar importação"}
                        </Button>
                        {ok.preview.created === 0 && ok.preview.changed === 0 && ok.preview.adjustmentsNew === 0 ? <span className="text-sm text-ink-2">Nada novo neste arquivo.</span> : null}
                    </div>
                </section>
            ) : null}

            <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                <h3 className="text-[0.9375rem] font-semibold text-ink">Importações</h3>
                {undoMessage ? <p role="status" className="mt-2 text-sm text-ink-2">{undoMessage}</p> : null}
                {imports.length === 0 ? (
                    <p className="mt-2 text-sm text-ink-2">Nenhuma importação ainda.</p>
                ) : (
                    <ul className="mt-3 divide-y divide-line">
                        {imports.map((item) => (
                            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                                <div className="min-w-0">
                                    <p className="truncate font-medium text-ink">{item.filename ?? "arquivo"}</p>
                                    <p className="text-xs text-ink-2">
                                        {new Date(item.createdAt).toLocaleString("pt-BR")} · {item.rowsDaily} linhas · {item.rowsAdjustments} ajustes
                                    </p>
                                </div>
                                {item.undoneAt ? (
                                    <Badge>desfeita</Badge>
                                ) : (
                                    <Button variant="outline" size="sm" disabled={pending} onClick={() => undo(item.id)}>
                                        <Undo2 aria-hidden className="size-3.5" /> Desfazer
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
