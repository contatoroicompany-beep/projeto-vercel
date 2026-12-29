"use client";

import { AuthShell } from "@/components/auth-shell";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { MINIMUM_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { signup, type SignupFormState } from "./actions";
import { ConfirmationPending } from "./confirmation-pending";

const initialState: SignupFormState = { status: "idle" };

export default function SignupPage() {
    const [state, formAction, pending] = useActionState(signup, initialState);

    if (state.status === "confirmation_pending") {
        return (
            <AuthShell>
                <ConfirmationPending email={state.email} />
            </AuthShell>
        );
    }

    return (
        <AuthShell>
            <form action={formAction} className="w-full max-w-sm space-y-4">
                <h1 className="text-xl font-semibold">Criar conta</h1>
                {state.status === "error" ? <p className="text-sm text-danger">{state.message}</p> : null}
                <div className="space-y-1">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" required />
                </div>
                <div className="space-y-1">
                    <Label htmlFor="password">Senha</Label>
                    <PasswordInput id="password" name="password" required minLength={MINIMUM_PASSWORD_LENGTH} />
                </div>
                <Button type="submit" disabled={pending} className="w-full">
                    {pending ? "Criando..." : "Criar conta"}
                </Button>
                <p className="text-sm">
                    Já tem conta?{" "}
                    <Link href="/login" className="font-medium text-brand-blue hover:underline">
                        Entrar
                    </Link>
                </p>
            </form>
        </AuthShell>
    );
}
