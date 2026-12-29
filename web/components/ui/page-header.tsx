import type { ReactNode } from "react";

export function PageHeader({
    title,
    description,
    actions,
    eyebrow,
}: {
    title: string;
    description?: ReactNode;
    actions?: ReactNode;
    /** Small line above the title, e.g. a back link. */
    eyebrow?: ReactNode;
}) {
    return (
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                {eyebrow ? <div className="mb-2">{eyebrow}</div> : null}
                <h1 className="text-[1.375rem] leading-tight font-semibold tracking-tight text-ink">{title}</h1>
                {description ? <p className="mt-1 text-sm text-ink-2">{description}</p> : null}
            </div>
            {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
    );
}
