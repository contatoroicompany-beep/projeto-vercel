import { authErrorMessage, type AuthErrorLike } from "./auth-error-message";
import { pepperPassword, type PasswordPeppers } from "./pepper-password";

export interface SignInClient {
    auth: {
        signInWithPassword(credentials: { email: string; password: string }): Promise<{ error: AuthErrorLike | null }>;
        updateUser(attributes: { password: string }): Promise<{ error: AuthErrorLike | null }>;
    };
}

export type SignInResult = { status: "signed_in" } | { status: "error"; message: string };

const INVALID_CREDENTIALS_CODE = "invalid_credentials";

/**
 * Supabase only stores bcrypt(peppered value), so which pepper a user was saved with is
 * unknowable: try the current one, and only on `invalid_credentials` walk the previous ones.
 * Any other error (unconfirmed email, rate limit, network) is returned immediately.
 *
 * A match with a previous pepper leaves a session open, so the password is re-hashed with the
 * current pepper right away. A failed re-hash never fails the login (it is retried on the next
 * one); it is logged without email or password data.
 *
 * Every failed login costs `1 + previous.length` attempts, whether or not the email exists,
 * so the number of calls does not reveal which emails are registered.
 */
export async function signInWithEmail(
    client: SignInClient,
    email: string,
    password: string,
    peppers: PasswordPeppers,
): Promise<SignInResult> {
    const currentAttempt = await client.auth.signInWithPassword({
        email,
        password: pepperPassword(password, peppers.current),
    });

    if (!currentAttempt.error) {
        return { status: "signed_in" };
    }
    if (currentAttempt.error.code !== INVALID_CREDENTIALS_CODE) {
        return { status: "error", message: authErrorMessage(currentAttempt.error) };
    }

    for (const previousPepper of peppers.previous) {
        const previousAttempt = await client.auth.signInWithPassword({
            email,
            password: pepperPassword(password, previousPepper),
        });

        if (!previousAttempt.error) {
            await rehashWithCurrentPepper(client, password, peppers.current);
            return { status: "signed_in" };
        }
        if (previousAttempt.error.code !== INVALID_CREDENTIALS_CODE) {
            return { status: "error", message: authErrorMessage(previousAttempt.error) };
        }
    }

    return { status: "error", message: authErrorMessage(currentAttempt.error) };
}

async function rehashWithCurrentPepper(client: SignInClient, password: string, currentPepper: string): Promise<void> {
    try {
        const { error } = await client.auth.updateUser({ password: pepperPassword(password, currentPepper) });

        if (error) {
            console.error("[auth] password rehash failed", { code: error.code, status: error.status });
            return;
        }
        console.info("[auth] password rehashed to current pepper");
    } catch (thrown) {
        console.error("[auth] password rehash failed", { reason: thrown instanceof Error ? thrown.name : "unknown" });
    }
}
