"use client";

import type { ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "cn";

type ModalProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    size?: "md" | "lg" | "xl";
};

const SIZES = { md: "max-w-md", lg: "max-w-2xl", xl: "max-w-4xl" } as const;

export function Modal({ open, onOpenChange, title, description, children, footer, size = "md" }: ModalProps) {
    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/40 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
                <Dialog.Popup
                    className={cn(
                        "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border border-line bg-surface shadow-raised transition-[opacity,transform] duration-150 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0",
                        SIZES[size],
                    )}
                >
                    <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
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
                    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
                    {footer ? (
                        <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-muted px-6 py-3.5">{footer}</div>
                    ) : null}
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
