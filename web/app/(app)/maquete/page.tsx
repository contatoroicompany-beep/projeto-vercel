import type { Metadata } from "next";
import Link from "next/link";
import { getOverview } from "@/lib/api-client";
import { PERIOD_PRESETS, resolvePeriod } from "@/lib/period";
import { withSession } from "@/lib/server/api";
import { MaqueteView } from "@/components/maquete/maquete-view";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "cn";

export const metadata: Metadata = { title: "Maquete 3D" };

const PRESETS = [...PERIOD_PRESETS.filter((preset) => preset.key !== "today"), { key: "month" as const, label: "Mês atual", days: 0 }];

export default async function MaquetePage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
    const { period: requested } = await searchParams;
    const period = resolvePeriod(requested ?? "30");
    const overview = await withSession((config) => getOverview(config, { from: period.from, to: period.to }));
    const days = Math.round((Date.parse(period.to) - Date.parse(period.from)) / 86_400_000) + 1;
    const label = PRESETS.find((preset) => preset.key === period.key)?.label ?? "";

    return (
        <>
            <PageHeader
                title="Maquete 3D"
                description="Sua operação em miniatura, com dados reais: gire, aproxime e clique nos prédios para ver cada anúncio."
                actions={
                    <div role="tablist" aria-label="Período" className="flex gap-1 rounded-lg bg-surface-muted p-1">
                        {PRESETS.map((preset) => (
                            <Link
                                key={preset.key}
                                href={`/maquete?period=${preset.key}`}
                                role="tab"
                                aria-selected={period.key === preset.key}
                                className={cn(
                                    "rounded-md px-3 py-1.5 text-[0.8125rem] font-medium whitespace-nowrap",
                                    period.key === preset.key ? "bg-surface text-ink shadow-card" : "text-ink-2 hover:text-ink",
                                )}
                            >
                                {preset.label}
                            </Link>
                        ))}
                    </div>
                }
            />
            <MaqueteView overview={overview} days={days} periodLabel={label} />
        </>
    );
}
