"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Boxes, Loader2 } from "lucide-react";
import type { KitLink, KitSuggestion } from "@/lib/api-client";
import { centsToInput, formatBrl } from "@/lib/format";
import { moneyField } from "@/lib/listing-sheet";
import { applyKitsAction, loadKitSuggestionsAction } from "@/app/(app)/products/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

interface UnitGroup {
    baseSku: string;
    baseExists: boolean;
    kits: KitSuggestion[];
    suggestedUnitCost: number | null;
}

const hasIssue = (group: UnitGroup) => group.kits.some((kit) => kit.divergent || kit.baseDivergent);

function groupByUnit(suggestions: KitSuggestion[]): UnitGroup[] {
    const groups = new Map<string, UnitGroup>();
    for (const kit of suggestions) {
        const group = groups.get(kit.baseSku) ?? { baseSku: kit.baseSku, baseExists: kit.baseExists, kits: [], suggestedUnitCost: kit.suggestedUnitCost };
        group.kits.push(kit);
        groups.set(kit.baseSku, group);
    }
    return [...groups.values()]
        .map((group) => ({ ...group, kits: group.kits.sort((a, b) => a.quantity - b.quantity) }))
        .sort((a, b) => Number(hasIssue(b)) - Number(hasIssue(a)) || a.baseSku.localeCompare(b.baseSku));
}

/**
 * "KIT12-X" = 12 × "X": links every kit to its unit so the cost is typed once, per unit, and
 * each kit costs quantity × unit. Kits whose typed cost disagrees with the others are flagged.
 */
export function KitReview() {
    const router = useRouter();
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [groups, setGroups] = useState<UnitGroup[] | null>(null);
    const [unitCosts, setUnitCosts] = useState<Record<string, string>>({});
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [error, setError] = useState<string | null>(null);
    const [loading, startLoading] = useTransition();
    const [applying, startApplying] = useTransition();

    function load() {
        setOpen(true);
        setError(null);
        startLoading(async () => {
            const result = await loadKitSuggestionsAction();
            if (!result.ok) return setError("Não foi possível carregar os kits.");
            const grouped = groupByUnit(result.suggestions);
            setGroups(grouped);
            setUnitCosts(Object.fromEntries(grouped.map((g) => [g.baseSku, g.suggestedUnitCost !== null ? centsToInput(g.suggestedUnitCost) : ""])));
            setSelected(new Set(grouped.map((g) => g.baseSku)));
        });
    }

    const kitCount = useMemo(() => (groups ?? []).filter((g) => selected.has(g.baseSku)).reduce((n, g) => n + g.kits.length, 0), [groups, selected]);

    function apply() {
        const links: KitLink[] = [];
        for (const group of groups ?? []) {
            if (!selected.has(group.baseSku)) continue;
            const unitCost = moneyField(unitCosts[group.baseSku] ?? "");
            if (unitCost === null) return setError(`Custo inválido em ${group.baseSku}.`);
            for (const kit of group.kits) links.push({ kitSku: kit.kitSku, baseSku: kit.baseSku, quantity: kit.quantity, unitCost: unitCost ?? null });
        }
        startApplying(async () => {
            const result = await applyKitsAction(links);
            if (!result.ok) return setError(result.error);
            toast(`${result.linked} kit(s) ligados à unidade${result.unitsCreated > 0 ? ` · ${result.unitsCreated} unidade(s) criada(s)` : ""}.`, "success");
            setOpen(false);
            router.refresh();
        });
    }

    return (
        <>
            <Button variant="outline" onClick={load}>
                <Boxes aria-hidden />
                Identificar kits
            </Button>
            <Modal
                open={open}
                onOpenChange={setOpen}
                title="Identificar kits"
                description="Cada KITnn é ligado à sua unidade (ex.: KIT12-TAT-…-VERDE = 12 × TAT-…-VERDE). Você informa o custo de 1 unidade e o kit passa a custar quantidade × unidade. Também vale para a baixa de estoque na separação."
                size="xl"
                footer={
                    <>
                        <Button variant="outline" onClick={() => setOpen(false)} disabled={applying}>
                            Cancelar
                        </Button>
                        <Button onClick={apply} disabled={applying || loading || kitCount === 0}>
                            {applying ? <Loader2 aria-hidden className="animate-spin" /> : null}
                            Ligar {kitCount} kit(s)
                        </Button>
                    </>
                }
            >
                {loading || groups === null ? (
                    <div className="flex items-center justify-center py-10 text-sm text-ink-2">
                        <Loader2 aria-hidden className="mr-2 size-4 animate-spin" /> Analisando os SKUs…
                    </div>
                ) : groups.length === 0 ? (
                    <EmptyState icon={Boxes} title="Nenhum kit novo" description="Todos os SKUs KITnn já estão ligados à sua unidade." />
                ) : (
                    <div className="space-y-3">
                        <p className="text-xs text-ink-2">
                            O custo sugerido é o que a maioria dos kits da mesma unidade indica. Kits marcados como{" "}
                            <span className="font-medium text-warning">divergente</span> tinham um custo digitado que não bate — confira antes de aplicar.
                        </p>
                        <div className="max-h-[28rem] space-y-3 overflow-y-auto pr-1">
                            {groups.map((group) => {
                                const unitCost = moneyField(unitCosts[group.baseSku] ?? "");
                                const checked = selected.has(group.baseSku);
                                return (
                                    <div key={group.baseSku} className="rounded-lg border border-line px-4 py-3">
                                        <div className="flex flex-wrap items-center gap-3">
                                            <Checkbox
                                                aria-label={`Ligar kits de ${group.baseSku}`}
                                                checked={checked}
                                                onChange={() =>
                                                    setSelected((current) => {
                                                        const next = new Set(current);
                                                        if (next.has(group.baseSku)) next.delete(group.baseSku);
                                                        else next.add(group.baseSku);
                                                        return next;
                                                    })
                                                }
                                            />
                                            <div className="mr-auto min-w-0">
                                                <p className="font-mono text-xs font-medium text-ink">{group.baseSku}</p>
                                                <p className="text-xs text-ink-3">{group.baseExists ? "unidade já cadastrada" : "unidade será criada"}</p>
                                                {group.kits[0]?.baseDivergent && group.kits[0].baseCost !== null ? (
                                                    <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-warning">
                                                        <AlertTriangle aria-hidden className="size-3.5" />
                                                        A unidade está cadastrada a {formatBrl(group.kits[0].baseCost)}, mas os kits indicam outro valor. Aplicar troca pelo custo ao lado.
                                                    </p>
                                                ) : null}
                                            </div>
                                            <label className="flex items-center gap-2 text-xs text-ink-2">
                                                Custo de 1 unidade
                                                <div className="relative">
                                                    <span aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs text-ink-3">
                                                        R$
                                                    </span>
                                                    <Input
                                                        inputMode="decimal"
                                                        className="h-8 w-28 pl-8 text-right tabular-nums"
                                                        value={unitCosts[group.baseSku] ?? ""}
                                                        onChange={(e) => setUnitCosts((current) => ({ ...current, [group.baseSku]: e.target.value }))}
                                                    />
                                                </div>
                                            </label>
                                        </div>
                                        <table className="mt-2 w-full text-xs">
                                            <thead className="text-ink-3">
                                                <tr>
                                                    <th className="py-1 text-left font-medium">Kit</th>
                                                    <th className="py-1 text-right font-medium">Qtd</th>
                                                    <th className="py-1 text-right font-medium">Custo digitado</th>
                                                    <th className="py-1 text-right font-medium">= por unidade</th>
                                                    <th className="py-1 text-right font-medium">Novo custo do kit</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {group.kits.map((kit) => (
                                                    <tr key={kit.kitSku} className="border-t border-line/60">
                                                        <td className="py-1.5 font-mono text-ink">
                                                            {kit.kitSku}
                                                            {kit.divergent ? (
                                                                <Badge tone="warning" className="ml-2">
                                                                    <AlertTriangle aria-hidden />
                                                                    divergente
                                                                </Badge>
                                                            ) : null}
                                                        </td>
                                                        <td className="py-1.5 text-right tabular-nums">{kit.quantity}</td>
                                                        <td className="py-1.5 text-right tabular-nums">{kit.kitCost === null ? "—" : formatBrl(kit.kitCost)}</td>
                                                        <td className={`py-1.5 text-right tabular-nums ${kit.divergent ? "font-medium text-warning" : ""}`}>
                                                            {kit.impliedUnitCost === null ? "—" : formatBrl(kit.impliedUnitCost)}
                                                        </td>
                                                        <td className="py-1.5 text-right font-medium tabular-nums text-ink">
                                                            {unitCost == null
                                                                ? kit.kitCost === null
                                                                    ? "sem custo"
                                                                    : `${formatBrl(kit.kitCost)} (mantém)`
                                                                : formatBrl(unitCost * kit.quantity)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
                {error ? <p className="mt-3 text-sm font-medium text-danger">{error}</p> : null}
            </Modal>
        </>
    );
}
