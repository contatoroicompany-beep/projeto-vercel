"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { resendConfirmationAction, type ResendFormState } from "./actions";

const initialState: ResendFormState = { status: "idle" };

export function ConfirmationPending({ email }: { email: string }) {
    const [state, formAction, pending] = useActionState(resendConfirmationAction, initialState);

    return (
        <div className="w-full max-w-sm space-y-4">
            <h1 className="text-xl font-semibold">Confirme seu e-mail</h1>
            <p className="text-sm">
                Enviamos um link de confirmação para <strong>{email}</strong>.
            </p>
            <p className="text-sm text-muted-foreground">
                Não recebeu? Verifique a caixa de spam ou reenvie o e-mail.
            </p>
            {state.status === "sent" ? (
                <p className="text-sm text-success">E-mail reenviado.</p>
            ) : null}
            {state.status === "error" ? <p className="text-sm text-danger">{state.message}</p> : null}
            <form action={formAction}>
                <input type="hidden" name="email" value={email} />
                <Button type="submit" variant="outline" disabled={pending} className="w-full">
                    {pending ? "Reenviando..." : "Reenviar e-mail"}
                </Button>
            </form>
            <p className="text-sm">
                <Link href="/login" className="font-medium text-brand-blue hover:underline">
                    Voltar para o login
                </Link>
            </p>
        </div>
    );
}
