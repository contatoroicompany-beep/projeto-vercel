"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import type { LoginBanner } from "@/lib/auth/login-banner";
import { login, type LoginFormState } from "./actions";

const BANNER_CLASSES: Record<LoginBanner["tone"], string> = {
    error: "rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger",
    success: "rounded-lg border border-success/20 bg-success-soft px-3.5 py-2.5 text-sm text-success",
};

const initialState: LoginFormState = { error: null };

export function LoginForm({ banner }: { banner: LoginBanner | null }) {
    const [state, formAction, pending] = useActionState(login, initialState);

    return (
        <form action={formAction} className="w-full max-w-sm space-y-4">
            <h1 className="text-xl font-semibold">Entrar</h1>
            {banner ? <p className={BANNER_CLASSES[banner.tone]}>{banner.message}</p> : null}
            {state.error ? <p className="text-sm text-danger">{state.error}</p> : null}
            <div className="space-y-1">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required />
            </div>
            <div className="space-y-1">
                <Label htmlFor="password">Senha</Label>
                <PasswordInput id="password" name="password" required />
            </div>
            <p className="text-right text-sm">
                <Link href="/forgot-password" className="font-medium text-brand-blue hover:underline">
                    Esqueci a senha
                </Link>
            </p>
            <Button type="submit" disabled={pending} className="w-full">
                {pending ? "Entrando..." : "Entrar"}
            </Button>
            <p className="text-sm">
                Não tem conta?{" "}
                <Link href="/signup" className="font-medium text-brand-blue hover:underline">
                    Criar conta
                </Link>
            </p>
        </form>
    );
}
