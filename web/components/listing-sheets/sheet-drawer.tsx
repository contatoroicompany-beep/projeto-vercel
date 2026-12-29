"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { ListingSheet, ListingSheetPatch } from "@/lib/api-client";
import { centsToInput, formatBrl, formatPct, fractionToPercentInput } from "@/lib/format";
import { describeMissing, listingTypeLabel, moneyField, percentField } from "@/lib/listing-sheet";
import { saveSheetAction } from "@/app/(app)/listing-sheets/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

export interface SkuOption {
    sku: string;
    name: string | null;
    cost: number | null;
}

const COST_SOURCE: Record<NonNullable<ListingSheet["costSource"]>, string> = {
    composition: "pela composição",
    sku: "pelo SKU do anúncio",
    legacy: "pelo custo antigo do anúncio",
};

function PercentInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
    return (
        <div className="relative">
            <Input id={id} inputMode="decimal" placeholder="0,00" className="pr-8 text-right tabular-nums" value={value} onChange={(e) => onChange(e.target.value)} />
            <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-3">
                %
            </span>
        </div>
    );
}

function MoneyInput({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
    return (
        <div className="relative">
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-3">
                R$
            </span>
            <Input
                id={id}
                inputMode="decimal"
                placeholder={placeholder ?? "0,00"}
                className="pl-9 text-right tabular-nums"
                value={value}
                onChange={(e) => onChange(e.target.value)}
            />
        </div>
    );
}

function SheetForm({ sheet, skus, onClose }: { sheet: ListingSheet; skus: SkuOption[]; onClose: () => void }) {
    const router = useRouter();
    const toast = useToast();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const [values, setValues] = useState({
        taxRate: sheet.taxSource === "listing" && sheet.taxRate !== null ? fractionToPercentInput(sheet.taxRate) : "",
        floorMarginPct: sheet.floorMarginPct !== null ? fractionToPercentInput(sheet.floorMarginPct) : "",
        targetMarginPct: sheet.targetMarginPct !== null ? fractionToPercentInput(sheet.targetMarginPct) : "",
        extraCost: sheet.extraCost > 0 ? centsToInput(sheet.extraCost) : "",
        freightOverride: sheet.freightSource === "override" && sheet.freight !== null ? centsToInput(sheet.freight) : "",
    });
    // Explicit composition only when it differs from "own SKU × 1".
    const explicit = sheet.costSource === "composition" || sheet.components.length > 1 || (sheet.components[0]?.quantity ?? 1) > 1;
    const [components, setComponents] = useState(
        explicit ? sheet.components.map((component) => ({ sku: component.sku, quantity: String(component.quantity) })) : [],
    );
    const set = (field: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [field]: value }));
    const costBySku = new Map(skus.map((option) => [option.sku, option.cost]));

    const compositionCost = components.reduce<number | null>((total, component) => {
        const cost = costBySku.get(component.sku.trim().toUpperCase());
        const quantity = Number(component.quantity);
        if (total === null || cost == null || !Number.isInteger(quantity) || quantity < 1) return null;
        return total + cost * quantity;
    }, 0);

    function save() {
        const tax = percentField(values.taxRate);
        const floor = percentField(values.floorMarginPct);
        const target = percentField(values.targetMarginPct);
        const extra = moneyField(values.extraCost);
        const freight = moneyField(values.freightOverride);
        if ([tax, floor, target].includes(null)) return setError("Use percentuais entre 0 e 99,99%.");
        if (extra === null || freight === null) return setError("Valores em reais inválidos.");
        if (floor != null && target != null && target < floor) return setError("A margem alvo não pode ser menor que a margem mínima.");
        const parsedComponents = components
            .filter((component) => component.sku.trim() !== "")
            .map((component) => ({ sku: component.sku.trim().toUpperCase(), quantity: Number(component.quantity) }));
        if (parsedComponents.some((component) => !Number.isInteger(component.quantity) || component.quantity < 1)) {
            return setError("A quantidade de cada SKU deve ser um número inteiro a partir de 1.");
        }

        // Empty means "not informed": clear it, so the listing goes back to review instead of keeping an old value.
        const patch: ListingSheetPatch = {
            taxRate: tax ?? null,
            floorMarginPct: floor ?? null,
            targetMarginPct: target ?? null,
            extraCost: extra ?? 0,
            freightOverride: freight ?? null,
        };
        setError(null);
        startTransition(async () => {
            const result = await saveSheetAction(sheet.mlb, patch, parsedComponents);
            if (!result.ok) return setError(result.error);
            toast("Ficha salva. A automação já usa os novos valores.", "success");
            onClose();
            router.refresh();
        });
    }

    return (
        <div className="flex h-full flex-col">
            <div className="flex-1 space-y-6">
                <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-ink-2">{sheet.mlb}</span>
                        <Badge tone={sheet.listingType === "gold_pro" ? "brand" : "neutral"}>{listingTypeLabel(sheet.listingType)}</Badge>
                        {sheet.sku ? <span className="font-mono text-xs text-ink-3">SKU {sheet.sku}</span> : null}
                    </div>
                    {sheet.missing.length > 0 ? (
                        <p className="text-sm text-warning">Falta {describeMissing(sheet.missing)} — o anúncio vai para revisão.</p>
                    ) : (
                        <p className="text-sm text-success">Ficha completa: entra na automação.</p>
                    )}
                </div>

                <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-ink">Imposto e margem</h3>
                    <div className="grid grid-cols-3 gap-3">
                        <Field label="Imposto" htmlFor="sheet-tax" tip="Alíquota sobre a venda deste anúncio. Sempre informada por você.">
                            <PercentInput id="sheet-tax" value={values.taxRate} onChange={set("taxRate")} />
                        </Field>
                        <Field label="Margem mín." htmlFor="sheet-floor" tip="Abaixo dela, nenhuma promoção é aceita para este anúncio.">
                            <PercentInput id="sheet-floor" value={values.floorMarginPct} onChange={set("floorMarginPct")} />
                        </Field>
                        <Field label="Margem alvo" htmlFor="sheet-target" tip="A margem que você considera confortável para este anúncio.">
                            <PercentInput id="sheet-target" value={values.targetMarginPct} onChange={set("targetMarginPct")} />
                        </Field>
                    </div>
                    {sheet.taxSource === "sku" && values.taxRate === "" ? (
                        <p className="text-xs text-ink-2">
                            Sem imposto próprio: usando {formatPct(sheet.taxRate!)} do cadastro do SKU. Preencha para definir o deste anúncio.
                        </p>
                    ) : null}
                </section>

                <section className="space-y-3">
                    <div>
                        <h3 className="text-sm font-semibold text-ink">Composição</h3>
                        <p className="text-xs text-ink-2">
                            Do que uma venda deste anúncio é feita. Vazio = o próprio SKU × 1
                            {sheet.sku ? <span className="font-mono"> ({sheet.sku})</span> : null}. Use para kits: ex. 6 × tatame + 1 × bolsa.
                        </p>
                    </div>
                    {components.map((component, index) => (
                        <div key={index} className="flex items-center gap-2">
                            <Input
                                aria-label="SKU"
                                list="sheet-sku-options"
                                placeholder="SKU"
                                className="font-mono text-xs"
                                value={component.sku}
                                onChange={(e) =>
                                    setComponents((current) => current.map((item, i) => (i === index ? { ...item, sku: e.target.value } : item)))
                                }
                            />
                            <Input
                                aria-label="Quantidade"
                                inputMode="numeric"
                                className="w-20 text-right tabular-nums"
                                value={component.quantity}
                                onChange={(e) =>
                                    setComponents((current) => current.map((item, i) => (i === index ? { ...item, quantity: e.target.value } : item)))
                                }
                            />
                            <span className="w-24 text-right text-xs text-ink-2 tabular-nums">
                                {(() => {
                                    const cost = costBySku.get(component.sku.trim().toUpperCase());
                                    return cost == null ? "sem custo" : formatBrl(cost);
                                })()}
                            </span>
                            <Button
                                variant="ghost"
                                size="sm"
                                aria-label="Remover SKU"
                                onClick={() => setComponents((current) => current.filter((_, i) => i !== index))}
                            >
                                <Trash2 aria-hidden />
                            </Button>
                        </div>
                    ))}
                    <datalist id="sheet-sku-options">
                        {skus.map((option) => (
                            <option key={option.sku} value={option.sku}>
                                {option.name ?? ""}
                            </option>
                        ))}
                    </datalist>
                    <div className="flex items-center justify-between">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                                setComponents((current) => [...current, { sku: current.length === 0 && sheet.sku ? sheet.sku : "", quantity: "1" }])
                            }
                        >
                            <Plus aria-hidden />
                            Adicionar SKU
                        </Button>
                        {components.length > 0 ? (
                            <span className="text-xs text-ink-2">
                                Custo da composição:{" "}
                                <strong className="text-ink tabular-nums">{compositionCost === null ? "falta custo de algum SKU" : formatBrl(compositionCost)}</strong>
                            </span>
                        ) : null}
                    </div>
                </section>

                <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-ink">Custos por venda</h3>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Custo extra" htmlFor="sheet-extra" tip="Somado ao custo da composição a cada unidade vendida: embalagem, etiqueta, brinde…">
                            <MoneyInput id="sheet-extra" value={values.extraCost} onChange={set("extraCost")} />
                        </Field>
                        <Field
                            label="Frete fixo"
                            htmlFor="sheet-freight"
                            tip="Deixe vazio para usar a média real do frete das vendas deste anúncio."
                        >
                            <MoneyInput
                                id="sheet-freight"
                                value={values.freightOverride}
                                onChange={set("freightOverride")}
                                placeholder={sheet.freightSource === "sales" && sheet.freight !== null ? centsToInput(sheet.freight) : "média"}
                            />
                        </Field>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-surface-muted px-4 py-3 text-xs">
                        <dt className="text-ink-2">Custo atual</dt>
                        <dd className="text-right text-ink tabular-nums">
                            {sheet.cost === null ? "—" : `${formatBrl(sheet.cost)} ${sheet.costSource ? COST_SOURCE[sheet.costSource] : ""}`}
                        </dd>
                        <dt className="text-ink-2">Frete</dt>
                        <dd className="text-right text-ink tabular-nums">
                            {sheet.freight === null ? "sem vendas com frete" : `${formatBrl(sheet.freight)} ${sheet.freightSource === "sales" ? "(média das vendas)" : sheet.freightSource === "override" ? "(fixo)" : "(antigo)"}`}
                        </dd>
                        <dt className="text-ink-2">Comissão ML</dt>
                        <dd className="text-right text-ink tabular-nums">
                            {sheet.commissionRate === null
                                ? "sincronize com o ML"
                                : `${formatPct(sheet.commissionRate)} ${sheet.commissionSource === "sales" ? "(real, das vendas)" : "(cotação do ML)"}`}
                        </dd>
                    </dl>
                </section>
                {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
            </div>
            <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
                <Button variant="outline" onClick={onClose} disabled={pending}>
                    Cancelar
                </Button>
                <Button onClick={save} disabled={pending}>
                    {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                    Salvar ficha
                </Button>
            </div>
        </div>
    );
}

export function SheetDrawer({ sheet, skus, onClose }: { sheet: ListingSheet | null; skus: SkuOption[]; onClose: () => void }) {
    return (
        <Drawer
            open={sheet !== null}
            onOpenChange={(open) => (open ? null : onClose())}
            title={sheet?.title ?? sheet?.mlb ?? "Ficha do anúncio"}
            description="Ficha própria deste anúncio: vale só para ele."
        >
            {sheet ? <SheetForm key={sheet.mlb} sheet={sheet} skus={skus} onClose={onClose} /> : null}
        </Drawer>
    );
}
