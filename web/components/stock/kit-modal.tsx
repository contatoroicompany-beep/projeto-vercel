"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { KitComponent, Product } from "@/lib/api-client";
import { saveKitAction } from "@/app/(app)/stock/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/** Kit composition: selling the kit takes N units of each component from the shelf. */
export function KitModal({
    kit,
    components,
    catalog,
    onClose,
}: {
    kit: Product | null;
    components: KitComponent[];
    catalog: Product[];
    onClose: () => void;
}) {
    const router = useRouter();
    const toast = useToast();
    const [rows, setRows] = useState(() =>
        components.length > 0
            ? components.map((component) => ({ sku: component.componentSku, quantity: String(component.quantity) }))
            : [{ sku: "", quantity: "1" }],
    );
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    function save() {
        if (!kit) return;
        const clean = rows
            .filter((row) => row.sku.trim() !== "")
            .map((row) => ({ componentSku: row.sku.trim(), quantity: Number(row.quantity) }));
        if (clean.some((row) => !Number.isInteger(row.quantity) || row.quantity < 1)) {
            setError("Cada componente precisa de uma quantidade inteira maior que zero.");
            return;
        }
        startTransition(async () => {
            const result = await saveKitAction(kit.sku, clean);
            if (!result.ok) {
                setError(result.error);
                return;
            }
            toast(clean.length > 0 ? "Composição do kit salva." : "O SKU deixou de ser um kit.", "success");
            onClose();
            router.refresh();
        });
    }

    return (
        <Modal
            open={kit !== null}
            onOpenChange={(open) => !open && onClose()}
            title={`Composição: ${kit?.sku ?? ""}`}
            description="Quando este SKU for separado, o estoque baixa dos componentes, não do kit."
            size="lg"
            footer={
                <>
                    <Button variant="outline" onClick={onClose} disabled={pending}>
                        Cancelar
                    </Button>
                    <Button onClick={save} disabled={pending}>
                        {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                        Salvar composição
                    </Button>
                </>
            }
        >
            <div className="space-y-3">
                <datalist id="kit-catalog">
                    {catalog.filter((product) => product.sku !== kit?.sku).map((product) => (
                        <option key={product.sku} value={product.sku}>
                            {product.name ?? ""}
                        </option>
                    ))}
                </datalist>
                {rows.map((row, index) => (
                    <div key={index} className="flex items-center gap-2">
                        <Input
                            aria-label="SKU do componente"
                            list="kit-catalog"
                            value={row.sku}
                            placeholder="SKU do componente (ex.: TAT-50X50X10-VERDE)"
                            onChange={(event) => setRows((current) => current.map((item, i) => (i === index ? { ...item, sku: event.target.value } : item)))}
                        />
                        <Input
                            aria-label="Quantidade"
                            inputMode="numeric"
                            value={row.quantity}
                            className="w-24 text-right"
                            onChange={(event) =>
                                setRows((current) => current.map((item, i) => (i === index ? { ...item, quantity: event.target.value.replace(/\D/g, "") } : item)))
                            }
                        />
                        <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Remover componente"
                            onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                        >
                            <Trash2 aria-hidden />
                        </Button>
                    </div>
                ))}
                <Button variant="secondary" size="sm" onClick={() => setRows((current) => [...current, { sku: "", quantity: "1" }])}>
                    <Plus aria-hidden />
                    Adicionar componente
                </Button>
                {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
            </div>
        </Modal>
    );
}
