import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";

/** Link-based pagination, so pages stay server-rendered and shareable. */
export function Pagination({
    label,
    previousHref,
    nextHref,
}: {
    label: string;
    previousHref: string | null;
    nextHref: string | null;
}) {
    const base =
        "inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 text-[0.8125rem] font-medium text-ink transition-colors hover:bg-surface-muted";
    const disabled = "pointer-events-none opacity-40";
    return (
        <nav aria-label="Paginação" className="flex items-center justify-between gap-4 text-sm text-ink-2">
            <span className="tabular">{label}</span>
            <span className="flex gap-2">
                {previousHref ? (
                    <Link href={previousHref} className={base}>
                        <ChevronLeft aria-hidden className="size-4" />
                        Anterior
                    </Link>
                ) : (
                    <span aria-disabled className={cn(base, disabled)}>
                        <ChevronLeft aria-hidden className="size-4" />
                        Anterior
                    </span>
                )}
                {nextHref ? (
                    <Link href={nextHref} className={base}>
                        Próxima
                        <ChevronRight aria-hidden className="size-4" />
                    </Link>
                ) : (
                    <span aria-disabled className={cn(base, disabled)}>
                        Próxima
                        <ChevronRight aria-hidden className="size-4" />
                    </span>
                )}
            </span>
        </nav>
    );
}
