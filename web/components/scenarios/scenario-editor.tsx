"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Loader2, SearchX } from "lucide-react";
import { formatBrl } from "@/lib/format";
import { saveScenarioAction, type ScenarioFormState } from "@/app/(app)/scenarios/actions";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { Switch } from "@/components/ui/switch";
import { ListingThumb } from "@/components/listings/listing-thumb";
import { cn } from "cn";

export interface PickerListing {
    mlb: string;
    title: string;
    thumbnail: string | null;
    /** Cents. */
    price: number;
    /** The listing's sheet is complete (cost, tax and margins) — otherwise it goes to review. */
    hasCost: boolean;
    /** Units sold in the last 120 days (0 when no history). */
    units: number;
}

function Step({ number, title, description, children }: { number: number; title: string; description: string; children: React.ReactNode }) {
    return (
        <section className="rounded-xl border border-line bg-surface shadow-card">
            <div className="flex items-start gap-3 border-b border-line px-5 py-4">
                <span className="tabular flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-yellow text-xs font-bold text-ink">
                    {number}
                </span>
                <div>
                    <h2 className="text-[0.9375rem] font-semibold text-ink">{title}</h2>
                    <p className="text-sm text-ink-2">{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

export function ScenarioEditor({
    scenarioId,
    initialName,
    initialActive,
    initialSelection,
    listings,
    listingsNotice,
    curveAMlbs,
}: {
    scenarioId: string | null;
    initialName: string;
    initialActive: boolean;
    initialSelection: string[];
    listings: PickerListing[];
    /** Why the catalog may be incomplete (not linked, ML error), shown above the list. */
    listingsNotice: string | null;
    /** Best sellers covering 80% of revenue (from the sales history). */
    curveAMlbs: string[];
}) {
    const [state, formAction, pending] = useActionState<ScenarioFormState, FormData>(
        saveScenarioAction.bind(null, scenarioId),
        { error: null },
    );
    const [name, setName] = useState(initialName);
    const [active, setActive] = useState(initialActive);
    const [selected, setSelected] = useState(() => new Set(initialSelection));
    const [query, setQuery] = useState("");
    const [onlySelected, setOnlySelected] = useState(false);

    const knownMlbs = useMemo(() => new Set(listings.map((listing) => listing.mlb)), [listings]);
    // Selected MLBs that aren't among the active listings (paused/ended since): kept, flagged.
    const orphans = [...selected].filter((mlb) => !knownMlbs.has(mlb));

    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        return listings.filter(
            (listing) =>
                (!onlySelected || selected.has(listing.mlb)) &&
                (q === "" || listing.title.toLowerCase().includes(q) || listing.mlb.toLowerCase().includes(q)),
        );
    }, [listings, query, onlySelected, selected]);

    const allVisibleSelected = visible.length > 0 && visible.every((listing) => selected.has(listing.mlb));
    const selectedWithoutCost = listings.filter((listing) => selected.has(listing.mlb) && !listing.hasCost).length;

    function selectCurveA() {
        setSelected((current) => new Set([...current, ...curveAMlbs]));
    }

    function toggle(mlb: string) {
        setSelected((current) => {
            const next = new Set(current);
            if (next.has(mlb)) next.delete(mlb);
            else next.add(mlb);
            return next;
        });
    }

    function toggleAllVisible() {
        setSelected((current) => {
            const next = new Set(current);
            for (const listing of visible) {
                if (allVisibleSelected) next.delete(listing.mlb);
                else next.add(listing.mlb);
            }
            return next;
        });
    }

    return (
        <form action={formAction} className="space-y-5 pb-24">
            <input type="hidden" name="mlbs" value={JSON.stringify([...selected])} />
            {active ? <input type="hidden" name="active" value="on" /> : null}

            <Step number={1} title="Nome do cenário" description="Um nome que diga quais anúncios estão aqui.">
                <div className="grid gap-5 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                    <div className="space-y-1.5">
                        <label htmlFor="scenario-name" className="text-sm font-medium text-ink">
                            Nome
                        </label>
                        <Input
                            id="scenario-name"
                            name="name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            placeholder="Ex.: Linha Premium"
                            maxLength={120}
                            required
                            autoFocus={scenarioId === null}
                        />
                    </div>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3.5 py-2">
                        <Switch checked={active} onCheckedChange={setActive} aria-label="Automação ativa" />
                        <span className="text-sm">
                            <span className="block font-medium text-ink">{active ? "Automação ativa" : "Pausado"}</span>
                            <span className="block text-xs text-ink-2">
                                {active ? "Entra nas próximas varreduras" : "Não entra nas varreduras"}
                            </span>
                        </span>
                    </label>
                </div>
            </Step>

            <Step number={2} title="Selecionar anúncios" description="A automação só age nos anúncios escolhidos aqui.">
                <div className="flex flex-col gap-3 border-b border-line px-5 py-4 md:flex-row md:items-center md:justify-between">
                    <SearchInput
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Buscar por título ou MLB…"
                        aria-label="Buscar anúncios"
                        className="md:max-w-sm"
                    />
                    <div className="flex flex-wrap items-center gap-4 text-sm">
                        <label className="flex cursor-pointer items-center gap-2 text-ink-2">
                            <Checkbox checked={allVisibleSelected} onChange={toggleAllVisible} disabled={visible.length === 0} />
                            Selecionar todos{query || onlySelected ? " (filtrados)" : ""}
                        </label>
                        {curveAMlbs.length > 0 ? (
                            <Button type="button" variant="secondary" size="sm" onClick={selectCurveA}>
                                Selecionar curva A ({curveAMlbs.length})
                            </Button>
                        ) : null}
                        <label className="flex cursor-pointer items-center gap-2 text-ink-2">
                            <Switch checked={onlySelected} onCheckedChange={setOnlySelected} aria-label="Mostrar só selecionados" />
                            Mostrar selecionados
                        </label>
                    </div>
                </div>

                {listingsNotice ? (
                    <p className="flex items-center gap-2 border-b border-line bg-warning-soft px-5 py-2.5 text-sm text-warning">
                        <AlertTriangle aria-hidden className="size-4 shrink-0" />
                        {listingsNotice}
                    </p>
                ) : null}

                {orphans.length > 0 ? (
                    <div className="border-b border-line bg-surface-muted px-5 py-3 text-sm">
                        <p className="font-medium text-ink">
                            {orphans.length} anúncio(s) do cenário não estão entre os ativos agora
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {orphans.map((mlb) => (
                                <button
                                    key={mlb}
                                    type="button"
                                    onClick={() => toggle(mlb)}
                                    className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink-2 hover:border-danger/40 hover:text-danger"
                                    aria-label={`Remover ${mlb} do cenário`}
                                >
                                    {mlb} ×
                                </button>
                            ))}
                        </div>
                    </div>
                ) : null}

                {visible.length === 0 ? (
                    <EmptyState
                        icon={SearchX}
                        title={listings.length === 0 ? "Nenhum anúncio disponível" : "Nenhum anúncio encontrado"}
                        description={listings.length === 0 ? undefined : "Ajuste a busca ou desative “Mostrar selecionados”."}
                    />
                ) : (
                    <ul className="max-h-[32rem] divide-y divide-line overflow-y-auto">
                        {visible.map((listing) => {
                            const checked = selected.has(listing.mlb);
                            return (
                                <li key={listing.mlb}>
                                    <label
                                        className={cn(
                                            "flex cursor-pointer items-center gap-3 px-5 py-3 transition-colors",
                                            checked ? "bg-brand-blue-soft/50" : "hover:bg-surface-muted/70",
                                        )}
                                    >
                                        <Checkbox checked={checked} onChange={() => toggle(listing.mlb)} aria-label={listing.title} />
                                        <ListingThumb src={listing.thumbnail} alt="" size="sm" />
                                        <span className="min-w-0 flex-1">
                                            <span className="line-clamp-1 text-sm font-medium text-ink">{listing.title}</span>
                                            <span className="font-mono text-xs text-ink-3">{listing.mlb}</span>
                                        </span>
                                        <span className="hidden w-24 text-right text-xs text-ink-3 md:block">
                                            {listing.units > 0 ? `${listing.units} vendas` : "Sem vendas"}
                                        </span>
                                        <span className="hidden sm:block">
                                            {listing.hasCost ? (
                                                <Badge tone="success">Ficha ok</Badge>
                                            ) : (
                                                <StatusBadge status="incomplete" label="Ficha incompleta" />
                                            )}
                                        </span>
                                        <span className="tabular w-24 text-right text-sm font-medium text-ink">{formatBrl(listing.price)}</span>
                                    </label>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Step>

            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur-sm lg:left-64">
                <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                    <div className="text-sm" aria-live="polite">
                        {state.error ? (
                            <p className="font-medium text-danger">{state.error}</p>
                        ) : (
                            <p className="text-ink-2">
                                <span className="tabular font-semibold text-ink">{selected.size}</span>{" "}
                                {selected.size === 1 ? "anúncio selecionado" : "anúncios selecionados"}
                                {selectedWithoutCost > 0 ? (
                                    <span className="text-warning"> · {selectedWithoutCost} com ficha incompleta (irão para revisão)</span>
                                ) : null}
                            </p>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <Link href="/scenarios" className={buttonVariants({ variant: "outline" })}>
                            Cancelar
                        </Link>
                        <Button type="submit" disabled={pending || name.trim() === "" || selected.size === 0}>
                            {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                            {scenarioId === null ? "Criar cenário" : "Salvar alterações"}
                        </Button>
                    </div>
                </div>
            </div>
        </form>
    );
}
