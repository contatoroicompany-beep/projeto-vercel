import Link from "next/link";
import { BadgePercent } from "lucide-react";

export function Brand() {
    return (
        <Link href="/dashboard" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40">
            <span className="flex size-9 items-center justify-center rounded-[10px] bg-brand-yellow text-ink shadow-[inset_0_-2px_0_rgb(0_0_0/0.08)]">
                <BadgePercent aria-hidden className="size-5" strokeWidth={2.25} />
            </span>
            <span className="leading-tight">
                <span className="block text-[0.9375rem] font-semibold tracking-tight text-ink">Promos ML</span>
                <span className="block text-[0.6875rem] text-ink-3">Central de automação</span>
            </span>
        </Link>
    );
}
