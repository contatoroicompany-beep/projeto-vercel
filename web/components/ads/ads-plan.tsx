import { CheckCircle2, Lock, OctagonAlert, TriangleAlert, TrendingUp } from "lucide-react";
import type { AdsPlanItem } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

const ICON: Record<AdsPlanItem["severity"], typeof OctagonAlert> = { critical: OctagonAlert, warning: TriangleAlert, good: TrendingUp, info: CheckCircle2 };
const TONE: Record<AdsPlanItem["severity"], string> = {
    critical: "bg-danger-soft text-danger",
    warning: "bg-warning-soft text-warning",
    good: "bg-success-soft text-success",
    info: "bg-info-soft text-brand-blue",
};

/** Plano de ajustes numerado. O sistema sugere; nada é aplicado sem a aprovação da Direção. */
export function AdsPlan({ plan, limit }: { plan: AdsPlanItem[]; limit?: number }) {
    const items = limit ? plan.slice(0, limit) : plan;
    if (items.length === 0) {
        return <EmptyState icon={CheckCircle2} title="Nenhum ajuste sugerido hoje" description="Nenhum anúncio com prejuízo, corte pendente ou candidato a crescer nos últimos 7 dias." />;
    }
    return (
        <ol className="space-y-2">
            {items.map((item) => {
                const Icon = ICON[item.severity];
                return (
                    <li key={item.n} className="flex gap-3 rounded-xl border border-line bg-surface p-4 shadow-card">
                        <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${TONE[item.severity]}`}>
                            <Icon aria-hidden className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-ink">
                                <span className="tabular mr-1.5 text-ink-3">{item.n}.</span>
                                {item.title}
                            </p>
                            <p className="mt-0.5 text-sm text-ink-2">{item.reason}</p>
                            {item.locked ? (
                                <Badge tone="warning" className="mt-2">
                                    <Lock aria-hidden />
                                    Mudou há menos de 7 dias: só com aprovação explícita
                                </Badge>
                            ) : null}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
