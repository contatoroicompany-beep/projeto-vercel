import { authErrorMessage, type AuthErrorLike } from "./auth-error-message";
import { validatePasswordLength } from "./password-policy";
import { pepperPassword } from "./pepper-password";

export interface SignUpClient {
    auth: {
        signUp(credentials: { email: string; password: string }): Promise<{
            data: { session: unknown };
            error: AuthErrorLike | null;
        }>;
    };
}

export type SignUpResult =
    | { status: "signed_in" }
    | { status: "confirmation_pending"; email: string }
    | { status: "error"; message: string };

/**
 * A null session without error means Supabase is waiting for email confirmation. With
 * confirmation enabled this is also what an already-registered email returns (Supabase hides
 * which emails exist), so both land on the same "check your email" state on purpose.
 * The password is peppered here, after the local length check, so Supabase never sees the raw value.
 */
export async function signUpWithEmail(
    client: SignUpClient,
    email: string,
    password: string,
    pepper: string,
): Promise<SignUpResult> {
    const lengthError = validatePasswordLength(password);
    if (lengthError !== null) {
        return { status: "error", message: lengthError };
    }

    const { data, error } = await client.auth.signUp({ email, password: pepperPassword(password, pepper) });

    if (error) {
        return { status: "error", message: authErrorMessage(error) };
    }

    return data.session ? { status: "signed_in" } : { status: "confirmation_pending", email };
}
