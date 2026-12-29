import type { ComponentProps } from "react";
import { Search } from "lucide-react";
import { cn } from "cn";

export function SearchInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
    return (
        <div className={cn("relative w-full", className)}>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
            <input
                type="search"
                className="h-9 w-full rounded-lg border border-line-strong bg-surface pr-3 pl-9 text-sm text-ink outline-none placeholder:text-ink-3 hover:border-ink-3/60 focus-visible:border-brand-blue focus-visible:ring-3 focus-visible:ring-brand-blue/20"
                {...props}
            />
        </div>
    );
}
