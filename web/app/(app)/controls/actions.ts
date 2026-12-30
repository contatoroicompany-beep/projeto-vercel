"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { resumeControl, setAutoControl, stopAllControl } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

export type ControlOutcome = "ok" | "error";

export async function stopAllAction(): Promise<ControlOutcome> {
    try {
        await withSession((config) => stopAllControl(config, "Parada geral pelo painel"));
        revalidatePath("/", "layout");
        return "ok";
    } catch (error) {
        unstable_rethrow(error);
        return "error";
    }
}

export async function resumeAction(): Promise<ControlOutcome> {
    try {
        await withSession((config) => resumeControl(config));
        revalidatePath("/", "layout");
        return "ok";
    } catch (error) {
        unstable_rethrow(error);
        return "error";
    }
}

export async function setAutoAction(autoEnabled: boolean): Promise<ControlOutcome> {
    try {
        await withSession((config) => setAutoControl(config, { autoEnabled }));
        revalidatePath("/", "layout");
        return "ok";
    } catch (error) {
        unstable_rethrow(error);
        return "error";
    }
}
