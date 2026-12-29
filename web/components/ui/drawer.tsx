"use client";

import type { ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "cn";

/** Side panel — used for the mobile navigation and for editing a row without leaving the table. */
export function Drawer({
    open,
    onOpenChange,
    title,
    description,
    children,
    footer,
    side = "right",
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    side?: "left" | "right";
}) {
    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/40 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
                <Dialog.Popup
                    className={cn(
                        "fixed top-0 bottom-0 z-50 flex w-full max-w-md flex-col bg-surface shadow-raised transition-transform duration-200 ease-out",
                        side === "right"
                            ? "right-0 border-l border-line data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full"
                            : "left-0 max-w-72 border-r border-line data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full",
                    )}
                >
                    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
                        <div>
                            <Dialog.Title className="text-base font-semibold text-ink">{title}</Dialog.Title>
                            {description ? (
                                <Dialog.Description className="mt-1 text-sm text-ink-2">{description}</Dialog.Description>
                            ) : null}
                        </div>
                        <Dialog.Close
                            aria-label="Fechar"
                            className="-mr-2 rounded-lg p-1.5 text-ink-3 outline-none hover:bg-surface-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-blue/40"
                        >
                            <X aria-hidden className="size-4" />
                        </Dialog.Close>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
                    {footer ? (
                        <div className="flex justify-end gap-2 border-t border-line bg-surface-muted px-5 py-3.5">{footer}</div>
                    ) : null}
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
