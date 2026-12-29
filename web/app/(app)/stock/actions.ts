"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ApiClientError, postStockMovement, putKitComponents } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

export type StockActionResult = { ok: true } | { ok: false; error: string };

export async function stockMovementAction(input: {
    kind: "entrada" | "ajuste";
    sku: string;
    quantity: number;
    note: string;
}): Promise<StockActionResult> {
    if (!Number.isInteger(input.quantity) || input.quantity < (input.kind === "entrada" ? 1 : 0)) {
        return { ok: false, error: input.kind === "entrada" ? "Informe uma quantidade maior que zero." : "Informe a quantidade contada." };
    }
    try {
        await withSession((config) =>
            postStockMovement(
                input.kind === "entrada"
                    ? { kind: "entrada", sku: input.sku, quantity: input.quantity, note: input.note || undefined }
                    : { kind: "ajuste", sku: input.sku, countedQty: input.quantity, note: input.note || undefined },
                config,
            ),
        );
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false, error: "Não foi possível registrar a movimentação." };
    }
    revalidatePath("/stock");
    revalidatePath("/products");
    return { ok: true };
}

export async function saveKitAction(kitSku: string, components: { componentSku: string; quantity: number }[]): Promise<StockActionResult> {
    try {
        await withSession((config) => putKitComponents(kitSku, components, config));
    } catch (error) {
        unstable_rethrow(error);
        if (error instanceof ApiClientError && error.status === 400) return { ok: false, error: "Um kit não pode conter a si mesmo." };
        return { ok: false, error: "Não foi possível salvar a composição." };
    }
    revalidatePath("/stock");
    return { ok: true };
}
