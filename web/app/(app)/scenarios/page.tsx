import type { Metadata } from "next";
import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { getActionLog, getAllScenarios, getListingSheets } from "@/lib/api-client";
import { requireApiConfig, settle, withSession } from "@/lib/server/api";
import { ScenarioCard } from "@/components/scenarios/scenario-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Cenários" };

export default async function ScenariosPage() {
    const config = await requireApiConfig();
    const [scenarios, sheetList, log] = await Promise.all([
        withSession((c) => getAllScenarios(c)),
        settle(getListingSheets(config)),
        settle(getActionLog(config, 200)),
    ]);

    const completeMlbs = new Set((sheetList?.sheets ?? []).filter((sheet) => sheet.missing.length === 0).map((sheet) => sheet.mlb));
    const lastDecision = new Map<string, string>();
    for (const entry of log ?? []) {
        if (entry.scenarioId && !lastDecision.has(entry.scenarioId)) lastDecision.set(entry.scenarioId, entry.createdAt);
    }
    // Active first, then paused; each group keeps creation order.
    const ordered = [...scenarios].sort((a, b) => Number(b.active) - Number(a.active));

    return (
        <>
            <PageHeader
                title="Cenários"
                description="Defina quais grupos de anúncios serão gerenciados automaticamente."
                actions={
                    <Link href="/scenarios/new" className={buttonVariants()}>
                        <Plus aria-hidden />
                        Criar cenário
                    </Link>
                }
            />

            {ordered.length === 0 ? (
                <div className="rounded-xl border border-line bg-surface shadow-card">
                    <EmptyState
                        icon={Layers}
                        title="Nenhum cenário ainda"
                        description="Um cenário é um grupo de anúncios que a automação vai cuidar. Comece com poucos anúncios para validar as decisões."
                        action={
                            <Link href="/scenarios/new" className={buttonVariants()}>
                                <Plus aria-hidden />
                                Criar primeiro cenário
                            </Link>
                        }
                    />
                </div>
            ) : (
                <div className="space-y-3">
                    {ordered.map((scenario) => (
                        <ScenarioCard
                            key={scenario.id}
                            scenario={scenario}
                            incompleteSheets={scenario.mlbFilter.filter((mlb) => !completeMlbs.has(mlb)).length}
                            lastDecisionAt={lastDecision.get(scenario.id) ?? null}
                        />
                    ))}
                </div>
            )}
        </>
    );
}
