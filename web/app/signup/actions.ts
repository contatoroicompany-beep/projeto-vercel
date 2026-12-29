"use server";

import { redirect } from "next/navigation";
import { readPasswordPeppers } from "@/lib/auth/pepper-password";
import { resendConfirmation, type ResendResult } from "@/lib/auth/resend-confirmation";
import { signUpWithEmail } from "@/lib/auth/sign-up";
import { createClient } from "@/lib/supabase/server";

export type SignupFormState =
    | { status: "idle" }
    | { status: "error"; message: string }
    | { status: "confirmation_pending"; email: string };

export type ResendFormState = { status: "idle" } | ResendResult;

export async function signup(_prevState: SignupFormState, formData: FormData): Promise<SignupFormState> {
    const email = formData.get("email");
    const password = formData.get("password");

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
        return { status: "error", message: "E-mail e senha são obrigatórios." };
    }

    const peppers = readPasswordPeppers(process.env);
    const supabase = await createClient();
    const result = await signUpWithEmail(supabase, email.trim(), password, peppers.current);

    if (result.status === "signed_in") {
        redirect("/dashboard");
    }

    return result;
}

export async function resendConfirmationAction(
    _prevState: ResendFormState,
    formData: FormData,
): Promise<ResendFormState> {
    const email = formData.get("email");

    if (typeof email !== "string" || !email) {
        return { status: "error", message: "Não foi possível concluir a operação. Tente novamente." };
    }

    const supabase = await createClient();
    return resendConfirmation(supabase, email);
}
