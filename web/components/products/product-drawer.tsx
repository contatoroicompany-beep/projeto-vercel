"use client";

import { useActionState, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import type { Product } from "@/lib/api-client";
import { centsToInput, fractionToPercentInput } from "@/lib/format";
import {
    createProductAction,
    deleteProductAction,
    saveProductAction,
    type ProductFormState,
} from "@/app/(app)/products/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Drawer } from "@/components/ui/drawer";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

function ProductForm({ product, onClose }: { product: Product | null; onClose: () => void }) {
    const [state, formAction, pending] = useActionState<ProductFormState, FormData>(
        product ? saveProductAction.bind(null, product.sku) : createProductAction,
        { error: null },
    );
    // Controlled: React resets uncontrolled fields after a form action, wiping input on errors.
    const [values, setValues] = useState({
        sku: product?.sku ?? "",
        name: product?.name ?? "",
        gtin: product?.gtin ?? "",
        cost: product?.cost != null ? centsToInput(product.cost) : "",
        taxRate: product?.taxRate != null ? fractionToPercentInput(product.taxRate) : "",
        minStock: product?.minStock != null ? String(product.minStock) : "",
        location: product?.location ?? "",
    });
    const [confirmDelete, setConfirmDelete] = useState(false);
    const bind = (field: keyof typeof values) => ({
        value: values[field],
        onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValues((current) => ({ ...current, [field]: event.target.value })),
    });

    return (
        <form action={formAction} className="flex h-full flex-col">
            <div className="flex-1 space-y-4">
                {product ? null : (
                    <Field label="SKU" htmlFor="product-sku" tip="O mesmo código usado nos anúncios do Mercado Livre.">
                        <Input id="product-sku" name="sku" required maxLength={120} placeholder="Ex.: KIT6-TAT-50X50X10-VERDE" {...bind("sku")} />
                    </Field>
                )}
                <Field label="Nome" htmlFor="product-name">
                    <Input id="product-name" name="name" maxLength={200} placeholder="Ex.: Kit 6 tatames 50x50 10mm verde" {...bind("name")} />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                    <Field
                        label="Custo"
                        htmlFor="product-cost"
                        tip="Quanto custa uma unidade deste SKU para você. Vale para todos os anúncios dele."
                        hint={
                            product && product.components.length > 0
                                ? `Kit: ${product.components.map((part) => `${part.quantity} × ${part.sku}`).join(" + ")}. Deixe vazio para calcular pela unidade.`
                                : undefined
                        }
                    >
                        <div className="relative">
                            <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-3">
                                R$
                            </span>
                            <Input
                                id="product-cost"
                                name="cost"
                                inputMode="decimal"
                                placeholder={product && product.cost === null && product.effectiveCost !== null ? centsToInput(product.effectiveCost) : "0,00"} className="pl-9 text-right tabular-nums" {...bind("cost")} />
                        </div>
                    </Field>
                    <Field label="Imposto" htmlFor="product-tax" tip="Alíquota sobre a venda. Vale para os anúncios deste SKU que ainda não têm imposto próprio na ficha.">
                        <div className="relative">
                            <Input id="product-tax" name="taxRate" inputMode="decimal" placeholder="Padrão" className="pr-8 text-right tabular-nums" {...bind("taxRate")} />
                            <span aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-3">
                                %
                            </span>
                        </div>
                    </Field>
                </div>
                <Field label="GTIN / EAN" htmlFor="product-gtin" tip="Código de barras da embalagem. A separação aceita bipar o SKU ou este código." hint="Opcional.">
                    <Input id="product-gtin" name="gtin" maxLength={32} inputMode="numeric" {...bind("gtin")} />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                    <Field label="Estoque mínimo" htmlFor="product-min" tip="Abaixo disso, o produto aparece em alerta no estoque." hint="Opcional.">
                        <Input id="product-min" name="minStock" inputMode="numeric" {...bind("minStock")} />
                    </Field>
                    <Field label="Localização" htmlFor="product-location" tip="Onde fica no galpão (rua, prateleira). Aparece na tela de separação." hint="Opcional.">
                        <Input id="product-location" name="location" maxLength={60} placeholder="Ex.: A-03" {...bind("location")} />
                    </Field>
                </div>
                {state.error ? (
                    <p className="text-sm font-medium text-danger" aria-live="polite">
                        {state.error}
                    </p>
                ) : null}
            </div>
            <div className="-mx-5 mt-6 -mb-5 flex items-center justify-between gap-2 border-t border-line bg-surface-muted px-5 py-3.5">
                {product ? (
                    <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-danger hover:text-danger">
                        <Trash2 aria-hidden />
                        Remover
                    </Button>
                ) : (
                    <span />
                )}
                <div className="flex gap-2">
                    <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
                        Cancelar
                    </Button>
                    <Button type="submit" disabled={pending}>
                        {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                        Salvar
                    </Button>
                </div>
            </div>
            {product ? (
                <ConfirmDialog
                    open={confirmDelete}
                    onOpenChange={setConfirmDelete}
                    title="Remover produto?"
                    tone="danger"
                    description="O SKU sai do catálogo. Os custos já repassados aos anúncios continuam em Custos."
                    confirmLabel="Remover"
                    onConfirm={() => deleteProductAction(product.sku)}
                />
            ) : null}
        </form>
    );
}

export function ProductDrawer({
    product,
    open,
    onClose,
}: {
    /** null + open = creating a new SKU. */
    product: Product | null;
    open: boolean;
    onClose: () => void;
}) {
    return (
        <Drawer
            open={open}
            onOpenChange={(next) => !next && onClose()}
            title={product ? product.sku : "Novo produto"}
            description={product ? (product.name ?? undefined) : "Cadastre um SKU com custo e imposto."}
        >
            {open ? <ProductForm key={product?.sku ?? "new"} product={product} onClose={onClose} /> : null}
        </Drawer>
    );
}
