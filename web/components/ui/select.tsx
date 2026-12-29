import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";

/** Native select, styled — keeps keyboard/mobile behavior and works inside plain forms. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
    return (
        <div className={cn("relative", className)}>
            <select
                className="h-9 w-full appearance-none rounded-lg border border-line-strong bg-surface pr-9 pl-3 text-sm text-ink outline-none hover:border-ink-3/60 focus-visible:border-brand-blue focus-visible:ring-3 focus-visible:ring-brand-blue/20 disabled:opacity-60"
                {...props}
            >
                {children}
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-3" />
        </div>
    );
}
