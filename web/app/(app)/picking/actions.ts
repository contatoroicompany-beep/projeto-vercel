"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { postPicking } from "@/lib/api-client";
import { getSessionEmail, withSession } from "@/lib/server/api";

export type PickingActionResult =
    | { ok: true; linesWithoutSku: string[] }
    | { ok: false; code: string; message: string };

async function run(action: "confirm" | "undo", shipmentId: string, orderIds: string[], mlUserId?: string): Promise<PickingActionResult> {
    try {
        const pickedBy = action === "confirm" ? await getSessionEmail() : undefined;
        const result = await withSession((config) => postPicking(action, { shipmentId, orderIds, mlUserId: mlUserId ?? null, ...(pickedBy !== undefined ? { pickedBy } : {}) }, config));
        revalidatePath("/stock");
        if ("error" in result) return { ok: false, code: result.error, message: result.message };
        return { ok: true, linesWithoutSku: result.linesWithoutSku ?? [] };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false, code: "unavailable", message: "Não foi possível falar com o Mercado Livre agora. Tente de novo." };
    }
}

export async function confirmPickingAction(shipmentId: string, orderIds: string[], mlUserId?: string): Promise<PickingActionResult> {
    return run("confirm", shipmentId, orderIds, mlUserId);
}

export async function undoPickingAction(shipmentId: string, orderIds: string[], mlUserId?: string): Promise<PickingActionResult> {
    return run("undo", shipmentId, orderIds, mlUserId);
}
