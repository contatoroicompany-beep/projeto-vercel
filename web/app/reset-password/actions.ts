"use server";

import { redirect } from "next/navigation";
import { readPasswordPeppers } from "@/lib/auth/pepper-password";
import { resetPassword, validateNewPassword } from "@/lib/auth/reset-password";
import { createClient } from "@/lib/supabase/server";

export type ResetPasswordFormState =
    | { status: "idle" }
    | { status: "invalid_link" }
    | { status: "validation_error"; message: string }
    | { status: "error"; message: string };

export async function resetPasswordAction(
    _prevState: ResetPasswordFormState,
    formData: FormData,
): Promise<ResetPasswordFormState> {
    const tokenHash = formData.get("token_hash");
    const password = formData.get("password");
    const confirmation = formData.get("password_confirmation");

    if (typeof tokenHash !== "string" || !tokenHash) {
        return { status: "invalid_link" };
    }

    const validationError = validateNewPassword(password, confirmation);
    if (validationError !== null || typeof password !== "string") {
        return { status: "validation_error", message: validationError ?? "A nova senha é obrigatória." };
    }

    const peppers = readPasswordPeppers(process.env);
    const supabase = await createClient();
    const result = await resetPassword(supabase, tokenHash, password, peppers.current);

    if (result.status === "updated") {
        redirect("/login?reason=password_updated");
    }

    return result;
}
