"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { ApiClientError, createScenario, deleteScenario, updateScenario } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";

export interface ScenarioFormState {
    error: string | null;
}

function readForm(formData: FormData): { name: string; active: boolean; mlbFilter: string[] } | string {
    const name = String(formData.get("name") ?? "").trim();
    if (name.length === 0) return "Dê um nome ao cenário.";
    if (name.length > 120) return "O nome pode ter no máximo 120 caracteres.";
    let mlbFilter: unknown;
    try {
        mlbFilter = JSON.parse(String(formData.get("mlbs") ?? "[]"));
    } catch {
        return "Não foi possível ler os anúncios selecionados.";
    }
    if (!Array.isArray(mlbFilter) || !mlbFilter.every((mlb) => typeof mlb === "string")) {
        return "Não foi possível ler os anúncios selecionados.";
    }
    if (mlbFilter.length === 0) return "Selecione pelo menos um anúncio.";
    return { name, active: formData.get("active") === "on", mlbFilter };
}

export async function saveScenarioAction(
    scenarioId: string | null,
    _previous: ScenarioFormState,
    formData: FormData,
): Promise<ScenarioFormState> {
    const input = readForm(formData);
    if (typeof input === "string") return { error: input };

    try {
        await withSession((config) =>
            scenarioId === null ? createScenario(input, config) : updateScenario(scenarioId, input, config),
        );
    } catch (error) {
        unstable_rethrow(error);
        if (error instanceof ApiClientError && error.status === 404) {
            return { error: "Este cenário não existe mais." };
        }
        if (error instanceof ApiClientError && error.status === 400) {
            return { error: "Algum dado do cenário é inválido. Revise o nome e os anúncios." };
        }
        return { error: "Não foi possível salvar o cenário. Tente novamente." };
    }

    revalidatePath("/", "layout");
    redirect(`/scenarios?toast=${scenarioId === null ? "scenario_created" : "scenario_updated"}`);
}

export async function setScenarioActiveAction(scenarioId: string, active: boolean): Promise<void> {
    await withSession((config) => updateScenario(scenarioId, { active }, config));
    revalidatePath("/", "layout");
    redirect(`/scenarios?toast=${active ? "scenario_resumed" : "scenario_paused"}`);
}

export async function deleteScenarioAction(scenarioId: string): Promise<void> {
    await withSession((config) => deleteScenario(scenarioId, config));
    revalidatePath("/", "layout");
    redirect("/scenarios?toast=scenario_deleted");
}
