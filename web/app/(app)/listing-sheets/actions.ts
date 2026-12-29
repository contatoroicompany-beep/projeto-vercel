"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
    ApiClientError,
    importListingSheets,
    patchListingSheets,
    putListingComponents,
    syncListingSheets,
    type ListingSheetPatch,
} from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

export type SheetActionResult = { ok: true; updated: number } | { ok: false; error: string };

function failure(error: unknown, fallback: string): { ok: false; error: string } {
    unstable_rethrow(error);
    if (error instanceof ApiClientError && error.status === 400) {
        return { ok: false, error: "Algum valor foi recusado. Confira: a margem alvo não pode ser menor que a mínima." };
    }
    if (error instanceof ApiClientError && error.status === 409) {
        return { ok: false, error: "Conecte sua conta do Mercado Livre primeiro." };
    }
    return { ok: false, error: fallback };
}

export async function syncSheetsAction(): Promise<{ ok: true; listings: number; feeQuotes: number } | { ok: false; error: string }> {
    try {
        const result = await withSession((config) => syncListingSheets(config));
        revalidatePath("/", "layout");
        return { ok: true, ...result };
    } catch (error) {
        return failure(error, "Não foi possível sincronizar com o Mercado Livre. Tente novamente.");
    }
}

/** Same values on many listings: the selected ones, or every listing of one type. */
export async function patchSheetsAction(
    target: { mlbs: string[] } | { listingType: "gold_special" | "gold_pro" },
    patch: ListingSheetPatch,
): Promise<SheetActionResult> {
    try {
        const { updated } = await withSession((config) => patchListingSheets(target, patch, config));
        revalidatePath("/", "layout");
        return { ok: true, updated };
    } catch (error) {
        return failure(error, "Não foi possível salvar. Tente novamente.");
    }
}

/** One listing's sheet: its values and, when given, its composition. */
export async function saveSheetAction(
    mlb: string,
    patch: ListingSheetPatch,
    components: { sku: string; quantity: number }[] | null,
): Promise<SheetActionResult> {
    try {
        await withSession(async (config) => {
            await patchListingSheets({ mlbs: [mlb] }, patch, config);
            if (components !== null) await putListingComponents(mlb, components, config);
        });
        revalidatePath("/", "layout");
        return { ok: true, updated: 1 };
    } catch (error) {
        return failure(error, "Não foi possível salvar a ficha. Tente novamente.");
    }
}

export async function importSheetsAction(rows: ({ mlb: string } & ListingSheetPatch)[]): Promise<SheetActionResult> {
    if (rows.length === 0) return { ok: false, error: "Nenhuma linha válida encontrada." };
    try {
        const { updated } = await withSession((config) => importListingSheets(rows, config));
        revalidatePath("/", "layout");
        return { ok: true, updated };
    } catch (error) {
        return failure(error, "Não foi possível importar. Verifique a planilha (máximo de 5.000 linhas).");
    }
}
