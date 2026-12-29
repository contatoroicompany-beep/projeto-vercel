"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import type { VariantProps } from "class-variance-authority";
import { Button, type buttonVariants } from "@/components/ui/button";

type ButtonVariants = VariantProps<typeof buttonVariants>;
type ButtonVariant = Extract<NonNullable<ButtonVariants["variant"]>, "default" | "outline" | "destructive" | "destructive-soft">;
type ButtonSize = Extract<NonNullable<ButtonVariants["size"]>, "default" | "sm">;

type ConfirmActionDialogProps = {
    triggerLabel: string;
    triggerVariant?: ButtonVariant;
    triggerSize?: ButtonSize;
    title: string;
    description: string;
    confirmLabel: string;
    confirmVariant?: ButtonVariant;
    action: (formData: FormData) => void | Promise<void>;
    children?: ReactNode;
};

// useFormStatus only reports the status of a parent <form>, so it must live in a child component.
// It also reports when the action settles (pending true -> false), which is how the dialog closes:
// a redirect back to the same page keeps this component mounted, so the dialog would otherwise stay open.
function ConfirmSubmitButton({
    label,
    variant,
    onSettled,
}: {
    label: string;
    variant: ButtonVariant;
    onSettled: () => void;
}) {
    const { pending } = useFormStatus();
    const wasPending = useRef(false);
    useEffect(() => {
        if (wasPending.current && !pending) {
            onSettled();
        }
        wasPending.current = pending;
    }, [pending, onSettled]);
    return (
        <Button type="submit" variant={variant} disabled={pending}>
            {label}
        </Button>
    );
}

export function ConfirmActionDialog({
    triggerLabel,
    triggerVariant = "outline",
    triggerSize = "sm",
    title,
    description,
    confirmLabel,
    confirmVariant = "default",
    action,
    children,
}: ConfirmActionDialogProps) {
    const cancelButtonRef = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);

    return (
        <AlertDialog.Root open={open} onOpenChange={setOpen}>
            <AlertDialog.Trigger
                render={<Button type="button" variant={triggerVariant} size={triggerSize} />}
            >
                {triggerLabel}
            </AlertDialog.Trigger>
            <AlertDialog.Portal>
                <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-ink/40" />
                <AlertDialog.Popup
                    initialFocus={cancelButtonRef}
                    className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border border-line bg-surface p-6 text-ink shadow-raised"
                >
                    <AlertDialog.Title className="text-base font-semibold">{title}</AlertDialog.Title>
                    <AlertDialog.Description className="text-sm text-ink-2">
                        {description}
                    </AlertDialog.Description>
                    <div className="flex justify-end gap-2">
                        <AlertDialog.Close
                            ref={cancelButtonRef}
                            render={<Button type="button" variant="outline" />}
                        >
                            Cancelar
                        </AlertDialog.Close>
                        <form action={action}>
                            {children}
                            <ConfirmSubmitButton
                                label={confirmLabel}
                                variant={confirmVariant}
                                onSettled={() => setOpen(false)}
                            />
                        </form>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    );
}
