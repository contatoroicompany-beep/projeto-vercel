"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { createExtensionToken, revokeExtensionToken } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

/** A new token for one browser. Returned once to the page, which hands it to the extension. */
export async function connectBrowserAction(label: string): Promise<{ ok: true; token: string; apiUrl: string } | { ok: false }> {
    try {
        const { token } = await withSession((config) => createExtensionToken(label.trim().slice(0, 80) || null, config));
        revalidatePath("/extension");
        return { ok: true, token, apiUrl: process.env.BACKEND_API_URL! };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false };
    }
}

export async function revokeBrowserAction(formData: FormData): Promise<void> {
    const id = String(formData.get("id") ?? "");
    await withSession((config) => revokeExtensionToken(id, config));
    revalidatePath("/extension");
}
