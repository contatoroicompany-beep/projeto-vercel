"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { MINIMUM_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { InvalidResetLink } from "./invalid-reset-link";
import { resetPasswordAction, type ResetPasswordFormState } from "./actions";

const initialState: ResetPasswordFormState = { status: "idle" };

export function ResetPasswordForm({ tokenHash }: { tokenHash: string }) {
    const [state, formAction, pending] = useActionState(resetPasswordAction, initialState);

    if (state.status === "invalid_link") {
        return <InvalidResetLink />;
    }

    return (
        <form action={formAction} className="w-full max-w-sm space-y-4">
            <h1 className="text-xl font-semibold">Nova senha</h1>
            {state.status === "validation_error" ? (
                <p className="text-sm text-danger">{state.message}</p>
            ) : null}
            {state.status === "error" ? (
                <div className="space-y-1">
                    <p className="text-sm text-danger">{state.message}</p>
                    <p className="text-sm">
                        <Link href="/forgot-password" className="font-medium text-brand-blue hover:underline">
                            Pedir um novo link
                        </Link>
                    </p>
                </div>
            ) : null}
            <input type="hidden" name="token_hash" value={tokenHash} />
            <div className="space-y-1">
                <Label htmlFor="password">Nova senha</Label>
                <PasswordInput
                    id="password"
                    name="password"
                    required
                    minLength={MINIMUM_PASSWORD_LENGTH}
                    autoComplete="new-password"
                />
            </div>
            <div className="space-y-1">
                <Label htmlFor="password_confirmation">Confirmar senha</Label>
                <PasswordInput
                    id="password_confirmation"
                    name="password_confirmation"
                    required
                    autoComplete="new-password"
                />
            </div>
            <Button type="submit" disabled={pending} className="w-full">
                {pending ? "Salvando..." : "Salvar nova senha"}
            </Button>
        </form>
    );
}
