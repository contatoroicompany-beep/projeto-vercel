"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readPasswordPeppers } from "@/lib/auth/pepper-password";
import { signInWithEmail } from "@/lib/auth/sign-in";

export interface LoginFormState {
    error: string | null;
}

export async function login(_prevState: LoginFormState, formData: FormData): Promise<LoginFormState> {
    const email = formData.get("email");
    const password = formData.get("password");

    if (typeof email !== "string" || typeof password !== "string") {
        return { error: "E-mail e senha são obrigatórios." };
    }

    const peppers = readPasswordPeppers(process.env);
    const supabase = await createClient();
    const result = await signInWithEmail(supabase, email, password, peppers);

    if (result.status === "error") {
        return { error: result.message };
    }

    redirect("/dashboard");
}
