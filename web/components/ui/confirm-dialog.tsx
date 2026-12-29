"use client";

import { useTransition, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

/** Confirmation before destructive or consequential actions. Stays open while the action runs. */
export function ConfirmDialog({
    open,
    onOpenChange,
    title,
    description,
    confirmLabel,
    tone = "default",
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: ReactNode;
    confirmLabel: string;
    tone?: "default" | "danger";
    onConfirm: () => Promise<void> | void;
}) {
    const [pending, startTransition] = useTransition();
    return (
        <Modal
            open={open}
            onOpenChange={(next) => !pending && onOpenChange(next)}
            title={title}
            footer={
                <>
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
                        Cancelar
                    </Button>
                    <Button
                        variant={tone === "danger" ? "destructive" : "default"}
                        disabled={pending}
                        onClick={() =>
                            startTransition(async () => {
                                await onConfirm();
                                onOpenChange(false);
                            })
                        }
                    >
                        {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                        {confirmLabel}
                    </Button>
                </>
            }
        >
            <div className="text-sm text-ink-2">{description}</div>
        </Modal>
    );
}
