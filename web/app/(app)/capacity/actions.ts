"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ApiClientError, putOperationSettings, type Station } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

export async function saveOperationAction(
    settings: { stations: Station[]; pickupCutoff: string | null },
): Promise<{ ok: true } | { ok: false; error: string }> {
    try {
        await withSession((config) => putOperationSettings(settings, config));
        revalidatePath("/", "layout");
        return { ok: true };
    } catch (error) {
        unstable_rethrow(error);
        if (error instanceof ApiClientError && error.status === 400) return { ok: false, error: "Algum valor foi recusado. Confira o horário (HH:MM) e os números." };
        return { ok: false, error: "Não foi possível salvar. Tente novamente." };
    }
}
