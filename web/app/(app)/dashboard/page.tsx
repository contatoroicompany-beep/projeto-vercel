import type { Metadata } from "next";
import { AlertTriangle, Eye, Layers, Zap } from "lucide-react";
import {
    getActionLog,
    getAllScenarios,
    getControls,
    getMlAccountStatus,
    getMlItems,
    getListingSheets,
    getSweepRuns,
} from "@/lib/api-client";
import { daysAgo } from "@/lib/format";
import { requireApiConfig, settle } from "@/lib/server/api";
import { WriteControls } from "@/components/dashboard/write-controls";
import { AutomationCenter } from "@/components/dashboard/automation-center";
import { RecentDecisions } from "@/components/dashboard/recent-decisions";
import { SetupChecklist } from "@/components/dashboard/setup-checklist";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Visão Geral" };


export default async function DashboardPage() {
    const config = await requireApiConfig();
    const [account, scenarios, log, runs, sheetList, controls] = await Promise.all([
        settle(getMlAccountStatus(config)),
        settle(getAllScenarios(config)),
        settle(getActionLog(config, 200)),
        settle(getSweepRuns(config, 1)),
        settle(getListingSheets(config)),
        settle(getControls(config)),
    ]);
    const connected = account?.connected === true;
    const listingsPage = connected ? await settle(getMlItems(config, 1)) : null;

    const activeScenarios = (scenarios ?? []).filter((scenario) => scenario.active);
    const monitored = new Set(activeScenarios.flatMap((scenario) => scenario.mlbFilter));
    const sheets = sheetList?.sheets ?? [];
    const completeMlbs = new Set(sheets.filter((sheet) => sheet.missing.length === 0).map((sheet) => sheet.mlb));
    const monitoredComplete = [...monitored].filter((mlb) => completeMlbs.has(mlb)).length;

    const since = daysAgo(30);
    const recentLog = (log ?? []).filter((entry) => new Date(entry.createdAt).getTime() >= since);
    const automations = recentLog.filter((entry) => entry.action === "enter_auto" || entry.action === "enter_upgrade").length;
    const reviewMlbs = new Set((log ?? []).filter((entry) => entry.action === "pending_review").map((entry) => entry.mlb));

    return (
        <>
            <PageHeader
                title="Visão Geral"
                description="Acompanhe seus anúncios, promoções e automações em um só lugar."
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                    label="Anúncios monitorados"
                    value={monitored.size}
                    icon={Eye}
                    tone="brand"
                    context={
                        listingsPage
                            ? `de ${listingsPage.total} ativos no Mercado Livre`
                            : "em cenários ativos"
                    }
                />
                <MetricCard
                    label="Cenários ativos"
                    value={activeScenarios.length}
                    icon={Layers}
                    tone="info"
                    context={`${(scenarios ?? []).length - activeScenarios.length} pausado(s)`}
                />
                <MetricCard
                    label="Automações realizadas"
                    value={automations}
                    icon={Zap}
                    tone="success"
                    context="adesões nos últimos 30 dias"
                />
                <MetricCard
                    label="Revisão necessária"
                    value={reviewMlbs.size}
                    icon={AlertTriangle}
                    tone="warning"
                    context={reviewMlbs.size === 1 ? "anúncio aguardando você" : "anúncios aguardando você"}
                />
            </div>

            {controls ? (
                <div className="mb-6">
                    <WriteControls controls={controls} />
                </div>
            ) : null}

            <div className="mt-6">
                <AutomationCenter
                    initialRun={runs?.[0] ?? null}
                    activeScenarios={activeScenarios.length}
                    monitoredCount={monitored.size}
                    connected={connected}
                />
            </div>

            <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
                <RecentDecisions entries={(log ?? []).slice(0, 6)} />
                <SetupChecklist
                    steps={[
                        {
                            title: "Conectar o Mercado Livre",
                            detail: connected ? "Conta conectada." : "Autorize o acesso aos seus anúncios.",
                            href: "/ml-account",
                            done: connected,
                        },
                        {
                            title: "Cadastrar custos dos SKUs",
                            detail: "Custo de cada SKU em Produtos — a ficha do anúncio soma a composição.",
                            href: "/products",
                            done: sheets.some((sheet) => sheet.cost !== null),
                        },
                        {
                            title: "Completar as fichas dos anúncios",
                            detail:
                                monitored.size > 0
                                    ? `${monitoredComplete} de ${monitored.size} anúncios monitorados com ficha completa.`
                                    : `${completeMlbs.size} de ${sheets.length} fichas completas (imposto e margem por anúncio).`,
                            href: "/listing-sheets",
                            done: monitored.size > 0 ? monitoredComplete === monitored.size : completeMlbs.size > 0,
                        },
                        {
                            title: "Ativar um cenário",
                            detail:
                                activeScenarios.length > 0
                                    ? `${activeScenarios.length} cenário(s) ativo(s).`
                                    : "Escolha os anúncios que a automação vai gerenciar.",
                            href: "/scenarios",
                            done: activeScenarios.length > 0,
                        },
                        {
                            title: "Rodar a primeira varredura",
                            detail: runs?.[0] ? "Varredura já executada." : "Veja as decisões antes de automatizar tudo.",
                            href: "/sweeps",
                            done: Boolean(runs?.[0]),
                        },
                    ]}
                />
            </div>
        </>
    );
}
