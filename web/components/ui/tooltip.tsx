"use client";

import type { ReactNode } from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import { CircleHelp } from "lucide-react";

export function TooltipProvider({ children }: { children: ReactNode }) {
    return <Tooltip.Provider delay={200}>{children}</Tooltip.Provider>;
}

export function Hint({ content, children }: { content: ReactNode; children: React.ReactElement }) {
    return (
        <Tooltip.Root>
            <Tooltip.Trigger render={children} />
            <Tooltip.Portal>
                <Tooltip.Positioner sideOffset={6} className="z-[60]">
                    <Tooltip.Popup className="max-w-72 rounded-lg bg-ink px-3 py-2 text-xs leading-relaxed text-white shadow-raised transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
                        {content}
                    </Tooltip.Popup>
                </Tooltip.Positioner>
            </Tooltip.Portal>
        </Tooltip.Root>
    );
}

/** The (?) next to a label that explains what the field means. */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
    return (
        <Hint content={children}>
            <button
                type="button"
                aria-label={`O que é ${label}?`}
                className="inline-flex size-4 items-center justify-center rounded-full text-ink-3 outline-none hover:text-ink-2 focus-visible:ring-2 focus-visible:ring-brand-blue/40"
            >
                <CircleHelp aria-hidden className="size-3.5" />
            </button>
        </Hint>
    );
}
