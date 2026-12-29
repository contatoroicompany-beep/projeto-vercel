"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Loader2, MapPin, Minus, Plus, Printer, RefreshCw, ScanLine, TriangleAlert, Undo2, XCircle } from "lucide-react";
import type { PickingQueueItem, Product } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { confirmPickingAction, undoPickingAction } from "@/app/(app)/picking/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { cn } from "cn";

type LabelFormat = "pdf" | "zpl2";
const FORMAT_KEY = "picking.labelFormat";

const LOGISTIC_LABEL: Record<string, string> = {
    self_service: "Flex",
    cross_docking: "Coleta",
    drop_off: "Agência",
    xd_drop_off: "Agência",
};

function normalize(code: string): string {
    return code.trim().toUpperCase();
}

const FORMAT_EVENT = "picking-label-format";

function subscribeFormat(onChange: () => void): () => void {
    window.addEventListener("storage", onChange);
    window.addEventListener(FORMAT_EVENT, onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(FORMAT_EVENT, onChange);
    };
}

function readFormat(): LabelFormat {
    try {
        return window.localStorage.getItem(FORMAT_KEY) === "zpl2" ? "zpl2" : "pdf";
    } catch {
        return "pdf";
    }
}

/**
 * The warehouse picking station: one shipment at a time, every unit confirmed by scanning its
 * SKU (or EAN). A wrong item is flagged on the spot; when everything is scanned the shipment is
 * confirmed (stock taken out server-side), the official label opens, and the next one loads.
 */
export function PickingStation({ queue, products }: { queue: PickingQueueItem[]; products: Product[] }) {
    const router = useRouter();
    const toast = useToast();
    const scanInput = useRef<HTMLInputElement>(null);
    const [done, setDone] = useState<Set<string>>(new Set());
    const [currentId, setCurrentId] = useState<string | null>(queue[0]?.shipmentId ?? null);
    const [scanned, setScanned] = useState<Record<number, number>>({});
    const [code, setCode] = useState("");
    const [feedback, setFeedback] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
    // Saved per device (each station has its own printer); "pdf" while server-rendering.
    const format = useSyncExternalStore(subscribeFormat, readFormat, () => "pdf" as LabelFormat);
    const [recent, setRecent] = useState<PickingQueueItem[]>([]);
    const [pending, startTransition] = useTransition();

    const productBySku = useMemo(() => new Map(products.map((product) => [product.sku, product])), [products]);
    const remaining = queue.filter((item) => !done.has(item.shipmentId));
    const current = remaining.find((item) => item.shipmentId === currentId) ?? remaining[0] ?? null;

    // Keep the scanner field focused: the scanner "types" the code and presses Enter.
    useEffect(() => {
        scanInput.current?.focus();
    }, [current?.shipmentId, pending]);

    function select(shipmentId: string) {
        setCurrentId(shipmentId);
        setScanned({});
        setFeedback(null);
    }

    function lineCodes(line: PickingQueueItem["lines"][number]): string[] {
        if (!line.sku) return [];
        const sku = normalize(line.sku);
        const gtin = productBySku.get(sku)?.gtin;
        return gtin ? [sku, normalize(gtin)] : [sku];
    }

    function addUnit(index: number, delta: number) {
        if (!current) return;
        const line = current.lines[index];
        setScanned((state) => ({ ...state, [index]: Math.min(line.quantity, Math.max(0, (state[index] ?? 0) + delta)) }));
    }

    function onScan(event: React.FormEvent) {
        event.preventDefault();
        if (!current || code.trim() === "") return;
        const value = normalize(code);
        setCode("");
        const index = current.lines.findIndex((line, i) => lineCodes(line).includes(value) && (scanned[i] ?? 0) < line.quantity);
        if (index < 0) {
            const alreadyFull = current.lines.some((line) => lineCodes(line).includes(value));
            setFeedback({
                tone: "error",
                text: alreadyFull ? `${value}: quantidade deste item já completa.` : `${value} não pertence a este pedido. Confira o produto.`,
            });
            return;
        }
        addUnit(index, 1);
        setFeedback({ tone: "ok", text: `${current.lines[index].title ?? value} conferido.` });
    }

    const allScanned = current !== null && current.lines.every((line, index) => (scanned[index] ?? 0) >= line.quantity);

    function openLabel(item: PickingQueueItem) {
        const account = item.mlUserId ? `&mlUserId=${encodeURIComponent(item.mlUserId)}` : "";
        window.open(`/api/picking-label/${item.shipmentId}?format=${format}${account}`, "_blank", "noopener");
    }

    function confirm() {
        if (!current) return;
        const item = current;
        startTransition(async () => {
            const result = await confirmPickingAction(item.shipmentId, item.orderIds, item.mlUserId);
            if (!result.ok) {
                setFeedback({ tone: "error", text: result.message });
                if (result.code === "already_picked" || result.code === "not_ready" || result.code === "fulfillment") {
                    setDone((state) => new Set(state).add(item.shipmentId));
                }
                return;
            }
            openLabel(item);
            setDone((state) => new Set(state).add(item.shipmentId));
            setRecent((state) => [item, ...state].slice(0, 5));
            setScanned({});
            setCurrentId(null);
            setFeedback({ tone: "ok", text: "Separação confirmada. Estoque baixado e etiqueta aberta." });
            if (result.linesWithoutSku.length > 0) {
                toast(`Itens sem SKU não baixaram estoque: ${result.linesWithoutSku.join(", ")}`, "warning");
            }
        });
    }

    function undo(item: PickingQueueItem) {
        startTransition(async () => {
            const result = await undoPickingAction(item.shipmentId, item.orderIds, item.mlUserId);
            if (!result.ok) {
                toast(result.message, "warning");
                return;
            }
            setDone((state) => {
                const next = new Set(state);
                next.delete(item.shipmentId);
                return next;
            });
            setRecent((state) => state.filter((entry) => entry.shipmentId !== item.shipmentId));
            toast("Separação desfeita. O estoque voltou e o pedido está na fila.", "info");
        });
    }

    function changeFormat(next: LabelFormat) {
        try {
            window.localStorage.setItem(FORMAT_KEY, next);
        } catch {
            // Preference only; ignore unavailable storage.
        }
        window.dispatchEvent(new Event(FORMAT_EVENT));
    }

    return (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
            <aside className="rounded-xl border border-line bg-surface shadow-card">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                    <h2 className="text-sm font-semibold text-ink">
                        Fila <span className="tabular text-ink-3">({remaining.length})</span>
                    </h2>
                    <Button variant="ghost" size="sm" onClick={() => router.refresh()} disabled={pending}>
                        <RefreshCw aria-hidden />
                        Atualizar
                    </Button>
                </div>
                {remaining.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-ink-2">Nenhum pedido aguardando separação.</p>
                ) : (
                    <ul className="max-h-[36rem] divide-y divide-line overflow-y-auto">
                        {remaining.map((item) => {
                            const units = item.lines.reduce((total, line) => total + line.quantity, 0);
                            const selected = item.shipmentId === current?.shipmentId;
                            return (
                                <li key={item.shipmentId}>
                                    <button
                                        type="button"
                                        onClick={() => select(item.shipmentId)}
                                        aria-current={selected ? "true" : undefined}
                                        className={cn("w-full px-4 py-3 text-left transition-colors", selected ? "bg-brand-blue-soft/60" : "hover:bg-surface-muted/70")}
                                    >
                                        <span className="flex items-center justify-between gap-2">
                                            <span className="line-clamp-1 text-sm font-medium text-ink">{item.lines[0]?.title ?? item.lines[0]?.sku ?? "Pedido"}</span>
                                            <Badge tone={item.logisticType === "self_service" ? "warning" : "neutral"}>
                                                {LOGISTIC_LABEL[item.logisticType ?? ""] ?? item.logisticType ?? "Envio"}
                                            </Badge>
                                        </span>
                                        <span className="tabular mt-0.5 block text-xs text-ink-3">
                                            {units} un · {item.orderIds.length > 1 ? `${item.orderIds.length} pedidos · ` : ""}
                                            {formatDateTime(item.orderedAt)}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                <div className="border-t border-line px-4 py-3">
                    <p className="mb-1.5 text-xs font-medium text-ink-2">Formato da etiqueta</p>
                    <div className="flex gap-1 rounded-lg bg-surface-muted p-1">
                        {(["pdf", "zpl2"] as const).map((option) => (
                            <button
                                key={option}
                                type="button"
                                onClick={() => changeFormat(option)}
                                aria-pressed={format === option}
                                className={cn(
                                    "flex-1 rounded-md px-2 py-1 text-xs font-medium",
                                    format === option ? "bg-surface text-ink shadow-card" : "text-ink-2",
                                )}
                            >
                                {option === "pdf" ? "PDF (comum)" : "ZPL (térmica)"}
                            </button>
                        ))}
                    </div>
                </div>
            </aside>

            <section className="min-w-0 space-y-4">
                {!current ? (
                    <div className="rounded-xl border border-line bg-surface shadow-card">
                        <EmptyState
                            icon={CheckCircle2}
                            title={queue.length === 0 ? "Nenhum pedido para separar" : "Fila concluída"}
                            description="Pedidos Full não aparecem aqui: quem separa é o Mercado Livre. Use “Atualizar” para buscar novos pedidos."
                        />
                    </div>
                ) : (
                    <div className="rounded-xl border border-line bg-surface shadow-card">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                            <div>
                                <h2 className="text-base font-semibold text-ink">Envio {current.shipmentId}</h2>
                                <p className="tabular text-xs text-ink-3">
                                    Pedido(s) {current.orderIds.join(", ")} · {formatDateTime(current.orderedAt)}
                                </p>
                            </div>
                            <Badge tone={current.logisticType === "self_service" ? "warning" : "neutral"}>
                                {LOGISTIC_LABEL[current.logisticType ?? ""] ?? current.logisticType ?? "Envio"}
                            </Badge>
                        </div>

                        <form onSubmit={onScan} className="border-b border-line px-5 py-4">
                            <label htmlFor="scan" className="mb-1.5 flex items-center gap-2 text-sm font-medium text-ink">
                                <ScanLine aria-hidden className="size-4 text-brand-blue" />
                                Bipe o produto (SKU ou código de barras)
                            </label>
                            <input
                                id="scan"
                                ref={scanInput}
                                value={code}
                                onChange={(event) => setCode(event.target.value)}
                                autoComplete="off"
                                spellCheck={false}
                                disabled={pending}
                                className="h-12 w-full rounded-lg border-2 border-brand-blue/40 bg-surface px-4 font-mono text-lg text-ink outline-none focus:border-brand-blue focus:ring-4 focus:ring-brand-blue/15"
                                placeholder="Aguardando leitura…"
                            />
                            {feedback ? (
                                <p
                                    role="status"
                                    className={cn(
                                        "mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
                                        feedback.tone === "ok" ? "bg-success-soft text-success" : "bg-danger-soft text-danger",
                                    )}
                                >
                                    {feedback.tone === "ok" ? <CheckCircle2 aria-hidden className="size-4" /> : <XCircle aria-hidden className="size-4" />}
                                    {feedback.text}
                                </p>
                            ) : null}
                        </form>

                        <ul className="divide-y divide-line">
                            {current.lines.map((line, index) => {
                                const count = scanned[index] ?? 0;
                                const complete = count >= line.quantity;
                                const product = line.sku ? productBySku.get(normalize(line.sku)) : undefined;
                                return (
                                    <li key={`${line.mlb}-${index}`} className={cn("flex items-center gap-4 px-5 py-4", complete && "bg-success-soft/40")}>
                                        <span
                                            className={cn(
                                                "flex size-9 shrink-0 items-center justify-center rounded-full",
                                                complete ? "bg-success text-white" : "bg-surface-muted text-ink-3 ring-1 ring-line-strong",
                                            )}
                                        >
                                            {complete ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <ScanLine aria-hidden className="size-4" />}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="line-clamp-2 text-sm font-medium text-ink">{line.title ?? line.mlb}</p>
                                            <p className="font-mono text-xs text-ink-3">{line.sku ?? "Sem SKU"}</p>
                                            {product?.location ? (
                                                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand-blue">
                                                    <MapPin aria-hidden className="size-3.5" />
                                                    {product.location}
                                                </p>
                                            ) : null}
                                            {!line.sku ? (
                                                <p className="mt-0.5 flex items-center gap-1 text-xs text-warning">
                                                    <TriangleAlert aria-hidden className="size-3.5" />
                                                    Anúncio sem SKU: confirme manualmente; o estoque não baixa.
                                                </p>
                                            ) : null}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Button variant="ghost" size="icon-sm" aria-label="Remover uma unidade" onClick={() => addUnit(index, -1)} disabled={count === 0}>
                                                <Minus aria-hidden />
                                            </Button>
                                            <span className={cn("tabular w-14 text-center text-lg font-semibold", complete ? "text-success" : "text-ink")}>
                                                {count}/{line.quantity}
                                            </span>
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label="Confirmar uma unidade manualmente"
                                                title="Confirmar manualmente (produto sem código)"
                                                onClick={() => addUnit(index, 1)}
                                                disabled={complete}
                                            >
                                                <Plus aria-hidden />
                                            </Button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>

                        <div className="flex flex-col-reverse gap-3 rounded-b-xl border-t border-line bg-surface-muted px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm text-ink-2">
                                {allScanned ? "Tudo conferido. Confirme para baixar o estoque e imprimir." : "Bipe todos os itens para liberar a confirmação."}
                            </p>
                            <Button size="lg" onClick={confirm} disabled={!allScanned || pending}>
                                {pending ? <Loader2 aria-hidden className="animate-spin" /> : <Printer aria-hidden />}
                                Confirmar e imprimir etiqueta
                            </Button>
                        </div>
                    </div>
                )}

                {recent.length > 0 ? (
                    <div className="rounded-xl border border-line bg-surface shadow-card">
                        <h3 className="border-b border-line px-5 py-3 text-sm font-semibold text-ink">Separados agora</h3>
                        <ul className="divide-y divide-line">
                            {recent.map((item) => (
                                <li key={item.shipmentId} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-sm">
                                    <span className="min-w-0 text-ink">
                                        <span className="font-mono text-xs text-ink-3">{item.shipmentId}</span> · {item.lines[0]?.title ?? "Pedido"}
                                    </span>
                                    <span className="flex gap-1">
                                        <Button variant="ghost" size="sm" onClick={() => openLabel(item)}>
                                            <Printer aria-hidden />
                                            Reimprimir
                                        </Button>
                                        <Button variant="ghost" size="sm" onClick={() => undo(item)} disabled={pending}>
                                            <Undo2 aria-hidden />
                                            Desfazer
                                        </Button>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : null}
            </section>
        </div>
    );
}
