import type { Metadata } from "next";
import { getActionLog, getAllScenarios } from "@/lib/api-client";
import { requireApiConfig, settle, withSession } from "@/lib/server/api";
import { HistoryTable } from "@/components/history/history-table";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Histórico" };

type SearchParams = { [key: string]: string | string[] | undefined };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const config = await requireApiConfig();
    const [log, scenarios] = await Promise.all([withSession((c) => getActionLog(c, 200)), settle(getAllScenarios(config))]);
    const scenarioNames = Object.fromEntries((scenarios ?? []).map((scenario) => [scenario.id, scenario.name]));
    const status = typeof params.status === "string" ? params.status : undefined;
    const mlb = typeof params.mlb === "string" ? params.mlb : undefined;

    return (
        <>
            <PageHeader
                title="Histórico de automações"
                description="Tudo o que a automação decidiu, com o motivo e os números de cada decisão. Clique em um registro para ver os detalhes."
            />
            <HistoryTable entries={log} scenarioNames={scenarioNames} initialStatus={status} initialMlb={mlb} />
            {log.length >= 200 ? (
                <p className="mt-3 text-center text-xs text-ink-3">Mostrando os 200 registros mais recentes.</p>
            ) : null}
        </>
    );
}
