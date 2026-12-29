import { authErrorMessage, type AuthErrorLike } from "./auth-error-message";
import { validatePasswordLength } from "./password-policy";
import { pepperPassword } from "./pepper-password";

export interface ResetPasswordClient {
    auth: {
        verifyOtp(params: { type: "recovery"; token_hash: string }): Promise<{ error: AuthErrorLike | null }>;
        updateUser(attributes: { password: string }): Promise<{ error: AuthErrorLike | null }>;
        signOut(options: { scope: "global" }): Promise<{ error: AuthErrorLike | null }>;
    };
}

export type ResetPasswordResult =
    | { status: "updated" }
    | { status: "invalid_link" }
    | { status: "error"; message: string };

const TOKEN_SPENT_HINT = "O link foi usado: peça um novo link de redefinição.";

/** Returns the error message to show, or null when the pair is acceptable. */
export function validateNewPassword(password: unknown, confirmation: unknown): string | null {
    if (typeof password !== "string" || password === "") {
        return "A nova senha é obrigatória.";
    }
    if (password !== confirmation) {
        return "As senhas não coincidem.";
    }
    return validatePasswordLength(password);
}

/**
 * Proof of email ownership is the recovery `token_hash`, verified in the same call that
 * changes the password (ADR-0016) — no session exists before this runs. `verifyOtp` opens a
 * session as a side effect, so every path after it signs out globally, even when `updateUser`
 * throws (the rejection propagates after the sign-out). A failed update has
 * already spent the single-use token, hence the hint to request a new link. The final sign-out
 * result is ignored: the password has already changed by then.
 */
export async function resetPassword(
    client: ResetPasswordClient,
    tokenHash: string,
    newPassword: string,
    pepper: string,
): Promise<ResetPasswordResult> {
    if (!tokenHash) {
        return { status: "invalid_link" };
    }

    const verification = await client.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
    if (verification.error) {
        return { status: "invalid_link" };
    }

    let update: { error: AuthErrorLike | null };
    try {
        update = await client.auth.updateUser({ password: pepperPassword(newPassword, pepper) });
    } finally {
        await client.auth.signOut({ scope: "global" });
    }

    if (update.error) {
        return { status: "error", message: `${authErrorMessage(update.error)} ${TOKEN_SPENT_HINT}` };
    }
    return { status: "updated" };
}
