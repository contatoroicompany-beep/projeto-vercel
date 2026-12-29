"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { triggerSweep } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

export type TriggerSweepOutcome = "started" | "nothing" | "no_account" | "error";

/** Enqueues a sweep for the signed-in user. Returns an outcome the UI turns into a toast. */
export async function triggerSweepAction(): Promise<TriggerSweepOutcome> {
    try {
        const result = await withSession((config) => triggerSweep(config));
        revalidatePath("/", "layout");
        if (result.sweepsCreated > 0) return "started";
        if (result.usersSkippedNoAccount > 0) return "no_account";
        return "nothing";
    } catch (error) {
        unstable_rethrow(error); // redirect() to /login must propagate
        return "error";
    }
}
