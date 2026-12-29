import type { Metadata } from "next";
import { ScenarioEditorPage } from "../scenario-editor-page";

export const metadata: Metadata = { title: "Criar cenário" };

export default function NewScenarioPage() {
    return <ScenarioEditorPage scenario={null} />;
}
