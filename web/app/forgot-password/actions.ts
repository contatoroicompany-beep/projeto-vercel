"use server";

import {
    requestPasswordReset,
    type RequestPasswordResetResult,
} from "@/lib/auth/request-password-reset";
import { createClient } from "@/lib/supabase/server";

export type ForgotPasswordFormState = { status: "idle" } | RequestPasswordResetResult;

export async function requestPasswordResetAction(
    _prevState: ForgotPasswordFormState,
    formData: FormData,
): Promise<ForgotPasswordFormState> {
    const email = formData.get("email");

    if (typeof email !== "string" || !email.trim()) {
        return { status: "error", message: "O e-mail é obrigatório." };
    }

    const supabase = await createClient();
    return requestPasswordReset(supabase, email.trim());
}
