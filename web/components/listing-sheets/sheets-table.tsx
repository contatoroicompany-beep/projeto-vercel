"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { IdCard, Layers, Loader2, Pencil, RefreshCw, SearchX, X } from "lucide-react";
import type { ListingSheet, ListingSheetPatch } from "@/lib/api-client";
import { formatBrl, formatPct, formatRelative } from "@/lib/format";
import { describeMissing, listingTypeLabel, moneyField, percentField } from "@/lib/listing-sheet";
import { patchSheetsAction, syncSheetsAction } from "@/app/(app)/listing-sheets/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { cn } from "cn";
import { SheetDrawer, type SkuOption } from "./sheet-drawer";
import { SheetImport } from "./sheet-import";

type Filter = "all" | "incomplete" | "gold_special" | "gold_pro";

const FILTERS: { key: Filter; label: string; test: (sheet: ListingSheet) => boolean }[] = [
    { key: "all", label: "Todos", test: () => true },
    { key: "incomplete", label: "Incompletas", test: (sheet) => sheet.missing.length > 0 },
    { key: "gold_special", label: "Clássico", test: (sheet) => sheet.listingType === "gold_special" },
    { key: "gold_pro", label: "Premium", test: (sheet) => sheet.listingType === "gold_pro" },
];

const PAGE_SIZE = 50;

function Percent({ value, muted }: { value: number | null; muted?: boolean }) {
    if (value === null) return <span className="text-warning">—</span>;
    return <span className={muted ? "text-ink-3" : undefined}>{formatPct(value)}</span>;
}

/** Same tax for every listing of one type — the store's "imposto do Clássico / do Premium". */
function TypeTaxCard({ sheets }: { sheets: ListingSheet[] }) {
    const router = useRouter();
    const toast = useToast();
    const [values, setValues] = useState({ gold_special: "", gold_pro: "" });
    const [pending, startTransition] = useTransition();

    function apply(type: "gold_special" | "gold_pro") {
        const tax = percentField(values[type]);
        if (tax == null) return toast("Informe um imposto entre 0 e 99,99%.", "warning");
        startTransition(async () => {
            const result = await patchSheetsAction({ listingType: type }, { taxRate: tax });
            if (!result.ok) return toast(result.error, "warning");
            toast(`Imposto de ${formatPct(tax)} aplicado a ${result.updated} anúncio(s) ${listingTypeLabel(type)}.`, "success");
            setValues((current) => ({ ...current, [type]: "" }));
            router.refresh();
        });
    }

    return (
        <div className="mb-4 rounded-xl border border-line bg-surface px-5 py-4 shadow-card">
            <p className="text-sm font-semibold text-ink">Imposto por tipo de anúncio</p>
            <p className="mb-3 text-xs text-ink-2">
                Aplica a mesma alíquota em todos os anúncios do tipo. Cada ficha guarda o próprio valor — dá para ajustar um anúncio depois.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
                {(["gold_special", "gold_pro"] as const).map((type) => (
                    <div key={type} className="flex items-center gap-2">
                        <Badge tone={type === "gold_pro" ? "brand" : "neutral"} className="w-20 justify-center">
                            {listingTypeLabel(type)}
                        </Badge>
                        <div className="relative flex-1">
                            <Input
                                aria-label={`Imposto ${listingTypeLabel(type)}`}
                                inputMode="decimal"
                                placeholder="Ex.: 8,5"
                                className="pr-8 text-right tabular-nums"
                                value={values[type]}
                                onChange={(event) => setValues((current) => ({ ...current, [type]: event.target.value }))}
                            />
                            <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-3">
                                %
                            </span>
                        </div>
                        <Button variant="secondary" size="sm" onClick={() => apply(type)} disabled={pending || values[type].trim() === ""}>
                            Aplicar a {sheets.filter((sheet) => sheet.listingType === type).length}
                        </Button>
                    </div>
                ))}
            </div>
        </div>
    );
}

/** Bulk edit of the selected listings; empty fields are left untouched. */
function BulkBar({ selected, onDone }: { selected: string[]; onDone: () => void }) {
    const router = useRouter();
    const toast = useToast();
    const [values, setValues] = useState({ taxRate: "", floorMarginPct: "", targetMarginPct: "", extraCost: "" });
    const [pending, startTransition] = useTransition();
    const set = (field: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) =>
        setValues((current) => ({ ...current, [field]: event.target.value }));

    function apply() {
        const patch: ListingSheetPatch = {};
        const tax = percentField(values.taxRate);
        const floor = percentField(values.floorMarginPct);
        const target = percentField(values.targetMarginPct);
        const extra = moneyField(values.extraCost);
        if ([tax, floor, target, extra].includes(null)) return toast("Revise os valores: percentuais entre 0 e 99,99%.", "warning");
        if (tax !== undefined) patch.taxRate = tax;
        if (floor !== undefined) patch.floorMarginPct = floor;
        if (target !== undefined) patch.targetMarginPct = target;
        if (extra !== undefined) patch.extraCost = extra!;
        if (Object.keys(patch).length === 0) return toast("Preencha ao menos um campo.", "warning");
        startTransition(async () => {
            const result = await patchSheetsAction({ mlbs: selected }, patch);
            if (!result.ok) return toast(result.error, "warning");
            toast(`${result.updated} ficha(s) atualizada(s).`, "success");
            setValues({ taxRate: "", floorMarginPct: "", targetMarginPct: "", extraCost: "" });
            onDone();
            router.refresh();
        });
    }

    const field = (label: string, key: keyof typeof values, suffix: string) => (
        <label className="flex flex-col gap-1 text-xs font-medium text-ink-2">
            {label}
            <div className="relative">
                <Input inputMode="decimal" className={cn("h-8 w-28 text-right tabular-nums", suffix === "%" ? "pr-7" : "pl-8")} value={values[key]} onChange={set(key)} />
                <span aria-hidden className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-xs text-ink-3", suffix === "%" ? "right-2.5" : "left-2.5")}>
                    {suffix}
                </span>
            </div>
        </label>
    );

    return (
        <div className="sticky bottom-4 z-20 mt-4 flex flex-wrap items-end gap-3 rounded-xl border border-brand-blue/30 bg-surface px-5 py-4 shadow-raised">
            <div className="mr-auto self-center">
                <p className="text-sm font-semibold text-ink">{selected.length} selecionado(s)</p>
                <p className="text-xs text-ink-2">Campos vazios não mudam.</p>
            </div>
            {field("Imposto", "taxRate", "%")}
            {field("Margem mín.", "floorMarginPct", "%")}
            {field("Margem alvo", "targetMarginPct", "%")}
            {field("Custo extra", "extraCost", "R$")}
            <Button onClick={apply} disabled={pending}>
                {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                Aplicar
            </Button>
            <Button variant="ghost" size="sm" onClick={onDone} aria-label="Limpar seleção">
                <X aria-hidden />
            </Button>
        </div>
    );
}

export function SheetsTable({
    sheets,
    lastSyncedAt,
    skus,
    initialMlb,
}: {
    sheets: ListingSheet[];
    lastSyncedAt: string | null;
    skus: SkuOption[];
    /** Coming from a listing page: open its sheet right away. */
    initialMlb: string | null;
}) {
    const router = useRouter();
    const toast = useToast();
    const [query, setQuery] = useState(initialMlb ?? "");
    const [filter, setFilter] = useState<Filter>("all");
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [editing, setEditing] = useState<ListingSheet | null>(() => sheets.find((sheet) => sheet.mlb === initialMlb) ?? null);
    const [syncing, startSync] = useTransition();

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        const test = FILTERS.find((item) => item.key === filter)!.test;
        return sheets
            .filter(
                (sheet) =>
                    test(sheet) &&
                    (q === "" ||
                        sheet.mlb.toLowerCase().includes(q) ||
                        (sheet.sku ?? "").toLowerCase().includes(q) ||
                        (sheet.title ?? "").toLowerCase().includes(q)),
            )
            .sort((a, b) => b.missing.length - a.missing.length || (a.title ?? a.mlb).localeCompare(b.title ?? b.mlb, "pt-BR"));
    }, [sheets, query, filter]);
    const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    const rows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
    const allVisibleSelected = visible.length > 0 && visible.every((sheet) => selected.has(sheet.mlb));

    function toggle(mlb: string) {
        setSelected((previous) => {
            const next = new Set(previous);
            if (next.has(mlb)) next.delete(mlb);
            else next.add(mlb);
            return next;
        });
    }

    function sync() {
        startSync(async () => {
            const result = await syncSheetsAction();
            if (!result.ok) return toast(result.error, "warning");
            toast(`${result.listings} anúncio(s) sincronizado(s) com o Mercado Livre.`, "success");
            router.refresh();
        });
    }

    return (
        <>
            <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
                <span className="mr-auto text-xs text-ink-2">
                    {lastSyncedAt ? `Última sincronização com o ML ${formatRelative(lastSyncedAt)}` : "Ainda não sincronizado com o Mercado Livre"}
                </span>
                <SheetImport />
                <Button onClick={sync} disabled={syncing}>
                    {syncing ? <Loader2 aria-hidden className="animate-spin" /> : <RefreshCw aria-hidden />}
                    Sincronizar com o ML
                </Button>
            </div>

            <TypeTaxCard sheets={sheets} />

            <div className="rounded-xl border border-line bg-surface shadow-card">
                <div className="flex flex-col gap-3 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                    <SearchInput
                        value={query}
                        onChange={(event) => {
                            setQuery(event.target.value);
                            setPage(1);
                        }}
                        placeholder="Buscar por título, MLB ou SKU…"
                        aria-label="Buscar anúncios"
                        className="lg:max-w-sm"
                    />
                    <div role="tablist" aria-label="Filtrar fichas" className="flex gap-1 overflow-x-auto rounded-lg bg-surface-muted p-1">
                        {FILTERS.map((item) => (
                            <button
                                key={item.key}
                                role="tab"
                                aria-selected={filter === item.key}
                                onClick={() => {
                                    setFilter(item.key);
                                    setPage(1);
                                }}
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors",
                                    filter === item.key ? "bg-surface text-ink shadow-card" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {item.label} <span className="tabular text-ink-3">{sheets.filter(item.test).length}</span>
                            </button>
                        ))}
                    </div>
                </div>

                {sheets.length === 0 ? (
                    <EmptyState
                        icon={IdCard}
                        title="Nenhuma ficha ainda"
                        description="Sincronize com o Mercado Livre para criar a ficha de cada anúncio ativo."
                    />
                ) : visible.length === 0 ? (
                    <EmptyState icon={SearchX} title="Nada por aqui" description="Ajuste a busca ou o filtro." />
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        aria-label="Selecionar todos os filtrados"
                                        checked={allVisibleSelected}
                                        onChange={() =>
                                            setSelected((previous) => {
                                                const next = new Set(previous);
                                                for (const sheet of visible) {
                                                    if (allVisibleSelected) next.delete(sheet.mlb);
                                                    else next.add(sheet.mlb);
                                                }
                                                return next;
                                            })
                                        }
                                    />
                                </TableHead>
                                <TableHead>Anúncio</TableHead>
                                <TableHead>Tipo</TableHead>
                                <TableHead className="text-right">Custo</TableHead>
                                <TableHead className="hidden text-right md:table-cell">Frete</TableHead>
                                <TableHead className="hidden text-right md:table-cell">Comissão</TableHead>
                                <TableHead className="text-right">Imposto</TableHead>
                                <TableHead className="text-right">Margem mín. / alvo</TableHead>
                                <TableHead>Situação</TableHead>
                                <TableHead>
                                    <span className="sr-only">Ações</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {rows.map((sheet) => (
                                <TableRow key={sheet.mlb} className={sheet.missing.length > 0 ? "bg-warning-soft/30" : undefined}>
                                    <TableCell>
                                        <Checkbox aria-label={`Selecionar ${sheet.mlb}`} checked={selected.has(sheet.mlb)} onChange={() => toggle(sheet.mlb)} />
                                    </TableCell>
                                    <TableCell className="max-w-xs">
                                        <p className="line-clamp-1 text-sm text-ink">{sheet.title ?? "—"}</p>
                                        <p className="font-mono text-xs text-ink-3">
                                            {sheet.mlb}
                                            {sheet.sku ? ` · ${sheet.sku}` : ""}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        <Badge tone={sheet.listingType === "gold_pro" ? "brand" : "neutral"}>{listingTypeLabel(sheet.listingType)}</Badge>
                                    </TableCell>
                                    <TableCell className="tabular text-right">
                                        {sheet.cost === null ? (
                                            <span className="text-warning">—</span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1">
                                                {sheet.costSource === "composition" ? <Layers aria-label="Kit / composição" className="size-3.5 text-ink-3" /> : null}
                                                {formatBrl(sheet.cost)}
                                            </span>
                                        )}
                                    </TableCell>
                                    <TableCell className="tabular hidden text-right md:table-cell">
                                        {sheet.freight === null ? <span className="text-warning">—</span> : formatBrl(sheet.freight)}
                                    </TableCell>
                                    <TableCell className="tabular hidden text-right md:table-cell">
                                        <Percent value={sheet.commissionRate} muted={sheet.commissionSource === "ml_quote"} />
                                    </TableCell>
                                    <TableCell className="tabular text-right">
                                        <Percent value={sheet.taxRate} muted={sheet.taxSource === "sku"} />
                                    </TableCell>
                                    <TableCell className="tabular text-right whitespace-nowrap">
                                        <Percent value={sheet.floorMarginPct} /> <span className="text-ink-3">/</span> <Percent value={sheet.targetMarginPct} />
                                    </TableCell>
                                    <TableCell className="max-w-48">
                                        {sheet.missing.length === 0 ? (
                                            <Badge tone="success">Completa</Badge>
                                        ) : (
                                            <span className="text-xs text-warning">Falta {describeMissing(sheet.missing)}</span>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            variant={sheet.missing.length > 0 ? "secondary" : "ghost"}
                                            size="sm"
                                            onClick={() => setEditing(sheet)}
                                            aria-label={`Editar ficha ${sheet.mlb}`}
                                        >
                                            <Pencil aria-hidden />
                                            Ficha
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
                {pages > 1 ? (
                    <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-ink-2">
                        <span>
                            Página {current} de {pages} · {visible.length} anúncios
                        </span>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>
                                Anterior
                            </Button>
                            <Button variant="outline" size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>
                                Próxima
                            </Button>
                        </div>
                    </div>
                ) : null}
            </div>
            <p className="mt-3 text-xs text-ink-3">
                Valores em cinza vêm de outra fonte: comissão cotada pelo ML (anúncio ainda sem vendas) ou imposto do cadastro do SKU.
            </p>

            {selected.size > 0 ? <BulkBar selected={[...selected]} onDone={() => setSelected(new Set())} /> : null}
            <SheetDrawer sheet={editing} skus={skus} onClose={() => setEditing(null)} />
        </>
    );
}
