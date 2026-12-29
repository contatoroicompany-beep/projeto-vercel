"use client";

import { AuthShell } from "@/components/auth-shell";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordResetAction, type ForgotPasswordFormState } from "./actions";

const initialState: ForgotPasswordFormState = { status: "idle" };

export default function ForgotPasswordPage() {
    const [state, formAction, pending] = useActionState(requestPasswordResetAction, initialState);

    if (state.status === "sent") {
        return (
            <AuthShell>
                <div className="w-full max-w-sm space-y-4">
                    <h1 className="text-xl font-semibold">Verifique seu e-mail</h1>
                    <p className="text-sm">
                        Se o e-mail estiver cadastrado, enviamos um link para redefinir a senha.
                    </p>
                    <p className="text-sm text-muted-foreground">
                        Não recebeu? Verifique a caixa de spam ou tente de novo em alguns minutos.
                    </p>
                    <p className="text-sm">
                        <Link href="/login" className="font-medium text-brand-blue hover:underline">
                            Voltar para o login
                        </Link>
                    </p>
                </div>
            </AuthShell>
        );
    }

    return (
        <AuthShell>
            <form action={formAction} className="w-full max-w-sm space-y-4">
                <h1 className="text-xl font-semibold">Redefinir senha</h1>
                <p className="text-sm text-muted-foreground">
                    Informe o e-mail da conta. Enviaremos um link para criar uma nova senha.
                </p>
                {state.status === "error" ? <p className="text-sm text-danger">{state.message}</p> : null}
                <div className="space-y-1">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" required />
                </div>
                <Button type="submit" disabled={pending} className="w-full">
                    {pending ? "Enviando..." : "Enviar link"}
                </Button>
                <p className="text-sm">
                    <Link href="/login" className="font-medium text-brand-blue hover:underline">
                        Voltar para o login
                    </Link>
                </p>
            </form>
        </AuthShell>
    );
}
