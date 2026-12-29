import type { ReactNode } from "react";
import { InfoTip } from "@/components/ui/tooltip";

/** Label + optional explanation tooltip + hint/error line, around any form control. */
export function Field({
    label,
    htmlFor,
    tip,
    hint,
    error,
    children,
}: {
    label: string;
    htmlFor: string;
    tip?: string;
    hint?: ReactNode;
    error?: string;
    children: ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
                <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
                    {label}
                </label>
                {tip ? <InfoTip label={label}>{tip}</InfoTip> : null}
            </div>
            {children}
            {error ? (
                <p className="text-xs text-danger">{error}</p>
            ) : hint ? (
                <p className="text-xs text-ink-2">{hint}</p>
            ) : null}
        </div>
    );
}
