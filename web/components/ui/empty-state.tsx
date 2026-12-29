import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "cn";

export function EmptyState({
    icon: Icon,
    title,
    description,
    action,
    className,
}: {
    icon: LucideIcon;
    title: string;
    description?: ReactNode;
    action?: ReactNode;
    className?: string;
}) {
    return (
        <div className={cn("flex flex-col items-center px-6 py-12 text-center", className)}>
            <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-surface-muted text-ink-2 ring-1 ring-line">
                <Icon aria-hidden className="size-5" />
            </div>
            <p className="text-[0.9375rem] font-semibold text-ink">{title}</p>
            {description ? <p className="mt-1 max-w-md text-sm text-ink-2">{description}</p> : null}
            {action ? <div className="mt-5">{action}</div> : null}
        </div>
    );
}
