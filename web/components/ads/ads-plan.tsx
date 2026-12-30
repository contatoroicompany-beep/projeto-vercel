import { CheckCircle2, Lock, OctagonAlert, TriangleAlert, TrendingUp } from "lucide-react";
import type { AdsPlanItem } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { brl } from "./format";
import { EmptyState } from "@/components/ui/empty-state";

const ICON: Record<AdsPlanItem["severity"], typeof OctagonAlert> = { critical: OctagonAlert, warning: TriangleAlert, good: TrendingUp, info: CheckCircle2 };
const SEVERITY_WORD: Record<AdsPlanItem["severity"], string> = { critical: "Crítico", warning: "Atenção", good: "Oportunidade", info: "Informação" };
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
                            <Icon aria-hidden className="size-4" /><span className="sr-only">{SEVERITY_WORD[item.severity]}</span>
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-ink">
                                <span className="tabular mr-1.5 text-ink-3">{item.n}.</span>
                                {item.title}
                            </p>
                            <p className="mt-0.5 text-sm text-ink-2">{item.reason}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                {item.change ? (
                                    <span className="tabular rounded-md bg-surface-muted px-2 py-1 text-ink-2">
                                        Muda: <strong className="font-semibold text-ink">{item.change.from}</strong> → <strong className="font-semibold text-ink">{item.change.to}</strong>
                                    </span>
                                ) : null}
                                {item.impactPerDayCents !== null ? (
                                    <span className="tabular rounded-md bg-surface-muted px-2 py-1 text-ink-2">
                                        Em jogo: <strong className="font-semibold text-ink">{brl(item.impactPerDayCents)}/dia</strong>
                                    </span>
                                ) : null}
                                <span className="text-ink-3">{SEVERITY_WORD[item.severity]}</span>
                            </div>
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
