import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ApiClientError, getScenario, type Scenario } from "@/lib/api-client";
import { requireApiConfig } from "@/lib/server/api";
import { ScenarioEditorPage } from "../scenario-editor-page";

export const metadata: Metadata = { title: "Editar cenário" };

export default async function EditScenarioPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const config = await requireApiConfig();
    let scenario: Scenario;
    try {
        scenario = await getScenario(config, id);
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) redirect("/login");
        if (error instanceof ApiClientError && (error.status === 404 || error.status === 400)) notFound();
        throw error;
    }
    return <ScenarioEditorPage scenario={scenario} />;
}
