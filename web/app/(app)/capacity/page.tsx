import type { Metadata } from "next";
import { getOperationSettings, getOverview } from "@/lib/api-client";
import { resolvePeriod } from "@/lib/period";
import { withSession } from "@/lib/server/api";
import { CapacityEditor } from "@/components/capacity/capacity-editor";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Capacidade" };

export default async function CapacityPage() {
    const period = resolvePeriod("30");
    const [settings, overview] = await withSession((config) =>
        Promise.all([getOperationSettings(config), getOverview(config, { from: period.from, to: period.to })]),
    );
    return (
        <>
            <PageHeader
                title="Capacidade × demanda"
                description="Quantos pedidos por dia o galpão aguenta, posto por posto, contra o que as vendas pedem. O posto mais lento é o gargalo da expedição."
            />
            <CapacityEditor settings={settings} capacity={overview.capacity} />
        </>
    );
}
