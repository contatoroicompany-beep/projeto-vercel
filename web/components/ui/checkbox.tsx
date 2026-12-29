import type { ComponentProps } from "react";
import { cn } from "cn";

/** Native checkbox with the brand accent — form-friendly and accessible by default. */
export function Checkbox({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
    return (
        <input
            type="checkbox"
            className={cn(
                "size-4 shrink-0 cursor-pointer rounded border-line-strong accent-brand-blue focus-visible:ring-3 focus-visible:ring-brand-blue/30 disabled:cursor-not-allowed",
                className,
            )}
            {...props}
        />
    );
}
