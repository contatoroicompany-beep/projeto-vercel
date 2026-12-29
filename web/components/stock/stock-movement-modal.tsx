"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { Product } from "@/lib/api-client";
import { stockMovementAction } from "@/app/(app)/stock/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/** Goods receipt ("entrada": adds) or physical count ("ajuste": balance becomes the count). */
export function StockMovementModal({
    product,
    kind,
    onClose,
}: {
    product: Product | null;
    kind: "entrada" | "ajuste";
    onClose: () => void;
}) {
    const router = useRouter();
    const toast = useToast();
    const [quantity, setQuantity] = useState("");
    const [note, setNote] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    function submit() {
        if (!product) return;
        startTransition(async () => {
            const result = await stockMovementAction({ kind, sku: product.sku, quantity: Number(quantity), note });
            if (!result.ok) {
                setError(result.error);
                return;
            }
            toast(kind === "entrada" ? `Entrada de ${quantity} un registrada.` : "Contagem registrada.", "success");
            onClose();
            router.refresh();
        });
    }

    const counted = Number(quantity);
    const preview =
        kind === "ajuste" && quantity !== "" && Number.isInteger(counted) && product
            ? counted - product.stockQty
            : null;

    return (
        <Modal
            open={product !== null}
            onOpenChange={(open) => !open && onClose()}
            title={kind === "entrada" ? "Entrada de mercadoria" : "Ajuste por contagem"}
            description={product ? `${product.sku}${product.name ? ` · ${product.name}` : ""} — saldo atual: ${product.stockQty}` : undefined}
            footer={
                <>
                    <Button variant="outline" onClick={onClose} disabled={pending}>
                        Cancelar
                    </Button>
                    <Button onClick={submit} disabled={pending || quantity === ""}>
                        {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                        {kind === "entrada" ? "Registrar entrada" : "Registrar contagem"}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <Field
                    label={kind === "entrada" ? "Quantidade recebida" : "Quantidade contada"}
                    htmlFor="stock-qty"
                    tip={kind === "entrada" ? "Soma ao saldo atual." : "O saldo passa a ser exatamente este número."}
                >
                    <Input
                        id="stock-qty"
                        inputMode="numeric"
                        value={quantity}
                        onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))}
                        autoFocus
                    />
                </Field>
                {preview !== null && preview !== 0 ? (
                    <p className={`text-sm ${preview < 0 ? "text-danger" : "text-success"}`}>
                        Diferença de {preview > 0 ? `+${preview}` : preview} unidade(s) em relação ao sistema.
                    </p>
                ) : null}
                <Field label="Observação" htmlFor="stock-note" hint="Opcional. Ex.: número da nota fiscal, motivo do ajuste.">
                    <Input id="stock-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
                </Field>
                {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
            </div>
        </Modal>
    );
}
