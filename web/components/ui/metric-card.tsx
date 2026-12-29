import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

const ICON_TONES = {
    brand: "bg-brand-yellow-soft text-brand-yellow-ink",
    info: "bg-info-soft text-brand-blue",
    success: "bg-success-soft text-success",
    warning: "bg-warning-soft text-warning",
} as const;

export function MetricCard({
    label,
    value,
    context,
    icon: Icon,
    tone = "info",
    className,
}: {
    label: string;
    value: ReactNode;
    context?: ReactNode;
    icon: LucideIcon;
    tone?: keyof typeof ICON_TONES;
    className?: string;
}) {
    return (
        <div
            className={cn(
                "rounded-xl border border-line bg-surface p-5 shadow-card transition-shadow duration-200 hover:shadow-raised",
                className,
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</p>
                <span className={cn("flex size-8 items-center justify-center rounded-lg", ICON_TONES[tone])}>
                    <Icon aria-hidden className="size-4" />
                </span>
            </div>
            <p className="tabular mt-2 text-[1.75rem] leading-none font-semibold tracking-tight text-ink">{value}</p>
            {context ? <p className="mt-2 text-xs text-ink-2">{context}</p> : null}
        </div>
    );
}
