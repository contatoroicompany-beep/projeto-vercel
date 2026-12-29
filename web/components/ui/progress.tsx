import { cn } from "cn";

export function Progress({
    value,
    indeterminate = false,
    label,
    className,
}: {
    /** 0–100. Ignored when indeterminate. */
    value?: number;
    indeterminate?: boolean;
    label: string;
    className?: string;
}) {
    const clamped = Math.max(0, Math.min(100, value ?? 0));
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
            className={cn("h-2 w-full overflow-hidden rounded-full bg-line", className)}
        >
            <div
                className={cn(
                    "h-full rounded-full bg-brand-blue transition-[width] duration-500 ease-out",
                    indeterminate &&
                        "w-full animate-progress-stripes bg-[linear-gradient(45deg,rgb(255_255_255/0.25)_25%,transparent_25%,transparent_50%,rgb(255_255_255/0.25)_50%,rgb(255_255_255/0.25)_75%,transparent_75%)] bg-size-[1rem_1rem]",
                )}
                style={indeterminate ? undefined : { width: `${clamped}%` }}
            />
        </div>
    );
}
