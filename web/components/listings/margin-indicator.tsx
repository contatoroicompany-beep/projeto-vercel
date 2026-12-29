import type { CurrentMargin } from "@/lib/api-client";
import { formatPct } from "@/lib/format";
import { StatusBadge } from "@/components/ui/badge";
import { cn } from "cn";

const ZONE = {
    comfortable: { dot: "bg-success", label: "Acima da margem alvo" },
    attention: { dot: "bg-warning", label: "Entre o piso e a alvo" },
    risk: { dot: "bg-danger", label: "Abaixo da margem mínima" },
} as const;

/** Current margin with its zone, or the reason there's no margin yet. Text + dot, never color alone. */
export function MarginIndicator({ margin }: { margin: CurrentMargin | null | undefined }) {
    if (!margin) {
        return <span className="text-sm text-ink-3">—</span>;
    }
    switch (margin.status) {
        case "computed": {
            const zone = ZONE[margin.marginZone];
            return (
                <div className="leading-tight">
                    <span className="tabular inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                        <span aria-hidden className={cn("size-2 rounded-full", zone.dot)} />
                        {formatPct(margin.currentMarginPct)}
                    </span>
                    <span className="block text-xs text-ink-2">{zone.label}</span>
                </div>
            );
        }
        case "floor_unreachable":
            return <StatusBadge status="risk" label="Piso inalcançável" />;
        case "product_cost_missing":
            return <StatusBadge status="incomplete" />;
        case "pricing_parameters_missing":
            return <StatusBadge status="attention" label="Ficha incompleta" />;
    }
}
