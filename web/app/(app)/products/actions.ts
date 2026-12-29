"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import {
    ApiClientError,
    applyKitLinks,
    deleteProduct,
    getKitSuggestions,
    importProducts,
    putProduct,
    syncProductsFromSales,
    type KitLink,
    type KitSuggestion,
} from "@/lib/api-client";
import { parseLocaleNumber } from "@/lib/format";
import { withSession } from "@/lib/server/api";

export interface ProductFormState {
    error: string | null;
}

function optionalText(value: FormDataEntryValue | null): string | null {
    const text = String(value ?? "").trim();
    return text === "" ? null : text;
}

export async function saveProductAction(sku: string, _previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
    const costRaw = String(formData.get("cost") ?? "").trim();
    const taxRaw = String(formData.get("taxRate") ?? "").trim();
    const minRaw = String(formData.get("minStock") ?? "").trim();
    const cost = costRaw === "" ? null : parseLocaleNumber(costRaw);
    const tax = taxRaw === "" ? null : parseLocaleNumber(taxRaw);
    const minStock = minRaw === "" ? null : Number(minRaw);
    if (costRaw !== "" && (cost === null || cost < 0)) return { error: "Custo inválido." };
    if (taxRaw !== "" && (tax === null || tax < 0 || tax >= 100)) return { error: "Imposto deve estar entre 0 e 99,99%." };
    if (minRaw !== "" && (!Number.isInteger(minStock) || minStock! < 0)) return { error: "Estoque mínimo deve ser um número inteiro." };

    try {
        await withSession((config) =>
            putProduct(
                sku,
                {
                    name: optionalText(formData.get("name")),
                    gtin: optionalText(formData.get("gtin")),
                    location: optionalText(formData.get("location")),
                    cost: cost === null ? null : Math.round(cost * 100),
                    taxRate: tax === null ? null : Math.round(tax * 100) / 10000,
                    minStock,
                },
                config,
            ),
        );
    } catch (error) {
        unstable_rethrow(error);
        if (error instanceof ApiClientError && error.status === 400) return { error: "Algum valor foi recusado. Revise os campos." };
        return { error: "Não foi possível salvar o produto." };
    }
    revalidatePath("/", "layout");
    redirect("/products?toast=product_saved");
}

export async function createProductAction(_previous: ProductFormState, formData: FormData): Promise<ProductFormState> {
    const sku = String(formData.get("sku") ?? "").trim();
    if (sku === "") return { error: "Informe o SKU." };
    return saveProductAction(sku, _previous, formData);
}

export async function deleteProductAction(sku: string): Promise<void> {
    await withSession((config) => deleteProduct(sku, config));
    revalidatePath("/", "layout");
    redirect("/products?toast=product_deleted");
}

export async function loadKitSuggestionsAction(): Promise<{ ok: true; suggestions: KitSuggestion[] } | { ok: false }> {
    try {
        return { ok: true, suggestions: await withSession((config) => getKitSuggestions(config)) };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false };
    }
}

export async function applyKitsAction(links: KitLink[]): Promise<{ ok: true; linked: number; unitsCreated: number } | { ok: false; error: string }> {
    if (links.length === 0) return { ok: false, error: "Selecione ao menos um kit." };
    try {
        const result = await withSession((config) => applyKitLinks(links, config));
        revalidatePath("/", "layout");
        return { ok: true, ...result };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false, error: "Não foi possível aplicar os kits. Tente novamente." };
    }
}

export async function syncFromSalesAction(): Promise<{ ok: boolean; added: number; kitsLinked: number; total: number }> {
    try {
        const result = await withSession((config) => syncProductsFromSales(config));
        revalidatePath("/products");
        return { ok: true, ...result };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false, added: 0, kitsLinked: 0, total: 0 };
    }
}

export async function importProductsAction(
    rows: { sku: string; name?: string; cost?: number; taxRate?: number }[],
): Promise<{ ok: true; imported: number; withCost: number } | { ok: false; error: string }> {
    if (rows.length === 0) return { ok: false, error: "Nenhuma linha válida encontrada." };
    try {
        const result = await withSession((config) => importProducts(rows, config));
        revalidatePath("/", "layout");
        return { ok: true, ...result };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false, error: "Não foi possível importar. Verifique a planilha (máximo de 5.000 linhas)." };
    }
}
